import Link from "next/link";
import TopNav from "../components/TopNav";
import { ScoreRing } from "../components/ui";

const PLATFORMS = ["WordPress", "Shopify", "BigCommerce", "Magento", "Wix", "Webflow"];

const FEATURES = [
  {
    icon: "◎",
    title: "Full Website Audit",
    body: "Scan your entire site and detect 50+ SEO, technical, and content issues.",
  },
  {
    icon: "✦",
    title: "AI-Powered Fixes",
    body: "Get smart, SEO-friendly solutions for every issue using advanced AI.",
  },
  {
    icon: "▤",
    title: "Bulk Auto-Fix",
    body: "Fix hundreds of issues across your site in one click.",
  },
  {
    icon: "▣",
    title: "All CMS Support",
    body: "Works with WordPress, Shopify, Wix, Webflow, Magento, BigCommerce and more.",
  },
  {
    icon: "↩",
    title: "Safe & Reversible",
    body: "Every change is backed up. Undo anytime with one click.",
  },
  {
    icon: "↗",
    title: "Reports & Insights",
    body: "Track your SEO health, fixes, and performance growth over time.",
  },
];

const STEPS = [
  { n: 1, title: "Connect Your Website", body: "Link your site (WordPress, Shopify, or any CMS)." },
  { n: 2, title: "Run an SEO Audit", body: "Scan and find all SEO issues instantly." },
  { n: 3, title: "Review & Auto-Fix", body: "Let AI generate and apply fixes in bulk." },
  { n: 4, title: "Grow Your Traffic", body: "Enjoy a healthier site, better rankings, and more traffic." },
];

