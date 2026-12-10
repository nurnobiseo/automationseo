"use client";
import { useEffect, useState } from "react";
import DashboardShell from "../../components/DashboardShell";
import { Card, CardTitle, EmptyState, PageHead } from "../../components/ui";
import { authedFetch } from "../../lib/supabase";
import { loadAppliedFixes, markFixRolledBackLocal, type AppliedFixEntry } from "../../lib/fixlog";

export default function FixesPage() {
  const [fixes, setFixes] = useState<AppliedFixEntry[]>([]);
  const [rollingBack, setRollingBack] = useState<string | null>(null);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    setFixes(loadAppliedFixes());
  }, []);

  const rollback = async (fix: AppliedFixEntry) => {
    if (!fix.fixId) {
      setMsg("This fix has no saved fix ID (it was applied before fix records were saved), so it cannot be rolled back automatically. Edit the value back in WordPress directly.");
      return;
    }
    if (!fix.websiteId) {
      setMsg("This fix has no website ID saved, so the rollback endpoint cannot be reached. Reconnect the website and re-apply the fix to get a rollbackable record.");
      return;
    }
    setRollingBack(fix.fixId);
    setMsg("");
    try {
      const res = await authedFetch(`/api/websites/${fix.websiteId}/rollback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fixId: fix.fixId }),
      });
      const data = (await res.json()) as { ok?: boolean; rolledBack?: boolean; message?: string; error?: string };
      if (!res.ok || !data.ok) {
        setMsg(data.error || "The rollback failed. Nothing was changed.");
        return;
      }
      markFixRolledBackLocal(fix.fixId);
      setFixes((list) => list.map((f) => (f.fixId === fix.fixId ? { ...f, rolledBack: true } : f)));
      setMsg(data.message || "Fix rolled back.");
    } catch {
      setMsg("The rollback request failed. Nothing was changed.");
    } finally {
      setRollingBack(null);
    }
  };

  return (
    <DashboardShell>
      <PageHead
        title="Fix History & Rollback"
        sub="Every fix applied through AutomationSEO is listed here with its before and after values. Roll back any fix to restore the previous value."
      />
      {msg && <p className="mb-4 rounded-[12px] bg-amberSoft px-3 py-2 text-[13px] text-amber">{msg}</p>}
      <Card>
        <CardTitle>Applied Fixes ({fixes.length})</CardTitle>
        {fixes.length === 0 ? (
          <EmptyState
            title="No fixes applied yet"
            body="Apply a fix from the Audit or Issues page and it will be listed here with its before/after values — ready to roll back if needed."
            actionHref="/audit"
            actionLabel="Go to Audit"
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Fix</th>
                  <th>Page</th>
                  <th>Verified</th>
                  <th>When</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {fixes.map((f, i) => (
                  <tr key={(f.fixId || "local") + i}>
                    <td className="font-semibold text-ink">{f.type}</td>
                    <td className="max-w-[240px] truncate text-muted" title={f.page}>
                      {f.page.replace(/^https?:\/\//, "")}
                    </td>
                    <td>{f.verified ? "✓ Live page" : "Not yet confirmed"}</td>
                    <td className="whitespace-nowrap">{new Date(f.at).toLocaleString()}</td>
                    <td>
                      {f.rolledBack ? (
                        <span className="rounded-full bg-[#F1EEF7] px-2.5 py-0.5 text-[11px] font-semibold text-muted">
                          Rolled back
                        </span>
                      ) : (
                        <span className="rounded-full bg-greenSoft px-2.5 py-0.5 text-[11px] font-semibold text-green">
                          Applied
                        </span>
                      )}
                    </td>
                    <td>
                      {!f.rolledBack && f.fixId ? (
                        <button
                          onClick={() => void rollback(f)}
                          disabled={rollingBack === f.fixId}
                          className="whitespace-nowrap rounded-full border border-line px-3 py-1.5 text-[12px] font-semibold text-ink hover:bg-primaryPale disabled:opacity-50"
                        >
                          {rollingBack === f.fixId ? "Rolling back…" : "Roll back"}
                        </button>
                      ) : (
                        <span className="text-xs text-muted">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <p className="mt-4 text-xs leading-relaxed text-muted">
        Note: rollback calls the same WordPress REST endpoint that applied the fix, restores the
        saved before-value, and verifies it by reading the value back. Fixes applied while
        Supabase is not connected are stored locally only; their rollback needs the website to be
        connected and the fix record saved in Supabase.
      </p>
    </DashboardShell>
  );
}
