export type Group =
  | "gehalt" | "kindergeld" | "einnahme_laufend" | "einmalzahlung"
  | "laufend" | "miete_auto" | "sonstiges" | "abhebung" | "einkauf_essen" | "umbuchung";

export type Entry = {
  key: string;            // stabil: hash(sheet|zelle|betrag|label) → Idempotenz
  month: string;          // YYYY-MM-01
  kind: "income" | "expense" | "transfer";
  group: Group;
  label: string;
  amountCents: number;    // Einnahme +, Ausgabe −
  bookedOn: string | null;
  expr: string | null;    // Originalausdruck/Formel (Notiz)
  sourceSheet: string;
  sourceCell: string;
};

export type MonthCheck = {
  month: string; sheet: string; epoch: string;
  excelCashCents: number | null; excelSalaryCents: number | null; excelExpensesCents: number | null; excelPlCents: number | null;
  excelWealthEstimateCents: number | null;
};

export type Finding = { severity: "info" | "warn" | "error"; area: string; month?: string; message: string };

export type Bundle = {
  generatedAt: string;
  openingBalanceCents: number;
  months: MonthCheck[];
  entries: Entry[];
  positions: { name: string; assetClass: string; pledged: boolean | null; comment: string | null; amountCents: number }[];
  liabilities: { name: string; amountCents: number; comment: string | null }[];
  snapshots: { month: string; assetClass: string; amountCents: number; kind: "class_total" | "estimated" }[];
  funds: { wkn: string; name: string; type: string; benchmark: string; ter: number; distributing: boolean; factor: string; monthlyRateCents: number; dividendYield: number; terInWeighting: boolean }[];
  savingsYears: { year: number; depositCents: number; performanceCents: number; totalCents: number; dividendsCents: number; actual: boolean }[];
  settings: Record<string, unknown>;
  goals: { name: string; group: string; targetCents: number }[];
  budgetLines: { category: string; type: "income" | "expense"; monthlyCents: number; mapping: { groups: string[]; labelPatterns: string[] } }[];
  recurring: { group: Group; label: string; amountCents: number; kind: "income" | "expense" }[];
  salaryScenarios: { grade: string; gross35Cents: number; net35Cents: number | null; gross40Cents: number; net40Cents: number | null }[];
  findings: Finding[];
};
