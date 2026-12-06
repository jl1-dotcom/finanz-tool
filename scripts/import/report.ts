import type { Bundle } from "./types";

const eur = (c: number | null) => (c === null ? "–" : (c / 100).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

/** Abgleich je Monat: Summe der importierten Buchungen gegen Daten_Cashflow. Abweichungen werden nur gemeldet. */
export function reconcile(b: Bundle) {
  let closing = b.openingBalanceCents;
  return b.months.map((m) => {
    const es = b.entries.filter((e) => e.month === m.month);
    const income = es.filter((e) => e.kind === "income").reduce((s, e) => s + e.amountCents, 0);
    const expenses = -es.filter((e) => e.kind === "expense").reduce((s, e) => s + e.amountCents, 0);
    const transfers = es.filter((e) => e.kind === "transfer").reduce((s, e) => s + e.amountCents, 0);
    const pl = income - expenses;
    closing = closing + pl + transfers;
    const dExp = m.excelExpensesCents === null ? null : expenses - m.excelExpensesCents;
    const dPl = m.excelPlCents === null ? null : pl - m.excelPlCents;
    const dCash = m.excelCashCents === null ? null : closing - m.excelCashCents;
    const tol = Math.max(3, es.length); // ±1 Cent je Buchung (Entscheidung F12)
    const ok = [dExp, dPl].every((d) => d === null || Math.abs(d) <= tol);
    return { m, n: es.length, income, expenses, pl, transfers, closing, dExp, dPl, dCash, ok, tol };
  });
}

export function buildReport(b: Bundle): string {
  const rows = reconcile(b);
  const bad = rows.filter((r) => !r.ok);
  const out: string[] = [];
  out.push(`# Importbericht`, ``, `> Enthält echte Zahlen – nicht ins Repo. Erzeugt: ${b.generatedAt}`, ``);
  out.push(`- Monate: **${rows.length}** · Buchungen: **${b.entries.length}** (davon Umbuchungen: ${b.entries.filter((e) => e.kind === "transfer").length})`);
  out.push(`- Monate ohne Abweichung (Ausgaben und P/L, Toleranz ±1 Cent je Buchung): **${rows.length - bad.length}** · **mit Abweichung: ${bad.length}**`);
  out.push(`- Startsaldo (aus erstem Monat abgeleitet): ${eur(b.openingBalanceCents)} €`, ``);
  out.push(`## Abweichungen (Summe der Buchungen ≠ Daten_Cashflow)`, ``);
  if (!bad.length) out.push(`Keine.`, ``);
  else {
    out.push(`| Monat | Layout | Buchungen | Ausgaben (App) | Ausgaben (Excel) | Δ Ausgaben | P/L (App) | P/L (Excel) | Δ P/L |`, `|---|---|---|---|---|---|---|---|---|`);
    for (const r of bad) out.push(`| ${r.m.month.slice(0, 7)} | ${r.m.epoch} | ${r.n} | ${eur(r.expenses)} | ${eur(r.m.excelExpensesCents)} | ${eur(r.dExp)} | ${eur(r.pl)} | ${eur(r.m.excelPlCents)} | ${eur(r.dPl)} |`);
    out.push(``);
  }
  out.push(`## Kontostand-Kette`, ``);
  const cashBad = rows.filter((r) => r.dCash !== null && Math.abs(r.dCash) > 1);
  out.push(cashBad.length ? `Abweichung des berechneten Kontostands zu Daten_Cashflow in ${cashBad.length} Monaten (Folge der Abweichungen oben).` : `Berechneter Kontostand stimmt in allen Monaten mit Daten_Cashflow überein (Umbuchungen eingerechnet).`, ``);
  out.push(`## Alle Monate`, ``, `| Monat | Layout | Buchungen | Einnahmen | Ausgaben | P/L | Umbuchung | Kontostand | Δ Kontostand zu Excel |`, `|---|---|---|---|---|---|---|---|---|`);
  for (const r of rows) out.push(`| ${r.m.month.slice(0, 7)} | ${r.m.epoch} | ${r.n} | ${eur(r.income)} | ${eur(r.expenses)} | ${eur(r.pl)} | ${eur(r.transfers)} | ${eur(r.closing)} | ${eur(r.dCash)} |`);
  out.push(``, `## Befunde`, ``);
  for (const sev of ["error", "warn", "info"] as const) {
    const f = b.findings.filter((x) => x.severity === sev);
    if (!f.length) continue;
    out.push(`### ${sev === "error" ? "Fehler" : sev === "warn" ? "Warnungen" : "Hinweise"} (${f.length})`, ``);
    for (const x of f) out.push(`- [${x.area}]${x.month ? ` ${x.month.slice(0, 7)}` : ""} ${x.message}`);
    out.push(``);
  }
  return out.join("\n");
}
