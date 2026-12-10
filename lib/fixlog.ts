/** Client-side log of fixes actually applied (via the apply-fix API).
 *  Only real, confirmed applications are recorded — never demo data. */

export interface AppliedFixEntry {
  fixId: string | null;
  issueId: string | null;
  websiteId: string | null;
  page: string;
  type: string;
  verified: boolean;
  rolledBack: boolean;
  at: string;
}

const KEY = "automationseo-applied-fixes";

export function loadAppliedFixes(): AppliedFixEntry[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as AppliedFixEntry[]) : [];
  } catch {
    return [];
  }
}

export function recordAppliedFix(entry: AppliedFixEntry): void {
  try {
    const list = loadAppliedFixes();
    list.unshift(entry);
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, 100)));
  } catch {
    /* best-effort */
  }
}

export function markFixRolledBackLocal(fixId: string | null): void {
  if (!fixId) return;
  try {
    const list = loadAppliedFixes().map((f) =>
      f.fixId === fixId ? { ...f, rolledBack: true } : f,
    );
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

export function clearFixLog(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
