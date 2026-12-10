import { NextRequest, NextResponse } from "next/server";
import { maskApiKey, isValidAiModel, type AiModel } from "../../../../lib/ai";
import { decryptSecret, encryptSecret, isEncryptionConfigured } from "../../../../lib/crypto";
import {
  deleteAiSettingsServer,
  getAiSettingsServer,
  getUserFromRequest,
  isSupabaseConfigured,
  saveAiSettingsServer,
} from "../../../../lib/supabase-server";

export const dynamic = "force-dynamic";

/**
 * AI settings — the signed-in user's own OpenAI key.
 * GET returns status only (never the key). POST saves an encrypted key.
 * DELETE removes it. Requires a session; without Supabase or a session the
 * routes return an honest error, never a fake success.
 */

function notConfigured() {
  return NextResponse.json(
    { ok: false, error: "Supabase is not connected yet — sign-in and AI settings are unavailable." },
    { status: 503 },
  );
}

export async function GET(req: NextRequest) {
  if (!isSupabaseConfigured) return notConfigured();
  const user = await getUserFromRequest(req);
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Sign in to manage AI settings.", encryptionConfigured: isEncryptionConfigured() },
      { status: 401 },
    );
  }
  const row = await getAiSettingsServer(user.id);
  if (!row) {
    return NextResponse.json({
      ok: true,
      configured: false,
      encryptionConfigured: isEncryptionConfigured(),
    });
  }
  // The UI only ever sees the masked form ("sk-…last4") — never the key.
  let maskedKey: string | null = null;
  if (isEncryptionConfigured()) {
    try {
      maskedKey = maskApiKey(decryptSecret(row.encrypted_key));
    } catch {
      maskedKey = null;
    }
  }
  return NextResponse.json({
    ok: true,
    configured: true,
    provider: "openai",
    model: row.model,
    maskedKey,
    encryptionConfigured: isEncryptionConfigured(),
  });
}

export async function POST(req: NextRequest) {
  if (!isSupabaseConfigured) return notConfigured();
  const user = await getUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ ok: false, error: "Sign in to save an AI key." }, { status: 401 });
  }
  if (!isEncryptionConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "AI key saving needs the server encryption key — ask the admin to set ENCRYPTION_KEY (64 hex chars) in the environment.",
      },
      { status: 503 },
    );
  }
  let body: { apiKey?: string; model?: string } = {};
  try {
    body = (await req.json()) as { apiKey?: string; model?: string };
  } catch {
    return NextResponse.json({ ok: false, error: "Send JSON like {\"apiKey\": \"sk-...\", \"model\": \"gpt-4o-mini\"}." }, { status: 400 });
  }
  const apiKey = (body.apiKey || "").trim();
  if (!apiKey.startsWith("sk-") || apiKey.length < 20) {
    return NextResponse.json(
      { ok: false, error: "That does not look like an OpenAI key — it should start with \"sk-\" and be at least 20 characters." },
      { status: 400 },
    );
  }
  const model: AiModel = isValidAiModel(body.model || "") ? (body.model as AiModel) : "gpt-4o-mini";
  let encrypted: string;
  try {
    encrypted = encryptSecret(apiKey);
  } catch (e: unknown) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "The key could not be encrypted." },
      { status: 503 },
    );
  }
  const status = await saveAiSettingsServer(user.id, { encryptedKey: encrypted, model });
  if (status === "table-missing") {
    return NextResponse.json(
      { ok: false, error: "The ai_settings table does not exist yet — run supabase/schema.sql in the Supabase SQL editor first." },
      { status: 503 },
    );
  }
  if (status !== "saved") {
    return NextResponse.json({ ok: false, error: "The key could not be saved. Try again." }, { status: 500 });
  }
  return NextResponse.json({ ok: true, configured: true, provider: "openai", model, maskedKey: maskApiKey(apiKey) });
}

export async function DELETE(req: NextRequest) {
  if (!isSupabaseConfigured) return notConfigured();
  const user = await getUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ ok: false, error: "Sign in to remove the AI key." }, { status: 401 });
  }
  const removed = await deleteAiSettingsServer(user.id);
  if (!removed) {
    return NextResponse.json({ ok: false, error: "The key could not be removed. Try again." }, { status: 500 });
  }
  return NextResponse.json({ ok: true, configured: false });
}
