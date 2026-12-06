import { describe, expect, it } from "vitest";
import { assign, budgetVsActual, type BudgetLine } from "./budget";
import { balanceChain, newMonthEntries, parseAmountInput, shiftMonth, summarize } from "./month";
import type { Booking, Recurring } from "./types";
import { makeSnapshot, reconcileAccount, snapshotNet, totals, type Position } from "./wealth";

const b = (o: Partial<Booking>): Booking => ({ id: Math.random().toString(), month: "2030-01", kind: "expense", group: "sonstiges", label: "x", amount: -1000, ...o });

describe("Monat", () => {
  it("Zusammenfassung: neuer Kontostand = Vormonat + Einnahmen − Ausgaben ± Umbuchung", () => {
    const s = summarize([b({ kind: "income", group: "gehalt", amount: 300000 }), b({ amount: -120000 }), b({ kind: "transfer", group: "umbuchung", amount: -50000 })], 100000);
    expect(s).toMatchObject({ income: 300000, expenses: 120000, profitLoss: 180000, transfers: -50000, opening: 100000, closing: 230000 });
  });
  it("Kette: Eröffnung = Schluss des Vormonats", () => {
    const m = new Map([["2030-01", [b({ kind: "income", group: "gehalt", amount: 1000 })]], ["2030-02", [b({ amount: -300 })]]]);
    const c = balanceChain(m, 500);
    expect(c.get("2030-01")!.closing).toBe(1500);
    expect(c.get("2030-02")).toMatchObject({ opening: 1500, closing: 1200 });
  });
  it("Monate verschieben über Jahresgrenzen", () => {
    expect(shiftMonth("2030-01", -1)).toBe("2029-12");
    expect(shiftMonth("2030-12", 1)).toBe("2031-01");
  });
  it("„Neuer Monat“ übernimmt aktive wiederkehrende Posten, ohne Dopplung", () => {
    const rec: Recurring[] = [
      { id: "1", kind: "income", group: "gehalt", label: "Gehalt", amount: 300000, active: true },
      { id: "2", kind: "expense", group: "miete_auto", label: "Miete", amount: -90000, active: true },
      { id: "3", kind: "expense", group: "laufend", label: "Alt", amount: -500, active: false },
    ];
    let n = 0;
    const first = newMonthEntries("2030-02", rec, [], () => `id${n++}`);
    expect(first.map((e) => e.label)).toEqual(["Gehalt", "Miete"]);
    const again = newMonthEntries("2030-02", rec, first, () => `id${n++}`);
    expect(again).toEqual([]);
  });
  it("Betragseingabe: deutsche Zahlen und Ausdrücke", () => {
    expect(parseAmountInput("12,50")).toEqual({ cents: 1250, expr: null });
    expect(parseAmountInput("1.234,56")).toEqual({ cents: 123456, expr: null });
    expect(parseAmountInput("-41,97-36-44")).toEqual({ cents: -12197, expr: "=-41.97-36-44" });
    expect(parseAmountInput("4+3,67")?.cents).toBe(767);
    expect(parseAmountInput("abc")).toBeNull();
    expect(parseAmountInput("")).toBeNull();
  });
});

describe("Haushaltsrechnung", () => {
  const lines: BudgetLine[] = [
    { id: "w", category: "Wohnen", type: "expense", monthly: 100000, mapping: { groups: [], labelPatterns: ["^Miete"] } },
    { id: "e", category: "Essen", type: "expense", monthly: 30000, mapping: { groups: ["einkauf_essen"], labelPatterns: [] } },
    { id: "g", category: "Gehalt", type: "income", monthly: 300000, mapping: { groups: ["gehalt"], labelPatterns: [] } },
  ];
  it("jede Buchung zählt höchstens einer Kategorie; Label-Muster vor Gruppe", () => {
    expect(assign(lines, b({ group: "miete_auto", label: "Miete" }))!.id).toBe("w");
    expect(assign(lines, b({ group: "einkauf_essen", label: "Miete Garage" }))!.id).toBe("w");
    expect(assign(lines, b({ group: "laufend", label: "Spotify" }))).toBeNull();
  });
  it("Ist = Monatsdurchschnitt, nicht zugeordnet separat, Umbuchungen ignoriert", () => {
    const e = [b({ group: "miete_auto", label: "Miete", amount: -200000 }), b({ group: "einkauf_essen", amount: -60000 }), b({ group: "laufend", amount: -6000 }),
      b({ kind: "income", group: "gehalt", amount: 600000 }), b({ kind: "transfer", group: "umbuchung", amount: -99999 })];
    const r = budgetVsActual(lines, e, 2);
    expect(r.rows.find((x) => x.id === "w")).toMatchObject({ actualMonthly: 100000, diff: 0 });
    expect(r.rows.find((x) => x.id === "e")!.actualMonthly).toBe(30000);
    expect(r.unassignedMonthly).toBe(3000);
    expect(r.plannedSurplus).toBe(170000);
    expect(r.actualSurplus).toBe(300000 - 100000 - 30000);
  });
});

