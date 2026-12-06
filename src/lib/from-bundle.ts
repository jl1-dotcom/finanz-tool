import type { Booking } from "@/core/types";
import type { Position, Snapshot } from "@/core/wealth";
import { DEFAULT_SPAR, type SparSettings } from "@/core/sparplan";
import type { Bundle } from "../../scripts/import/types";
import type { AppState } from "./seed";

/** Importiertes Bundle → App-Zustand (ersetzt Buchungen, Vermögen, Sparplan, Ziele, Budget). Nichts wird verändert oder gerundet. */
export function bundleToState(b: Bundle, prev: AppState): AppState {
  const entries: Booking[] = b.entries.map((e) => ({
    id: e.key, month: e.month.slice(0, 7), kind: e.kind, group: e.group, label: e.label, amount: e.amountCents,
    bookedOn: e.bookedOn ?? undefined, expr: e.expr ?? undefined,
  }));
  let n = 0;
  const positions: Position[] = [
    ...b.positions.map((p) => ({ id: `p${n++}`, name: p.name, assetClass: p.assetClass, amount: p.amountCents, active: true, comment: p.comment ?? undefined })),
    ...b.liabilities.map((l) => ({ id: `p${n++}`, name: l.name, assetClass: "Kredite", amount: Math.abs(l.amountCents), liability: true, active: true, comment: l.comment ?? undefined })),
  ];
  const snapshots: Snapshot[] = b.snapshots.map((s) => ({ month: s.month.slice(0, 7), assetClass: s.assetClass, amount: s.amountCents, kind: s.kind }));
  const settings = b.settings as Partial<Record<string, number>>;
  const spar: SparSettings = {
    ...DEFAULT_SPAR,
    returnRate: settings.returnRate ?? DEFAULT_SPAR.returnRate, dividendYield: settings.dividendYield ?? DEFAULT_SPAR.dividendYield,
    taxRate: settings.taxRate ?? DEFAULT_SPAR.taxRate, inYearFactor: settings.inYearFactor ?? DEFAULT_SPAR.inYearFactor,
    contributionGrowth: settings.contributionGrowth ?? 0, monthlyDeposit: Math.round((settings.plannedDepositCents ?? DEFAULT_SPAR.monthlyDeposit * 12) / 12),
    firstProjectionYear: settings.firstProjectionYear ?? DEFAULT_SPAR.firstProjectionYear, horizonYear: settings.horizonYear ?? DEFAULT_SPAR.horizonYear,
  };
  const giro = positions.find((p) => !p.liability && p.assetClass === "Cash" && /^girokonto/i.test(p.name));
  return {
    ...prev,
    demo: false,
    opening: b.openingBalanceCents, openingMonth: b.months[0]?.month.slice(0, 7) ?? prev.openingMonth,
    entries,
    recurring: b.recurring.map((r, i) => ({ id: `r${i}`, kind: r.kind, group: r.group, label: r.label, amount: r.amountCents, active: true })),
    positions, snapshots,
    budget: b.budgetLines.map((l, i) => ({ id: `b${i}`, category: l.category, type: l.type, monthly: l.monthlyCents, mapping: l.mapping })),
    giroPositionId: giro?.id ?? null,
    funds: b.funds.map((f, i) => ({ id: `f${i}`, wkn: f.wkn, name: f.name, type: f.type, ter: f.ter, distributing: f.distributing, rate: f.monthlyRateCents, dividendYield: f.dividendYield, terInWeighting: f.terInWeighting })),
    savingsYears: b.savingsYears.map((y) => ({ year: y.year, deposit: y.depositCents, performance: y.performanceCents, total: y.totalCents, dividends: y.dividendsCents, actual: true })),
    spar,
    goals: b.goals.map((g, i) => ({ id: `g${i}`, name: g.name, group: g.group, target: g.targetCents, saved: 0 })),
  };
}
