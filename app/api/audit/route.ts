import { NextRequest, NextResponse } from "next/server";
import * as cheerio from "cheerio";
import {
  gradeFor,
  summarize,
  type AuditedPage,
  type AuditResult,
  type IssueCategory,
  type SeoIssue,
  type Severity,
} from "../../../lib/audit";
import {
  REVIEW_GUIDANCE,
  generateSuggestedFix,
  slugToWords,
  suggestAlt,
  suggestDescription,
  suggestTitle,
  suggestUniqueDescription,
  suggestUniqueTitle,
} from "../../../lib/fixes";
import {
  getUserFromRequest,
  listWebsitesServer,
  loadUserAiKey,
  saveAuditRecord,
  saveIssues,
} from "../../../lib/supabase-server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const FETCH_TIMEOUT_MS = 15000;
const AUX_TIMEOUT_MS = 8000;
const MAX_HTML_BYTES = 2_000_000;
const MAX_PAGES_DEFAULT = 20;
const MAX_LINK_CHECKS = 60;
const UA = "Mozilla/5.0 (compatible; AutomationSEOBot/1.0; +https://automationseo.app)";

function isPrivateHost(host: string): boolean {
  const h = host.toLowerCase();
  return (
    h === "localhost" ||
    h.endsWith(".local") ||
    h === "0.0.0.0" ||
    /^127\./.test(h) ||
    /^10\./.test(h) ||
    /^192\.168\./.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h) ||
    h === "::1" ||
    h === "[::1]"
  );
}

function normalizeInput(raw: string): URL | null {
  let s = (raw || "").trim();
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = "https://" + s;
  try {
    const u = new URL(s);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    if (isPrivateHost(u.hostname)) return null;
    u.hash = "";
    return u;
  } catch {
    return null;
  }
}

function resolveUrl(raw: string | null | undefined, base: string): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw.trim(), base);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    u.hash = "";
    return u.toString();
  } catch {
    return null;
  }
}

async function readCapped(res: Response, maxBytes: number): Promise<Uint8Array> {
  if (!res.body) {
    const buf = await res.arrayBuffer();
    return new Uint8Array(buf.slice(0, maxBytes));
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.length;
      if (total >= maxBytes) break;
    }
  } finally {
    try {
      await reader.cancel();
    } catch {
      /* ignore */
    }
  }
  const out = new Uint8Array(Math.min(total, maxBytes));
  let off = 0;
  for (const c of chunks) {
    const n = Math.min(c.length, out.length - off);
    out.set(c.subarray(0, n), off);
    off += n;
    if (off >= out.length) break;
  }
  return out;
}

