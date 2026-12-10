"use client";
import Link from "next/link";
import { useState } from "react";

/** Landing-page top nav, like the reference: Features, How It Works,
 *  Integrations, Pricing, Resources, Log In, Start Free button. */
export default function TopNav() {
  const [open, setOpen] = useState(false);
  const links = [
    { href: "#features", label: "Features" },
    { href: "#how", label: "How It Works" },
    { href: "/websites", label: "Integrations" },
    { href: "/pricing", label: "Pricing" },
    { href: "/dashboard", label: "Resources" },
  ];
  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-white/85 backdrop-blur">
      <div className="mx-auto flex max-w-[1200px] items-center gap-6 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-primary text-[15px] font-bold text-white">
            A
          </span>
          <span className="text-[16px] font-bold tracking-tight text-ink">AutomationSEO</span>
        </Link>
        <nav className="ml-4 hidden items-center gap-5 lg:flex">
          {links.map((l) => (
            <Link key={l.label} href={l.href} className="text-[13px] font-medium text-ink/80 hover:text-primary">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Link
            href="/login"
            className="hidden rounded-full px-4 py-2 text-[13px] font-semibold text-ink hover:bg-primaryPale sm:block"
          >
            Log In
          </Link>
          <Link
            href="/dashboard"
            className="rounded-full bg-primary px-4 py-2 text-[13px] font-semibold text-white hover:bg-primaryDark"
          >
            Start Free
          </Link>
          <button
            type="button"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((v) => !v)}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-line bg-white text-lg text-ink lg:hidden"
          >
            ≡
          </button>
        </div>
      </div>
      {open && (
        <nav className="border-t border-line bg-white px-4 py-2 lg:hidden">
          {links.map((l) => (
            <Link
              key={l.label}
              href={l.href}
              onClick={() => setOpen(false)}
              className="block rounded-lg px-2 py-2.5 text-sm font-medium text-ink hover:bg-primaryPale"
            >
              {l.label}
            </Link>
          ))}
          <Link
            href="/login"
            onClick={() => setOpen(false)}
            className="block rounded-lg px-2 py-2.5 text-sm font-medium text-ink hover:bg-primaryPale"
          >
            Log In
          </Link>
        </nav>
      )}
    </header>
  );
}
