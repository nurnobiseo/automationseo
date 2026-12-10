/**
 * Rule-based fix suggestions. These are deterministic suggestions built from
 * the page's own content (H1, first paragraph, slug, filename) — they are
 * NOT AI output. The UI must label them "Suggested fix", never "AI fix".
 */

export function slugToWords(slug: string): string {
  return slug
    .replace(/[-_]+/g, " ")
    .replace(/\.html?$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

function titleCase(s: string): string {
  return s.replace(/\b\w/g, (c) => c.toUpperCase());
}

function truncate(s: string, max: number): string {
  const t = s.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 3);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > max * 0.5 ? cut.slice(0, lastSpace) : cut) + "...";
}

/** Missing title → from H1, else from slug words, capped at 60 chars. */
export function suggestTitle(h1: string | null, slug: string, siteName?: string): string {
  const base = h1?.trim() || titleCase(slugToWords(slug)) || "Home";
  const withSite = siteName ? `${base} | ${siteName}` : base;
  return truncate(withSite, 60);
}

/** Missing meta description → from first paragraph, capped at 160 chars. */
export function suggestDescription(firstParagraph: string | null, h1: string | null): string {
  const base = firstParagraph?.trim() || (h1 ? `Learn more about ${h1.trim()}.` : "");
  if (!base) return "";
  return truncate(base, 160);
}

/** Missing image alt → from filename words + page title. */
export function suggestAlt(imageSrc: string, pageTitle: string | null): string {
  const file = (imageSrc.split("/").pop() || "").split("?")[0];
  const name = file.replace(/\.[a-z0-9]+$/i, "");
  const words = slugToWords(name);
  const base = words || pageTitle || "Image";
  return truncate(titleCase(base), 125);
}

/** Duplicate title/description → append the page slug to make it unique. */
export function suggestUniqueTitle(title: string, slug: string): string {
  const suffix = titleCase(slugToWords(slug));
  if (!suffix) return title;
  return truncate(`${title} — ${suffix}`, 60);
}

export function suggestUniqueDescription(description: string, slug: string): string {
  const suffix = titleCase(slugToWords(slug));
  if (!suffix) return description;
  return truncate(`${description} ${suffix}.`, 160);
}

import type { SeoIssue } from "./audit";
import { generateFixWithAI, type AiModel } from "./ai";

export interface PageFixContext {
  title: string | null;
  h1: string | null;
  firstParagraph: string | null;
}

export interface AiFixConfig {
  apiKey: string;
  model: AiModel;
}

/**
 * Issue types where the rule-based fix is already exact — AI adds nothing.
 * Canonical is the page URL; Open Graph is covered by the title/description fix.
 */
const AI_SKIPPED_TYPES = new Set(["Missing Canonical Tag", "Open Graph Tags Missing"]);

/**
 * Produce the suggested fix for one auto-fixable issue. When an AI config is
 * provided, try real AI first; on ANY AI failure (bad key, timeout, empty
 * result) fall back to the rule-based fix already on the issue. The returned
 * source says which one produced the text — rule-based output is never
 * labelled as AI. Returns the rule fix unchanged when ai is null.
 */
export async function generateSuggestedFix(
  issue: SeoIssue,
  page: PageFixContext,
  ai: AiFixConfig | null,
): Promise<{ fix: string | undefined; source: "rule" | "ai" }> {
  const ruleFix = issue.suggestedFix;
  if (!ai || issue.fixType !== "auto" || AI_SKIPPED_TYPES.has(issue.type)) {
    return { fix: ruleFix, source: "rule" };
  }
  try {
    const text = await generateFixWithAI({
      issueType: issue.type,
      pageTitle: page.title,
      h1: page.h1,
      firstParagraph: page.firstParagraph,
      imageSrc: issue.meta?.imageSrc,
      slug: issue.meta?.slug,
      apiKey: ai.apiKey,
      model: ai.model,
    });
    return { fix: text, source: "ai" };
  } catch {
    return { fix: ruleFix, source: "rule" };
  }
}

export const REVIEW_GUIDANCE: Record<string, string> = {
  "missing-h1":
    "Add one H1 that names the page topic. This needs a human decision about the page's main heading — it is not auto-fixed.",
  "multiple-h1":
    "Keep a single H1 per page and turn the extra headings into H2s. Review the heading outline first, then edit the page.",
  "thin-content":
    "This page has very little text. Add useful, on-topic content before it can rank — content cannot be auto-written.",
  "broken-link":
    "Replace the broken link with a working page, or remove it. Check where the link should point before editing.",
  "missing-schema":
    "Add the right JSON-LD for this page type (Article, Product, LocalBusiness, FAQ). Schema depends on the page type, so it is a review fix.",
  "duplicate-title":
    "Two or more pages share this title. Make each title unique — a suggested unique title is shown.",
  "duplicate-description":
    "Two or more pages share this description. Make each description unique — a suggested unique description is shown.",
};
