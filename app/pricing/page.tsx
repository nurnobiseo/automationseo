import Link from "next/link";
import TopNav from "../../components/TopNav";

const FREE_FEATURES = [
  "1 website",
  "Full multi-page audit (up to 50 pages)",
  "All issue types detected",
  "Rule-based suggested fixes",
  "Bulk auto-fix on WordPress",
  "Fix history + rollback",
  "CSV export",
];

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-page">
      <TopNav />
      <div className="mx-auto max-w-[1100px] px-4 py-14 sm:px-6">
        <h1 className="text-center text-[32px] font-extrabold tracking-tight text-ink sm:text-[38px]">
          Pricing — Free to Start
        </h1>
        <p className="mx-auto mt-2 max-w-xl text-center text-[15px] text-muted">
          The Free plan is the real product — full audit and auto-fixes, no card, no trial. Paid
          plans are coming soon and are not sold yet.
        </p>

        <div className="mx-auto mt-10 grid max-w-[900px] gap-5 md:grid-cols-3">
          {/* Free */}
          <div className="rounded-[20px] border-2 border-primary bg-white p-6 shadow-card">
            <p className="text-[13px] font-bold uppercase tracking-wide text-primary">Free</p>
            <p className="mt-2 text-[34px] font-extrabold leading-none text-ink">
              $0 <span className="text-[15px] font-medium text-muted">/ forever</span>
            </p>
            <p className="mt-2 text-sm text-muted">For trying AutomationSEO on one site.</p>
            <ul className="mt-5 space-y-2.5">
              {FREE_FEATURES.map((f) => (
                <li key={f} className="flex items-start gap-2 text-sm text-ink">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-greenSoft text-[11px] font-bold text-green">✓</span>
                  {f}
                </li>
              ))}
            </ul>
            <Link
              href="/dashboard"
              className="mt-6 block rounded-full bg-primary py-3 text-center text-sm font-semibold text-white hover:bg-primaryDark"
            >
              Start Free →
            </Link>
            <p className="mt-2 text-center text-xs text-muted">No card. No trial. Free forever.</p>
          </div>

          {/* Pro — coming soon */}
          <div className="rounded-[20px] border border-line bg-white p-6 shadow-card">
            <p className="text-[13px] font-bold uppercase tracking-wide text-muted">Pro</p>
            <p className="mt-2 text-[34px] font-extrabold leading-none text-ink">
              Coming soon
            </p>
            <p className="mt-2 text-sm text-muted">For agencies managing several sites.</p>
            <ul className="mt-5 space-y-2.5 text-sm text-muted">
              <li>· Up to 10 websites</li>
              <li>· Scheduled audits</li>
              <li>· White-label reports</li>
              <li>· Team access</li>
            </ul>
            <span className="mt-6 block rounded-full bg-[#F1EEF7] py-3 text-center text-sm font-semibold text-muted">
              Not available yet
            </span>
          </div>

          {/* Agency — coming soon */}
          <div className="rounded-[20px] border border-line bg-white p-6 shadow-card">
            <p className="text-[13px] font-bold uppercase tracking-wide text-muted">Agency</p>
            <p className="mt-2 text-[34px] font-extrabold leading-none text-ink">
              Coming soon
            </p>
            <p className="mt-2 text-sm text-muted">For teams running SEO at scale.</p>
            <ul className="mt-5 space-y-2.5 text-sm text-muted">
              <li>· Unlimited websites</li>
              <li>· API access</li>
              <li>· Priority support</li>
              <li>· Custom integrations</li>
            </ul>
            <span className="mt-6 block rounded-full bg-[#F1EEF7] py-3 text-center text-sm font-semibold text-muted">
              Not available yet
            </span>
          </div>
        </div>

        <p className="mt-8 text-center text-xs text-muted">
          Pro and Agency are shown for the roadmap only. There is no checkout, no trial and no
          charge anywhere on this site.
        </p>
      </div>
    </div>
  );
}
