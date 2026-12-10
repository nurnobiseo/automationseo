"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getSupabase, isSupabaseConfigured } from "../../../lib/supabase";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [msg, setMsg] = useState("Checking your reset link…");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const connected = isSupabaseConfigured;

  useEffect(() => {
    (async () => {
      if (!connected) { setMsg("Password reset is not connected yet on this site."); return; }
      const sb = getSupabase();
      if (!sb) { setMsg("Password reset is not connected yet on this site."); return; }
      const params = new URLSearchParams(window.location.search);
      const code = params.get("code");
      if (code) {
        const { error } = await sb.auth.exchangeCodeForSession(code);
        if (error) { setMsg("This reset link did not work. It may have expired or already been used — request a new one."); return; }
      }
      const { data, error } = await sb.auth.getSession();
      if (error || !data.session) {
        setMsg("This reset link did not sign you in. It may have expired or already been used — request a new one from the forgot-password page.");
        return;
      }
      setReady(true);
      setMsg("Reset link confirmed. Enter your new password below.");
    })();
  }, [connected]);

  const submit = async () => {
    if (!ready) return;
    if (password.length < 6) { setMsg("Password must be at least 6 characters."); return; }
    if (password !== confirm) { setMsg("The two passwords do not match."); return; }
    setBusy(true); setMsg("");
    const sb = getSupabase();
    if (!sb) { setBusy(false); setMsg("Password reset is not connected yet."); return; }
    const { error } = await sb.auth.updateUser({ password });
    setBusy(false);
    if (error) { setMsg("Could not set the new password: " + error.message); return; }
    setDone(true);
    setMsg("Your password was changed. You can log in with it now.");
    setTimeout(() => router.push("/login"), 1500);
  };

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-[20px] bg-card p-6 shadow-sm md:p-8">
        <Link href="/" className="flex items-baseline gap-2">
          <span className="inline-block h-3 w-3 rounded-full bg-primary" aria-hidden />
          <span className="font-display text-xl font-bold text-ink">AutomationSEO</span>
        </Link>
        <h1 className="mt-4 font-display text-2xl font-bold text-ink">Set a new password</h1>
        <p className="mt-1 text-sm text-muted">{msg}</p>
        {ready && !done && (
          <>
            <label className="mt-6 block text-sm font-semibold">New password</label>
            <input
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              type="password"
              placeholder="At least 6 characters"
              className="mt-1 w-full border border-line bg-page px-3 py-2.5"
            />
            <label className="mt-4 block text-sm font-semibold">Confirm new password</label>
            <input
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              type="password"
              placeholder="Repeat the new password"
              onKeyDown={(e) => { if (e.key === "Enter") void submit(); }}
              className="mt-1 w-full border border-line bg-page px-3 py-2.5"
            />
            <button
              onClick={() => void submit()}
              disabled={busy}
              className="mt-6 w-full rounded-full bg-ink py-3 font-semibold text-white hover:bg-black disabled:opacity-50"
            >
              {busy ? "Saving…" : "Set new password"}
            </button>
          </>
        )}
        {done && (
          <p className="mt-4 text-center text-sm">
            <Link href="/login" className="font-semibold text-primary hover:underline">
              Go to log in →
            </Link>
          </p>
        )}
        {!ready && !done && connected && (
          <p className="mt-4 text-center text-sm">
            <Link href="/forgot-password" className="font-semibold text-primary hover:underline">
              Request a new reset link
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}
