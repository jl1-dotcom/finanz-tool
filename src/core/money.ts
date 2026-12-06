/** Geldbeträge sind immer ganze Cent (number, safe integer). Nie Float-Euro speichern. */
export type Cents = number;

export function roundCents(euro: number): Cents {
  // halb weg von null; Epsilon gegen Binärfehler (z. B. 1.005)
  const x = euro * 100;
  const sign = x < 0 ? -1 : 1;
  return sign * Math.round(Math.abs(x) + 1e-9);
}

export const toEuro = (c: Cents): number => c / 100;

const eur = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const eurRound = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const pct = new Intl.NumberFormat("de-DE", { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 });

export const formatEUR = (c: Cents, opts?: { round?: boolean }) =>
  (opts?.round ? eurRound : eur).format(c / 100);
export const formatPercent = (ratio: number) => pct.format(ratio);
export const formatSigned = (c: Cents) => (c > 0 ? "+" : "") + formatEUR(c);
export const formatSignedPercent = (r: number) => (r > 0 ? "+" : "") + formatPercent(r);

const plain = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Betrag für Eingabefelder: "48.500,00" (ohne Währungssymbol, Betrag positiv). */
export const formatInput = (c: Cents): string => plain.format(Math.abs(c) / 100);
