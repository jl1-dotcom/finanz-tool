import type ExcelJS from "exceljs";
import type { Entry, Finding, Group } from "./types";
import { cents, colLetter, dateOf, formula, isArithmetic, isSum, num, sha, str } from "./xl";

export type Epoch = "E0" | "E1-E3" | "E4-E6" | "unbekannt";

export function detectEpoch(ws: ExcelJS.Worksheet): Epoch {
  if (str(ws.getCell("B11")) === "Laufende Zahlungen" && str(ws.getCell("B4")) === "Kontostand Vormonat") return "E4-E6";
  if (str(ws.getCell("B1")) === "Ausgaben" && str(ws.getCell("C1")) === "Gehalt") return "E0";
  if (/^Ausgang/.test(str(ws.getCell("B3")) ?? "")) return "E1-E3";
  return "unbekannt";
}

/** Zuordnung nach Schlagwort (nur für alte, unstrukturierte Layouts). */
export function classifyLegacy(label: string, amount: number): { kind: "income" | "expense"; group: Group } {
  const l = label.toLowerCase();
  if (l.startsWith("gehalt")) return { kind: "income", group: "gehalt" };
  if (l.startsWith("kindergeld")) return { kind: "income", group: "kindergeld" };
  if (l.includes("abhebung")) return { kind: "expense", group: "abhebung" };
  if (/einkauf|essen|lunch|rewe|aldi|bäcker/.test(l)) return { kind: "expense", group: "einkauf_essen" };
  if (/miete|wohnsitz|internet|strom|gez/.test(l)) return { kind: "expense", group: "miete_auto" };
  if (/dws|napster|spotify|ticket|versicherung|studien/.test(l)) return { kind: "expense", group: "laufend" };
  return amount > 0 ? { kind: "income", group: "einnahme_laufend" } : { kind: "expense", group: "sonstiges" };
}

type Block = { label: string; col: number; group: Group; kind: "income" | "expense" };
// Spalten: Label | Betrag | Datum (1-basiert)
const BLOCKS: Block[] = [
  { label: "Laufende Zahlungen (Einnahmen)", col: 2, group: "einnahme_laufend", kind: "income" },
  { label: "Einmalzahlungen", col: 6, group: "einmalzahlung", kind: "income" },
  { label: "Sonstiges", col: 10, group: "sonstiges", kind: "expense" },
  { label: "Miete & Auto", col: 14, group: "miete_auto", kind: "expense" },
  { label: "Laufende Zahlungen", col: 18, group: "laufend", kind: "expense" },
  { label: "Abhebung", col: 22, group: "abhebung", kind: "expense" },
  { label: "Einkauf & Essen", col: 26, group: "einkauf_essen", kind: "expense" },
];

function mk(sheet: string, cell: string, month: string, kind: Entry["kind"], group: Group, label: string, amount: number, bookedOn: string | null, expr: string | null): Entry {
  const amountCents = cents(amount);
  return { key: sha([sheet, cell, amountCents, label].join("|")), month, kind, group, label, amountCents, bookedOn, expr: expr ? `=${expr}` : null, sourceSheet: sheet, sourceCell: cell };
}

