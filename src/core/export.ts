import type { Booking } from "./types";
import { groupLabel } from "./types";

/** CSV-Zelle: Semikolon-getrennt (deutsches Excel); Textzellen gegen Formel-Injektion absichern (=, +, -, @, Tab, CR am Anfang). */
export function csvText(v: string): string {
  let s = v.replace(/\r?\n/g, " ");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export const csvAmount = (cents: number) => `${cents < 0 ? "-" : ""}${Math.floor(Math.abs(cents) / 100)},${String(Math.abs(cents) % 100).padStart(2, "0")}`;

export function entriesToCsv(entries: Booking[]): string {
  const head = ["Monat", "Datum", "Art", "Gruppe", "Bezeichnung", "Betrag EUR", "Notiz"].join(";");
  const art = { income: "Einnahme", expense: "Ausgabe", transfer: "Umbuchung" } as const;
  const rows = [...entries].sort((a, b) => a.month.localeCompare(b.month) || (a.bookedOn ?? "").localeCompare(b.bookedOn ?? ""))
    .map((e) => [e.month, e.bookedOn ?? "", art[e.kind], csvText(groupLabel(e.group)), csvText(e.label), csvAmount(e.amount), csvText(e.expr ?? "")].join(";"));
  return "﻿" + [head, ...rows].join("\r\n") + "\r\n"; // BOM für Excel
}
