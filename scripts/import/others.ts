import type ExcelJS from "exceljs";
import { existsSync, readFileSync } from "node:fs";
import type { Bundle, Finding, Group, MonthCheck } from "./types";
import { cents, formula, monthFromSheet, num, str } from "./xl";

type Rest = Omit<Bundle, "generatedAt" | "openingBalanceCents" | "months" | "entries" | "findings">;

const DEFAULT_MAPPING: Record<string, { groups: string[]; labelPatterns: string[] }> = {
  "Wohnen inkl. Nebenkosten": { groups: [], labelPatterns: ["^Miete", "Strom", "Internet", "GEZ", "Stellplatz"] },
  "Nahrungs- und Genussmittel": { groups: ["einkauf_essen"], labelPatterns: [] },
  "Freizeit, Kultur und Hobby": { groups: ["abhebung"], labelPatterns: ["Fitness", "EC-Karte"] },
  "Mobilität": { groups: [], labelPatterns: ["^Auto", "VVS"] },
  "Kommunikation": { groups: [], labelPatterns: ["Spotify", "Telekom", "Fernsehen", "Netflix", "Prime"] },
  "Investment": { groups: [], labelPatterns: ["^DWS"] },
  "Private Versicherungen": { groups: [], labelPatterns: ["Versicherung"] },
};