async function fetchPage(
  url: string,
): Promise<{ status: number; html: string; ttfbMs: number; finalUrl: string } | { error: string }> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  const t0 = Date.now();
  let res: Response;
  try {
    res = await fetch(url, {
      redirect: "follow",
      signal: ctrl.signal,
      headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml,*/*" },
    });
  } catch (e: unknown) {
    clearTimeout(t);
    const msg = e instanceof Error ? e.message : "fetch failed";
    return { error: /abort/i.test(msg) ? "The page timed out after 15 seconds." : "The page could not be reached." };
  } finally {
    clearTimeout(t);
  }
  const ttfbMs = Date.now() - t0;
  const finalUrl = res.url || url;
  const contentType = res.headers.get("content-type") || "";
  if (res.status >= 400) return { error: `The page returned HTTP ${res.status}.` };
  if (!contentType.includes("text/html")) return { error: "This link is not an HTML page." };
  try {
    const bytes = await readCapped(res, MAX_HTML_BYTES);
    return { status: res.status, html: new TextDecoder("utf-8").decode(bytes), ttfbMs, finalUrl };
  } catch {
    return { error: "The page could not be read." };
  }
}

interface PageData {
  url: string;
  status: number;
  title: string | null;
  description: string | null;
  canonical: string | null;
  ogTitle: string | null;
  ogDescription: string | null;
  h1s: string[];
  firstParagraph: string | null;
  wordCount: number;
  images: { src: string; alt: string | null }[];
  internalHrefs: string[];
  hasSchema: boolean;
  ttfbMs: number;
}

function parsePage(url: string, html: string, status: number, ttfbMs: number): PageData {
  const $ = cheerio.load(html);
  const meta = (name: string): string | null => {
    const v =
      $(`meta[property="${name}"]`).attr("content") ?? $(`meta[name="${name}"]`).attr("content");
    return v && v.trim() ? v.trim() : null;
  };
  const title = $("title").first().text().trim() || null;
  const description = meta("description");
  const canonical = resolveUrl($('link[rel="canonical"]').attr("href"), url);
  const h1s = $("h1")
    .map((_, el) => $(el).text().trim())
    .get()
    .filter(Boolean);
  const bodyText = $("body").text().replace(/\s+/g, " ").trim();
  const wordCount = bodyText ? bodyText.split(" ").length : 0;
  const firstParagraph =
    $("p")
      .map((_, el) => $(el).text().trim())
      .get()
      .find((t) => t.length >= 40) || null;

  const images: { src: string; alt: string | null }[] = [];
  $("img").each((_, el) => {
    const src = resolveUrl($(el).attr("src"), url) || $(el).attr("src") || "";
    if (!src) return;
    const alt = $(el).attr("alt");
    images.push({ src, alt: alt === undefined ? null : alt });
  });

  const origin = new URL(url).origin;
  const internalHrefs: string[] = [];
  $("a[href]").each((_, el) => {
    const raw = $(el).attr("href") || "";
    if (!raw || raw.startsWith("#") || raw.startsWith("mailto:") || raw.startsWith("tel:")) return;
    const abs = resolveUrl(raw, url);
    if (!abs) return;
    try {
      const u = new URL(abs);
      if (u.origin === origin) internalHrefs.push(abs);
    } catch {
      /* ignore */
    }
  });

  let hasSchema = false;
  $('script[type="application/ld+json"]').each((_, el) => {
    const raw = $(el).contents().text();
    if (!raw.trim()) return;
    try {
      const parsed: unknown = JSON.parse(raw);
      const s = JSON.stringify(parsed);
      if (
        /"@type"\s*:\s*"(LocalBusiness|Organization|WebSite|Article|Product|FAQPage|BreadcrumbList|WebPage|BlogPosting|NewsArticle|ItemList)"/.test(s) ||
        /@graph/.test(s)
      ) {
        hasSchema = true;
      }
    } catch {
      /* malformed JSON-LD */
    }
  });

  return {
    url,
    status,
    title,
    description,
    canonical,
    ogTitle: meta("og:title"),
    ogDescription: meta("og:description"),
    h1s,
    firstParagraph,
    wordCount,
    images,
    internalHrefs,
    hasSchema,
    ttfbMs,
  };
}

let issueSeq = 0;
function mkIssue(
  page: string,
  type: string,
  category: IssueCategory,
  severity: Severity,
  detail: string,
  fixType: SeoIssue["fixType"],
  suggestedFix?: string,
  meta?: Record<string, string>,
): SeoIssue {
  issueSeq++;
  return {
    id: `issue-${issueSeq}`,
    page,
    type,
    category,
    severity,
    detail,
    fixType,
    suggestedFix,
    meta,
  };
}

function pageSlug(url: string): string {
  try {
    const u = new URL(url);
    const parts = u.pathname.replace(/\/$/, "").split("/").filter(Boolean);
    return parts[parts.length - 1] || "home";
  } catch {
    return "home";
  }
}

