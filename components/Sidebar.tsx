"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { getSupabase } from "../lib/supabase";

export interface NavItem {
  href: string;
  label: string;
  icon: string;
  children?: { href: string; label: string }[];
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Overview Dashboard", icon: "⌂" },
  { href: "/websites", label: "Websites", icon: "◍" },
  { href: "/audit", label: "SEO Audit", icon: "◎" },
  {
    href: "/issues",
    label: "Auto-Fix Center",
    icon: "✦",
    children: [
      { href: "/issues", label: "All Issues" },
      { href: "/issues?fix=auto", label: "Bulk Auto-Fix" },
      { href: "/fixes", label: "Fix History" },
      { href: "/fixes", label: "Rollback" },
    ],
  },
  { href: "/pricing", label: "Billing & Usage", icon: "▤" },
  { href: "/websites", label: "Integrations", icon: "▣" },
  { href: "/dashboard", label: "Reports & Analytics", icon: "↗" },
  { href: "/settings", label: "Settings", icon: "⚙" },
];

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const [userEmail, setUserEmail] = useState<string | null>(null);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    sb.auth.getUser().then(({ data }) => setUserEmail(data.user?.email ?? null));
  }, []);

  const isActive = (href: string) => pathname === href || pathname.startsWith(href + "/");

  return (
    <div className="flex h-full flex-col bg-sidebar text-white">
      <Link href="/dashboard" onClick={onNavigate} className="flex items-center gap-2 px-5 pb-2 pt-5">
        <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-primary text-[15px] font-bold">
          A
        </span>
        <span className="leading-tight">
          <span className="block text-[15px] font-bold">AutomationSEO</span>
          <span className="block text-[11px] text-white/50">Workspace</span>
        </span>
      </Link>

      <div className="px-4 pb-2 pt-3">
        <div className="flex items-center gap-2 rounded-full border border-white/15 px-3 py-2 text-[12px] text-white/70">
          <span aria-hidden>◍</span>
          <span className="min-w-0 flex-1 truncate">
            {userEmail ? userEmail.split("@")[0] + " Workspace" : "My Workspace"}
          </span>
          <span aria-hidden>▾</span>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-2">
        {NAV_ITEMS.map((item) => {
          const active = isActive(item.href);
          return (
            <div key={item.href + item.label} className="mb-0.5">
              <Link
                href={item.href}
                onClick={onNavigate}
                className={`flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-[13px] font-medium ${
                  active ? "bg-primary text-white" : "text-white/70 hover:bg-sidebarHover hover:text-white"
                }`}
              >
                <span aria-hidden className="w-5 text-center text-[15px] leading-none">
                  {item.icon}
                </span>
                {item.label}
                {item.children && <span aria-hidden className="ml-auto text-[10px]">▾</span>}
              </Link>
              {item.children && (
                <div className="mb-1 ml-8 mt-0.5 space-y-0.5 border-l border-white/10 pl-3">
                  {item.children.map((c) => (
                    <Link
                      key={c.label}
                      href={c.href}
                      onClick={onNavigate}
                      className="block rounded-md px-2 py-1.5 text-[12px] text-white/60 hover:bg-sidebarHover hover:text-white"
                    >
                      {c.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div className="p-4">
        <div className="rounded-[16px] bg-sidebarHover p-4">
          <p className="flex items-center gap-1.5 text-[13px] font-bold text-white">
            <span aria-hidden className="text-amber">♛</span> Free Plan
          </p>
          <p className="mt-1 text-[12px] leading-relaxed text-white/60">
            1 website · full audit + auto-fixes. No card, no trial.
          </p>
          <Link
            href="/pricing"
            onClick={onNavigate}
            className="mt-3 block rounded-full bg-primary py-2 text-center text-[13px] font-semibold text-white hover:bg-primaryLight"
          >
            View Plans →
          </Link>
        </div>
      </div>
    </div>
  );
}

/** Desktop sidebar (fixed) + mobile hamburger. Used by DashboardShell. */
export function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-screen w-[240px] shrink-0 md:block">
      <SidebarContent />
    </aside>
  );
}

export function MobileSidebar() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        aria-label={open ? "Close menu" : "Open menu"}
        onClick={() => setOpen((v) => !v)}
        className="flex h-10 w-10 items-center justify-center rounded-full border border-line bg-white text-lg text-ink md:hidden"
      >
        ≡
      </button>
      {open && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} aria-hidden />
          <div className="absolute inset-y-0 left-0 w-[260px] shadow-pop">
            <SidebarContent onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}
    </>
  );
}
