// Läuft nur lokal: braucht data/Financial_Masterdata.xlsx und data/acceptance.json (beide gitignored).
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildBundle } from "../../scripts/import/file";
import { reconcile } from "../../scripts/import/report";

const have = existsSync("data/Financial_Masterdata.xlsx") && existsSync("data/acceptance.json");

describe.skipIf(!have)("Abnahmewerte (lokal)", () => {
  const acc = have ? JSON.parse(readFileSync("data/acceptance.json", "utf8")) : {};
  let bundle: Awaited<ReturnType<typeof buildBundle>>;
  const get = async () => (bundle ??= await buildBundle("data/Financial_Masterdata.xlsx"));

  it("Netto-Vermögen und Klassen stimmen auf den Cent", async () => {
    const b = await get();
    const snap = b.snapshots.filter((s) => s.month === acc.month && s.kind === "class_total");
    const total = snap.reduce((s, x) => s + x.amountCents, 0);
    expect(total).toBe(acc.netWorthCents);
    for (const [cls, v] of Object.entries(acc.classCents)) expect(snap.find((s) => s.assetClass === cls)?.amountCents).toBe(v);
    // Positionen (Vermögensaufstellung) ergeben dieselbe Summe
    expect(b.positions.reduce((s, p) => s + p.amountCents, 0) - b.liabilities.reduce((s, l) => s + l.amountCents, 0)).toBe(acc.netWorthCents);
  });

  it("Monat Nov '26: Einnahmen, Ausgaben, P/L, Kontostand", async () => {
    const r = reconcile(await get()).find((x) => x.m.month === acc.month)!;
    expect(r.income).toBe(acc.incomeCents);
    expect(r.expenses).toBe(acc.expensesCents);
    expect(r.pl).toBe(acc.profitLossCents);
    expect(r.closing).toBe(acc.closingCents);
  });

  it("Kontostand-Kette entspricht Daten_Cashflow in jedem Monat", async () => {
    for (const r of reconcile(await get())) expect(Math.abs(r.dCash ?? 0)).toBeLessThanOrEqual(1);
  });

  it("Gold Okt '26 ist korrigiert; Import ist wiederholbar (gleiche Schlüssel, keine Duplikate)", async () => {
    const b = await get();
    expect(b.snapshots.find((s) => s.month === "2026-10-01" && s.assetClass === "Gold")?.amountCents).toBe(1007393);
    const again = await buildBundle("data/Financial_Masterdata.xlsx");
    expect(again.entries.map((e) => e.key)).toEqual(b.entries.map((e) => e.key));
    expect(new Set(b.entries.map((e) => e.key)).size).toBe(b.entries.length);
  });
}, 60_000);
