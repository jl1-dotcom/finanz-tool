/** Rein synthetische Demodaten – keine echten Werte. Deterministisch (Seed). */
import type { Cents } from "@/core/money";

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}
const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];

export const ASSET_CLASSES = ["Aktien", "bAV", "Cash", "Gold", "Immobilien"] as const;
export type AssetClass = (typeof ASSET_CLASSES)[number];

export type MonthRow = {
  key: string; label: string; short: string;
  cash: Cents; salary: Cents; salaryYtd: Cents; expenses: Cents; profitLoss: Cents;
  assets: Record<AssetClass, Cents>; netWorth: Cents; estimated: boolean;
};

export function buildDemo(): MonthRow[] {
  const r = rng(42);
  const rows: MonthRow[] = [];
  const start = { y: 2019, m: 0 };
  const n = 84;
  let cash = 6_000_00, stocks = 12_000_00, bav = 2_000_00, gold = 3_000_00, re = 0, ytd = 0;
  for (let i = 0; i < n; i++) {
    const y = start.y + Math.floor((start.m + i) / 12), m = (start.m + i) % 12;
    if (m === 0) ytd = 0;
    const salary = Math.round((2800 + i * 18 + (m === 11 ? 1500 : 0) + r() * 120) * 100);
    const expenses = Math.round((2200 + r() * 700 + i * 6 + (m === 6 ? 900 : 0)) * 100);
    const pl = salary - expenses;
    ytd += salary;
    cash += pl;
    const invest = Math.max(0, cash - 9_000_00) + Math.round(r() * 500_00); // Überschuss wird investiert
    cash -= invest;
    stocks = Math.round(stocks * (1 + (r() - 0.44) * 0.07) + invest);
    bav += 250_00 + Math.round(r() * 40_00);
    gold = Math.round(gold * (1 + (r() - 0.48) * 0.03));
    if (i > 40) re = Math.round(re * 1.002 + (i === 41 ? 1_500_00 : 8_00));
    const assets = { Aktien: stocks, bAV: bav, Cash: Math.max(cash, 0), Gold: gold, Immobilien: re };
    const netWorth = Object.values(assets).reduce((a, b) => a + b, 0);
    rows.push({
      key: `${y}-${String(m + 1).padStart(2, "0")}`, label: `${MONTHS[m]} ${y}`, short: `${MONTHS[m]!.slice(0, 3)} ${String(y).slice(2)}`,
      cash, salary, salaryYtd: ytd, expenses, profitLoss: pl, assets, netWorth, estimated: i < 14,
    });
  }
  return rows;
}
