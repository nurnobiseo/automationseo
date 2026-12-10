"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import DashboardShell from "../../components/DashboardShell";
import { Card, CardTitle, Donut, EmptyState, ScoreRing, StatCard } from "../../components/ui";
import { getCurrentUser } from "../../lib/supabase";
import { loadAppliedFixes } from "../../lib/fixlog";
import { loadAuditHistory, loadLastAudit, type StoredAudit } from "../../lib/audit";

const CATEGORY_COLORS: { label: string; color: string }[] = [
  { label: "Meta Tags", color: "#7C3AED" },
  { label: "Content", color: "#2563EB" },
  { label: "Images (Alt)", color: "#16A34A" },
  { label: "Technical SEO", color: "#D97706" },
  { label: "Schema", color: "#DB2777" },
  { label: "Links", color: "#64748B" },
];

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

export default function DashboardPage() {
  const [name, setName] = useState<string>("");
  const [audit, setAudit] = useState<StoredAudit | null>(null);
  const [history, setHistory] = useState<StoredAudit[]>([]);
  const [fixedCount, setFixedCount] = useState(0);
  const [pagesOptimized, setPagesOptimized] = useState(0);

  useEffect(() => {
    setAudit(loadLastAudit());
    setHistory(loadAuditHistory());
    const fixes = loadAppliedFixes().filter((f) => !f.rolledBack);
    setFixedCount(fixes.length);
    setPagesOptimized(new Set(fixes.map((f) => f.page)).size);
    getCurrentUser().then((u) => {
      if (u?.email) setName(u.email.split("@")[0]);
      else if (u?.user_metadata?.full_name) setName(String(u.user_metadata.full_name).split(" ")[0]);
    });
  }, []);

  const hasAudit = audit !== null;
  const issues = audit?.result.issues ?? [];
  const donutSegments = CATEGORY_COLORS.map((c) => ({
    label: c.label,
    color: c.color,
    value: audit ? audit.result.summary.byCategory[c.label as keyof typeof audit.result.summary.byCategory] || 0 : 0,
  }));
  const totalIssues = audit?.result.summary.totalIssues ?? 0;
  const fixedPct = totalIssues > 0 ? Math.round((fixedCount / totalIssues) * 100) : 0;

  // Health score trend: real audit history only (oldest → newest).
  const trend = [...history].reverse();
  const trendMax = 100;

  return (
    <DashboardShell>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-extrabold tracking-tight text-ink">
            {greeting()}, {name || "there"}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {hasAudit
              ? `Your last audit of ${audit.url} found ${totalIssues} issue${totalIssues === 1 ? "" : "s"} — ${fixedCount} fixed so far.`
              : "No audit yet — connect a website and run your first audit to see your SEO health here."}
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/audit"
            className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-primaryDark"
          >
            Run New Audit
          </Link>
          <Link
            href="/websites"
            className="rounded-full border border-line bg-white px-5 py-2.5 text-sm font-semibold text-ink hover:bg-primaryPale"
          >
            Connect Website
          </Link>
        </div>
      </div>

      {!hasAudit ? (
        <Card className="mt-6">
          <EmptyState
            title="No audit yet"
            body="Your dashboard is empty because no website has been audited. Connect a WordPress site (or paste any website link) and run your first real audit — the score, issues and fixes will appear here."
            actionHref="/audit"
            actionLabel="Run your first audit"
          />
        </Card>
      ) : (
        <>
          {/* Stat cards */}
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="flex items-center gap-4 p-5">
              <ScoreRing score={audit.score} size={92} stroke={9} />
              <div>
                <p className="text-[13px] font-medium text-muted">SEO Health Score</p>
                <p className="mt-1 text-[13px] font-semibold text-ink">Grade {audit.grade}</p>
                <p className="text-xs text-muted">{audit.pagesCrawled} pages crawled</p>
              </div>
            </Card>
            <StatCard label="Issues Detected" value={String(totalIssues)} />
            <StatCard label="Issues Fixed" value={String(fixedCount)} />
            <StatCard label="Pages Optimized" value={String(pagesOptimized)} />
          </div>

          {/* Website overview + trend */}
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <Card>
              <CardTitle>Website Overview</CardTitle>
              <div className="flex items-center gap-4 px-5 pb-5 pt-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px] bg-primaryPale text-lg font-bold text-primary">
                  {audit.url.replace(/^https?:\/\//, "").charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-ink">{audit.url}</p>
                  <p className="text-xs text-muted">
                    Audited {new Date(audit.at).toLocaleString()} · {audit.pagesCrawled} pages ·{" "}
                    {audit.autoFixable} auto-fixable
                  </p>
                </div>
              </div>
              <div className="flex gap-2 px-5 pb-5">
                <a
                  href={audit.url}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-full border border-line px-4 py-2 text-[13px] font-semibold text-ink hover:bg-primaryPale"
                >
                  View Site ↗
                </a>
                <Link
                  href="/issues"
                  className="rounded-full bg-primary px-4 py-2 text-[13px] font-semibold text-white hover:bg-primaryDark"
                >
                  View Issues
                </Link>
              </div>
            </Card>

            <Card>
              <CardTitle>Health Score Trend</CardTitle>
              {trend.length < 2 ? (
                <p className="px-5 pb-5 pt-2 text-sm text-muted">
                  Only one audit so far (score {audit.score}). Run another audit after fixing
                  issues and the trend will appear here.
                </p>
              ) : (
                <div className="px-5 pb-5 pt-2">
                  <div className="flex h-[120px] items-end gap-2">
                    {trend.slice(-10).map((t, i) => (
                      <div key={t.at + i} className="flex flex-1 flex-col items-center gap-1">
                        <span className="text-[11px] font-bold text-ink tnum">{t.score}</span>
                        <div
                          className="w-full rounded-t-md bg-primary/80"
                          style={{ height: `${Math.max((t.score / trendMax) * 84, 4)}px` }}
                          title={`${t.url} — ${t.score}`}
                        />
                        <span className="text-[10px] text-muted">
                          {new Date(t.at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                        </span>
                      </div>
                    ))}
                  </div>
                  <p className="mt-2 text-xs text-muted">
                    Real scores from your {trend.length} audits — newest on the right.
                  </p>
                </div>
              )}
            </Card>
          </div>

          {/* Donut + auto-fix progress */}
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <Card>
              <CardTitle>SEO Issues by Category</CardTitle>
              <div className="flex flex-wrap items-center gap-6 px-5 pb-5 pt-3">
                <Donut segments={donutSegments} total={totalIssues} />
                <ul className="space-y-2">
                  {donutSegments.map((s) => (
                    <li key={s.label} className="flex items-center gap-2 text-[13px]">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
                      <span className="text-ink">{s.label}</span>
                      <span className="tnum ml-auto font-bold text-ink">{s.value}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </Card>

            <Card>
              <CardTitle>Auto-Fix Progress</CardTitle>
              <div className="flex items-center gap-5 px-5 pb-5 pt-3">
                <ScoreRing score={fixedPct} size={110} stroke={10} label="fixed" />
                <div className="text-sm">
                  <p className="font-semibold text-ink">
                    {fixedCount} of {totalIssues} issues fixed
                  </p>
                  <p className="mt-1 text-muted">
                    {audit.autoFixable} auto-fixable issues in the latest audit.
                  </p>
                  <Link
                    href="/issues?fix=auto"
                    className="mt-3 inline-block rounded-full bg-primary px-4 py-2 text-[13px] font-semibold text-white hover:bg-primaryDark"
                  >
                    Fix All Auto-Fixable →
                  </Link>
                </div>
              </div>
            </Card>
          </div>

          {/* Recent issues + recommendations */}
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <Card>
              <CardTitle right={<Link href="/issues" className="text-[13px] font-semibold text-primary">View All →</Link>}>
                Recent Issues
              </CardTitle>
              <ul className="px-5 pb-5 pt-2">
                {issues.slice(0, 5).map((i) => (
                  <li key={i.id} className="flex items-start gap-2 border-b border-line/60 py-2.5 text-[13px] last:border-b-0">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-redSoft text-[11px] font-bold text-red">
                      !
                    </span>
                    <span className="min-w-0">
                      <span className="font-semibold text-ink">{i.type}</span>
                      <span className="block truncate text-muted">{i.page}</span>
                    </span>
                    <span className="ml-auto shrink-0 rounded-full bg-amberSoft px-2 py-0.5 text-[11px] font-semibold text-amber">
                      {i.severity}
                    </span>
                  </li>
                ))}
                {issues.length === 0 && (
                  <li className="py-3 text-sm text-muted">No issues found in the latest audit.</li>
                )}
              </ul>
            </Card>

            <Card>
              <CardTitle>Top Recommendations</CardTitle>
              <ul className="px-5 pb-5 pt-2">
                {issues
                  .filter((i) => i.fixType === "auto")
                  .slice(0, 4)
                  .map((i) => (
                    <li key={i.id} className="flex items-center gap-2 border-b border-line/60 py-2.5 text-[13px] last:border-b-0">
                      <span className="min-w-0 flex-1 truncate font-medium text-ink">{i.type} — {i.page.replace(/^https?:\/\//, "")}</span>
                      <Link href="/issues" className="shrink-0 text-[12px] font-semibold text-primary">
                        Apply Fix →
                      </Link>
                    </li>
                  ))}
                {issues.filter((i) => i.fixType === "auto").length === 0 && (
                  <li className="py-3 text-sm text-muted">
                    No auto-fixable issues right now. Run a new audit after your next fix round.
                  </li>
                )}
              </ul>
            </Card>
          </div>
        </>
      )}
    </DashboardShell>
  );
}
