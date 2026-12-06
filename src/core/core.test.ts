import { describe, expect, it } from "vitest";
import { roundCents, formatEUR } from "./money";
import { allocation, cagr, closingBalance, monthTotals, netWorth, savingsRate, weightedTer, ytd } from "./finance";
import { dividend, performance, project, type ProjectionSettings } from "./projection";
import { evalExpression } from "./expression";

const S: ProjectionSettings = { returnRate: 0.1, dividendYield: 0.02, taxRate: 0.26375, inYearFactor: 0.5, contributionGrowth: 0 };

describe("money", () => {
  it("rundet halb weg von null", () => {
    expect(roundCents(1.005)).toBe(101);
    expect(roundCents(-41.2016667)).toBe(-4120);
    expect(roundCents(-0.005)).toBe(-1);
  });
  it("formatiert de-DE", () => {
    expect(formatEUR(20072423).replace(/\s/g, " ")).toBe("200.724,23 €");
  });
});

describe("Monat", () => {
  it("Kontostand = Vormonat + Einnahmen − Ausgaben", () => {
    const t = monthTotals([
      { kind: "income", amount: 500000 },
      { kind: "expense", amount: -200000 },
      { kind: "transfer", amount: -100000 },
    ]);
    expect(t).toEqual({ income: 500000, expenses: 200000, profitLoss: 300000, transfers: -100000 });
    expect(closingBalance(1000000, { income: t.income, expenses: t.expenses })).toBe(1300000);
    expect(closingBalance(1000000, t)).toBe(1200000);
  });
});

describe("Vermögen", () => {
  it("Netto = Assets − Verbindlichkeiten", () => expect(netWorth(1000, 250)).toBe(750));
  it("Verteilung summiert zu 1", () => {
    const a = allocation([{ assetClass: "Cash", amount: 100 }, { assetClass: "Aktien", amount: 300 }, { assetClass: "Cash", amount: 100 }]);
    expect(a[0]).toMatchObject({ assetClass: "Aktien", amount: 300 });
    expect(a.reduce((s, x) => s + x.share, 0)).toBeCloseTo(1);
  });
});

describe("Kennzahlen", () => {
  it("CAGR wie RRI", () => expect(cagr(2, 100, 121)).toBeCloseTo(0.1, 10));
  it("CAGR ohne gültige Basis = null", () => expect(cagr(2, 0, 10)).toBeNull());
  it("Sparquote", () => expect(savingsRate(1000, 250)).toBeCloseTo(0.25));
  it("YTD setzt je Jahr zurück", () => {
    const r = ytd([{ month: "2025-11", value: 10 }, { month: "2025-12", value: 20 }, { month: "2026-01", value: 5 }]);
    expect(r.map((x) => x.ytd)).toEqual([10, 30, 5]);
  });
  it("gewichtete TER wie Excel (Zähler ohne ausgeschlossene Fonds, Nenner alle Raten)", () => {
    const withAll = weightedTer([{ rate: 100, ter: 0.002 }, { rate: 100, ter: 0.004 }]);
    expect(withAll).toBeCloseTo(0.003);
    const excel = weightedTer([{ rate: 100, ter: 0.002 }, { rate: 100, ter: 0.004, inNumerator: false }]);
    expect(excel).toBeCloseTo(0.001);
  });
});

describe("Sparplan-Prognose", () => {
  it("Wertentwicklung = Vorjahr × r + Einzahlung × r / 2", () => {
    expect(performance(11000000, 3000000, S)).toBe(1100000 + 150000);
  });
  it("Dividende = Vorjahr × 2 % × (1−26,375 %) + Einzahlung × 2 % × 50 % × (1−26,375 %)", () => {
    const expected = Math.round((11000000 * 0.02 + 3000000 * 0.02 * 0.5) * (1 - 0.26375));
    expect(dividend(11000000, 3000000, S)).toBe(expected);
  });
  it("Ist-Jahre bleiben, Prognose ab Folgejahr; Einstellungen wirken", () => {
    const actual = [{ year: 2025, deposit: 100, performance: 10, total: 1000, dividends: 5, actual: true }];
    const rows = project(actual, 2026, 2028, 300, S);
    expect(rows[0]!.actual).toBe(true);
    expect(rows[1]).toMatchObject({ year: 2026, actual: false, total: 1000 + 300 + 115 });
    const grown = project(actual, 2026, 2027, 300, { ...S, contributionGrowth: 0.02 });
    expect(grown[2]!.deposit).toBe(306);
    const lower = project(actual, 2026, 2028, 300, { ...S, returnRate: 0.05 });
    expect(lower.at(-1)!.total).toBeLessThan(rows.at(-1)!.total);
  });
});

describe("Ausdrücke", () => {
  it("summiert Excel-Ausdrücke", () => {
    expect(evalExpression("=-41.97-36-44")).toBeCloseTo(-121.97);
    expect(evalExpression("=-36.71-3.45-(12.5/12)")).toBeCloseTo(-41.2016667, 6);
    expect(evalExpression("-1630+70+780")).toBe(-780);
    expect(evalExpression("=4+3,67")).toBeCloseTo(7.67);
  });
  it("lehnt Unsicheres ab", () => {
    expect(evalExpression("process.exit()")).toBeNull();
    expect(evalExpression("=SUM(A1:A3)")).toBeNull();
    expect(evalExpression("1/0")).toBeNull();
  });
});