const FIX_CHECKLIST = [
  "Optimize Title & Meta",
  "Add Missing Alt Text",
  "Fix Broken Links",
  "Add Schema Markup",
  "And 20+ More…",
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-page">
      <TopNav />

      {/* Hero */}
      <section className="hero-gradient">
        <div className="mx-auto grid max-w-[1200px] items-center gap-10 px-4 pb-14 pt-12 sm:px-6 lg:grid-cols-2 lg:pt-16">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-white px-3 py-1 text-[12px] font-semibold text-primary">
              <span aria-hidden>✦</span> AI-Powered SEO Automation
            </p>
            <h1 className="mt-5 text-[38px] font-extrabold leading-[1.08] tracking-tight text-ink sm:text-[52px]">
              Audit, Fix &amp; Optimize Your Website —{" "}
              <span className="text-primary">Automatically</span>
            </h1>
            <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-muted">
              Scan your website, detect SEO issues, and fix them in bulk with AI. Save time,
              improve rankings, and grow organic traffic — on autopilot.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                href="/dashboard"
                className="rounded-full bg-primary px-6 py-3 text-sm font-semibold text-white hover:bg-primaryDark"
              >
                Start Free →
              </Link>
              <Link
                href="/audit"
                className="rounded-full border border-line bg-white px-6 py-3 text-sm font-semibold text-ink hover:bg-primaryPale"
              >
                Run a Free Audit
              </Link>
            </div>
            <p className="mt-5 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-muted">
              <span>✓ No Credit Card</span>
              <span>✓ Set Up in 2 Minutes</span>
              <span>✓ Works with All CMS</span>
            </p>
          </div>

          {/* Hero card: SEO Health Score ring + fix checklist */}
          <div className="relative mx-auto w-full max-w-[440px]">
            <div className="absolute -right-2 -top-3 z-10 -rotate-2 rounded-full bg-green px-4 py-1.5 text-[12px] font-bold text-white shadow-pop">
              ✓ Auto-Fix with AI
            </div>
            <div className="rounded-[24px] border border-line bg-white p-6 shadow-pop">
              <div className="flex items-start gap-5">
                <div className="text-center">
                  <p className="text-[13px] font-semibold text-ink">SEO Health Score</p>
                  <ScoreRing score={92} size={130} label="Sample score" />
                </div>
                <ul className="mt-6 flex-1 space-y-2.5">
                  {FIX_CHECKLIST.map((f) => (
                    <li key={f} className="flex items-center gap-2 text-[13px] font-medium text-ink">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-greenSoft text-[11px] font-bold text-green">
                        ✓
                      </span>
                      {f}
                    </li>
                  ))}
                </ul>
              </div>
              <Link
                href="/audit"
                className="mt-6 block rounded-full bg-primary py-3 text-center text-sm font-semibold text-white hover:bg-primaryDark"
              >
                Fix All Issues →
              </Link>
              <p className="mt-2 text-center text-[11px] text-muted">
                The score above is a design sample — run a real audit to see your site&apos;s score.
              </p>
            </div>
          </div>
        </div>

        {/* Platforms */}
        <div className="mx-auto max-w-[1200px] px-4 pb-10 sm:px-6">
          <p className="text-center text-[12px] font-semibold uppercase tracking-wide text-muted">
            Works with All Major Platforms
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
            {PLATFORMS.map((p) => (
              <span
                key={p}
                className="rounded-full border border-line bg-white px-4 py-2 text-[13px] font-semibold text-ink shadow-card"
              >
                {p}
              </span>
            ))}
            <span className="rounded-full border border-line bg-white px-4 py-2 text-[13px] font-semibold text-primary shadow-card">
              + More
            </span>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6">
        <h2 className="text-center text-[28px] font-extrabold tracking-tight text-ink sm:text-[32px]">
          A Complete SEO Automation Platform
        </h2>
        <p className="mx-auto mt-2 max-w-xl text-center text-[15px] text-muted">
          Everything you need to audit, fix, and grow your website&apos;s SEO — powered by AI.
        </p>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="rounded-[20px] border border-line bg-white p-6 shadow-card">
              <span className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-primaryPale text-[20px] text-primary">
                {f.icon}
              </span>
              <h3 className="mt-4 text-[16px] font-bold text-ink">{f.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="mx-auto max-w-[1200px] px-4 pb-14 sm:px-6">
        <h2 className="text-center text-[28px] font-extrabold tracking-tight text-ink sm:text-[32px]">
          How It Works
        </h2>
        <p className="mt-2 text-center text-[15px] text-muted">
          Get your website fully optimized in 4 simple steps.
        </p>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s) => (
            <div key={s.n} className="rounded-[20px] border border-line bg-white p-6 text-center shadow-card">
              <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-primary text-[15px] font-bold text-white">
                {s.n}
              </span>
              <h3 className="mt-4 text-[15px] font-bold text-ink">{s.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{s.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA banner */}
      <section className="mx-auto max-w-[1200px] px-4 pb-16 sm:px-6">
        <div className="flex flex-col items-start justify-between gap-6 rounded-[24px] bg-sidebar p-8 text-white sm:flex-row sm:items-center">
          <div>
            <h2 className="text-[24px] font-extrabold tracking-tight">Ready to Automate Your Website SEO?</h2>
            <p className="mt-1.5 max-w-lg text-sm text-white/70">
              Join businesses and agencies that save time, fix SEO issues faster, and grow organic
              traffic with AutomationSEO.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/dashboard"
              className="rounded-full bg-primary px-6 py-3 text-sm font-semibold text-white hover:bg-primaryLight"
            >
              Start Free →
            </Link>
            <Link
              href="/pricing"
              className="rounded-full border border-white/30 px-6 py-3 text-sm font-semibold text-white hover:bg-white/10"
            >
              View Pricing
            </Link>
          </div>
        </div>
        <p className="mt-6 text-center text-xs text-muted">
          AutomationSEO — real audits of live pages. No demo data, no fake scores. Free plan: 1
          website, full audit + auto-fixes. No card, no trial.
        </p>
      </section>
    </div>
  );
}
