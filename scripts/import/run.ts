import ExcelJS from "exceljs";
import JSZip from "jszip";
import { readFileSync } from "node:fs";
import { mkdirSync, writeFileSync } from "node:fs";
import { detectEpoch, parseLedger, parseModern, parseOctober17 } from "./months";
import { parseOthers } from "./others";
import { buildReport } from "./report";
import type { Bundle, Entry, Finding, MonthCheck } from "./types";
import { cents, formula, monthFromSheet, num, sha, str } from "./xl";

/** Defekte externe Verknüpfungen und verwaiste definierte Namen werden ignoriert, aber gemeldet. */
async function reportExternalLinks(file: string, findings: Finding[]) {
  const zip = await JSZip.loadAsync(readFileSync(file));
  const links = Object.keys(zip.files).filter((n) => /^xl\/externalLinks\/_rels\/.+\.rels$/.test(n));
  for (const n of links) {
    const xml = await zip.files[n]!.async("string");
    const target = /Target="([^"]+)"/.exec(xml)?.[1] ?? "?";
    findings.push({ severity: "info", area: "Externe Verknüpfung", message: `Verknüpfung auf „${target.split(/[\\/]/).pop()}“ ignoriert (defekt/fremde Datei)` });
  }
  const wbXml = await zip.files["xl/workbook.xml"]?.async("string");
  const names = [...(wbXml ?? "").matchAll(/<definedName [^>]*name="([^"]+)"[^>]*>([^<]*)</g)];
  const broken = names.filter((m) => /#REF!|\[\d+\]/.test(m[2]!) || /^IQ_/.test(m[1]!));
  if (broken.length) findings.push({ severity: "info", area: "Definierte Namen", message: `${broken.length} verwaiste definierte Namen (z. B. IQ_*, #REF!) ohne Funktion – ignoriert` });
}

