import { allocation, netWorth } from "./finance";
import type { Cents } from "./money";

export type Position = { id: string; name: string; assetClass: string; amount: Cents; liability?: boolean; active: boolean; comment?: string };
export type Snapshot = { month: string; assetClass: string; amount: Cents; kind: "position" | "class_total" | "estimated" };

export function totals(positions: Position[]) {
  const act = positions.filter((p) => p.active);
  const assets = act.filter((p) => !p.liability).reduce((s, p) => s + p.amount, 0);
  const liabilities = act.filter((p) => p.liability).reduce((s, p) => s + Math.abs(p.amount), 0);
  return { assets, liabilities, net: netWorth(assets, liabilities), allocation: allocation(act.filter((p) => !p.liability).map((p) => ({ assetClass: p.assetClass, amount: p.amount }))) };
}

/** Monats-Snapshot aus den aktuellen Positionen (je Klasse; Verbindlichkeiten als Klasse „Kredite“ negativ). */
export function makeSnapshot(month: string, positions: Position[]): Snapshot[] {
  const by = new Map<string, Cents>();
  for (const p of positions.filter((x) => x.active)) {
    const cls = p.liability ? "Kredite" : p.assetClass;
    by.set(cls, (by.get(cls) ?? 0) + (p.liability ? -Math.abs(p.amount) : p.amount));
  }
  return [...by.entries()].map(([assetClass, amount]) => ({ month, assetClass, amount, kind: "class_total" as const }));
}

export const snapshotNet = (s: Snapshot[]) => s.reduce((t, x) => t + x.amount, 0);

/** Abstimmung: berechneter Kontostand der Monatsrechnung vs. manuell eingetragener Ist-Stand eines Kontos. */
export const reconcileAccount = (computed: Cents, manual: Cents) => ({ computed, manual, diff: manual - computed });
