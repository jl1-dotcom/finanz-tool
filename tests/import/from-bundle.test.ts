import { describe, expect, it } from "vitest";
import { balanceChain } from "../../src/core/month";
import type { Booking } from "../../src/core/types";
import { bundleToState } from "../../src/lib/from-bundle";
import { seedState } from "../../src/lib/seed";
import type { Bundle } from "../../scripts/import/types";

const bundle = {
  generatedAt: "t", openingBalanceCents: 10000,
  months: [{ month: "2030-01-01", sheet: "s", epoch: "E4-E6", excelCashCents: 0, excelSalaryCents: 0, excelExpensesCents: 0, excelPlCents: 0, excelWealthEstimateCents: null }],
  entries: [
    { key: "a", month: "2030-01-01", kind: "income", group: "gehalt", label: "Gehalt", amountCents: 200000, bookedOn: null, expr: null, sourceSheet: "s", sourceCell: "H4" },
    { key: "b", month: "2030-01-01", kind: "expense", group: "sonstiges", label: "x", amountCents: -50000, bookedOn: "2030-01-05", expr: "=-500", sourceSheet: "s", sourceCell: "K12" },
    { key: "c", month: "2030-01-01", kind: "transfer", group: "umbuchung", label: "Umbuchung", amountCents: -20000, bookedOn: null, expr: null, sourceSheet: "s", sourceCell: "C8" },
  ],
  positions: [{ name: "Girokonto Test", assetClass: "Cash", pledged: false, comment: null, amountCents: 5000 }, { name: "Depot", assetClass: "Aktien", pledged: null, comment: "c", amountCents: 95000 }],
  liabilities: [{ name: "Kreditkarte", amountCents: 1000, comment: null }],
  snapshots: [{ month: "2029-12-01", assetClass: "Gesamt", amountCents: 80000, kind: "estimated" }],
  funds: [{ wkn: "T1", name: "F", type: "ETF", benchmark: "b", ter: 0.002, distributing: false, factor: "-", monthlyRateCents: 10000, dividendYield: 0, terInWeighting: false }],
  savingsYears: [{ year: 2025, depositCents: 1, performanceCents: 2, totalCents: 3, dividendsCents: 4, actual: true }],
  settings: { returnRate: 0.08, plannedDepositCents: 2400000 }, goals: [{ name: "G", group: "Diverses", targetCents: 1000 }],
  budgetLines: [{ category: "Wohnen", type: "expense", monthlyCents: 100, mapping: { groups: [], labelPatterns: ["^Miete"] } }],
  recurring: [{ group: "gehalt", label: "Gehalt", amountCents: 200000, kind: "income" }], salaryScenarios: [], findings: [],
} as unknown as Bundle;

describe("Bundle → App-Zustand", () => {
  const s = bundleToState(bundle, seedState());
  it("übernimmt Buchungen exakt und bildet die Kontostand-Kette", () => {
    expect(s.entries).toHaveLength(3);
    const m = new Map<string, Booking[]>([["2030-01", s.entries]]);
    expect(balanceChain(m, s.opening).get("2030-01")!.closing).toBe(10000 + 200000 - 50000 - 20000);
  });
  it("Vermögen, Giro-Konto, Verbindlichkeiten, geschätzte Snapshots", () => {
    expect(s.positions.find((p) => p.liability)!.amount).toBe(1000);
    expect(s.giroPositionId).toBe(s.positions[0]!.id);
    expect(s.snapshots[0]).toMatchObject({ month: "2029-12", kind: "estimated" });
  });
  it("Sparplan-Einstellungen, Fonds (Excel-TER-Flag) und Ziele", () => {
    expect(s.spar.returnRate).toBe(0.08);
    expect(s.spar.monthlyDeposit).toBe(200000);
    expect(s.funds[0]!.terInWeighting).toBe(false);
    expect(s.goals[0]).toMatchObject({ name: "G", saved: 0 });
  });
});
