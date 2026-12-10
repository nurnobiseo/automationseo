"use client";
import Link from "next/link";
import { useState } from "react";
import { getSupabase, isSupabaseConfigured } from "../../lib/supabase";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const connected = isSupabaseConfigured;
  const submit = async () => {
    if (!connected) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setMsg("Please enter a real email address."); return; }
    setBusy(true); setMsg("");
    const sb = getSupabase();
    if (!sb) { setBusy(false); setMsg("Password reset is not connected yet."); return; }
    const { error } = await sb.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/reset-password`,
    });
    setBusy(false);
    if (error) { setMsg("Could not send the reset email: " + error.message); return; }
    setSent(true);
    setMsg("Check your email — we sent you a password reset link. It opens on this site, never localhost.");
  };
  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-[20px] bg-card p-6 shadow-sm md:p-8">
        <Link href="/" className="flex items-baseline gap-2">
          <span className="inline-block h-3 w-3 rounded-full bg-primary" aria-hidden />
          <span className="font-display text-xl font-bold text-ink">AutomationSEO</span>
        </Link>
        <h1 className="mt-4 font-display text-2xl font-bold text-ink">Forgot password?</h1>
        {connected ? (
          <p className="mt-1 text-sm text-muted">
            Enter your account email and we will send you a link to set a new password.
          </p>
        ) : (
          <p className="mt-3 border border-amber-400 bg-amber-50 p-3 text-sm leading-relaxed">
            Password reset is not connected yet. Supabase is not set up on this site. Connect
            Supabase (see supabase/schema.sql) to turn it on.
          </p>
        )}
        <label className="mt-6 block text-sm font-semibold">Email</label>
        <input
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          type="email"
          placeholder="you@agency.com"
          disabled={!connected || sent}
          onKeyDown={(e) => { if (e.key === "Enter") void submit(); }}
          className="mt-1 w-full border border-line bg-page px-3 py-2.5 disabled:opacity-50"
        />
        {msg && <p className="mt-3 text-sm text-muted">{msg}</p>}
        <button
          onClick={() => void submit()}
          disabled={busy || !connected || sent}
          className="mt-6 w-full rounded-full bg-ink py-3 font-semibold text-white hover:bg-black disabled:opacity-50"
        >
          {busy ? "Sending…" : sent ? "Reset email sent" : "Send reset link"}
        </button>
        <p className="mt-4 text-center text-sm">
          <Link href="/login" className="font-semibold text-primary hover:underline">
            ← Back to log in
          </Link>
        </p>
      </div>
    </div>
  );
}
