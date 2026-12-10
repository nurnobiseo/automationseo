import { NextRequest, NextResponse } from "next/server";
import { decryptSecret, isEncryptionConfigured } from "../../../../../lib/crypto";
import {
  getFixServer,
  getUserFromRequest,
  getWebsiteServer,
  markFixRolledBack,
} from "../../../../../lib/supabase-server";
import {
  metaKeys,
  patchMediaAlt,
  patchPostMeta,
  readPostMeta,
  resolvePostRef,
  type SeoPlugin,
} from "../../../../../lib/wordpress";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * POST /api/websites/[id]/rollback { fixId }
 * Restores the beforeValue saved when the fix was applied, using the same
 * WordPress REST call, then verifies by reading the value back.
 * Returns an honest error when nothing is connected or the fix cannot be found.
 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const websiteId = params.id;
  let body: { fixId?: string } = {};
  try {
    body = (await req.json()) as { fixId?: string };
  } catch {
    return NextResponse.json({ ok: false, error: 'Send JSON like {"fixId": "..."}' }, { status: 400 });
  }
  if (!body.fixId) {
    return NextResponse.json({ ok: false, error: "No fixId was given to roll back." }, { status: 400 });
  }

  const user = await getUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ ok: false, error: "Sign in to roll back a fix." }, { status: 401 });
  }

  const fix = await getFixServer(user.id, body.fixId);
  if (!fix || fix.website_id !== websiteId) {
    return NextResponse.json(
      { ok: false, error: "That fix was not found for this website. Nothing was changed." },
      { status: 404 },
    );
  }
  if (fix.status === "rolled_back") {
    return NextResponse.json({ ok: true, rolledBack: true, message: "This fix was already rolled back." });
  }

  const site = await getWebsiteServer(user.id, websiteId);
  if (!site || !site.encrypted_app_password || !site.username) {
    return NextResponse.json(
      { ok: false, error: "No website is connected with this ID, or its credentials are missing. Nothing was changed." },
      { status: 404 },
    );
  }
  if (!isEncryptionConfigured()) {
    return NextResponse.json(
      { ok: false, error: "ENCRYPTION_KEY is not set on this site, so stored credentials cannot be read." },
      { status: 503 },
    );
  }

  let appPassword: string;
  try {
    appPassword = decryptSecret(site.encrypted_app_password);
  } catch {
    return NextResponse.json({ ok: false, error: "The stored WordPress credential could not be read. Reconnect the site." }, { status: 400 });
  }

  const siteUrl = site.url;
  const plugin = (site.seo_plugin || "none") as SeoPlugin;
  const keys = metaKeys(plugin);

  // --- Alt rollback: beforeValue is a JSON envelope { alt, imageSrc, mediaId } ---
  if (fix.fix_type === "alt") {
    let envelope: { alt?: string; mediaId?: number } = {};
    try {
      envelope = JSON.parse(fix.before_value || "{}") as { alt?: string; mediaId?: number };
    } catch {
      envelope = { alt: fix.before_value || "" };
    }
    if (typeof envelope.mediaId !== "number") {
      return NextResponse.json(
        { ok: false, error: "This alt-text fix has no media ID saved, so it cannot be rolled back automatically. Edit the image alt text in WordPress Media directly." },
        { status: 400 },
      );
    }
    const patched = await patchMediaAlt(siteUrl, site.username, appPassword, envelope.mediaId, envelope.alt || "");
    if (!patched.ok) {
      return NextResponse.json(
        { ok: false, error: `WordPress refused the rollback: ${patched.error || `HTTP ${patched.status}`}.` },
        { status: 502 },
      );
    }
    await markFixRolledBack(user.id, fix.id);
    return NextResponse.json({
      ok: true,
      rolledBack: true,
      message: "Alt text restored to its previous value.",
    });
  }

  // --- Title / description / canonical rollback ---
  const metaKey =
    fix.fix_type === "title" ? keys.title : fix.fix_type === "description" ? keys.description : keys.canonical;
  const ref = await resolvePostRef(siteUrl, site.username, appPassword, fix.page);
  if (!ref) {
    return NextResponse.json(
      { ok: false, error: "This page could not be matched to a WordPress post or page anymore, so the rollback could not be applied." },
      { status: 404 },
    );
  }
  const beforeValue = fix.before_value ?? "";
  const patched = await patchPostMeta(siteUrl, site.username, appPassword, ref, { [metaKey]: beforeValue });
  if (!patched.ok) {
    return NextResponse.json(
      { ok: false, error: `WordPress refused the rollback: ${patched.error || `HTTP ${patched.status}`}.` },
      { status: 502 },
    );
  }
  // Verify by reading the value back from WordPress.
  const current = await readPostMeta(siteUrl, site.username, appPassword, ref);
  const verified = (current[metaKey] ?? "") === beforeValue;
  await markFixRolledBack(user.id, fix.id);
  return NextResponse.json({
    ok: true,
    rolledBack: true,
    verified,
    message: verified
      ? "Previous value restored and confirmed in WordPress."
      : "Previous value was written back, but the read-back did not match yet (the site may be cached). Check the page in WordPress.",
  });
}