export async function POST(req: NextRequest) {
  const started = Date.now();
  let body: { url?: string; maxPages?: number } = {};
  try {
    body = (await req.json()) as { url?: string; maxPages?: number };
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Send JSON like {"url": "https://example.com", "maxPages": 20}' },
      { status: 400 },
    );
  }
  const startUrl = normalizeInput(body.url || "");
  if (!startUrl) {
    return NextResponse.json(
      { ok: false, error: "Enter a real website link, like https://example.com. Localhost and private addresses are blocked." },
      { status: 400 },
    );
  }
  const maxPages = Math.max(1, Math.min(50, Math.floor(body.maxPages ?? MAX_PAGES_DEFAULT) || MAX_PAGES_DEFAULT));
  const origin = startUrl.origin;

  // --- Crawl: BFS over same-origin internal links, up to maxPages ---
  const queue: string[] = [startUrl.toString()];
  const seen = new Set<string>([startUrl.toString()]);
  const pages: PageData[] = [];
  const allInternalHrefs = new Map<string, string>(); // href -> source page

  while (queue.length > 0 && pages.length < maxPages) {
    const url = queue.shift() as string;
    const fetched = await fetchPage(url);
    if ("error" in fetched) {
      if (pages.length === 0) {
        return NextResponse.json({ ok: false, error: `${fetched.error} Check the link and try again.` }, { status: 502 });
      }
      continue; // a sub-page failed — keep the pages that did load
    }
    const data = parsePage(fetched.finalUrl, fetched.html, fetched.status, fetched.ttfbMs);
    pages.push(data);
    for (const href of data.internalHrefs) {
      if (!allInternalHrefs.has(href)) allInternalHrefs.set(href, data.url);
      if (!seen.has(href) && pages.length + queue.length < maxPages) {
        seen.add(href);
        queue.push(href);
      }
    }
  }

  if (pages.length === 0) {
    return NextResponse.json({ ok: false, error: "No pages could be loaded from this site." }, { status: 502 });
  }

  // --- Live status check for internal links (sample up to MAX_LINK_CHECKS,
  //     in small batches so the target site is not hammered) ---
  const brokenLinks: { href: string; source: string; status: number | null }[] = [];
  const hrefsToCheck = Array.from(allInternalHrefs.keys()).slice(0, MAX_LINK_CHECKS);
  const checkOne = async (href: string): Promise<void> => {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), AUX_TIMEOUT_MS);
    try {
      const res = await fetch(href, {
        method: "HEAD",
        redirect: "follow",
        signal: ctrl.signal,
        headers: { "User-Agent": UA },
      });
      if (res.status >= 400) {
        brokenLinks.push({ href, source: allInternalHrefs.get(href) || pages[0].url, status: res.status });
      }
    } catch {
      // HEAD failed (server may block HEAD) — retry once with GET
      try {
        const c2 = new AbortController();
        const t2 = setTimeout(() => c2.abort(), AUX_TIMEOUT_MS);
        const res2 = await fetch(href, {
          method: "GET",
          redirect: "follow",
          signal: c2.signal,
          headers: { "User-Agent": UA, Range: "bytes=0-0" },
        });
        clearTimeout(t2);
        if (res2.status >= 400) {
          brokenLinks.push({ href, source: allInternalHrefs.get(href) || pages[0].url, status: res2.status });
        }
        try {
          await res2.body?.cancel();
        } catch {
          /* ignore */
        }
      } catch {
        /* unreachable — do not report as broken without evidence */
      }
    } finally {
      clearTimeout(t);
    }
  };
  for (let i = 0; i < hrefsToCheck.length; i += 10) {
    await Promise.all(hrefsToCheck.slice(i, i + 10).map(checkOne));
  }

  // --- Sitemap + robots.txt ---
  const fetchAux = async (path: string): Promise<{ status: number | null; text: string }> => {
    const c = new AbortController();
    const timer = setTimeout(() => c.abort(), AUX_TIMEOUT_MS);
    try {
      const r = await fetch(origin + path, {
        redirect: "follow",
        signal: c.signal,
        headers: { "User-Agent": UA },
      });
      const text = r.status === 200 ? await r.text().catch(() => "") : "";
      return { status: r.status, text: text.slice(0, 20000) };
    } catch {
      return { status: null, text: "" };
    } finally {
      clearTimeout(timer);
    }
  };
  const [sitemap, robotsTxt] = await Promise.all([fetchAux("/sitemap.xml"), fetchAux("/robots.txt")]);

  // --- Detect issues ---
  issueSeq = 0;
  const issues: SeoIssue[] = [];
  const siteName = pages[0].title ? pages[0].title.split(/[|–—-]/)[0].trim() : undefined;

  const titleCounts = new Map<string, number>();
  const descCounts = new Map<string, number>();
  for (const p of pages) {
    if (p.title) titleCounts.set(p.title.toLowerCase(), (titleCounts.get(p.title.toLowerCase()) || 0) + 1);
    if (p.description) descCounts.set(p.description.toLowerCase(), (descCounts.get(p.description.toLowerCase()) || 0) + 1);
  }

  for (const p of pages) {
    const slug = pageSlug(p.url);

    if (!p.title) {
      issues.push(
        mkIssue(p.url, "Missing SEO Title", "Meta Tags", "High",
          "This page has no <title> tag, so search results show the URL instead of a headline.",
          "auto", suggestTitle(p.h1s[0] ?? null, slug, siteName), { slug }),
      );
    } else if (p.title.length > 60) {
      issues.push(
        mkIssue(p.url, "Title Too Long", "Meta Tags", "Medium",
          `Title is ${p.title.length} characters — Google cuts titles off after about 60 characters.`,
          "review", truncateTitle(p.title)),
      );
    } else if (p.title.length < 30) {
      issues.push(
        mkIssue(p.url, "Title Too Short", "Meta Tags", "Low",
          `Title is only ${p.title.length} characters and wastes the headline space.`,
          "review", suggestTitle(p.h1s[0] ?? null, slug, siteName)),
      );
    }

    if (!p.description) {
      issues.push(
        mkIssue(p.url, "Missing Meta Description", "Meta Tags", "High",
          "No meta description, so Google writes its own snippet from the page text.",
          "auto", suggestDescription(p.firstParagraph, p.h1s[0] ?? null) || undefined, { slug }),
      );
    } else if (p.description.length > 160) {
      issues.push(
        mkIssue(p.url, "Meta Description Too Long", "Meta Tags", "Medium",
          `Description is ${p.description.length} characters — Google cuts it off after about 160 characters.`,
          "review", p.description.slice(0, 157) + "..."),
      );
    } else if (p.description.length < 50) {
      issues.push(
        mkIssue(p.url, "Meta Description Too Short", "Meta Tags", "Low",
          `Description is only ${p.description.length} characters and says almost nothing in search results.`,
          "review", suggestDescription(p.firstParagraph, p.h1s[0] ?? null) || undefined),
      );
    }

    if (p.h1s.length === 0) {
      issues.push(
        mkIssue(p.url, "Missing H1", "Content", "High",
          "No H1 heading on this page.",
          "review", undefined, { guidance: REVIEW_GUIDANCE["missing-h1"] }),
      );
    } else if (p.h1s.length > 1) {
      issues.push(
        mkIssue(p.url, "Multiple H1 Headings", "Content", "Medium",
          `${p.h1s.length} H1 headings on one page — first: "${p.h1s[0]}".`,
          "review", undefined, { guidance: REVIEW_GUIDANCE["multiple-h1"] }),
      );
    }

    if (p.wordCount > 0 && p.wordCount < 150) {
      issues.push(
        mkIssue(p.url, "Thin Content", "Content", "Medium",
          `Only about ${p.wordCount} words of text on this page.`,
          "manual", undefined, { guidance: REVIEW_GUIDANCE["thin-content"] }),
      );
    }

    if (!p.canonical) {
      issues.push(
        mkIssue(p.url, "Missing Canonical Tag", "Technical SEO", "Medium",
          "No canonical link, so Google may index a duplicate or wrong URL.",
          "auto", p.url, { slug }),
      );
    }

    if (!p.ogTitle || !p.ogDescription) {
      issues.push(
        mkIssue(p.url, "Open Graph Tags Missing", "Meta Tags", "Low",
          !p.ogTitle && !p.ogDescription
            ? "No og:title or og:description — social shares show a plain link."
            : "Only part of the Open Graph tags is present.",
          "auto", p.title || undefined, { slug, note: "Covered by the title/description fix — Yoast and Rank Math generate OG tags from them." }),
      );
    }

    if (!p.hasSchema) {
      issues.push(
        mkIssue(p.url, "Schema Markup Missing", "Schema", "Medium",
          "No JSON-LD schema found on this page.",
          "review", undefined, { guidance: REVIEW_GUIDANCE["missing-schema"] }),
      );
    }

    const missingAlt = p.images.filter((img) => img.alt === null || img.alt.trim() === "");
    for (const img of missingAlt.slice(0, 10)) {
      issues.push(
        mkIssue(p.url, "Missing Image ALT Text", "Images (Alt)", "Medium",
          `Image ${img.src.split("/").pop() || img.src} has no alt text.`,
          "auto", suggestAlt(img.src, p.title), { imageSrc: img.src, slug }),
      );
    }
    if (missingAlt.length > 10) {
      issues.push(
        mkIssue(p.url, "More Images Missing ALT Text", "Images (Alt)", "Low",
          `${missingAlt.length - 10} more images on this page also have no alt text.`,
          "auto", undefined, { slug }),
      );
    }
  }

  // Cross-page duplicates
  for (const [title, count] of titleCounts) {
    if (count > 1) {
      const dupPages = pages.filter((p) => p.title?.toLowerCase() === title);
      for (const p of dupPages.slice(1)) {
        issues.push(
          mkIssue(p.url, "Duplicate SEO Title", "Meta Tags", "Medium",
            `${count} pages share the title "${p.title}".`,
            "auto", suggestUniqueTitle(p.title as string, pageSlug(p.url)), { slug: pageSlug(p.url) }),
        );
      }
    }
  }
  for (const [desc, count] of descCounts) {
    if (count > 1) {
      const dupPages = pages.filter((p) => p.description?.toLowerCase() === desc);
      for (const p of dupPages.slice(1)) {
        issues.push(
          mkIssue(p.url, "Duplicate Meta Description", "Meta Tags", "Medium",
            `${count} pages share the same meta description.`,
            "auto", suggestUniqueDescription(p.description as string, pageSlug(p.url)), { slug: pageSlug(p.url) }),
        );
      }
    }
  }

  // Broken internal links
  for (const b of brokenLinks.slice(0, 20)) {
    issues.push(
      mkIssue(b.source, "Broken Internal Link", "Links", "High",
        `Link to ${b.href} returns HTTP ${b.status ?? "unknown"}.`,
        "manual", undefined, { href: b.href, guidance: REVIEW_GUIDANCE["broken-link"] }),
    );
  }

  // Site-wide technical checks (reported on the homepage row)
  const home = pages[0];
  if (sitemap.status !== 200 || !(sitemap.text.includes("<urlset") || sitemap.text.includes("<sitemapindex"))) {
    issues.push(
      mkIssue(home.url, "Sitemap Missing or Invalid", "Technical SEO", "Medium",
        sitemap.status === null
          ? "The sitemap request could not be completed."
          : sitemap.status === 200
            ? "sitemap.xml returns 200 but contains no <urlset> or <sitemapindex>."
            : `sitemap.xml returns HTTP ${sitemap.status}.`,
        "manual", undefined, { guidance: "Add a sitemap.xml listing the site's pages and link it in robots.txt.", siteWide: "true" }),
    );
  }
  if (robotsTxt.status !== 200) {
    issues.push(
      mkIssue(home.url, "robots.txt Missing", "Technical SEO", "Low",
        robotsTxt.status === null
          ? "The robots.txt request could not be completed."
          : `robots.txt returns HTTP ${robotsTxt.status}.`,
        "manual", undefined, { guidance: "Add a robots.txt — even a simple one that allows crawling and points to the sitemap.", siteWide: "true" }),
    );
  }
  const slowPages = pages.filter((p) => p.ttfbMs >= 1500);
  if (slowPages.length > 0) {
    issues.push(
      mkIssue(home.url, "Slow Server Response", "Technical SEO", "Medium",
        `${slowPages.length} of ${pages.length} pages took over 1.5s to first byte (slowest ${Math.max(...pages.map((p) => p.ttfbMs))} ms).`,
        "manual", undefined, { guidance: "Speed up hosting, caching or the server — slow pages lose visitors before they load.", siteWide: "true" }),
    );
  }

  // --- AI fix suggestions (only when the signed-in user saved a key) ---
  // Tries real AI for the first few auto-fixable issues, in parallel. On
  // any AI failure the rule-based fix stands and stays labelled
  // "Suggested fix"; only a successful AI result is labelled "AI suggested fix".
  try {
    const ai = await loadUserAiKey(req);
    const aiCandidates = issues.filter((i) => i.fixType === "auto" && i.suggestedFix).slice(0, 5);
    if (ai && aiCandidates.length > 0) {
      await Promise.all(
        aiCandidates.map(async (issue) => {
          const page = pages.find((p) => p.url === issue.page);
          if (!page) return;
          const { fix, source } = await generateSuggestedFix(
            issue,
            { title: page.title, h1: page.h1s[0] ?? null, firstParagraph: page.firstParagraph },
            ai,
          );
          if (fix) {
            issue.suggestedFix = fix;
            issue.suggestedFixSource = source;
          }
        }),
      );
    }
    for (const i of issues) {
      if (i.fixType === "auto" && i.suggestedFix && !i.suggestedFixSource) i.suggestedFixSource = "rule";
    }
  } catch {
    /* AI is best-effort — rule-based fixes stand */
  }

  // --- Score: average per-page score, minus site-wide deductions once.
  //     (A single image-heavy page must not drag the whole site to 0.)
  const deduct = (i: SeoIssue): number => (i.severity === "High" ? 6 : i.severity === "Medium" ? 3 : 1);
  const siteWideIssues = issues.filter((i) => i.meta?.siteWide === "true");
  const pageScores = pages.map((p) => {
    const pageIssues = issues.filter((i) => i.page === p.url && i.meta?.siteWide !== "true");
    return Math.max(0, 100 - pageIssues.reduce((sum, i) => sum + deduct(i), 0));
  });
  const avgPageScore = pageScores.reduce((a, b) => a + b, 0) / pageScores.length;
  const siteWideDeductions = siteWideIssues.reduce((sum, i) => sum + deduct(i), 0);
  const score = Math.max(0, Math.round(avgPageScore) - siteWideDeductions);
  const { grade, label } = gradeFor(score);
  const summary = summarize(issues, pages.length);

  const auditedPages: AuditedPage[] = pages.map((p) => ({
    url: p.url,
    status: p.status,
    title: p.title,
    description: p.description,
    h1Count: p.h1s.length,
    h1Text: p.h1s[0] ?? null,
    wordCount: p.wordCount,
    images: p.images.length,
    imagesMissingAlt: p.images.filter((img) => img.alt === null || img.alt.trim() === "").length,
    internalLinks: p.internalHrefs.length,
    externalLinks: 0,
    ttfbMs: p.ttfbMs,
  }));

  const result: AuditResult = {
    ok: true,
    url: startUrl.toString(),
    finalUrl: pages[0].url,
    score,
    grade,
    gradeLabel: label,
    pagesCrawled: pages.length,
    pages: auditedPages,
    issues,
    summary,
    fetchedAt: new Date().toISOString(),
    durationMs: Date.now() - started,
  };

  // Best-effort save to Supabase when the user is signed in and the site is connected.
  try {
    const user = await getUserFromRequest(req);
    if (user) {
      const sites = await listWebsitesServer(user.id);
      const match = sites.find((s) => {
        try {
          return new URL(s.url).origin === origin;
        } catch {
          return false;
        }
      });
      const saved = await saveAuditRecord(user.id, match?.id ?? null, result);
      if (saved.status === "saved" && saved.id) {
        await saveIssues(user.id, saved.id, issues);
      }
    }
  } catch {
    /* saving is best-effort — the audit itself already succeeded */
  }

  return NextResponse.json(result);
}

function truncateTitle(title: string): string {
  if (title.length <= 60) return title;
  const cut = title.slice(0, 57);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > 30 ? cut.slice(0, lastSpace) : cut) + "...";
}
