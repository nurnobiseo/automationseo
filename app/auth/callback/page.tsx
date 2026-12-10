"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getSupabase, isSupabaseConfigured } from "../../../lib/supabase";

export default function AuthCallback() {
  const router = useRouter();
  const [msg, setMsg] = useState("Confirming your email…");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    (async () => {
      if (!isSupabaseConfigured) { setMsg("Login is not connected yet on this site."); setFailed(true); return; }
      const sb = getSupabase();
      if (!sb) { setFailed(true); return; }
      const params = new URLSearchParams(window.location.search);
      const code = params.get("code");
      if (code) {
        const { error } = await sb.auth.exchangeCodeForSession(code);
        if (!error) { router.push("/dashboard"); return; }
      }
      const { data, error } = await sb.auth.getSession();
      if (!error && data.session) { router.push("/dashboard"); return; }
      setMsg("Email not confirmed — this confirmation link did not sign you in. It may have expired or already been used.");
      setFailed(true);
    })();
  }, [router]);
  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-[20px] bg-card p-6 text-center shadow-sm md:p-8">
        <Link href="/" className="flex items-baseline justify-center gap-2">
          <span className="inline-block h-3 w-3 rounded-full bg-primary" aria-hidden />
          <span className="font-display text-xl font-bold text-ink">AutomationSEO</span>
        </Link>
        <p className="mt-4 text-sm text-muted">{msg}</p>
        {failed && (
          <p className="mt-4 text-sm">
            <Link href="/login" className="font-semibold text-primary hover:underline">
              Go to log in
            </Link>{" "}
            ·{" "}
            <Link href="/signup" className="font-semibold text-primary hover:underline">
              Sign up again
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}
