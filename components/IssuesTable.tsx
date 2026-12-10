"use client";
import { useMemo, useState } from "react";
import { authedFetch } from "../lib/supabase";
import type { SeoIssue } from "../lib/audit";
import { CategoryBadge, FixTypeBadge, SeverityBadge } from "./ui";
import { recordAppliedFix } from "../lib/fixlog";

export type ApplyState = Record<string, "idle" | "working" | "done" | "error">;

/**
 * Issues table with per-issue Apply Fix and Fix All (auto issues only).
 * Apply requires a connected WordPress website (websiteId). When no website
 * is connected, the buttons explain that honestly instead of faking a fix.
 */
export default function IssuesTable({
  issues,
  websiteId,
  onApplied,
}: {
  issues: SeoIssue[];
  websiteId: string | null;
  onApplied?: () => void;
}) {
  const [category, setCategory] = useState("All");
  const [fixFilter, setFixFilter] = useState("All");
  const [states, setStates] = useState<ApplyState>({});
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [bulkMsg, setBulkMsg] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);

  const categories = useMemo(() => ["All", ...Array.from(new Set(issues.map((i) => i.category)))], [issues]);
  const visible = issues.filter(
    (i) =>
      (category === "All" || i.category === category) &&
      (fixFilter === "All" || i.fixType === fixFilter),
  );
  const autoIssues = issues.filter((i) => i.fixType === "auto" && i.suggestedFix);

  const applyOne = async (issue: SeoIssue): Promise<boolean> => {
    if (!websiteId) {
      setMessages((m) => ({
        ...m,
        [issue.id]: "No website connected. Connect the WordPress site on the Websites page first — nothing was changed.",
      }));
      return false;
    }
    setStates((s) => ({ ...s, [issue.id]: "working" }));
    setMessages((m) => ({ ...m, [issue.id]: "" }));
    try {
      const res = await authedFetch(`/api/websites/${websiteId}/apply-fix`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ issueId: issue.id, issue }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        applied?: boolean;
        verified?: boolean;
        fixId?: string | null;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setStates((s) => ({ ...s, [issue.id]: "error" }));
        setMessages((m) => ({ ...m, [issue.id]: data.error || "The fix could not be applied." }));
        return false;
      }
      if (!data.applied) {
        setStates((s) => ({ ...s, [issue.id]: "done" }));
        setMessages((m) => ({ ...m, [issue.id]: data.message || "No change was needed for this issue." }));
        return true;
      }
      recordAppliedFix({
        fixId: data.fixId ?? null,
        issueId: issue.id,
        websiteId,
        page: issue.page,
        type: issue.type,
        verified: data.verified ?? false,
        rolledBack: false,
        at: new Date().toISOString(),
      });
      setStates((s) => ({ ...s, [issue.id]: "done" }));
      setMessages((m) => ({ ...m, [issue.id]: data.message || "Fix applied." }));
      onApplied?.();
      return true;
    } catch {
      setStates((s) => ({ ...s, [issue.id]: "error" }));
      setMessages((m) => ({ ...m, [issue.id]: "The request failed. Nothing was changed." }));
      return false;
    }
  };

  const fixAll = async () => {
    if (!websiteId) {
      setBulkMsg("No website connected. Connect the WordPress site on the Websites page first — nothing was changed.");
      return;
    }
    setBulkBusy(true);
    setBulkMsg("");
    let okCount = 0;
    let failCount = 0;
    for (const issue of autoIssues) {
      if (states[issue.id] === "done") continue;
      const ok = await applyOne(issue);
      if (ok) okCount++;
      else failCount++;
    }
    setBulkBusy(false);
    setBulkMsg(
      `Fix All finished: ${okCount} applied, ${failCount} failed. Re-run the audit to confirm the fixes on the live pages.`,
    );
    onApplied?.();
  };

  if (issues.length === 0) {
    return <p className="px-5 pb-5 pt-2 text-sm text-muted">No issues found — nothing to fix.</p>;
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 px-5 pb-3 pt-4">
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-full border border-line bg-white px-3 py-1.5 text-[13px]"
        >
          {categories.map((c) => (
            <option key={c} value={c}>
              {c === "All" ? "All categories" : c}
            </option>
          ))}
        </select>
        <select
          value={fixFilter}
          onChange={(e) => setFixFilter(e.target.value)}
          className="rounded-full border border-line bg-white px-3 py-1.5 text-[13px]"
        >
          <option value="All">All fix types</option>
          <option value="auto">Auto fix</option>
          <option value="review">Review</option>
          <option value="manual">Manual</option>
        </select>
        <button
          onClick={() => void fixAll()}
          disabled={bulkBusy || autoIssues.length === 0}
          className="ml-auto rounded-full bg-primary px-4 py-2 text-[13px] font-semibold text-white hover:bg-primaryDark disabled:opacity-50"
        >
          {bulkBusy ? "Fixing..." : `Fix All Auto (${autoIssues.length})`}
        </button>
      </div>
      {bulkMsg && <p className="px-5 pb-3 text-[13px] font-medium text-ink">{bulkMsg}</p>}
      {!websiteId && (
        <p className="mx-5 mb-3 rounded-[12px] bg-amberSoft px-3 py-2 text-[13px] text-amber">
          No WordPress website is connected for this audit, so Apply Fix is unavailable. Fixes are
          applied to the live site only after you connect it — nothing is faked.
        </p>
      )}
      <div className="overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>Issue</th>
              <th>Page</th>
              <th>Category</th>
              <th>Severity</th>
              <th>Fix</th>
              <th>Suggested fix</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {visible.map((i) => (
              <tr key={i.id}>
                <td>
                  <span className="font-semibold text-ink">{i.type}</span>
                  <span className="block max-w-[320px] text-xs text-muted">{i.detail}</span>
                  {messages[i.id] && (
                    <span
                      className={`mt-1 block text-xs font-medium ${
                        states[i.id] === "error" ? "text-red" : "text-green"
                      }`}
                    >
                      {messages[i.id]}
                    </span>
                  )}
                </td>
                <td className="max-w-[220px] truncate text-muted" title={i.page}>
                  {i.page.replace(/^https?:\/\//, "")}
                </td>
                <td>
                  <CategoryBadge category={i.category} />
                </td>
                <td>
                  <SeverityBadge severity={i.severity} />
                </td>
                <td>
                  <FixTypeBadge fixType={i.fixType} />
                </td>
                <td className="max-w-[280px] text-xs text-muted">
                  {i.suggestedFix ? (
                    <>
                      <span className="font-semibold text-ink">
                        {i.suggestedFixSource === "ai" ? "AI suggested fix: " : "Suggested fix: "}
                      </span>
                      {i.suggestedFix}
                    </>
                  ) : (
                    (i.meta?.guidance as string) || "Needs a human decision — see the detail."
                  )}
                </td>
                <td className="whitespace-nowrap">
                  {i.fixType === "auto" && i.suggestedFix ? (
                    <button
                      onClick={() => void applyOne(i)}
                      disabled={states[i.id] === "working" || states[i.id] === "done"}
                      className="rounded-full bg-primary px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-primaryDark disabled:opacity-50"
                    >
                      {states[i.id] === "working"
                        ? "Applying…"
                        : states[i.id] === "done"
                          ? "✓ Applied"
                          : "Apply Fix"}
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
      {visible.length === 0 && (
        <p className="px-5 pb-5 pt-2 text-sm text-muted">No issues match these filters.</p>
      )}
    </div>
  );
}
