import Link from "next/link";
import type { FixType, IssueCategory, Severity } from "../lib/audit";

/* Shared presentational pieces — AutomationSEO reference look:
   violet primary, white cards, green check pills, score rings. */

export function PageHead({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="mb-5">
      <h1 className="break-words text-2xl font-bold tracking-tight text-ink sm:text-[28px]">{title}</h1>
      {sub && <p className="mt-1 max-w-3xl text-sm text-muted">{sub}</p>}
    </div>
  );
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-[20px] border border-line bg-card shadow-card ${className}`}>{children}</div>
  );
}

export function CardTitle({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 px-5 pb-1 pt-5">
      <h2 className="text-[15px] font-bold text-ink">{children}</h2>
      {right}
    </div>
  );
}

/** SVG score ring like the reference dashboard (purple ring, number in the middle). */
export function ScoreRing({
  score,
  size = 120,
  stroke = 10,
  label,
}: {
  score: number;
  size?: number;
  stroke?: number;
  label?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, score)) / 100;
  const color = score >= 75 ? "#22C55E" : score >= 60 ? "#D97706" : "#7C3AED";
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#EDE9FE" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="tnum text-[28px] font-bold leading-none text-ink">{score}</span>
        {label && <span className="mt-1 text-[11px] font-medium text-muted">{label}</span>}
      </div>
    </div>
  );
}

/** Small donut chart for issues by category (SVG, real data only). */
export function Donut({
  segments,
  total,
  size = 150,
}: {
  segments: { label: string; value: number; color: string }[];
  total: number;
  size?: number;
}) {
  const stroke = 20;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#F1EEF7" strokeWidth={stroke} />
        {segments
          .filter((s) => s.value > 0)
          .map((s) => {
            const frac = total > 0 ? s.value / total : 0;
            const dash = c * frac;
            const el = (
              <circle
                key={s.label}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth={stroke}
                strokeDasharray={`${Math.max(dash - 2, 0)} ${c - dash + 2}`}
                strokeDashoffset={-offset}
              />
            );
            offset += dash;
            return el;
          })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="tnum text-2xl font-bold leading-none text-ink">{total}</span>
        <span className="mt-1 text-[11px] font-medium text-muted">Total Issues</span>
      </div>
    </div>
  );
}

export function GradeBadge({ grade }: { grade: string }) {
  const cls =
    grade === "A" || grade === "B"
      ? "bg-greenSoft text-green"
      : grade === "C"
        ? "bg-amberSoft text-amber"
        : "bg-redSoft text-red";
  return (
    <span className={`inline-block rounded-full px-3 py-1 text-sm font-bold ${cls}`}>Grade {grade}</span>
  );
}

export function SeverityBadge({ severity }: { severity: Severity }) {
  const cls =
    severity === "High"
      ? "bg-redSoft text-red"
      : severity === "Medium"
        ? "bg-amberSoft text-amber"
        : "bg-skySoft text-sky";
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${cls}`}>
      {severity}
    </span>
  );
}

export function FixTypeBadge({ fixType }: { fixType: FixType }) {
  const cls =
    fixType === "auto"
      ? "bg-greenSoft text-green"
      : fixType === "review"
        ? "bg-amberSoft text-amber"
        : "bg-[#F1EEF7] text-muted";
  const word = fixType === "auto" ? "Auto fix" : fixType === "review" ? "Review" : "Manual";
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${cls}`}>
      {word}
    </span>
  );
}

export function CategoryBadge({ category }: { category: IssueCategory }) {
  const colors: Record<IssueCategory, string> = {
    "Meta Tags": "#7C3AED",
    Content: "#2563EB",
    "Images (Alt)": "#16A34A",
    "Technical SEO": "#D97706",
    Schema: "#DB2777",
    Links: "#64748B",
  };
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[12px] font-medium text-ink">
      <span className="inline-block h-2 w-2 rounded-full" style={{ background: colors[category] }} />
      {category}
    </span>
  );
}

/** Honest empty state — used everywhere no real data exists yet. */
export function EmptyState({
  title,
  body,
  actionHref,
  actionLabel,
}: {
  title: string;
  body: string;
  actionHref?: string;
  actionLabel?: string;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primaryPale text-xl font-bold text-primary">
        0
      </div>
      <h3 className="mt-4 text-[15px] font-bold text-ink">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-muted">{body}</p>
      {actionHref && actionLabel && (
        <Link
          href={actionHref}
          className="mt-5 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-primaryDark"
        >
          {actionLabel}
        </Link>
      )}
    </div>
  );
}

export function StatCard({
  label,
  value,
  delta,
  icon,
}: {
  label: string;
  value: string;
  delta?: { text: string; good: boolean };
  icon?: React.ReactNode;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[13px] font-medium text-muted">{label}</p>
        {icon}
      </div>
      <p className="tnum mt-2 text-[28px] font-bold leading-none text-ink">{value}</p>
      {delta && (
        <p className={`mt-2 text-xs font-semibold ${delta.good ? "text-green" : "text-red"}`}>{delta.text}</p>
      )}
    </Card>
  );
}
