import { NextRequest, NextResponse } from "next/server";
import { encryptSecret, isEncryptionConfigured } from "../../../../lib/crypto";
import { getUserFromRequest, saveWebsite } from "../../../../lib/supabase-server";
import { normalizeSiteUrl, testConnection } from "../../../../lib/wordpress";
import { isSupabaseConfigured } from "../../../../lib/supabase";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * POST /api/websites/connect { url, username, appPassword }
 * Tests the WordPress REST connection with an Application Password.
 * On success, saves the site (Supabase websites table) when the user is
 * signed in and Supabase is configured; otherwise returns the live test
 * result honestly and says saving needs Supabase + sign-in.
 */
export async function POST(req: NextRequest) {
  let body: { url?: string; username?: string; appPassword?: string } = {};
  try {
    body = (await req.json()) as { url?: string; username?: string; appPassword?: string };
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Send JSON like {"url": "https://example.com", "username": "admin", "appPassword": "xxxx xxxx xxxx xxxx"}' },
      { status: 400 },
    );
  }

  const siteUrl = normalizeSiteUrl(body.url || "");
  if (!siteUrl) {
    return NextResponse.json(
      { ok: false, error: "Enter a real website link, like https://example.com." },
      { status: 400 },
    );
  }
  const username = (body.username || "").trim();
  const appPassword = (body.appPassword || "").trim();
  if (!username || !appPassword) {
    return NextResponse.json(
      { ok: false, error: "A WordPress username and Application Password are both required." },
      { status: 400 },
    );
  }

  if (!isEncryptionConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "ENCRYPTION_KEY is not set on this site, so Application Passwords cannot be stored safely. Generate one with `openssl rand -hex 32` and set ENCRYPTION_KEY — connecting is refused until then.",
      },
      { status: 503 },
    );
  }

  const tested = await testConnection(siteUrl, username, appPassword);
  if (!tested.ok) {
    return NextResponse.json(
      { ok: false, error: tested.error || "The WordPress connection test failed.", status: tested.status ?? null },
      { status: 502 },
    );
  }

  const user = await getUserFromRequest(req);
  if (!user || !isSupabaseConfigured) {
    return NextResponse.json({
      ok: true,
      tested: true,
      saved: false,
      site: {
        url: siteUrl,
        cms: "WordPress",
        seoPlugin: tested.seoPlugin || "none",
        username: tested.username || username,
        displayName: tested.displayName || null,
      },
      message: !user
        ? "Connection test passed — WordPress answered and the credentials work. Sign in to save this website, so fixes can be applied later."
        : "Connection test passed, but Supabase is not set up on this site, so the website could not be saved. Connect Supabase (see supabase/schema.sql) to save websites.",
    });
  }

  let encrypted: string;
  try {
    encrypted = encryptSecret(appPassword);
  } catch (e: unknown) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "Could not encrypt the Application Password." },
      { status: 503 },
    );
  }

  const saved = await saveWebsite(user.id, {
    url: siteUrl,
    cms: "WordPress",
    username,
    encryptedAppPassword: encrypted,
    seoPlugin: tested.seoPlugin || "none",
  });

  if (saved.status === "table-missing") {
    return NextResponse.json({
      ok: true,
      tested: true,
      saved: false,
      site: { url: siteUrl, cms: "WordPress", seoPlugin: tested.seoPlugin || "none", username },
      message:
        "Connection test passed, but the websites table does not exist in Supabase yet. Run supabase/schema.sql in the Supabase SQL editor, then connect again to save the website.",
    });
  }
  if (saved.status !== "saved") {
    return NextResponse.json({
      ok: true,
      tested: true,
      saved: false,
      site: { url: siteUrl, cms: "WordPress", seoPlugin: tested.seoPlugin || "none", username },
      message: "Connection test passed, but saving the website failed. The credentials were tested live and work — try connecting again.",
    });
  }

  return NextResponse.json({
    ok: true,
    tested: true,
    saved: true,
    websiteId: saved.id,
    site: {
      url: siteUrl,
      cms: "WordPress",
      seoPlugin: tested.seoPlugin || "none",
      username: tested.username || username,
      displayName: tested.displayName || null,
    },
  });
}
