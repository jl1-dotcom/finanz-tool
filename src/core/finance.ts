import type { Cents } from "./money";

export type Entry = { kind: "income" | "expense" | "transfer"; amount: Cents };

/** amount: Einnahme +, Ausgabe −, Umbuchung ± (zählt nicht in P/L). */
export function monthTotals(entries: Entry[]) {
  let income = 0, expenses = 0, transfers = 0;
  for (const e of entries) {
    if (e.kind === "income") income += e.amount;
    else if (e.kind === "expense") expenses += -e.amount;
    else transfers += e.amount;
  }
  return { income, expenses, profitLoss: income - expenses, transfers };
}

/** Neuer Kontostand = Vormonat + Einnahmen − Ausgaben (± Umbuchungen). */
export function closingBalance(opening: Cents, t: { income: Cents; expenses: Cents; transfers?: Cents }): Cents {
  return opening + t.income - t.expenses + (t.transfers ?? 0);
}

export type Asset = { assetClass: string; amount: Cents };
export const sumAssets = (a: Asset[]) => a.reduce((s, x) => s + x.amount, 0);
/** Netto-Vermögen = Summe Assets − Summe Verbindlichkeiten (Verbindlichkeiten als positive Beträge). */
export const netWorth = (assets: Cents, liabilities: Cents) => assets - liabilities;

export function allocation(assets: Asset[]): { assetClass: string; amount: Cents; share: number }[] {
  const by = new Map<string, Cents>();
  for (const a of assets) by.set(a.assetClass, (by.get(a.assetClass) ?? 0) + a.amount);
  const total = [...by.values()].reduce((s, v) => s + v, 0);
  return [...by.entries()]
    .map(([assetClass, amount]) => ({ assetClass, amount, share: total ? amount / total : 0 }))
    .sort((x, y) => y.amount - x.amount);
}

/** Relative Veränderung; null wenn Basis 0. */
export const growth = (now: Cents, before: Cents): number | null => (before === 0 ? null : now / before - 1);

/** Wie Excel RRI(n, start, ende). */
export function cagr(periods: number, start: number, end: number): number | null {
  if (periods <= 0 || start <= 0 || end <= 0) return null;
  return Math.pow(end / start, 1 / periods) - 1;
}

/** Sparquote = (Einnahmen − Ausgaben) / Einnahmen (Definition ggf. nach F7 anpassbar). */
export const savingsRate = (income: Cents, profitLoss: Cents): number | null => (income === 0 ? null : profitLoss / income);

/** Gewichtete TER wie in der Excel (nur gelistete Fonds im Zähler, alle Raten im Nenner). */
export function weightedTer(funds: { rate: Cents; ter: number; inNumerator?: boolean }[]): number {
  const total = funds.reduce((s, f) => s + f.rate, 0);
  if (!total) return 0;
  return funds.reduce((s, f) => s + (f.inNumerator === false ? 0 : f.rate * f.ter), 0) / total;
}

export function ytd(months: { month: string; value: Cents }[]): { month: string; value: Cents; ytd: Cents }[] {
  let year = "", acc = 0;
  return months.map((m) => {
    const y = m.month.slice(0, 4);
    if (y !== year) { year = y; acc = 0; }
    acc += m.value;
    return { ...m, ytd: acc };
  });
}
