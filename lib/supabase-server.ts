import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import type { AuditResult, SeoIssue } from "./audit";

/* Server-only Supabase helpers (route handlers). Never import from client
   components — this module uses next/headers. */

export const isSupabaseConfigured =
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) && Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

/** Server-side client that reads the user's session from cookies. */
export function getServerSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  const cookieStore = cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL as string,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            /* cookies cannot be set from a Server Component */
          }
        },
      },
    },
  );
}

/** Identify the user from a Bearer access token (sent by authedFetch) or
 *  from the session cookie. Returns null when nobody is signed in. */
export async function getUserFromRequest(req: NextRequest): Promise<User | null> {
  if (!isSupabaseConfigured) return null;
  const auth = req.headers.get("authorization") || "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    const token = auth.slice(7).trim();
    const sb = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL as string,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string,
    );
    const { data, error } = await sb.auth.getUser(token);
    if (!error && data.user) return data.user;
    return null;
  }
  const sb = getServerSupabase();
  if (!sb) return null;
  const { data, error } = await sb.auth.getUser();
  if (error || !data.user) return null;
  return data.user;
}

export type SaveStatus = "saved" | "table-missing" | "not-configured" | "error" | "not-signed-in";

function isMissingTable(error: { code?: string; message?: string }): boolean {
  return error?.code === "42P01" || /relation .* does not exist/i.test(error?.message || "");
}

export interface WebsiteRow {
  id: string;
  user_id: string;
  url: string;
  cms: string;
  username: string | null;
  encrypted_app_password: string | null;
  seo_plugin: string | null;
  connected_at: string;
}

export async function saveWebsite(
  userId: string,
  site: {
    url: string;
    cms: string;
    username: string;
    encryptedAppPassword: string;
    seoPlugin: string;
  },
): Promise<{ status: SaveStatus; id?: string }> {
  const sb = getServerSupabase();
  if (!sb) return { status: "not-configured" };
  const { data, error } = await sb
    .from("websites")
    .upsert(
      {
        user_id: userId,
        url: site.url,
        cms: site.cms,
        username: site.username,
        encrypted_app_password: site.encryptedAppPassword,
        seo_plugin: site.seoPlugin,
        connected_at: new Date().toISOString(),
      },
      { onConflict: "user_id,url" },
    )
    .select("id")
    .single();
  if (error) {
    if (isMissingTable(error)) return { status: "table-missing" };
    return { status: "error" };
  }
  return { status: "saved", id: data?.id };
}

export async function listWebsitesServer(userId: string): Promise<WebsiteRow[]> {
  const sb = getServerSupabase();
  if (!sb) return [];
  const { data, error } = await sb
    .from("websites")
    .select("*")
    .eq("user_id", userId)
    .order("connected_at", { ascending: false });
  if (error || !data) return [];
  return data as WebsiteRow[];
}

export async function getWebsiteServer(userId: string, websiteId: string): Promise<WebsiteRow | null> {
  const sb = getServerSupabase();
  if (!sb) return null;
  const { data, error } = await sb
    .from("websites")
    .select("*")
    .eq("user_id", userId)
    .eq("id", websiteId)
    .single();
  if (error || !data) return null;
  return data as WebsiteRow;
}

export async function saveAuditRecord(
  userId: string,
  websiteId: string | null,
  result: AuditResult,
): Promise<{ status: SaveStatus; id?: string }> {
  const sb = getServerSupabase();
  if (!sb) return { status: "not-configured" };
  const { data, error } = await sb
    .from("audits")
    .insert({
      user_id: userId,
      website_id: websiteId,
      url: result.finalUrl,
      score: result.score,
      grade: result.grade,
      pages_crawled: result.pagesCrawled,
      issues_count: result.summary.totalIssues,
    })
    .select("id")
    .single();
  if (error) {
    if (isMissingTable(error)) return { status: "table-missing" };
    return { status: "error" };
  }
  return { status: "saved", id: data?.id };
}

export async function saveIssues(
  userId: string,
  auditId: string,
  issues: SeoIssue[],
): Promise<SaveStatus> {
  const sb = getServerSupabase();
  if (!sb) return "not-configured";
  if (issues.length === 0) return "saved";
  const rows = issues.map((i) => ({
    user_id: userId,
    audit_id: auditId,
    page: i.page,
    type: i.type,
    category: i.category,
    severity: i.severity,
    detail: i.detail,
    fix_type: i.fixType,
    suggested_fix: i.suggestedFix ?? null,
    status: "open",
  }));
  const { error } = await sb.from("issues").insert(rows);
  if (error) {
    if (isMissingTable(error)) return "table-missing";
    return "error";
  }
  return "saved";
}

