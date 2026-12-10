"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

const LINKS = [
  { href: "/audit", label: "Free audit" },
  { href: "/history", label: "Audit history" },
  { href: "/pricing", label: "Pricing — Free" },
  { href: "/login", label: "Log in" },
  { href: "/signup", label: "Sign up free" },
];

/** Mobile hamburger menu. Visible only below the md breakpoint; the panel
 *  drops down as a white rounded card under the header. */
export default function MobileNav() {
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
        aria-expanded={open}
        aria-label={open ? "Close menu" : "Open menu"}
        onClick={() => setOpen((v) => !v)}
        className="ml-auto flex min-h-[44px] items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-semibold text-ink shadow-sm md:hidden"
      >
        <span aria-hidden className="text-lg leading-none">
          ≡
        </span>
        Menu
      </button>
      {open && (
        <nav className="absolute inset-x-4 top-full z-50 mt-2 overflow-hidden rounded-[20px] bg-white shadow-lg md:hidden">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
              className="flex min-h-[44px] items-center border-b border-line/60 px-4 py-2.5 text-sm font-medium text-ink last:border-b-0 hover:bg-card"
            >
              {l.label}
            </Link>
          ))}
        </nav>
      )}
    </>
  );
}
