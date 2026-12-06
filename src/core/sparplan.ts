import { weightedTer } from "./finance";
import type { Cents } from "./money";
import type { ProjectionSettings, YearRow } from "./projection";

export type Fund = {
  id: string; wkn: string; name: string; type: string; ter: number; distributing: boolean;
  rate: Cents;              // monatliche Sparrate
  dividendYield: number; terInWeighting: boolean;
};
export type SparSettings = ProjectionSettings & { monthlyDeposit: Cents; firstProjectionYear: number; horizonYear: number };

export const DEFAULT_SPAR: SparSettings = {
  returnRate: 0.1, dividendYield: 0.02, taxRate: 0.26375, inYearFactor: 0.5, contributionGrowth: 0,
  monthlyDeposit: 250000, firstProjectionYear: 2026, horizonYear: 2050,
};

/** Gewichtete TER (Excel-Verhalten: Fonds mit terInWeighting=false fehlen im Zähler, zählen aber im Nenner). */
export const fundsWeightedTer = (funds: Fund[]) => weightedTer(funds.map((f) => ({ rate: f.rate, ter: f.ter, inNumerator: f.terInWeighting })));
export const totalMonthlyRate = (funds: Fund[]) => funds.reduce((s, f) => s + f.rate, 0);

export type Goal = { id: string; name: string; group: string; target: Cents; saved: Cents; targetDate?: string };
export const goalProgress = (g: Goal) => (g.target > 0 ? Math.min(g.saved / g.target, 1) : 0);

/** CAGR über die Jahreszeile (Total/Total), wie Excel RRI. */
export function totalCagr(rows: YearRow[], fromYear: number, toYear: number): number | null {
  const a = rows.find((r) => r.year === fromYear), b = rows.find((r) => r.year === toYear);
  if (!a || !b || a.total <= 0 || b.total <= 0 || toYear <= fromYear) return null;
  return Math.pow(b.total / a.total, 1 / (toYear - fromYear)) - 1;
}
