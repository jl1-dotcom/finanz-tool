import { monthLabel } from "@/core/month";
import type { Summary } from "@/core/month";
import type { Booking, MonthKey } from "@/core/types";
import { makeSnapshot, snapshotNet, type Snapshot } from "@/core/wealth";
import type { AppState } from "./seed";
import { ASSET_CLASSES, type AssetClass, type MonthRow } from "./demo";

const SHORT = (m: MonthKey) => `${monthLabel(m).slice(0, 3)} ${m.slice(2, 4)}`;

/** Monatsreihen für das Dashboard aus den echten App-Daten.
 *  Vermögen: Monats-Snapshots; für den letzten Buchungsmonat ohne Snapshot die aktuellen Positionen. */
export function stateToRows(state: AppState, chain: Map<MonthKey, Summary>, byMonth: Map<MonthKey, Booking[]>): MonthRow[] {
  const snapByMonth = new Map<MonthKey, Snapshot[]>();
  for (const s of state.snapshots) (snapByMonth.get(s.month) ?? snapByMonth.set(s.month, []).get(s.month)!).push(s);

  const lastBooked = [...chain.keys()].sort().at(-1);
  if (lastBooked && !snapByMonth.has(lastBooked) && state.positions.length) snapByMonth.set(lastBooked, makeSnapshot(lastBooked, state.positions));

  const ytd = new Map<string, number>();
  const rows: MonthRow[] = [];
  for (const key of [...snapByMonth.keys()].sort()) {
    const snaps = snapByMonth.get(key)!;
    const sum = chain.get(key);
    const entries = byMonth.get(key) ?? [];
    const salary = entries.filter((e) => e.group === "gehalt").reduce((s, e) => s + e.amount, 0);
    const year = key.slice(0, 4);
    const y = (ytd.get(year) ?? 0) + salary;
    ytd.set(year, y);
    const assets = Object.fromEntries(ASSET_CLASSES.map((c) => [c, snaps.filter((s) => s.assetClass === c).reduce((t, s) => t + s.amount, 0)])) as Record<AssetClass, number>;
    rows.push({
      key, label: monthLabel(key), short: SHORT(key),
      cash: sum?.closing ?? 0, salary, salaryYtd: y, expenses: sum?.expenses ?? 0, profitLoss: sum?.profitLoss ?? 0,
      assets, netWorth: snapshotNet(snaps), estimated: snaps.some((s) => s.kind === "estimated"),
    });
  }
  return rows;
}