export async function recordFix(input: {
  userId: string;
  websiteId: string;
  issueId: string | null;
  page: string;
  fixType: string;
  beforeValue: string | null;
  afterValue: string | null;
  status: string;
  verifiedAt: string | null;
}): Promise<{ status: SaveStatus; id?: string }> {
  const sb = getServerSupabase();
  if (!sb) return { status: "not-configured" };
  const { data, error } = await sb
    .from("fixes")
    .insert({
      user_id: input.userId,
      website_id: input.websiteId,
      issue_id: input.issueId,
      page: input.page,
      fix_type: input.fixType,
      before_value: input.beforeValue,
      after_value: input.afterValue,
      status: input.status,
      verified_at: input.verifiedAt,
    })
    .select("id")
    .single();
  if (error) {
    if (isMissingTable(error)) return { status: "table-missing" };
    return { status: "error" };
  }
  return { status: "saved", id: data?.id };
}

export async function getFixServer(userId: string, fixId: string): Promise<{
  id: string;
  website_id: string;
  page: string;
  fix_type: string;
  before_value: string | null;
  after_value: string | null;
  status: string;
} | null> {
  const sb = getServerSupabase();
  if (!sb) return null;
  const { data, error } = await sb
    .from("fixes")
    .select("id, website_id, page, fix_type, before_value, after_value, status")
    .eq("user_id", userId)
    .eq("id", fixId)
    .single();
  if (error || !data) return null;
  return data as {
    id: string;
    website_id: string;
    page: string;
    fix_type: string;
    before_value: string | null;
    after_value: string | null;
    status: string;
  };
}

export async function markFixRolledBack(userId: string, fixId: string): Promise<boolean> {
  const sb = getServerSupabase();
  if (!sb) return false;
  const { error } = await sb
    .from("fixes")
    .update({ status: "rolled_back", rolled_back_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("id", fixId);
  return !error;
}

/* --- AI settings (user's own OpenAI key, encrypted at rest) --- */

export interface AiSettingsRow {
  user_id: string;
  provider: string;
  encrypted_key: string;
  model: string;
  updated_at: string;
}

export async function getAiSettingsServer(userId: string): Promise<AiSettingsRow | null> {
  const sb = getServerSupabase();
  if (!sb) return null;
  const { data, error } = await sb
    .from("ai_settings")
    .select("user_id, provider, encrypted_key, model, updated_at")
    .eq("user_id", userId)
    .single();
  if (error || !data) return null;
  return data as AiSettingsRow;
}

export async function saveAiSettingsServer(
  userId: string,
  input: { encryptedKey: string; model: string },
): Promise<SaveStatus> {
  const sb = getServerSupabase();
  if (!sb) return "not-configured";
  const { error } = await sb.from("ai_settings").upsert(
    {
      user_id: userId,
      provider: "openai",
      encrypted_key: input.encryptedKey,
      model: input.model,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );
  if (error) {
    if (isMissingTable(error)) return "table-missing";
    return "error";
  }
  return "saved";
}

export async function deleteAiSettingsServer(userId: string): Promise<boolean> {
  const sb = getServerSupabase();
  if (!sb) return false;
  const { error } = await sb.from("ai_settings").delete().eq("user_id", userId);
  return !error;
}

export interface LoadedAiKey {
  apiKey: string;
  model: "gpt-4o-mini" | "gpt-4o";
}

/**
 * Load the signed-in user's AI key for an audit run. Returns null when there
 * is no session, no saved key, no encryption key, or the stored key cannot
 * be decrypted — the caller then uses rule-based fixes.
 */
export async function loadUserAiKey(req: NextRequest): Promise<LoadedAiKey | null> {
  try {
    const user = await getUserFromRequest(req);
    if (!user) return null;
    const row = await getAiSettingsServer(user.id);
    if (!row || !row.encrypted_key) return null;
    const { decryptSecret, isEncryptionConfigured } = await import("./crypto");
    if (!isEncryptionConfigured()) return null;
    const apiKey = decryptSecret(row.encrypted_key);
    if (!apiKey.startsWith("sk-")) return null;
    const model = row.model === "gpt-4o" ? "gpt-4o" : "gpt-4o-mini";
    return { apiKey, model };
  } catch {
    return null;
  }
}
