/** Synthetische Startdaten für Demo/Tests – keine echten Werte. Deterministisch. */
import type { BudgetLine } from "@/core/budget";
import { shiftMonth } from "@/core/month";
import type { Booking, Group, Recurring } from "@/core/types";
import type { Position, Snapshot } from "@/core/wealth";

export type AppState = {
  opening: number; openingMonth: string;
  entries: Booking[]; recurring: Recurring[];
  positions: Position[]; snapshots: Snapshot[]; budget: BudgetLine[];
  giroPositionId: string | null;
};

function rng(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }; }

export const RECURRING_SEED: Recurring[] = [
  { id: "r1", kind: "income", group: "gehalt", label: "Gehalt", amount: 325000, active: true },
  { id: "r2", kind: "expense", group: "miete_auto", label: "Miete", amount: -78000, active: true },
  { id: "r3", kind: "expense", group: "miete_auto", label: "Strom", amount: -6800, active: true },
  { id: "r4", kind: "expense", group: "miete_auto", label: "Internet", amount: -4500, active: true },
  { id: "r5", kind: "expense", group: "miete_auto", label: "Auto", amount: -25500, active: true },
  { id: "r6", kind: "expense", group: "laufend", label: "Streaming", amount: -1099, active: true },
  { id: "r7", kind: "expense", group: "laufend", label: "Fitnessstudio", amount: -2740, active: true },
  { id: "r8", kind: "expense", group: "laufend", label: "Versicherungen", amount: -4120, active: true },
  { id: "r9", kind: "expense", group: "laufend", label: "ETF-Sparplan", amount: -150000, active: true },
];

export function seedState(): AppState {
  const r = rng(7);
  const months = Array.from({ length: 14 }, (_, i) => shiftMonth("2025-10", i));
  const entries: Booking[] = [];
  let id = 0;
  const add = (month: string, kind: Booking["kind"], group: Group, label: string, amount: number, day: number) =>
    entries.push({ id: `s${id++}`, month, kind, group, label, amount, bookedOn: `${month}-${String(day).padStart(2, "0")}` });
  const shops = ["Supermarkt", "Drogerie", "Bäcker", "Restaurant", "Lunch", "Tierbedarf"];
  months.forEach((m, mi) => {
    for (const rc of RECURRING_SEED) add(m, rc.kind, rc.group, rc.label, rc.amount, 1);
    const n = 6 + Math.floor(r() * 6);
    for (let k = 0; k < n; k++) add(m, "expense", "einkauf_essen", shops[Math.floor(r() * shops.length)]!, -Math.round((4 + r() * 55) * 100), 2 + Math.floor(r() * 26));
    for (let k = 0; k < 2; k++) add(m, "expense", "abhebung", "Bargeld", -Math.round((20 + r() * 60) * 100 / 10) * 10, 3 + k * 12);
    for (let k = 0; k < 1 + Math.floor(r() * 3); k++) add(m, "expense", "sonstiges", ["Kino", "Geschenk", "Reise", "Kleidung"][Math.floor(r() * 4)]!, -Math.round((15 + r() * 220) * 100), 5 + Math.floor(r() * 20));
    if (mi % 5 === 2) add(m, "income", "einmalzahlung", "Rückerstattung", Math.round((50 + r() * 300) * 100), 14);
    if (mi % 4 === 1) add(m, "income", "einnahme_laufend", "Dividende", Math.round((20 + r() * 70) * 100), 20);
    if (mi === 5) add(m, "transfer", "umbuchung", "Umbuchung Tagesgeld", -300000, 9);
  });
  const positions: Position[] = [
    { id: "p1", name: "Girokonto", assetClass: "Cash", amount: 90000, active: true, comment: "Hauptkonto" },
    { id: "p2", name: "Tagesgeld", assetClass: "Cash", amount: 940000, active: true, comment: "Notgroschen" },
    { id: "p3", name: "Wertpapierdepot", assetClass: "Aktien", amount: 4850000, active: true, comment: "ETF-Sparplan" },
    { id: "p4", name: "Betriebliche Altersvorsorge", assetClass: "bAV", amount: 1210000, active: true },
    { id: "p5", name: "Gold", assetClass: "Gold", amount: 310000, active: true },
    { id: "p6", name: "Immobilienfonds", assetClass: "Immobilien", amount: 150000, active: true },
    { id: "p7", name: "Kreditkarte", assetClass: "Kredite", amount: 0, liability: true, active: true },
  ];
  const snapshots: Snapshot[] = months.slice(0, -1).flatMap((m, i) => [
    { month: m, assetClass: "Cash", amount: 900000 + i * 12000, kind: i < 3 ? "estimated" as const : "class_total" as const },
    { month: m, assetClass: "Aktien", amount: 3600000 + i * 95000, kind: i < 3 ? "estimated" as const : "class_total" as const },
    { month: m, assetClass: "bAV", amount: 1000000 + i * 15000, kind: "class_total" as const },
    { month: m, assetClass: "Gold", amount: 300000, kind: "class_total" as const },
    { month: m, assetClass: "Immobilien", amount: 140000 + i * 700, kind: "class_total" as const },
  ]);
  const L = (id: string, category: string, type: "income" | "expense", monthly: number, groups: string[], labelPatterns: string[] = []): BudgetLine => ({ id, category, type, monthly, mapping: { groups, labelPatterns } });
  const budget: BudgetLine[] = [
    L("b1", "Gehalt", "income", 325000, ["gehalt"]),
    L("b2", "Sonstige Einnahmen", "income", 8000, ["einnahme_laufend", "einmalzahlung"]),
    L("b3", "Wohnen inkl. Nebenkosten", "expense", 89300, [], ["^Miete", "Strom", "Internet"]),
    L("b4", "Nahrungs- und Genussmittel", "expense", 35000, ["einkauf_essen"]),
    L("b5", "Mobilität", "expense", 25500, [], ["^Auto"]),
    L("b6", "Freizeit & Abhebung", "expense", 20000, ["abhebung"], ["Fitness"]),
    L("b7", "Investment", "expense", 150000, [], ["ETF-Sparplan"]),
    L("b8", "Versicherungen & Abos", "expense", 5200, [], ["Versicherung", "Streaming"]),
    L("b9", "Sonstiges", "expense", 15000, ["sonstiges"]),
  ];
  return { opening: 800000, openingMonth: months[0]!, entries, recurring: RECURRING_SEED, positions, snapshots, budget, giroPositionId: "p1" };
}
