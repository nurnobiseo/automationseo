/**
 * WordPress connector (v1). Talks to a site's WP REST API with an
 * Application Password (Basic auth). Every write is verified afterwards by
 * re-fetching the live page HTML.
 */

export type SeoPlugin = "yoast" | "rankmath" | "none";

export interface WpTestResult {
  ok: boolean;
  username?: string;
  displayName?: string;
  siteName?: string;
  seoPlugin?: SeoPlugin;
  error?: string;
  status?: number;
}

const UA = "Mozilla/5.0 (compatible; AutomationSEOBot/1.0; +https://automationseo.app)";
const WP_TIMEOUT_MS = 30000;

function basicAuth(username: string, appPassword: string): string {
  return "Basic " + Buffer.from(`${username}:${appPassword.replace(/\s+/g, "")}`).toString("base64");
}

async function wpFetch(
  base: string,
  path: string,
  username: string,
  appPassword: string,
  init: RequestInit = {},
): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), WP_TIMEOUT_MS);
  try {
    return await fetch(`${base.replace(/\/$/, "")}${path}`, {
      ...init,
      signal: ctrl.signal,
      headers: {
        "User-Agent": UA,
        Accept: "application/json",
        Authorization: basicAuth(username, appPassword),
        ...(init.headers || {}),
      },
    });
  } finally {
    clearTimeout(t);
  }
}

export function normalizeSiteUrl(raw: string): string | null {
  let s = (raw || "").trim();
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = "https://" + s;
  try {
    const u = new URL(s);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    // A public website hostname has a dot (a TLD). "not-a-site" is not a site.
    if (!u.hostname.includes(".")) return null;
    return u.origin;
  } catch {
    return null;
  }
}

/** Test the connection: GET /wp-json/wp/v2/users/me with Basic auth. */
export async function testConnection(
  siteUrl: string,
  username: string,
  appPassword: string,
): Promise<WpTestResult> {
  let res: Response;
  try {
    res = await wpFetch(siteUrl, "/wp-json/wp/v2/users/me", username, appPassword);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "request failed";
    return {
      ok: false,
      error: /abort/i.test(msg)
        ? "The site did not answer within 30 seconds."
        : "The site could not be reached. Check the URL and try again.",
    };
  }
  if (res.status === 401 || res.status === 403) {
    return {
      ok: false,
      status: res.status,
      error:
        "WordPress rejected the username / Application Password. In WordPress go to Users → Profile → Application Passwords, create a new one, and paste it exactly (spaces are ignored).",
    };
  }
  if (res.status === 404) {
    return {
      ok: false,
      status: 404,
      error:
        "This does not look like a WordPress site — /wp-json/ returned 404. Only WordPress sites can be connected in v1.",
    };
  }
  if (!res.ok) {
    return { ok: false, status: res.status, error: `WordPress returned HTTP ${res.status}.` };
  }
  let me: { name?: string; slug?: string } = {};
  try {
    me = (await res.json()) as { name?: string; slug?: string };
  } catch {
    return { ok: false, error: "WordPress answered, but not with JSON. The REST API may be blocked by a security plugin." };
  }
  const seoPlugin = await detectSeoPlugin(siteUrl, username, appPassword);
  return {
    ok: true,
    username: me.slug,
    displayName: me.name,
    seoPlugin,
  };
}

/** Detect Yoast / Rank Math: try the plugins endpoint (admin) and homepage
 *  markers in parallel, each capped at 10s. */
export async function detectSeoPlugin(
  siteUrl: string,
  username: string,
  appPassword: string,
): Promise<SeoPlugin> {
  const DETECT_TIMEOUT_MS = 10000;
  const pluginsProbe = (async (): Promise<SeoPlugin | null> => {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), DETECT_TIMEOUT_MS);
      const res = await fetch(`${siteUrl.replace(/\/$/, "")}/wp-json/wp/v2/plugins?search=seo`, {
        signal: ctrl.signal,
        headers: {
          "User-Agent": UA,
          Accept: "application/json",
          Authorization: basicAuth(username, appPassword),
        },
      });
      clearTimeout(t);
      if (!res.ok) return null;
      const list = (await res.json()) as { plugin?: string; status?: string }[];
      const names = list.map((p) => (p.plugin || "").toLowerCase());
      if (names.some((n) => n.includes("wordpress-seo"))) return "yoast";
      if (names.some((n) => n.includes("seo-by-rank-math"))) return "rankmath";
      return null;
    } catch {
      return null;
    }
  })();
  const htmlProbe = (async (): Promise<SeoPlugin | null> => {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), DETECT_TIMEOUT_MS);
      const res = await fetch(siteUrl, {
        signal: ctrl.signal,
        headers: { "User-Agent": UA, Accept: "text/html" },
      });
      clearTimeout(t);
      if (!res.ok) return null;
      const html = (await res.text()).slice(0, 500_000);
      if (/yoast|wordpress-seo/i.test(html)) return "yoast";
      if (/rank-math|rankmath/i.test(html)) return "rankmath";
      return null;
    } catch {
      return null;
    }
  })();
  const [fromPlugins, fromHtml] = await Promise.all([pluginsProbe, htmlProbe]);
  return fromPlugins || fromHtml || "none";
}

export interface WpPostRef {
  id: number;
  type: "post" | "page";
  slug: string;
}

