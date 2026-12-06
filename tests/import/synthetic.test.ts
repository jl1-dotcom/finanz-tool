import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { detectEpoch, parseModern, refsOf } from "../../scripts/import/months";
import { buildReport, reconcile } from "../../scripts/import/report";
import { cents, monthFromSheet } from "../../scripts/import/xl";
import type { Bundle, Finding } from "../../scripts/import/types";

function modernSheet(wb: ExcelJS.Workbook, name = "Januar '30") {
  const ws = wb.addWorksheet(name);
  ws.getCell("B4").value = "Kontostand Vormonat";
  ws.getCell("B11").value = "Laufende Zahlungen";
  ws.getCell("H4").value = { formula: "3000-100", result: 2900 };
  ws.getCell("H5").value = 0;
  ws.getCell("J11").value = "Sonstiges";
  ws.getCell("J12").value = "Test A"; ws.getCell("K12").value = { formula: "-10.5-20", result: -30.5 };
  ws.getCell("J13").value = "Test B"; ws.getCell("K13").value = -5;
  ws.getCell("K20").value = { formula: "SUM(K12:K19)", result: -35.5 };
  ws.getCell("Z12").value = "Essen"; ws.getCell("AA12").value = -12.34;
  ws.getCell("C8").value = { formula: "C4+C7-500", result: 0 };
  return ws;
}

describe("Importer (synthetische Daten)", () => {
  it("erkennt Monatsnamen und Layout", () => {
    expect(monthFromSheet("Oktober '17")).toBe("2017-10-01");
    expect(monthFromSheet("Budget")).toBeNull();
    const ws = modernSheet(new ExcelJS.Workbook());
    expect(detectEpoch(ws)).toBe("E4-E6");
  });

  it("speichert Summe als Betrag und Ausdruck als Notiz; Cent exakt", () => {
    const ws = modernSheet(new ExcelJS.Workbook());
    const findings: Finding[] = [];
    const { entries } = parseModern(ws, "2030-01-01", findings);
    const a = entries.find((e) => e.label === "Test A")!;
    expect(a.amountCents).toBe(-3050);
    expect(a.expr).toBe("=-10.5-20");
    expect(a.kind).toBe("expense");
    expect(entries.find((e) => e.group === "gehalt")!.amountCents).toBe(290000);
    expect(entries.find((e) => e.label === "Essen")!.group).toBe("einkauf_essen");
  });

  it("Buchungsschlüssel sind stabil (Idempotenz) und eindeutig", () => {
    const f: Finding[] = [];
    const a = parseModern(modernSheet(new ExcelJS.Workbook()), "2030-01-01", f).entries;
    const b = parseModern(modernSheet(new ExcelJS.Workbook()), "2030-01-01", f).entries;
    expect(a.map((e) => e.key)).toEqual(b.map((e) => e.key));
    expect(new Set(a.map((e) => e.key)).size).toBe(a.length);
  });

  it("meldet hart eingetragene Summenzeilen statt sie still zu korrigieren", () => {
    const wb = new ExcelJS.Workbook(); const ws = modernSheet(wb);
    ws.getCell("K20").value = -99; // Summenzeile ≠ Summe der Posten
    const findings: Finding[] = [];
    parseModern(ws, "2030-01-01", findings);
    expect(findings.some((x) => x.area === "Summenzeile")).toBe(true);
  });

  it("löst Zellbezüge aus Summenformeln auf", () => {
    expect(refsOf("SUM(A8,A10,F21:F23)").map((r) => `${r.col}:${r.row}`)).toEqual(["1:8", "1:10", "6:21", "6:22", "6:23"]);
  });

  it("rundet Cent halb weg von null", () => { expect(cents(-41.2016667)).toBe(-4120); expect(cents(0.005)).toBe(1); });

  it("Abgleich meldet Abweichungen im Bericht", () => {
    const b = { generatedAt: "x", openingBalanceCents: 0, months: [{ month: "2030-01-01", sheet: "s", epoch: "E4-E6", excelCashCents: 1000, excelSalaryCents: 0, excelExpensesCents: 500, excelPlCents: 500, excelWealthEstimateCents: null }], entries: [{ key: "k", month: "2030-01-01", kind: "expense", group: "sonstiges", label: "x", amountCents: -900, bookedOn: null, expr: null, sourceSheet: "s", sourceCell: "A1" }], findings: [], positions: [], liabilities: [], snapshots: [], funds: [], savingsYears: [], settings: {}, goals: [], budgetLines: [], recurring: [], salaryScenarios: [] } as Bundle;
    expect(reconcile(b)[0]!.ok).toBe(false);
    expect(buildReport(b)).toContain("Abweichungen");
  });
});