export function parseOthers(wb: ExcelJS.Workbook, findings: Finding[]): (months: MonthCheck[]) => Rest {
  return (months) => {
    // ── Vermögen: Positionen & Verbindlichkeiten (Stand der Vermögensaufstellung)
    const va = wb.getWorksheet("Vermögensaufstellung");
    const positions: Rest["positions"] = [], liabilities: Rest["liabilities"] = [];
    if (va) {
      for (let r = 19; r <= 29; r++) {
        const name = str(va.getCell(r, 4)), cls = str(va.getCell(r, 8)), amt = num(va.getCell(r, 9));
        if (!name || !cls || amt === null) continue;
        const f = formula(va.getCell(r, 9));
        if (f) findings.push({ severity: "info", area: "Handkorrektur", message: `Vermögensaufstellung!I${r} (${name}) ist Formel ${f} → Wert ${amt} importiert` });
        const pl = str(va.getCell(r, 10));
        positions.push({ name, assetClass: cls, pledged: pl === null ? null : pl.toLowerCase() === "ja", comment: str(va.getCell(r, 12)), amountCents: cents(amt) });
      }
      for (let r = 33; r <= 40; r++) {
        const name = str(va.getCell(r, 4)); if (!name) continue;
        liabilities.push({ name, amountCents: cents(num(va.getCell(r, 9)) ?? 0), comment: str(va.getCell(r, 12)) });
      }
      findings.push({ severity: "info", area: "Datenschutz", message: "Kommentarspalten P/Q der Vermögensaufstellung (private Notizen) wurden bewusst nicht importiert" });
    }

    // ── Vermögen: Klassen-Historie
    const snapshots: Rest["snapshots"] = [];
    const dv = wb.getWorksheet("Daten_Vermögen");
    if (dv) {
      const head: string[] = []; for (let c = 2; c <= 8; c++) head.push(str(dv.getCell(1, c)) ?? `Spalte${c}`);
      let firstMonth = "9999-99-99";
      for (let r = 2; r <= dv.rowCount; r++) {
        const month = monthFromSheet(str(dv.getCell(r, 1)) ?? ""); if (!month) continue;
        if (month < firstMonth) firstMonth = month;
        head.forEach((cls, i) => {
          let v = num(dv.getCell(r, i + 2)); if (v === null) return;
          // F4: Tippfehler Gold Oktober '26 (1.073,93 statt 10.073,93) – vom Eigentümer bestätigt
          if (month === "2026-10-01" && cls === "Gold" && Math.abs(v - 1073.93) < 0.005) {
            v = 10073.93;
            findings.push({ severity: "warn", area: "Manuelle Korrektur", month, message: "Gold Oktober '26: 1.073,93 € → 10.073,93 € (Tippfehler, vom Eigentümer bestätigt)" });
          }
          snapshots.push({ month, assetClass: cls, amountCents: cents(v), kind: "class_total" });
        });
      }
      // Vor Beginn der Klassenerfassung: rückgerechnete Gesamtschätzung (F3: übernehmen, als geschätzt markieren)
      for (const m of months) if (m.month < firstMonth && m.excelWealthEstimateCents !== null)
        snapshots.push({ month: m.month, assetClass: "Gesamt", amountCents: m.excelWealthEstimateCents, kind: "estimated" });
    }

    // ── Sparplan
    const sp = wb.getWorksheet("Sparplan");
    const funds: Rest["funds"] = [], savingsYears: Rest["savingsYears"] = [];
    let settings: Rest["settings"] = {};
    if (sp) {
      const terF = formula(sp.getCell("N8")) ?? "";
      for (let c = 4; c <= 13; c++) {
        const L = String.fromCharCode(64 + c), name = str(sp.getCell(4, c)); if (!name) continue;
        funds.push({
          name, wkn: (str(sp.getCell(5, c)) ?? "").replace(/\s/g, ""), type: str(sp.getCell(6, c)) ?? "", benchmark: str(sp.getCell(7, c)) ?? "",
          ter: num(sp.getCell(8, c)) ?? 0, distributing: /distr|aussch/i.test(str(sp.getCell(9, c)) ?? ""), factor: str(sp.getCell(10, c)) ?? "-",
          monthlyRateCents: cents(num(sp.getCell(11, c)) ?? 0), dividendYield: num(sp.getCell(12, c)) ?? 0, terInWeighting: terF.includes(`${L}11*${L}8`),
        });
      }
      const notW = funds.filter((f) => !f.terInWeighting).map((f) => f.wkn);
      if (notW.length) findings.push({ severity: "info", area: "Sparplan", message: `Gewichtete TER (Excel N8) lässt Fonds ${notW.join(", ")} im Zähler aus, rechnet deren Raten aber im Nenner – Verhalten laut Entscheidung F9 unverändert übernommen` });
      for (let c = 17; c <= 21; c++) {
        const year = num(sp.getCell(7, c)); if (!year) continue;
        savingsYears.push({ year, depositCents: cents(num(sp.getCell(8, c)) ?? 0), performanceCents: cents(num(sp.getCell(9, c)) ?? 0), totalCents: cents(num(sp.getCell(11, c)) ?? 0), dividendsCents: cents(num(sp.getCell(12, c)) ?? 0), actual: true });
      }
      const lastActual = savingsYears.at(-1)?.year ?? 2025;
      const u61 = num(sp.getCell("U61")), u11 = num(sp.getCell("U11"));
      if (u61 !== null && u11 !== null && Math.abs(u61 - u11) > 1) findings.push({ severity: "warn", area: "Sparplan", message: `Szenario „Road to 10M“ nicht importiert: Total ${lastActual} weicht um ${(u61 - u11).toFixed(2)} € vom Ist-Total ab (fest eingetippt). Prognose rechnet in der App aus dem Ist-Total` });
      settings = {
        returnRate: num(sp.getCell("Q6")) ?? 0.1, dividendYield: 0.02, taxRate: 0.26375, inYearFactor: 0.5, contributionGrowth: 0,
        plannedDepositCents: cents(num(sp.getCell("V8")) ?? 30000), firstProjectionYear: lastActual + 1, horizonYear: 2068,
      };
      findings.push({ severity: "warn", area: "Sparplan", message: "Excel-Eingabefeld Q56 (Zins im Szenario 10M) ist wirkungslos; die App nutzt eine einzige editierbare Zielrendite" });
    }

    // ── Ziele
    const goals: Rest["goals"] = [];
    const za = wb.getWorksheet("Zukünftige Anschaffungen");
    if (za) for (let r = 2; r <= 40; r++) {
      for (const [nc, vc, group] of [[1, 2, "Diverses"], [3, 4, "Eigene Wohnung"]] as const) {
        const name = str(za.getCell(r, nc)), v = num(za.getCell(r, vc));
        if (name && v) goals.push({ name, group, targetCents: cents(v) });
      }
    }
    findings.push({ severity: "info", area: "Zukünftige Anschaffungen", message: "Spalten „Aktiendepot/Fonds-Depot“ (Excel-Datentypen, #VALUE!) nicht importiert" });

    // ── Haushaltsrechnung
    let mapping = DEFAULT_MAPPING;
    if (existsSync("data/mapping.json")) mapping = { ...DEFAULT_MAPPING, ...JSON.parse(readFileSync("data/mapping.json", "utf8")) };
    const budgetLines: Rest["budgetLines"] = [];
    const cb = wb.getWorksheet("Cashflow-Budget");
    if (cb) {
      for (const [from, to, type] of [[19, 26, "income"], [30, 45, "expense"]] as const)
        for (let r = from; r <= to; r++) {
          const category = str(cb.getCell(r, 4)); if (!category) continue;
          budgetLines.push({ category, type, monthlyCents: cents(num(cb.getCell(r, 10)) ?? 0), mapping: mapping[category] ?? { groups: [], labelPatterns: [] } });
        }
      findings.push({ severity: "warn", area: "Haushaltsrechnung", message: "Excel-Fehler nicht übernommen: „Sonstiges“ p. a. = ×10 statt ×12; Posten aus der Kommunikation doppelt in „Spenden“; Stichtag 01.07.2021 veraltet. Soll-Werte sind jetzt eigene, editierbare Werte" });
    }

    // ── Wiederkehrende Posten (aus dem neuesten Monatsblatt) und Gehaltstabelle
    const recurring: Rest["recurring"] = [];
    const last = months.at(-1);
    const lw = last ? wb.getWorksheet(last.sheet) : undefined;
    if (lw) {
      const g = num(lw.getCell("H4")); if (g) recurring.push({ group: "gehalt", label: "Gehalt", amountCents: cents(g), kind: "income" });
      for (const [col, group] of [[14, "miete_auto"], [18, "laufend"]] as [number, Group][])
        for (let r = 12; r <= 19; r++) {
          const label = str(lw.getCell(r, col)), a = num(lw.getCell(r, col + 1));
          if (label && a) recurring.push({ group, label, amountCents: cents(a), kind: "expense" });
        }
    }
    const salaryScenarios: Rest["salaryScenarios"] = [];
    const bu = wb.getWorksheet("Budget");
    if (bu) for (let r = 3; r <= 8; r++) {
      const grade = str(bu.getCell(r, 13)); if (!grade) continue;
      salaryScenarios.push({ grade, gross35Cents: cents(num(bu.getCell(r, 14)) ?? 0), net35Cents: num(bu.getCell(r, 15)) === null ? null : cents(num(bu.getCell(r, 15))!), gross40Cents: cents(num(bu.getCell(r, 16)) ?? 0), net40Cents: num(bu.getCell(r, 17)) === null ? null : cents(num(bu.getCell(r, 17))!) });
    }
    findings.push({ severity: "info", area: "Archivblätter", message: "Nicht importiert (Entscheidung F5): Budget_SL1, Test, Zimmerpreis, Future Projections (Daten_Cashflow J–BM). Gehaltstabelle als Szenario-Rechner übernommen" });
    findings.push({ severity: "info", area: "Persönliche Angaben", message: "Name, Anschrift, Familienstand werden nicht importiert (Entscheidung F11)" });

    return { positions, liabilities, snapshots, funds, savingsYears, settings, goals, budgetLines, recurring, salaryScenarios };
  };
}
