/**
 * Optional AI fix generation via the user's own OpenAI key.
 * The key is stored encrypted in the ai_settings table (never in code or
 * env) and is only used here. Every function fails safe: on any error the
 * caller falls back to the rule-based generator. The key is never logged.
 */

export type AiModel = "gpt-4o-mini" | "gpt-4o";

export const AI_MODELS: { value: AiModel; label: string }[] = [
  { value: "gpt-4o-mini", label: "gpt-4o-mini (default)" },
  { value: "gpt-4o", label: "gpt-4o" },
];

export function isValidAiModel(model: string): model is AiModel {
  return model === "gpt-4o-mini" || model === "gpt-4o";
}

/** "sk-…last4" — the only form of a key the UI ever shows. */
export function maskApiKey(key: string): string {
  const clean = (key || "").trim();
  if (clean.length < 8) return "sk-…";
  return `sk-…${clean.slice(-4)}`;
}

const OPENAI_BASE = "https://api.openai.com/v1";
const AI_TIMEOUT_MS = 20_000;

function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), AI_TIMEOUT_MS);
  return fetch(url, { ...init, signal: ctrl.signal }).finally(() => clearTimeout(t));
}

export interface AiFixInput {
  issueType: string;
  pageTitle: string | null;
  h1: string | null;
  firstParagraph: string | null;
  imageSrc?: string;
  slug?: string;
  apiKey: string;
  model: AiModel;
}

/** Build the user prompt for one issue. Only the fixed value is wanted. */
function buildUserPrompt(input: AiFixInput): string {
  const title = input.pageTitle || "(no title)";
  const h1 = input.h1 || "(no H1)";
  const para = input.firstParagraph
    ? input.firstParagraph.slice(0, 400)
    : "(no paragraph text)";
  switch (input.issueType) {
    case "Missing SEO Title":
    case "Title Too Short":
      return (
        `Write one SEO title, max 60 characters, for a web page.\n` +
        `Page H1: ${h1}\nPage title now: ${title}\n` +
        `Page text starts: ${para}`
      );
    case "Missing Meta Description":
    case "Meta Description Too Short":
      return (
        `Write one meta description, max 160 characters, for a web page.\n` +
        `Page title: ${title}\nPage H1: ${h1}\n` +
        `Page text starts: ${para}`
      );
    case "Title Too Long":
    case "Meta Description Too Long":
      return (
        `Shorten this to fit the limit, keeping the meaning. ` +
        `Title too long: shorten to max 60 characters. Description too long: shorten to max 160 characters.\n` +
        `Page title: ${title}\nPage text starts: ${para}`
      );
    case "Missing Image ALT Text":
      return (
        `Write one image alt text, max 125 characters, describing this image for a web page.\n` +
        `Image file: ${input.imageSrc ? input.imageSrc.split("/").pop() : "(unknown)"}\n` +
        `Page title: ${title}\nPage H1: ${h1}`
      );
    case "Duplicate SEO Title":
      return (
        `Rewrite this SEO title so it is unique for this page, max 60 characters.\n` +
        `Current title: ${title}\nPage topic (slug): ${input.slug || "(unknown)"}\n` +
        `Page H1: ${h1}`
      );
    case "Duplicate Meta Description":
      return (
        `Rewrite this meta description so it is unique for this page, max 160 characters.\n` +
        `Page title: ${title}\nPage topic (slug): ${input.slug || "(unknown)"}\n` +
        `Page text starts: ${para}`
      );
    default:
      return (
        `Write the fixed value for this SEO issue: ${input.issueType}.\n` +
        `Page title: ${title}\nPage H1: ${h1}\nPage text starts: ${para}`
      );
  }
}

function cleanAiText(raw: string): string {
  let t = raw.trim();
  // Strip one layer of surrounding quotes, if the model added them.
  if (t.length >= 2 && t.startsWith('"') && t.endsWith('"')) t = t.slice(1, -1).trim();
  if (t.length >= 2 && t.startsWith("'") && t.endsWith("'")) t = t.slice(1, -1).trim();
  return t.replace(/\s+/g, " ").trim();
}

/**
 * Ask OpenAI for the fixed value for one issue. Returns the trimmed text.
 * Throws on non-200, timeout, or empty content — the caller falls back to
 * the rule-based generator. The key is sent only to api.openai.com.
 */
export async function generateFixWithAI(input: AiFixInput): Promise<string> {
  let res: Response;
  try {
    res = await fetchWithTimeout(`${OPENAI_BASE}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${input.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: input.model,
        messages: [
          {
            role: "system",
            content: "You are an SEO copywriter. Write only the fixed value, no explanation.",
          },
          { role: "user", content: buildUserPrompt(input) },
        ],
        max_tokens: 200,
        temperature: 0.3,
      }),
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "request failed";
    throw new Error(
      /abort/i.test(msg) ? "The AI request timed out after 20 seconds." : "The AI request could not be reached.",
    );
  }
  if (!res.ok) {
    if (res.status === 401) throw new Error("OpenAI rejected the API key (401). Check the key in Settings.");
    if (res.status === 429) throw new Error("OpenAI rate limit reached (429). Try again in a minute.");
    throw new Error(`OpenAI returned HTTP ${res.status}.`);
  }
  let data: { choices?: { message?: { content?: string } }[] };
  try {
    data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  } catch {
    throw new Error("OpenAI returned an unreadable response.");
  }
  const text = cleanAiText(data.choices?.[0]?.message?.content || "");
  if (!text) throw new Error("OpenAI returned an empty suggestion.");
  return text;
}

/** True only when OpenAI accepts the key (HTTP 200 on the models list). */
export async function testApiKey(apiKey: string): Promise<boolean> {
  try {
    const res = await fetchWithTimeout(`${OPENAI_BASE}/models`, {
      method: "GET",
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    return res.ok;
  } catch {
    return false;
  }
}
