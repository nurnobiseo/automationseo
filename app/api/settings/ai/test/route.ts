import { NextRequest, NextResponse } from "next/server";
import { testApiKey } from "../../../../../lib/ai";
import {
  getAiSettingsServer,
  getUserFromRequest,
  isSupabaseConfigured,
} from "../../../../../lib/supabase-server";
import { decryptSecret, isEncryptionConfigured } from "../../../../../lib/crypto";

export const dynamic = "force-dynamic";

/**
 * POST /api/settings/ai/test — verify an API key against OpenAI.
 * Body {apiKey?}: when a key is sent, that key is tested (so the user can
 * test before saving); otherwise the saved key is tested. Requires a
 * session. Returns {ok:true} only when OpenAI accepts the key (HTTP 200);
 * any other outcome is an honest error, never a fake success.
 */
export async function POST(req: NextRequest) {
  if (!isSupabaseConfigured) {
    return NextResponse.json(
      { ok: false, error: "Supabase is not connected yet — sign-in and AI settings are unavailable." },
      { status: 503 },
    );
  }
  const user = await getUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ ok: false, error: "Sign in to test an API key." }, { status: 401 });
  }
  let body: { apiKey?: string } = {};
  try {
    body = (await req.json()) as { apiKey?: string };
  } catch {
    /* empty body is fine — the saved key is tested */
  }
  let keyToTest = (body.apiKey || "").trim();
  if (!keyToTest) {
    const row = await getAiSettingsServer(user.id);
    if (!row) {
      return NextResponse.json({ ok: false, error: "No API key saved yet. Save a key first, then test it." }, { status: 400 });
    }
    if (!isEncryptionConfigured()) {
      return NextResponse.json(
        { ok: false, error: "The saved key cannot be read — the server encryption key (ENCRYPTION_KEY) is not set." },
        { status: 503 },
      );
    }
    try {
      keyToTest = decryptSecret(row.encrypted_key);
    } catch {
      return NextResponse.json({ ok: false, error: "The saved key could not be decrypted. Save it again." }, { status: 500 });
    }
  }
  if (!keyToTest.startsWith("sk-") || keyToTest.length < 20) {
    return NextResponse.json(
      { ok: false, error: "That does not look like an OpenAI key — it should start with \"sk-\" and be at least 20 characters." },
      { status: 400 },
    );
  }
  const valid = await testApiKey(keyToTest);
  if (!valid) {
    return NextResponse.json(
      { ok: false, error: "OpenAI did not accept this key. Check it and try again — the key was not saved." },
      { status: 400 },
    );
  }
  return NextResponse.json({ ok: true });
}
