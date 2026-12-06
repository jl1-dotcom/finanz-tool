import type { Cents } from "./money";

export type ProjectionSettings = {
  /** Zielrendite p. a., z. B. 0.10 */
  returnRate: number;
  /** Dividendenrendite p. a., z. B. 0.02 */
  dividendYield: number;
  /** Steuersatz auf Dividenden, z. B. 0.26375 */
  taxRate: number;
  /** Anteil der Einzahlung, der im Jahr wirkt (Excel: 0.5) */
  inYearFactor: number;
  /** Jährliche Steigerung der Einzahlung, z. B. 0.02 (0 = konstant) */
  contributionGrowth: number;
};

export type YearRow = { year: number; deposit: Cents; performance: Cents; total: Cents; dividends: Cents; actual: boolean };

/** Wertentwicklung = Total Vorjahr × r + Einzahlung × r × faktor (Excel: r/2). */
export const performance = (prevTotal: Cents, deposit: Cents, s: ProjectionSettings): Cents =>
  Math.round(prevTotal * s.returnRate + deposit * s.returnRate * s.inYearFactor);

/** Dividende = Total Vorjahr × d × (1−t) + Einzahlung × d × faktor × (1−t). */
export const dividend = (prevTotal: Cents, deposit: Cents, s: ProjectionSettings): Cents =>
  Math.round((prevTotal * s.dividendYield + deposit * s.dividendYield * s.inYearFactor) * (1 - s.taxRate));

/** Ist-Jahre bleiben unverändert, ab dem ersten Prognosejahr wird gerechnet. */
export function project(actuals: YearRow[], fromYear: number, toYear: number, firstDeposit: Cents, s: ProjectionSettings): YearRow[] {
  const rows: YearRow[] = actuals.map((r) => ({ ...r, actual: true }));
  let prev = rows.at(-1)?.total ?? 0;
  let deposit = firstDeposit;
  for (let year = fromYear; year <= toYear; year++) {
    if (year > fromYear) deposit = Math.round(deposit * (1 + s.contributionGrowth));
    const perf = performance(prev, deposit, s);
    const total = prev + deposit + perf;
    rows.push({ year, deposit, performance: perf, total, dividends: dividend(prev, deposit, s), actual: false });
    prev = total;
  }
  return rows;
}
