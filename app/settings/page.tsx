"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import DashboardShell from "../../components/DashboardShell";
import { Card, CardTitle, PageHead } from "../../components/ui";
import { authedFetch, getCurrentUser, isSupabaseConfigured } from "../../lib/supabase";
import { AI_MODELS, type AiModel } from "../../lib/ai";

interface AiStatus {
  ok: boolean;
  configured: boolean;
  provider?: string;
  model?: string;
  maskedKey?: string | null;
  encryptionConfigured: boolean;
  error?: string;
}

export default function SettingsPage() {
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [model, setModel] = useState<AiModel>("gpt-4o-mini");
  const [busy, setBusy] = useState<"save" | "remove" | "test" | null>(null);
  const [msg, setMsg] = useState("");
  const [msgOk, setMsgOk] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await authedFetch("/api/settings/ai");
      const data = (await res.json()) as AiStatus & { error?: string };
      setStatus(data);
      if (data.configured && data.model) setModel(data.model as AiModel);
    } catch {
      setStatus({
        ok: false,
        configured: false,
        encryptionConfigured: false,
        error: "The settings could not be loaded.",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    getCurrentUser().then((u) => setSignedIn(!!u));
    void load();
  }, []);

  const save = async () => {
    setBusy("save");
    setMsg("");
    setMsgOk(false);
    try {
      const res = await authedFetch("/api/settings/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey, model }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; maskedKey?: string };
      if (!res.ok || !data.ok) {
        setMsg(data.error || "The key could not be saved.");
        return;
      }
      setApiKey("");
      setShowKey(false);
      setMsgOk(true);
      setMsg(`Saved — your key is stored encrypted (${data.maskedKey || "masked"}).`);
      await load();
    } catch {
      setMsg("The key could not be saved. Try again.");
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    setBusy("remove");
    setMsg("");
    setMsgOk(false);
    try {
      const res = await authedFetch("/api/settings/ai", { method: "DELETE" });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setMsg(data.error || "The key could not be removed.");
        return;
      }
      setMsgOk(true);
      setMsg("Removed — fix suggestions will use the rule-based generator again.");
      await load();
    } catch {
      setMsg("The key could not be removed. Try again.");
    } finally {
      setBusy(null);
    }
  };

  const test = async () => {
    setBusy("test");
    setMsg("");
    setMsgOk(false);
    try {
      const res = await authedFetch("/api/settings/ai/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey: apiKey.trim() || undefined }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setMsg(data.error || "The key test failed.");
        return;
      }
      setMsgOk(true);
      setMsg("The key works — OpenAI accepted it.");
    } catch {
      setMsg("The key test failed. Try again.");
    } finally {
      setBusy(null);
    }
  };

  const encryptionOk = status?.encryptionConfigured ?? false;
  const formDisabled = !encryptionOk || busy !== null;

  return (
    <DashboardShell>
      <PageHead
        title="Settings"
        sub="Manage your workspace. Your AI key is optional — without one, fix suggestions are built from the page itself."
      />

      <Card className="p-0">
        <CardTitle
          right={
            status?.configured ? (
              <span className="rounded-full bg-greenSoft px-3 py-1 text-[12px] font-semibold text-green">
                Configured
              </span>
            ) : (
              <span className="rounded-full bg-page px-3 py-1 text-[12px] font-semibold text-muted">
                Not configured
              </span>
            )
          }
        >
          AI Settings
        </CardTitle>

        <div className="space-y-4 px-5 pb-5 pt-3">
          {loading ? (
            <p className="text-sm text-muted">Loading AI settings…</p>
          ) : !isSupabaseConfigured ? (
            <p className="text-sm text-muted">
              Login is not connected yet — AI settings need Supabase. The audit still works
              without it.
            </p>
          ) : !signedIn ? (
            <p className="text-sm text-muted">
              <Link href="/login" className="font-semibold text-primary underline">
                Sign in
              </Link>{" "}
              to save your own AI key.
            </p>
          ) : (
            <>
              {!encryptionOk && (
                <p className="rounded-[12px] bg-amberSoft px-4 py-3 text-[13px] font-medium text-ink">
                  AI key saving needs the server encryption key — ask the admin to set
                  ENCRYPTION_KEY (64 hex chars) in the environment. Until then, fix
                  suggestions use the rule-based generator.
                </p>
              )}

              <div>
                <label className="mb-1 block text-[13px] font-semibold text-ink">Provider</label>
                <p className="rounded-[12px] border border-line bg-page px-3 py-2.5 text-[13px] text-ink">
                  OpenAI
                </p>
                <p className="mt-1 text-xs text-muted">
                  Only OpenAI is supported for now. More providers later.
                </p>
              </div>

              <div>
                <label htmlFor="ai-model" className="mb-1 block text-[13px] font-semibold text-ink">
                  Model
                </label>
                <select
                  id="ai-model"
                  value={model}
                  disabled={formDisabled}
                  onChange={(e) => setModel(e.target.value as AiModel)}
                  className="w-full rounded-[12px] border border-line bg-white px-3 py-2.5 text-[13px] text-ink disabled:opacity-50"
                >
                  {AI_MODELS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="ai-key" className="mb-1 block text-[13px] font-semibold text-ink">
                  OpenAI API key
                </label>
                <div className="relative">
                  <input
                    id="ai-key"
                    type={showKey ? "text" : "password"}
                    value={apiKey}
                    disabled={formDisabled}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder={status?.configured ? "Saved — enter a new key to replace it" : "sk-…"}
                    autoComplete="off"
                    spellCheck={false}
                    className="w-full rounded-[12px] border border-line bg-white px-3 py-2.5 pr-16 text-[13px] text-ink disabled:opacity-50"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full px-2 py-1 text-[12px] font-semibold text-primary hover:bg-page"
                  >
                    {showKey ? "Hide" : "Show"}
                  </button>
                </div>
                {status?.configured && status.maskedKey && (
                  <p className="mt-1 text-xs text-muted">
                    Saved key: <span className="font-mono font-semibold text-ink">{status.maskedKey}</span>{" "}
                    · model: {status.model || "gpt-4o-mini"}
                  </p>
                )}
              </div>

              <p className="text-xs leading-relaxed text-muted">
                Your key is encrypted on the server (AES-256-GCM) and never shown in full.
                It is only used to generate fix suggestions for your audits. Without a key,
                suggestions are rule-based and still labelled “Suggested fix”.
              </p>

              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => void save()}
                  disabled={formDisabled || !apiKey.trim()}
                  className="rounded-full bg-primary px-5 py-2.5 text-[13px] font-semibold text-white hover:bg-primaryDark disabled:opacity-50"
                >
                  {busy === "save" ? "Saving…" : "Save key"}
                </button>
                <button
                  onClick={() => void test()}
                  disabled={formDisabled || (!apiKey.trim() && !status?.configured)}
                  className="rounded-full border border-line bg-white px-5 py-2.5 text-[13px] font-semibold text-ink hover:bg-page disabled:opacity-50"
                >
                  {busy === "test" ? "Testing…" : "Test key"}
                </button>
                {status?.configured && (
                  <button
                    onClick={() => void remove()}
                    disabled={busy !== null}
                    className="rounded-full border border-line bg-white px-5 py-2.5 text-[13px] font-semibold text-red hover:bg-page disabled:opacity-50"
                  >
                    {busy === "remove" ? "Removing…" : "Remove key"}
                  </button>
                )}
              </div>

              {msg && (
                <p className={`text-[13px] font-medium ${msgOk ? "text-green" : "text-red"}`}>{msg}</p>
              )}
              {status && !status.ok && status.error && (
                <p className="text-[13px] font-medium text-red">{status.error}</p>
              )}
            </>
          )}
        </div>
      </Card>
    </DashboardShell>
  );
}