export function parseModern(ws: ExcelJS.Worksheet, month: string, findings: Finding[]): { entries: Entry[]; cashExcel: number | null; plExcel: number | null; incomeExcel: number | null; expensesExcel: number | null; closingFormula: string | null; openingExcel: number | null } {
  const sheet = ws.name, entries: Entry[] = [];
  // Gehalt / Kindergeld aus der Zusammenfassung
  const gehalt = num(ws.getCell("H4")), kg = num(ws.getCell("H5"));
  if (gehalt !== null && gehalt !== 0) entries.push(mk(sheet, "H4", month, "income", "gehalt", "Gehalt", gehalt, month, isArithmetic(formula(ws.getCell("H4"))) ? formula(ws.getCell("H4")) : null));
  if (kg !== null && kg !== 0) entries.push(mk(sheet, "H5", month, "income", "kindergeld", "Kindergeld", kg, month, null));

  for (const b of BLOCKS) {
    const [cl, ca, cd] = [b.col, b.col + 1, b.col + 2];
    for (let r = 12; r <= 19; r++) {
      const label = str(ws.getCell(r, cl)), cell = ws.getCell(r, ca);
      const amount = num(cell);
      if (amount === null || amount === 0) { if (label && amount === null && cell.value !== null && cell.value !== undefined) findings.push({ severity: "warn", area: "Buchung", month, message: `${sheet}!${colLetter(ca)}${r} (${label}): Betrag nicht lesbar` }); continue; }
      const f = formula(cell);
      const expr = isArithmetic(f) ? f : f ? `${f}` : null;
      const notePrefix = f && !isArithmetic(f) ? f : null;
      const e = mk(sheet, `${colLetter(ca)}${r}`, month, b.kind, b.group, label ?? "(ohne Bezeichnung)", amount, dateOf(ws.getCell(r, cd)), expr ?? notePrefix);
      if (f && !isArithmetic(f) && !isSum(cell)) findings.push({ severity: "info", area: "Formel mit Bezug", month, message: `${sheet}!${colLetter(ca)}${r} (${label ?? "?"}): Wert ${amount} aus Formel ${f} importiert (Formeltext als Notiz)` });
      entries.push(e);
    }
    // Summenzeile prüfen
    const totalCell = ws.getCell(20, ca), tot = num(totalCell);
    const sumItems = entries.filter((x) => x.sourceCell.match(new RegExp(`^${colLetter(ca)}\\d+$`)) && x.sourceSheet === sheet).reduce((s, x) => s + x.amountCents, 0);
    if (tot !== null && Math.abs(cents(tot) - sumItems) > 1) findings.push({ severity: "warn", area: "Summenzeile", month, message: `${sheet} Block „${b.label}“: Summenzeile ${tot} ≠ Summe der Posten ${sumItems / 100} (${isSum(totalCell) ? "SUM-Formel" : "hart eingetragen"})` });
  }
  // Seitenlisten unterhalb Zeile 20 (nicht importiert)
  let side = 0;
  for (let r = 21; r <= ws.rowCount; r++) for (let c = 2; c <= 29; c++) { const v = ws.getCell(r, c).value; if (v !== null && v !== undefined && v !== "") side++; }
  if (side > 0) findings.push({ severity: "info", area: "Seitenrechnung", month, message: `${sheet}: ${side} Zellen unterhalb Zeile 20 (Seitenlisten/Budgetrechnung) – nicht als Buchungen importiert` });

  const c8 = ws.getCell("C8");
  return { entries, cashExcel: num(c8), plExcel: num(ws.getCell("C7")), incomeExcel: num(ws.getCell("C5")), expensesExcel: num(ws.getCell("C6")), closingFormula: formula(c8), openingExcel: num(ws.getCell("C4")) };
}

/** Zellbezüge aus einer Formel wie SUM(A8,A10,F21:F25) (einfache Bereiche in einer Spalte werden aufgelöst). */
export function refsOf(f: string | null): { col: number; row: number }[] {
  if (!f) return [];
  const out: { col: number; row: number }[] = [];
  const colNum = (L: string) => L.split("").reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
  for (const m of f.matchAll(/\$?([A-Z]{1,2})\$?(\d+)(?::\$?([A-Z]{1,2})\$?(\d+))?/g)) {
    const c1 = colNum(m[1]!), r1 = Number(m[2]);
    if (m[3]) { const c2 = colNum(m[3]), r2 = Number(m[4]); if (c1 === c2) for (let r = r1; r <= r2; r++) out.push({ col: c1, row: r }); }
    else out.push({ col: c1, row: r1 });
  }
  return out;
}

/** Alte Ledger-Layouts (E1–E3): Betrag in A (und F), Bezeichnung rechts daneben (gleiche oder Vorzeile).
 *  Wo eine eigene „Ausgaben“-Summenformel existiert (ab Jan '18), ist sie maßgeblich dafür, welche Zellen zählen. */
