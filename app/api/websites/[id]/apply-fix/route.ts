import { NextRequest, NextResponse } from "next/server";
import { decryptSecret, isEncryptionConfigured } from "../../../../../lib/crypto";
import { getUserFromRequest, getWebsiteServer, recordFix } from "../../../../../lib/supabase-server";
import {
  findMediaId,
  metaKeys,
  patchMediaAlt,
  patchPostMeta,
  readPostMeta,
  resolvePostRef,
  verifyOnLivePage,
  type SeoPlugin,
} from "../../../../../lib/wordpress";
import type { SeoIssue } from "../../../../../lib/audit";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface ApplyBody {
  issueId?: string;
  issue?: SeoIssue;
}

/** Fix types the apply route can write, and which meta key each one uses. */
type WritableKind = "title" | "description" | "canonical" | "alt";

function kindForIssue(issue: SeoIssue): WritableKind | "og-covered" | null {
  switch (issue.type) {
    case "Missing SEO Title":
    case "Duplicate SEO Title":
    case "Title Too Long":
    case "Title Too Short":
      return "title";
    case "Missing Meta Description":
    case "Duplicate Meta Description":
    case "Meta Description Too Long":
    case "Meta Description Too Short":
      return "description";
    case "Missing Canonical Tag":
      return "canonical";
    case "Missing Image ALT Text":
      return "alt";
    case "Open Graph Tags Missing":
      return "og-covered";
    default:
      return null;
  }
}

