"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { MobileSidebar, Sidebar } from "./Sidebar";
import { getCurrentUser, isSupabaseConfigured, signOutUser } from "../lib/supabase";

/** Dashboard shell: dark sidebar + top bar (workspace switcher, search, user).
 *  Used by /dashboard, /websites, /audit, /issues and /fixes. */
export default function DashboardShell({ children }: { children: React.ReactNode }) {
  const [email, setEmail] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    getCurrentUser().then((u) => setEmail(u?.email ?? null));
  }, []);

  const signOut = async () => {
    await signOutUser();
    router.push("/");
  };

  return (
    <div className="flex min-h-screen bg-page">
      <Sidebar />
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-line bg-white/90 px-4 py-3 backdrop-blur sm:px-6">
          <MobileSidebar />
          <div className="hidden items-center gap-2 rounded-full border border-line px-3 py-1.5 text-[13px] font-medium text-ink sm:flex">
            <span aria-hidden>◍</span>
            {email ? email.split("@")[0] + " Workspace" : "My Workspace"}
            <span aria-hidden className="text-muted">▾</span>
          </div>
          <div className="relative mx-auto w-full max-w-md flex-1">
            <input
              type="search"
              placeholder="Search websites, issues, or tools…"
              className="w-full rounded-full border border-line bg-page px-4 py-2 text-[13px] placeholder:text-muted"
            />
            <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border border-line bg-white px-1.5 py-0.5 text-[11px] text-muted sm:block">
              Ctrl K
            </kbd>
          </div>
          {email ? (
            <div className="flex items-center gap-2">
              <span className="hidden h-9 w-9 items-center justify-center rounded-full bg-primary text-sm font-bold text-white sm:flex">
                {email.charAt(0).toUpperCase()}
              </span>
              <button
                onClick={() => void signOut()}
                className="rounded-full border border-line px-3 py-1.5 text-[12px] font-semibold text-ink hover:bg-page"
              >
                Log out
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="rounded-full bg-primary px-4 py-2 text-[13px] font-semibold text-white hover:bg-primaryDark"
            >
              Log in
            </Link>
          )}
        </header>
        <main className="mx-auto w-full max-w-[1100px] px-4 py-6 sm:px-6">{children}</main>
      </div>
    </div>
  );
}
