import type { Cents } from "./money";
import type { Booking } from "./types";

export type BudgetLine = { id: string; category: string; type: "income" | "expense"; monthly: Cents; mapping: { groups: string[]; labelPatterns: string[] } };
export type BudgetRow = { id: string; category: string; type: "income" | "expense"; plannedMonthly: Cents; actualMonthly: Cents; diff: Cents };

const matches = (l: BudgetLine, e: Booking) =>
  l.mapping.groups.includes(e.group) || l.mapping.labelPatterns.some((p) => { try { return new RegExp(p, "i").test(e.label); } catch { return false; } });

/** Jede Buchung zählt höchstens einer Kategorie (erste passende; Label-Muster vor Gruppen), damit nichts doppelt gezählt wird. */
export function assign(lines: BudgetLine[], e: Booking): BudgetLine | null {
  const sameType = lines.filter((l) => l.type === (e.kind === "income" ? "income" : "expense"));
  return sameType.find((l) => l.mapping.labelPatterns.some((p) => { try { return new RegExp(p, "i").test(e.label); } catch { return false; } }))
    ?? sameType.find((l) => l.mapping.groups.includes(e.group)) ?? null;
}

/** Soll/Ist je Kategorie: Ist = Durchschnitt pro Monat über die übergebenen Monate. Ausgaben positiv ausgewiesen. */
export function budgetVsActual(lines: BudgetLine[], entries: Booking[], months: number) {
  const sums = new Map<string, Cents>();
  let unassigned = 0;
  for (const e of entries) {
    if (e.kind === "transfer") continue;
    const l = assign(lines, e);
    const v = e.kind === "income" ? e.amount : -e.amount;
    if (l) sums.set(l.id, (sums.get(l.id) ?? 0) + v); else unassigned += v;
  }
  const n = Math.max(months, 1);
  const rows: BudgetRow[] = lines.map((l) => {
    const actual = Math.round((sums.get(l.id) ?? 0) / n);
    return { id: l.id, category: l.category, type: l.type, plannedMonthly: l.monthly, actualMonthly: actual, diff: actual - l.monthly };
  });
  const tot = (t: "income" | "expense", k: "plannedMonthly" | "actualMonthly") => rows.filter((r) => r.type === t).reduce((s, r) => s + r[k], 0);
  return {
    rows, unassignedMonthly: Math.round(unassigned / n),
    plannedSurplus: tot("income", "plannedMonthly") - tot("expense", "plannedMonthly"),
    actualSurplus: tot("income", "actualMonthly") - tot("expense", "actualMonthly"),
  };
}
export const annual = (monthly: Cents) => monthly * 12; // immer ×12 (Excel-Fehler „Sonstiges ×10“ nicht übernommen)
