import type { Cents } from "./money";

export type Kind = "income" | "expense" | "transfer";
export type Group =
  | "gehalt" | "kindergeld" | "einnahme_laufend" | "einmalzahlung"
  | "laufend" | "miete_auto" | "sonstiges" | "abhebung" | "einkauf_essen" | "umbuchung";

/** Monat als "YYYY-MM". */
export type MonthKey = string;

export type Booking = {
  id: string; month: MonthKey; kind: Kind; group: Group; label: string;
  amount: Cents;            // Einnahme +, Ausgabe −, Umbuchung ±
  bookedOn?: string; expr?: string;
};

export type Recurring = { id: string; kind: "income" | "expense"; group: Group; label: string; amount: Cents; active: boolean };

export const GROUPS: { id: Group; label: string; kind: Kind }[] = [
  { id: "gehalt", label: "Gehalt", kind: "income" },
  { id: "kindergeld", label: "Kindergeld", kind: "income" },
  { id: "einnahme_laufend", label: "Laufende Einnahmen", kind: "income" },
  { id: "einmalzahlung", label: "Einmalzahlungen", kind: "income" },
  { id: "laufend", label: "Laufende Zahlungen", kind: "expense" },
  { id: "miete_auto", label: "Miete & Auto", kind: "expense" },
  { id: "sonstiges", label: "Sonstiges (inkl. Rücklagen)", kind: "expense" },
  { id: "abhebung", label: "Abhebung", kind: "expense" },
  { id: "einkauf_essen", label: "Einkauf & Essen", kind: "expense" },
  { id: "umbuchung", label: "Umbuchungen", kind: "transfer" },
];
export const groupLabel = (g: Group) => GROUPS.find((x) => x.id === g)!.label;
export const groupKind = (g: Group): Kind => GROUPS.find((x) => x.id === g)!.kind;