describe("Vermögen", () => {
  const pos: Position[] = [
    { id: "1", name: "Konto", assetClass: "Cash", amount: 1000, active: true },
    { id: "2", name: "Depot", assetClass: "Aktien", amount: 9000, active: true },
    { id: "3", name: "Kredit", assetClass: "Kredite", amount: 2500, liability: true, active: true },
    { id: "4", name: "Alt", assetClass: "Cash", amount: 777, active: false },
  ];
  it("Netto = Assets − Verbindlichkeiten, inaktive ignoriert", () => {
    const t = totals(pos);
    expect(t).toMatchObject({ assets: 10000, liabilities: 2500, net: 7500 });
    expect(t.allocation[0]).toMatchObject({ assetClass: "Aktien", share: 0.9 });
  });
  it("Snapshot summiert je Klasse und ergibt dasselbe Netto", () => {
    const s = makeSnapshot("2030-01", pos);
    expect(s.find((x) => x.assetClass === "Kredite")!.amount).toBe(-2500);
    expect(snapshotNet(s)).toBe(7500);
  });
  it("Abstimmung Konto: Differenz = manuell − berechnet", () => expect(reconcileAccount(8524, 733)).toEqual({ computed: 8524, manual: 733, diff: -7791 }));
});

import { formatInput } from "./money";
describe("Eingabeformat", () => {
  it("Tausenderpunkt und Komma, und der Wert wird wieder gelesen", () => {
    expect(formatInput(4850000)).toBe("48.500,00");
    expect(parseAmountInput(formatInput(4850000))?.cents).toBe(4850000);
    expect(formatInput(-1250)).toBe("12,50");
  });
});

import { DEFAULT_SPAR, fundsWeightedTer, goalProgress, totalCagr, type Fund } from "./sparplan";
import { project } from "./projection";
describe("Sparplan", () => {
  const f = (o: Partial<Fund>): Fund => ({ id: "x", wkn: "T", name: "t", type: "ETF", ter: 0.002, distributing: false, rate: 10000, dividendYield: 0, terInWeighting: true, ...o });
  it("gewichtete TER inkl. Excel-Eigenheit", () => {
    expect(fundsWeightedTer([f({ ter: 0.002 }), f({ ter: 0.004 })])).toBeCloseTo(0.003);
    expect(fundsWeightedTer([f({ ter: 0.002 }), f({ ter: 0.004, terInWeighting: false })])).toBeCloseTo(0.001);
  });
  it("Regler wirken: höhere Rendite/Sparrate → höheres Endkapital; Ist bleibt unverändert", () => {
    const actual = [{ year: 2025, deposit: 1000, performance: 100, total: 10000, dividends: 50, actual: true }];
    const dep = DEFAULT_SPAR.monthlyDeposit * 12;
    const base = project(actual, 2026, 2040, dep, DEFAULT_SPAR);
    const better = project(actual, 2026, 2040, dep, { ...DEFAULT_SPAR, returnRate: 0.12 });
    const more = project(actual, 2026, 2040, dep * 2, DEFAULT_SPAR);
    expect(better.at(-1)!.total).toBeGreaterThan(base.at(-1)!.total);
    expect(more.at(-1)!.total).toBeGreaterThan(base.at(-1)!.total);
    expect(base[0]).toEqual(actual[0]);
    expect(base.filter((r) => r.actual)).toHaveLength(1);
  });
  it("CAGR über Jahre und Ziel-Fortschritt", () => {
    const rows = [{ year: 2020, total: 100 }, { year: 2022, total: 121 }].map((r) => ({ ...r, deposit: 0, performance: 0, dividends: 0, actual: true }));
    expect(totalCagr(rows, 2020, 2022)).toBeCloseTo(0.1);
    expect(totalCagr(rows, 2022, 2020)).toBeNull();
    expect(goalProgress({ id: "g", name: "n", group: "", target: 1000, saved: 250 })).toBe(0.25);
    expect(goalProgress({ id: "g", name: "n", group: "", target: 1000, saved: 5000 })).toBe(1);
    expect(goalProgress({ id: "g", name: "n", group: "", target: 0, saved: 5 })).toBe(0);
  });
});

import { csvAmount, csvText, entriesToCsv } from "./export";
describe("Export", () => {
  it("CSV: Beträge de-DE, Injektion entschärft, Anführungszeichen", () => {
    expect(csvAmount(-1250)).toBe("-12,50");
    expect(csvAmount(5)).toBe("0,05");
    expect(csvText("=HYPERLINK(\"x\")")).toBe("\"'=HYPERLINK(\"\"x\"\")\"");
    expect(csvText("a;b")).toBe("\"a;b\"");
    const csv = entriesToCsv([b({ month: "2030-01", label: "-cmd", amount: -100, bookedOn: "2030-01-02" })]);
    expect(csv.split("\r\n")[1]).toBe("2030-01;2030-01-02;Ausgabe;Sonstiges (inkl. Rücklagen);'-cmd;-1,00;");
  });
});