/** Map a page URL to a WordPress post/page by its slug. Returns null if not found. */
export async function resolvePostRef(
  siteUrl: string,
  username: string,
  appPassword: string,
  pageUrl: string,
): Promise<WpPostRef | null> {
  let slug = "";
  try {
    const u = new URL(pageUrl);
    const parts = u.pathname.replace(/\/$/, "").split("/").filter(Boolean);
    slug = decodeURIComponent(parts[parts.length - 1] || "");
  } catch {
    return null;
  }
  if (!slug) return null; // homepage — not a single post/page
  for (const type of ["posts", "pages"] as const) {
    try {
      const res = await wpFetch(
        siteUrl,
        `/wp-json/wp/v2/${type}?slug=${encodeURIComponent(slug)}&per_page=1`,
        username,
        appPassword,
      );
      if (!res.ok) continue;
      const list = (await res.json()) as { id?: number; slug?: string }[];
      if (list.length > 0 && typeof list[0].id === "number") {
        return { id: list[0].id, type: type === "posts" ? "post" : "page", slug: list[0].slug || slug };
      }
    } catch {
      /* try the next type */
    }
  }
  return null;
}

/** Meta key names per SEO plugin. */
export function metaKeys(plugin: SeoPlugin): { title: string; description: string; canonical: string } {
  if (plugin === "rankmath") {
    return {
      title: "rank_math_title",
      description: "rank_math_description",
      canonical: "rank_math_canonical_url",
    };
  }
  return {
    title: "_yoast_wpseo_title",
    description: "_yoast_wpseo_metadesc",
    canonical: "_yoast_wpseo_canonical",
  };
}

/** PATCH a post/page's SEO meta. Returns the REST status. */
export async function patchPostMeta(
  siteUrl: string,
  username: string,
  appPassword: string,
  ref: WpPostRef,
  meta: Record<string, string>,
): Promise<{ ok: boolean; status: number; error?: string }> {
  const endpoint = ref.type === "post" ? "posts" : "pages";
  let res: Response;
  try {
    res = await wpFetch(siteUrl, `/wp-json/wp/v2/${endpoint}/${ref.id}`, username, appPassword, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ meta }),
    });
  } catch (e: unknown) {
    return { ok: false, status: 0, error: e instanceof Error ? e.message : "request failed" };
  }
  if (!res.ok) {
    let detail = "";
    try {
      const body = (await res.json()) as { message?: string };
      detail = body.message ? ` — ${body.message}` : "";
    } catch {
      /* no JSON body */
    }
    return { ok: false, status: res.status, error: `WordPress returned HTTP ${res.status}${detail}` };
  }
  return { ok: true, status: res.status };
}

/** Read the current SEO meta values for a post/page (for beforeValue / rollback). */
export async function readPostMeta(
  siteUrl: string,
  username: string,
  appPassword: string,
  ref: WpPostRef,
): Promise<Record<string, string>> {
  const endpoint = ref.type === "post" ? "posts" : "pages";
  try {
    const res = await wpFetch(siteUrl, `/wp-json/wp/v2/${endpoint}/${ref.id}?_fields=meta`, username, appPassword);
    if (!res.ok) return {};
    const body = (await res.json()) as { meta?: Record<string, unknown> };
    const out: Record<string, string> = {};
    const meta = body.meta || {};
    for (const [k, v] of Object.entries(meta)) {
      if (typeof v === "string") out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

/** Find a media item by filename, for alt-text fixes. */
export async function findMediaId(
  siteUrl: string,
  username: string,
  appPassword: string,
  imageSrc: string,
): Promise<number | null> {
  const file = (imageSrc.split("/").pop() || "").split("?")[0];
  const base = file.replace(/\.[a-z0-9]+$/i, "").replace(/-\d+x\d+$/i, "");
  if (!base) return null;
  try {
    const res = await wpFetch(
      siteUrl,
      `/wp-json/wp/v2/media?search=${encodeURIComponent(base)}&per_page=5`,
      username,
      appPassword,
    );
    if (!res.ok) return null;
    const list = (await res.json()) as { id?: number; source_url?: string }[];
    const hit = list.find((m) => typeof m.id === "number" && (m.source_url || "").includes(file.replace(/-\d+x\d+(\.[a-z0-9]+)$/i, "$1")));
    if (hit) return hit.id as number;
    if (list.length > 0 && typeof list[0].id === "number") return list[0].id;
    return null;
  } catch {
    return null;
  }
}

/** PATCH a media item's alt text. */
export async function patchMediaAlt(
  siteUrl: string,
  username: string,
  appPassword: string,
  mediaId: number,
  altText: string,
): Promise<{ ok: boolean; status: number; error?: string }> {
  let res: Response;
  try {
    res = await wpFetch(siteUrl, `/wp-json/wp/v2/media/${mediaId}`, username, appPassword, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ alt_text: altText }),
    });
  } catch (e: unknown) {
    return { ok: false, status: 0, error: e instanceof Error ? e.message : "request failed" };
  }
  if (!res.ok) return { ok: false, status: res.status, error: `WordPress returned HTTP ${res.status}` };
  return { ok: true, status: res.status };
}

/** Re-fetch a live page and check the new value appears in its HTML. */
export async function verifyOnLivePage(pageUrl: string, needle: string): Promise<boolean> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), WP_TIMEOUT_MS);
    const res = await fetch(pageUrl, {
      signal: ctrl.signal,
      headers: { "User-Agent": UA, Accept: "text/html" },
    });
    clearTimeout(t);
    if (!res.ok) return false;
    const html = await res.text();
    return html.includes(needle);
  } catch {
    return false;
  }
}
