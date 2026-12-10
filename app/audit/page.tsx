"use client";
import { useEffect, useState } from "react";
import DashboardShell from "../../components/DashboardShell";
import { Card, CardTitle, EmptyState, GradeBadge, PageHead, ScoreRing } from "../../components/ui";
import IssuesTable from "../../components/IssuesTable";
import { authedFetch } from "../../lib/supabase";
import {
  issuesToCsv,
  loadLastAudit,
  loadWebsites,
  saveLastAudit,
  type AuditResult,
  type StoredWebsite,
} from "../../lib/audit";

function csvDownload(result: AuditResult) {
  const blob = new Blob([issuesToCsv(result)], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `automationseo-audit-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export default function AuditPage() {
  const [url, setUrl] = useState("");
  const [maxPages, setMaxPages] = useState(20);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [result, setResult] = useState<AuditResult | null>(null);
  const [websiteId, setWebsiteId] = useState<string | null>(null);
  const [fixRefresh, setFixRefresh] = useState(0);

  useEffect(() => {
    const last = loadLastAudit();
    if (last) {
      setResult(last.result);
      setUrl(last.url);
    }
  }, []);

  // Match the audited site to a connected website (for Apply Fix).
  useEffect(() => {
    if (!result) return;
    const matchLocal = (sites: StoredWebsite[]) => {
      try {
        const origin = new URL(result.finalUrl).origin;
        const hit = sites.find((s) => {
          try {
            return new URL(s.url).origin === origin;
          } catch {
            return false;
          }
        });
        if (hit) setWebsiteId(hit.id);
      } catch {
        /* ignore */
      }
    };
    matchLocal(loadWebsites());
    void authedFetch("/api/websites")
      .then((r) => r.json())
      .then((d: { ok?: boolean; websites?: { id: string; url: string }[] }) => {
        if (d.ok && d.websites) {
          matchLocal(d.websites.map((w) => ({ id: w.id, url: w.url, cms: "", seoPlugin: "", connectedAt: "" })));
        }
      })
      .catch(() => undefined);
  }, [result]);

  const run = async () => {
    const target = url.trim();
    if (!target) {
      setMsg("Enter a website link first.");
      return;
    }
    setBusy(true);
    setMsg("");
    setResult(null);
    setWebsiteId(null);
    try {
      const res = await fetch("/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: target, maxPages }),
      });
      const data = (await res.json()) as AuditResult | { ok: false; error: string };
      if (!res.ok || !("ok" in data) || !data.ok) {
        setMsg(("error" in data && data.error) || "The audit could not run. Try again.");
        return;
      }
      setResult(data as AuditResult);
      saveLastAudit(data as AuditResult);
    } catch {
      setMsg("The audit request failed. Check the link and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <DashboardShell>
      <PageHead
        title="SEO Audit"
        sub="Paste any website link. AutomationSEO crawls up to 50 pages live, detects real SEO issues, and suggests a fix for each one. No demo data — every number comes from the live pages."
      />

      <Card className="p-5">
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://example.com"
            onKeyDown={(e) => {
              if (e.key === "Enter") void run();
            }}
            className="min-w-0 flex-1 rounded-full border border-line bg-white px-4 py-3"
          />
          <div className="flex items-center gap-2">
            <label className="whitespace-nowrap text-[13px] font-medium text-muted">Pages</label>
            <select
              value={maxPages}
              onChange={(e) => setMaxPages(Number(e.target.value))}
              className="rounded-full border border-line bg-white px-3 py-2.5 text-[13px]"
            >
              <option value={5}>5</option>
              <option value={10}>10</option>
              <option value={20}>20</option>
              <option value={50}>50</option>
            </select>
            <button
              onClick={() => void run()}
              disabled={busy}
              className="whitespace-nowrap rounded-full bg-primary px-6 py-3 text-sm font-semibold text-white hover:bg-primaryDark disabled:opacity-50"
            >
              {busy ? "Auditing…" : "Run Audit"}
            </button>
          </div>
        </div>
        {msg && <p className="mt-3 text-sm font-medium text-red">{msg}</p>}
        {busy && (
          <p className="mt-3 text-sm text-muted">
            Crawling the site live — this can take up to a minute for larger sites.
          </p>
        )}
      </Card>

      {!result && !busy && (
        <Card className="mt-4">
          <EmptyState
            title="No audit yet"
            body="Run your first audit above. The score, crawled pages and every issue will appear here — all read from the live site."
          />
        </Card>
      )}

      {result && (
        <>
          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            <Card className="flex items-center gap-4 p-5">
              <ScoreRing score={result.score} size={100} stroke={9} />
              <div>
                <GradeBadge grade={result.grade} />
                <p className="mt-2 text-[13px] text-muted">{result.gradeLabel}</p>
                <p className="text-xs text-muted">
                  {result.pagesCrawled} pages · {Math.round(result.durationMs / 1000)}s
                </p>
              </div>
            </Card>
            <Card className="p-5">
              <p className="text-[13px] font-medium text-muted">Issues found</p>
              <p className="tnum mt-2 text-[28px] font-bold leading-none text-ink">
                {result.summary.totalIssues}
              </p>
              <p className="mt-2 text-xs text-muted">
                {result.summary.autoFixable} auto-fixable · {result.summary.reviewFixable} need review ·{" "}
                {result.summary.manualFixable} manual
              </p>
              <p className="mt-1 text-xs text-muted">
                High {result.summary.bySeverity.High} · Medium {result.summary.bySeverity.Medium} · Low{" "}
                {result.summary.bySeverity.Low}
              </p>
            </Card>
            <Card className="p-5">
              <p className="text-[13px] font-medium text-muted">Audited site</p>
              <p className="mt-2 break-all text-sm font-semibold text-ink">{result.finalUrl}</p>
              <p className="mt-1 text-xs text-muted">
                Checked {new Date(result.fetchedAt).toLocaleString()}
              </p>
              <button
                onClick={() => csvDownload(result)}
                className="mt-3 rounded-full border border-line px-4 py-2 text-[13px] font-semibold text-ink hover:bg-primaryPale"
              >
                Download CSV
              </button>
            </Card>
          </div>

          <Card className="mt-4">
            <CardTitle>Crawled Pages ({result.pages.length})</CardTitle>
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Page</th>
                    <th>Status</th>
                    <th>Title</th>
                    <th>H1</th>
                    <th>Words</th>
                    <th>Images missing alt</th>
                    <th className="num">TTFB</th>
                  </tr>
                </thead>
                <tbody>
                  {result.pages.map((p) => (
                    <tr key={p.url}>
                      <td className="max-w-[260px] truncate text-muted" title={p.url}>
                        {p.url.replace(/^https?:\/\//, "")}
                      </td>
                      <td className="tnum">{p.status}</td>
                      <td className="max-w-[220px] truncate">{p.title || <span className="text-red">Missing</span>}</td>
                      <td className="tnum">{p.h1Count}</td>
                      <td className="tnum">{p.wordCount}</td>
                      <td className="tnum">
                        {p.imagesMissingAlt > 0 ? (
                          <span className="font-semibold text-red">
                            {p.imagesMissingAlt} / {p.images}
                          </span>
                        ) : (
                          `0 / ${p.images}`
                        )}
                      </td>
                      <td className="num">{p.ttfbMs} ms</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="mt-4">
            <CardTitle>
              Issues &amp; Auto-Fix ({result.issues.length})
            </CardTitle>
            <IssuesTable
              key={fixRefresh}
              issues={result.issues}
              websiteId={websiteId}
              onApplied={() => setFixRefresh((v) => v + 1)}
            />
          </Card>
        </>
      )}
    </DashboardShell>
  );
}
