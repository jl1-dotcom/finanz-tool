import { evalExpression } from "./expression";
import { monthTotals, closingBalance } from "./finance";
import { roundCents, type Cents } from "./money";
import type { Booking, MonthKey, Recurring } from "./types";

export const monthKey = (d: Date): MonthKey => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
export function shiftMonth(m: MonthKey, delta: number): MonthKey {
  const [y, mo] = m.split("-").map(Number) as [number, number];
  const t = y * 12 + (mo - 1) + delta;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}
const MONTH_NAMES = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
export const monthLabel = (m: MonthKey) => { const [y, mo] = m.split("-").map(Number) as [number, number]; return `${MONTH_NAMES[mo - 1]} ${y}`; };

export type Summary = { income: Cents; expenses: Cents; profitLoss: Cents; transfers: Cents; opening: Cents; closing: Cents };

export function summarize(entries: Booking[], opening: Cents): Summary {
  const t = monthTotals(entries.map((e) => ({ kind: e.kind, amount: e.amount })));
  return { ...t, opening, closing: closingBalance(opening, t) };
}

/** Kontostand-Kette über alle Monate (aufsteigend). Liefert je Monat Summary mit Eröffnung = Schluss des Vormonats. */
export function balanceChain(byMonth: Map<MonthKey, Booking[]>, opening: Cents, upTo?: MonthKey): Map<MonthKey, Summary> {
  const keys = [...byMonth.keys()].sort();
  const out = new Map<MonthKey, Summary>();
  let bal = opening;
  for (const k of keys) {
    if (upTo && k > upTo) break;
    const s = summarize(byMonth.get(k)!, bal);
    out.set(k, s);
    bal = s.closing;
  }
  return out;
}

/** „Neuer Monat“: wiederkehrende Posten übernehmen. Gibt nur Posten zurück, die im Monat noch nicht (gleiche Gruppe + Bezeichnung) existieren. */
export function newMonthEntries(month: MonthKey, recurring: Recurring[], existing: Booking[], newId: () => string): Booking[] {
  const have = new Set(existing.map((e) => `${e.group}|${e.label}`));
  return recurring.filter((r) => r.active && !have.has(`${r.group}|${r.label}`)).map((r) => ({
    id: newId(), month, kind: r.kind, group: r.group, label: r.label, amount: r.amount, bookedOn: `${month}-01`,
  }));
}

/** Betrag aus Texteingabe: "12,50", "1.234,56", "-41,97-36-44", "4+3,67". Ergebnis in Cent; Ausdruck bleibt als Notiz. */
export function parseAmountInput(text: string): { cents: Cents; expr: string | null } | null {
  let s = text.trim().replace(/\s|€/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\.(?=\d{3}(\D|$))/g, "");
  const v = evalExpression(s);
  if (v === null) return null;
  const isPlain = /^[-+]?\d+([.,]\d+)?$/.test(text.trim().replace(/\./g, (m, i, all) => (all.includes(",") ? "" : m)));
  return { cents: roundCents(v), expr: isPlain ? null : `=${s.replace(/,/g, ".")}` };
}