export function parseLedger(ws: ExcelJS.Worksheet, month: string, findings: Finding[]): { entries: Entry[]; opening: number | null } {
  const sheet = ws.name, entries: Entry[] = [];
  const opening = num(ws.getCell("A3"));
  const sumCol = str(ws.getCell("D3")) === "Ausgaben" ? 5 : str(ws.getCell("F3")) === "Ausgaben" ? 7 : 0;
  const expenseRefs = sumCol ? refsOf(formula(ws.getCell(3, sumCol))) : [];
  const incomeRefs = sumCol ? refsOf(formula(ws.getCell(4, sumCol))).filter((r) => !(r.col === sumCol && r.row === 3)) : [];
  const useFormula = expenseRefs.length >= 3 && !/A7\s*-\s*A\d+/.test(formula(ws.getCell(3, sumCol)) ?? "");

  const take = (col: number, r: number, forceIncome: boolean) => {
    const cell = ws.getCell(r, col), a = num(cell);
    if (a === null || a === 0 || isSum(cell)) return;
    const f = formula(cell);
    if (f && !isArithmetic(f)) return;
    const label = str(ws.getCell(r, col + 1)) ?? str(ws.getCell(r - 1, col + 1)) ?? "(ohne Bezeichnung)";
    const cls = classifyLegacy(label, a);
    const isIncome = forceIncome || cls.group === "gehalt" || cls.group === "kindergeld";
    const group: Group = isIncome ? (cls.group === "kindergeld" ? "kindergeld" : "gehalt") : cls.kind === "income" ? "sonstiges" : cls.group;
    entries.push(mk(sheet, `${colLetter(col)}${r}`, month, isIncome ? "income" : "expense", group, label, a, null, isArithmetic(f) ? f : null));
  };

  if (useFormula) {
    for (const r of incomeRefs) take(r.col, r.row, true);
    for (const r of expenseRefs) take(r.col, r.row, false);
    // Zellen mit Beträgen, die nicht in der Excel-Summe stehen (z. B. Zwischenstände)
    const counted = new Set([...incomeRefs, ...expenseRefs].map((r) => `${r.col}:${r.row}`));
    let skipped = 0;
    for (let r = 4; r <= ws.rowCount; r++) for (const col of [1, 6]) { const c = ws.getCell(r, col); const a = num(c); if (a && !isSum(c) && !formula(c) && !counted.has(`${col}:${r}`)) skipped++; }
    if (skipped) findings.push({ severity: "info", area: "Ledger", month, message: `${sheet}: ${skipped} Betragszellen zählen laut Excel-Formel nicht zu Gehalt/Ausgaben (Zwischenstände/Notizen) – nicht importiert` });
  } else {
    // Ohne auswertbare Formel (ab Jul '18: -SUM(A7-A49)) zählt nur die A-Spalte; Spalte F/G sind Zwischenstände/Verleih-Notizen
    for (let r = 4; r <= ws.rowCount; r++) take(1, r, r === 4 || r === 6 ? true : false);
  }
  if (!entries.length) findings.push({ severity: "warn", area: "Layout", month, message: `${sheet}: keine Buchungen erkannt` });
  return { entries, opening };
}

export function parseOctober17(ws: ExcelJS.Worksheet, month: string): Entry[] {
  const sheet = ws.name, out: Entry[] = [];
  for (let r = 2; r <= 21; r++) {
    const label = str(ws.getCell(r, 1)) ?? "(ohne Bezeichnung)";
    const a = num(ws.getCell(r, 2)), g = num(ws.getCell(r, 3));
    if (a) { const c = classifyLegacy(label, a); out.push(mk(sheet, `B${r}`, month, "expense", c.kind === "income" ? "sonstiges" : c.group, label, a, null, null)); }
    if (g) out.push(mk(sheet, `C${r}`, month, "income", r === 2 ? "gehalt" : "einnahme_laufend", r === 2 ? "Gehalt" : "Einzahlung", g, null, null));
  }
  return out;
}
