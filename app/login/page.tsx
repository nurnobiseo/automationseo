"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { getSupabase, isSupabaseConfigured } from "../../lib/supabase";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const connected = isSupabaseConfigured;
  const submit = async () => {
    if (!connected) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setMsg("Please enter a real email address."); return; }
    if (password.length < 6) { setMsg("Password must be at least 6 characters."); return; }
    setBusy(true); setMsg("");
    const sb = getSupabase();
    if (!sb) { setBusy(false); setMsg("Login is not connected yet."); return; }
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) { setMsg("Login failed: " + error.message); return; }
    if (!data.user) { setMsg("Login did not return an account. Try again."); return; }
    router.push("/dashboard");
  };
  const googleLogin = async () => {
    if (!connected) return;
    const sb = getSupabase();
    if (!sb) { setMsg("Login is not connected yet."); return; }
    const { error } = await sb.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) setMsg("Google login failed: " + error.message + " (The Google provider must be enabled in Supabase Auth.)");
  };
  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-[20px] bg-card p-6 shadow-sm md:p-8">
        <Link href="/" className="flex items-baseline gap-2">
          <span className="inline-block h-3 w-3 rounded-full bg-primary" aria-hidden />
          <span className="font-display text-xl font-bold text-ink">AutomationSEO</span>
        </Link>
        <h1 className="mt-4 font-display text-2xl font-bold text-ink">Welcome back</h1>
        {connected ? (
          <p className="mt-1 text-sm text-muted">Log in with your real AutomationSEO account.</p>
        ) : (
          <p className="mt-3 border border-amber-400 bg-amber-50 p-3 text-sm leading-relaxed">
            Login is not connected yet. Supabase is not set up on this site, so no real account can
            be signed in right now. Connect Supabase (see supabase/schema.sql) to turn login on.
          </p>
        )}
        <button
          onClick={() => void googleLogin()}
          disabled={!connected}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-full border border-line bg-white px-4 py-3 font-semibold text-ink hover:bg-card disabled:opacity-50"
        >
          <span className="text-lg font-bold">G</span> Continue with Google
        </button>
        <div className="my-5 flex items-center gap-3 text-xs text-muted">
          <span className="h-px flex-1 bg-line" />
          or log in with email
          <span className="h-px flex-1 bg-line" />
        </div>
        <label className="block text-sm font-semibold">Email</label>
        <input
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          type="email"
          placeholder="you@agency.com"
          disabled={!connected}
          className="mt-1 w-full border border-line bg-page px-3 py-2.5 disabled:opacity-50"
        />
        <label className="mt-4 block text-sm font-semibold">Password</label>
        <input
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          type="password"
          placeholder="••••••••"
          disabled={!connected}
          onKeyDown={(e) => { if (e.key === "Enter") void submit(); }}
          className="mt-1 w-full border border-line bg-page px-3 py-2.5 disabled:opacity-50"
        />
        <p className="mt-3 text-right text-sm">
          <Link href="/forgot-password" className="font-semibold text-primary hover:underline">
            Forgot password?
          </Link>
        </p>
        {msg && <p className="mt-3 text-sm text-red-700">{msg}</p>}
        <button
          onClick={() => void submit()}
          disabled={busy || !connected}
          className="mt-4 w-full rounded-full bg-ink py-3 font-semibold text-white hover:bg-black disabled:opacity-50"
        >
          {busy ? "Logging in…" : connected ? "Log in" : "Login not connected yet"}
        </button>
        <p className="mt-4 text-center text-sm text-muted">
          No account yet?{" "}
          <Link href="/signup" className="font-semibold text-primary hover:underline">
            Create a free account
          </Link>
        </p>
        <p className="mt-2 text-center text-sm">
          <Link href="/" className="text-muted hover:text-ink">
            ← Back to home
          </Link>
        </p>
        <p className="mt-3 text-center text-xs text-muted">
          You can still use the{" "}
          <Link href="/audit" className="font-semibold text-primary hover:underline">
            free audit
          </Link>{" "}
          without an account.
        </p>
      </div>
    </div>
  );
}
