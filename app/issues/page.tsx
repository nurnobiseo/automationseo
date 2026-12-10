"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import DashboardShell from "../../components/DashboardShell";
import { Card, CardTitle, EmptyState, PageHead } from "../../components/ui";
import IssuesTable from "../../components/IssuesTable";
import { loadLastAudit, loadWebsites, type StoredWebsite } from "../../lib/audit";
import { authedFetch } from "../../lib/supabase";
import type { SeoIssue } from "../../lib/audit";

function IssuesInner() {
  const params = useSearchParams();
  const fixParam = params.get("fix");
  const [issues, setIssues] = useState<SeoIssue[]>([]);
  const [auditUrl, setAuditUrl] = useState<string | null>(null);
  const [websiteId, setWebsiteId] = useState<string | null>(null);

  useEffect(() => {
    const last = loadLastAudit();
    if (last) {
      setIssues(last.result.issues);
      setAuditUrl(last.url);
      const matchLocal = (sites: StoredWebsite[]) => {
        try {
          const origin = new URL(last.result.finalUrl).origin;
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
    }
  }, []);

  const shownIssues = fixParam === "auto" ? issues.filter((i) => i.fixType === "auto") : issues;

  return (
    <DashboardShell>
      <PageHead
        title={fixParam === "auto" ? "Bulk Auto-Fix" : "All Issues"}
        sub={
          auditUrl
            ? `Issues from the latest audit of ${auditUrl}. Fixes are labelled “Suggested fix” (rule-based) or “AI suggested fix” (written by OpenAI from a key saved in Settings) — review each one before applying.`
            : "Issues from your latest audit appear here. Run an audit first."
        }
      />
      <Card>
        <CardTitle>
          {fixParam === "auto" ? "Auto-Fixable Issues" : "All Issues"} ({shownIssues.length})
        </CardTitle>
        {issues.length === 0 ? (
          <EmptyState
            title="No issues to show"
            body="Run an audit first — detected issues will be listed here with their suggested fix and an Apply Fix button."
            actionHref="/audit"
            actionLabel="Run an audit"
          />
        ) : (
          <IssuesTable issues={shownIssues} websiteId={websiteId} />
        )}
      </Card>
      <p className="mt-4 text-xs text-muted">
        “Suggested fix” means a rule-based suggestion built from the page itself (title, H1,
        first paragraph, slug or filename). “AI suggested fix” means it was written by OpenAI
        using a key saved in Settings. Review fixes need a human decision and are never
        auto-applied.
      </p>
    </DashboardShell>
  );
}

export default function IssuesPage() {
  return (
    <Suspense>
      <IssuesInner />
    </Suspense>
  );
}