/**
 * POST /api/websites/[id]/apply-fix { issueId, issue }
 * Applies one auto-fixable issue to the connected WordPress site:
 * reads the current value first (beforeValue, for rollback), writes the
 * suggested fix via WP REST, then re-fetches the live page to verify.
 * Returns an honest error when nothing is connected or the issue cannot
 * be auto-applied — never a fake success.
 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const websiteId = params.id;
  let body: ApplyBody = {};
  try {
    body = (await req.json()) as ApplyBody;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Send JSON with the issue to fix, e.g. {\"issue\": {...}}." },
      { status: 400 },
    );
  }
  const issue = body.issue;
  if (!issue || !issue.type || !issue.page) {
    return NextResponse.json({ ok: false, error: "No issue was given to fix." }, { status: 400 });
  }

  const user = await getUserFromRequest(req);
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Sign in to apply fixes. Fixes are only applied to websites you connected." },
      { status: 401 },
    );
  }

  const site = await getWebsiteServer(user.id, websiteId);
  if (!site) {
    return NextResponse.json(
      { ok: false, error: "No website is connected with this ID. Connect a WordPress site first — nothing was changed." },
      { status: 404 },
    );
  }
  if (!site.encrypted_app_password || !site.username) {
    return NextResponse.json(
      { ok: false, error: "This website has no stored WordPress credentials. Reconnect the site with an Application Password." },
      { status: 400 },
    );
  }
  if (!isEncryptionConfigured()) {
    return NextResponse.json(
      { ok: false, error: "ENCRYPTION_KEY is not set on this site, so stored credentials cannot be read. Set ENCRYPTION_KEY to enable fixes." },
      { status: 503 },
    );
  }

  const kind = kindForIssue(issue);
  if (kind === null) {
    return NextResponse.json(
      {
        ok: false,
        error: `"${issue.type}" needs review and cannot be auto-applied. Fix it on the site itself, then re-run the audit to confirm it is gone.`,
      },
      { status: 400 },
    );
  }
  if (kind === "og-covered") {
    return NextResponse.json({
      ok: true,
      applied: false,
      verified: false,
      message:
        "Nothing was written for Open Graph. Yoast and Rank Math generate OG tags from the title and description, so apply the title/description fix instead — OG will follow.",
    });
  }
  if (!issue.suggestedFix && kind !== "alt") {
    return NextResponse.json(
      { ok: false, error: "This issue has no suggested fix to apply." },
      { status: 400 },
    );
  }

  let appPassword: string;
  try {
    appPassword = decryptSecret(site.encrypted_app_password);
  } catch {
    return NextResponse.json(
      { ok: false, error: "The stored WordPress credential could not be read. Reconnect the site." },
      { status: 400 },
    );
  }

  const siteUrl = site.url;
  const plugin = (site.seo_plugin || "none") as SeoPlugin;
  const keys = metaKeys(plugin);
  const suggested = issue.suggestedFix || "";

  // --- ALT fix: resolve the media item first ---
  if (kind === "alt") {
    const imageSrc = issue.meta?.imageSrc;
    if (!imageSrc) {
      return NextResponse.json({ ok: false, error: "This alt-text issue has no image to fix." }, { status: 400 });
    }
    const mediaId = await findMediaId(siteUrl, site.username, appPassword, imageSrc);
    if (mediaId === null) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "This image could not be found in the WordPress media library, so its alt text could not be updated. It may be hosted elsewhere — check the image URL.",
        },
        { status: 404 },
      );
    }
    // Current alt text = beforeValue (read via media endpoint)
    let beforeAlt = "";
    try {
      const res = await fetch(`${siteUrl.replace(/\/$/, "")}/wp-json/wp/v2/media/${mediaId}?_fields=alt_text`, {
        headers: { Authorization: "Basic " + Buffer.from(`${site.username}:${appPassword.replace(/\s+/g, "")}`).toString("base64") },
      });
      if (res.ok) {
        const j = (await res.json()) as { alt_text?: string };
        beforeAlt = j.alt_text || "";
      }
    } catch {
      /* beforeValue stays "" */
    }
    const patched = await patchMediaAlt(siteUrl, site.username, appPassword, mediaId, suggested);
    if (!patched.ok) {
      return NextResponse.json(
        { ok: false, error: `WordPress refused the alt-text update: ${patched.error || `HTTP ${patched.status}`}. Nothing was changed.` },
        { status: 502 },
      );
    }
    const verified = await verifyOnLivePage(issue.page, `alt="${suggested.replace(/"/g, "&quot;")}"`);
    // Store beforeValue as a JSON envelope so rollback can find the media item again.
    const beforeEnvelope = JSON.stringify({ alt: beforeAlt, imageSrc, mediaId });
    const recorded = await recordFix({
      userId: user.id,
      websiteId: site.id,
      issueId: body.issueId ?? null,
      page: issue.page,
      fixType: "alt",
      beforeValue: beforeEnvelope,
      afterValue: suggested,
      status: verified ? "applied_verified" : "applied_unverified",
      verifiedAt: verified ? new Date().toISOString() : null,
    });
    return NextResponse.json({
      ok: true,
      applied: true,
      verified,
      fixId: recorded.id ?? null,
      beforeValue: beforeAlt,
      afterValue: suggested,
      message: verified
        ? "Alt text updated and confirmed on the live page."
        : "Alt text updated in WordPress, but the live page could not confirm it yet (the page may be cached). Re-run the audit to confirm.",
    });
  }

  // --- Title / description / canonical: resolve the post or page ---
  const ref = await resolvePostRef(siteUrl, site.username, appPassword, issue.page);
  if (!ref) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "This page could not be matched to a WordPress post or page (its slug was not found via the REST API), so nothing was changed. The homepage and custom templates cannot be fixed this way yet.",
      },
      { status: 404 },
    );
  }

  const metaKey = kind === "title" ? keys.title : kind === "description" ? keys.description : keys.canonical;
  const current = await readPostMeta(siteUrl, site.username, appPassword, ref);
  const beforeValue = current[metaKey] ?? "";

  if (plugin === "none") {
    return NextResponse.json(
      {
        ok: false,
        error:
          "No SEO plugin (Yoast or Rank Math) was detected on this site, so there is no meta field to write the fix to. Install Yoast SEO or Rank Math, then reconnect the site.",
      },
      { status: 400 },
    );
  }

  const patched = await patchPostMeta(siteUrl, site.username, appPassword, ref, { [metaKey]: suggested });
  if (!patched.ok) {
    return NextResponse.json(
      { ok: false, error: `WordPress refused the update: ${patched.error || `HTTP ${patched.status}`}. Nothing was changed.` },
      { status: 502 },
    );
  }

  // Verify on the live page: the new value should appear in the HTML.
  const needle =
    kind === "title"
      ? suggested.replace(/\s*\|.*$/, "").trim()
      : kind === "description"
        ? suggested.slice(0, 60)
        : suggested;
  const verified = needle ? await verifyOnLivePage(issue.page, needle) : false;

  const recorded = await recordFix({
    userId: user.id,
    websiteId: site.id,
    issueId: body.issueId ?? null,
    page: issue.page,
    fixType: kind,
    beforeValue,
    afterValue: suggested,
    status: verified ? "applied_verified" : "applied_unverified",
    verifiedAt: verified ? new Date().toISOString() : null,
  });

  return NextResponse.json({
    ok: true,
    applied: true,
    verified,
    fixId: recorded.id ?? null,
    beforeValue,
    afterValue: suggested,
    message: verified
      ? "Fix applied and confirmed on the live page."
      : "Fix applied in WordPress, but the live page could not confirm it yet (the page may be cached). Re-run the audit to confirm.",
  });
}
