export type Severity = "High" | "Medium" | "Low";
export type FixType = "auto" | "review" | "manual";
export type IssueCategory =
  | "Meta Tags"
  | "Content"
  | "Images (Alt)"
  | "Technical SEO"
  | "Schema"
  | "Links";

export interface SeoIssue {
  id: string;
  page: string;
  type: string;
  category: IssueCategory;
  severity: Severity;
  detail: string;
  fixType: FixType;
  /** Rule-based suggested fix. Labelled "Suggested fix" in the UI — never "AI-generated". */
  suggestedFix?: string;
  /**
   * Which generator produced suggestedFix: "rule" (default) or "ai" (only
   * when the user's own OpenAI key generated it). The UI labels "ai" fixes
   * "AI suggested fix" and everything else "Suggested fix".
   */
  suggestedFixSource?: "rule" | "ai";
  /** Extra data the apply-fix flow needs (e.g. image src, post slug). */
  meta?: Record<string, string>;
}

export interface AuditedPage {
  url: string;
  status: number;
  title: string | null;
  description: string | null;
  h1Count: number;
  h1Text: string | null;
  wordCount: number;
  images: number;
  imagesMissingAlt: number;
  internalLinks: number;
  externalLinks: number;
  ttfbMs: number;
}

export interface AuditSummary {
  totalIssues: number;
  byCategory: Record<IssueCategory, number>;
  bySeverity: Record<Severity, number>;
  autoFixable: number;
  reviewFixable: number;
  manualFixable: number;
  pagesCrawled: number;
}

export interface AuditResult {
  ok: true;
  url: string;
  finalUrl: string;
  score: number;
  grade: string;
  gradeLabel: string;
  pagesCrawled: number;
  pages: AuditedPage[];
  issues: SeoIssue[];
  summary: AuditSummary;
  fetchedAt: string;
  durationMs: number;
}

export function gradeFor(score: number): { grade: string; label: string } {
  if (score >= 90) return { grade: "A", label: "Excellent — this site is in strong SEO shape" };
  if (score >= 75) return { grade: "B", label: "Good — a few issues to fix" };
  if (score >= 60) return { grade: "C", label: "Needs work — issues are holding rankings back" };
  if (score >= 40) return { grade: "D", label: "Poor — most pages have SEO problems" };
  return { grade: "F", label: "Bad — start with titles, descriptions and headings" };
}

const CATEGORIES: IssueCategory[] = [
  "Meta Tags",
  "Content",
  "Images (Alt)",
  "Technical SEO",
  "Schema",
  "Links",
];

export function emptySummary(pagesCrawled: number): AuditSummary {
  const byCategory = {} as Record<IssueCategory, number>;
  for (const c of CATEGORIES) byCategory[c] = 0;
  return {
    totalIssues: 0,
    byCategory,
    bySeverity: { High: 0, Medium: 0, Low: 0 },
    autoFixable: 0,
    reviewFixable: 0,
    manualFixable: 0,
    pagesCrawled,
  };
}

export function summarize(issues: SeoIssue[], pagesCrawled: number): AuditSummary {
  const s = emptySummary(pagesCrawled);
  s.totalIssues = issues.length;
  for (const i of issues) {
    s.byCategory[i.category] = (s.byCategory[i.category] || 0) + 1;
    s.bySeverity[i.severity] = (s.bySeverity[i.severity] || 0) + 1;
    if (i.fixType === "auto") s.autoFixable++;
    else if (i.fixType === "review") s.reviewFixable++;
    else s.manualFixable++;
  }
  return s;
}

function csvCell(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return "";
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function issuesToCsv(result: AuditResult): string {
  const lines = [
    `AutomationSEO audit for ${result.finalUrl}`,
    `Score,${result.score}/100,Grade,${result.grade},Pages crawled,${result.pagesCrawled},Checked,${result.fetchedAt}`,
    "",
    "Page,Issue,Category,Severity,Fix type,Detail,Suggested fix",
  ];
  for (const i of result.issues) {
    lines.push(
      [i.page, i.type, i.category, i.severity, i.fixType, i.detail, i.suggestedFix ?? ""]
        .map(csvCell)
        .join(","),
    );
  }
  return lines.join("\n");
}

/* ---------- localStorage: last audit + connected websites (client-side) ---------- */

export interface StoredAudit {
  url: string;
  score: number;
  grade: string;
  pagesCrawled: number;
  totalIssues: number;
  autoFixable: number;
  at: string;
  result: AuditResult;
}

const AUDIT_KEY = "automationseo-last-audit";
const HISTORY_KEY = "automationseo-audit-history";

export function saveLastAudit(result: AuditResult): void {
  try {
    const entry: StoredAudit = {
      url: result.finalUrl,
      score: result.score,
      grade: result.grade,
      pagesCrawled: result.pagesCrawled,
      totalIssues: result.summary.totalIssues,
      autoFixable: result.summary.autoFixable,
      at: result.fetchedAt,
      result,
    };
    localStorage.setItem(AUDIT_KEY, JSON.stringify(entry));
    const raw = localStorage.getItem(HISTORY_KEY);
    const list = raw ? (JSON.parse(raw) as StoredAudit[]) : [];
    const deduped = [
      entry,
      ...list.filter((e) => e.url !== entry.url),
    ].slice(0, 20);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(deduped));
  } catch {
    /* history is best-effort */
  }
}

export function loadLastAudit(): StoredAudit | null {
  try {
    const raw = localStorage.getItem(AUDIT_KEY);
    return raw ? (JSON.parse(raw) as StoredAudit) : null;
  } catch {
    return null;
  }
}

export function loadAuditHistory(): StoredAudit[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? (JSON.parse(raw) as StoredAudit[]) : [];
  } catch {
    return [];
  }
}

export function clearAuditHistory(): void {
  try {
    localStorage.removeItem(AUDIT_KEY);
    localStorage.removeItem(HISTORY_KEY);
  } catch {
    /* ignore */
  }
}

export interface StoredWebsite {
  id: string;
  url: string;
  cms: string;
  seoPlugin: string;
  connectedAt: string;
}

const SITES_KEY = "automationseo-websites";

export function loadWebsites(): StoredWebsite[] {
  try {
    const raw = localStorage.getItem(SITES_KEY);
    return raw ? (JSON.parse(raw) as StoredWebsite[]) : [];
  } catch {
    return [];
  }
}

export function saveWebsites(sites: StoredWebsite[]): void {
  try {
    localStorage.setItem(SITES_KEY, JSON.stringify(sites));
  } catch {
    /* ignore */
  }
}