export async function buildBundle(file: string): Promise<Bundle> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const findings: Finding[] = [];
  const dc = wb.getWorksheet("Daten_Cashflow");
  if (!dc) throw new Error("Blatt Daten_Cashflow fehlt");

  const months: MonthCheck[] = [];
  const entries: Entry[] = [];
  let prevCash: number | null = null, opening = 0, closingApp = 0, roundingTotal = 0, roundingMonths = 0;

  for (let r = 2; r <= dc.rowCount; r++) {
    const name = str(dc.getCell(r, 1));
    if (!name) continue;
    const month = monthFromSheet(name);
    if (!month) { findings.push({ severity: "warn", area: "Daten_Cashflow", message: `Zeile ${r}: Monat „${name}“ nicht erkannt` }); continue; }
    const ws = wb.getWorksheet(name);
    const cash = num(dc.getCell(r, 2)), sal = num(dc.getCell(r, 4)), exp = num(dc.getCell(r, 5)), pl = num(dc.getCell(r, 6)), w = num(dc.getCell(r, 7));
    let epoch = "fehlt";
    let monthEntries: Entry[] = [];
    let closingFormula: string | null = null;
    if (!ws) findings.push({ severity: "error", area: "Monatsblatt", month, message: `Blatt „${name}“ fehlt` });
    else {
      epoch = detectEpoch(ws);
      if (epoch === "E4-E6") { const p = parseModern(ws, month, findings); monthEntries = p.entries; closingFormula = p.closingFormula; }
      else if (epoch === "E1-E3") monthEntries = parseLedger(ws, month, findings).entries;
      else if (epoch === "E0") monthEntries = parseOctober17(ws, month);
      else findings.push({ severity: "error", area: "Layout", month, message: `${name}: Layout nicht erkannt – keine Buchungen importiert` });
    }
    // Hart eingetragene Monatssummen (Okt–Dez '17): Hinweis
    if (cash !== null && dc.getCell(r, 5).value !== null && typeof dc.getCell(r, 5).value === "number") findings.push({ severity: "info", area: "Hart eingetragen", month, message: `Daten_Cashflow Zeile ${r}: Ausgaben/P/L fest eingetippt (nicht aus Monatsblatt berechnet)` });

    // Kontostand: genuine Umbuchung = Kontostand(Excel) − (Vormonat + P/L(Excel)); P/L-Abweichungen und Rundung
    // werden als eigene, sichtbare Buchungen geführt (nie still korrigiert).
    if (cash !== null && pl !== null) {
      if (prevCash === null) { opening = cents(cash) - cents(pl); closingApp = opening; }
      else {
        const diff = cents(cash) - (cents(prevCash) + cents(pl));
        if (Math.abs(diff) > 1) {
          const expr = closingFormula && /^C4\+C7/.test(closingFormula) ? closingFormula.replace(/^C4\+C7/, "") : null;
          monthEntries.push({ key: sha(["transfer", month, diff].join("|")), month, kind: "transfer", group: "umbuchung", label: "Umbuchung (aus Excel)", amountCents: diff, bookedOn: month, expr: expr ? `Korrektur im Kontostand: ${expr}` : "Differenz Kontostand zu Vormonat + P/L", sourceSheet: name, sourceCell: "C8" });
        }
      }
      const plApp = monthEntries.filter((e) => e.kind !== "transfer").reduce((s2, e) => s2 + e.amountCents, 0);
      const gap = cents(pl) - plApp;
      const tol = Math.max(3, monthEntries.length);
      if (Math.abs(gap) > tol) {
        monthEntries.push({ key: sha(["recon", month, gap].join("|")), month, kind: "transfer", group: "umbuchung", label: "Importabgleich (Abweichung zu Excel-P/L)", amountCents: gap, bookedOn: month, expr: "Differenz zwischen Summe der Einzelbuchungen und P/L in Daten_Cashflow", sourceSheet: name, sourceCell: "–" });
        findings.push({ severity: "warn", area: "Importabgleich", month, message: `P/L aus Einzelbuchungen ${(plApp / 100).toFixed(2)} € ≠ Daten_Cashflow ${pl.toFixed(2)} €; Differenz ${(gap / 100).toFixed(2)} € als sichtbare Buchung „Importabgleich“ angelegt, damit der Kontostand zur Excel passt` });
      }
      const transfers = monthEntries.filter((e) => e.kind === "transfer").reduce((s2, e) => s2 + e.amountCents, 0);
      const residual = cents(cash) - (closingApp + plApp + transfers);
      if (residual !== 0) {
        monthEntries.push({ key: sha(["round", month, residual].join("|")), month, kind: "transfer", group: "umbuchung", label: "Rundungsausgleich (Import)", amountCents: residual, bookedOn: month, expr: "Cent-Rundung der Einzelbuchungen gegenüber der Excel-Rechnung", sourceSheet: name, sourceCell: "–" });
        roundingTotal += residual; roundingMonths++;
      }
      closingApp = cents(cash);
      prevCash = cash;
    }
    entries.push(...monthEntries);
    months.push({ month, sheet: name, epoch, excelCashCents: cash === null ? null : cents(cash), excelSalaryCents: sal === null ? null : cents(sal), excelExpensesCents: exp === null ? null : cents(exp), excelPlCents: pl === null ? null : cents(pl), excelWealthEstimateCents: w === null ? null : cents(w) });
  }

  if (roundingMonths) findings.push({ severity: "info", area: "Rundung", message: `${roundingMonths} Monate mit Cent-Rundungsausgleich (zusammen ${(roundingTotal / 100).toFixed(2)} €): Excel rechnet mit Brüchen, die App mit ganzen Cent (Entscheidung F12)` });
  const others = parseOthers(wb, findings);
  const bundle: Bundle = { generatedAt: new Date().toISOString(), openingBalanceCents: opening, months, entries, findings, ...others(months) };
  await reportExternalLinks(file, findings);
  return bundle;
}

async function main() {
  const file = process.argv[2] ?? "data/Financial_Masterdata.xlsx";
  const bundle = await buildBundle(file);
  mkdirSync("data", { recursive: true });
  writeFileSync("data/bundle.json", JSON.stringify(bundle, null, 1));
  writeFileSync("data/import-report.md", buildReport(bundle));
  const w = bundle.findings.filter((f) => f.severity !== "info").length;
  console.log(`Monate: ${bundle.months.length}, Buchungen: ${bundle.entries.length}, Befunde: ${bundle.findings.length} (${w} Warnungen/Fehler)`);
  console.log("Bericht: data/import-report.md");
}
if (process.argv[1]?.endsWith("run.ts")) main();
