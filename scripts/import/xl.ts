import ExcelJS from "exceljs";
import { evalExpression } from "../../src/core/expression";

export type Cell = ExcelJS.Cell;

/** Berechneter Wert (gecachtes Ergebnis bei Formeln). */
export function val(c: Cell): string | number | Date | boolean | null {
  const v = c.value as unknown;
  if (v === null || v === undefined) return null;
  if (typeof v === "object" && !(v instanceof Date)) {
    const o = v as { result?: unknown; richText?: { text: string }[]; error?: string; text?: string };
    if ("error" in o && o.error) return null;
    if ("richText" in o && o.richText) return o.richText.map((t) => t.text).join("");
    if ("formula" in o && typeof (o as { formula?: unknown }).formula === "string" && (o.result === undefined || o.result === null)) {
      // Excel speichert bei Ergebnis 0 oft keinen Cache-Wert: reine Rechenausdrücke selbst auswerten
      return evalExpression((o as { formula: string }).formula);
    }
    if ("result" in o) {
      const r = o.result;
      if (r === undefined || r === null) return null;
      if (typeof r === "object" && !(r instanceof Date)) return null; // Fehlerobjekt
      return r as string | number | Date | boolean;
    }
    if ("text" in o && o.text) return o.text;
    return null;
  }
  return v as string | number | Date | boolean;
}
export const num = (c: Cell): number | null => { const v = val(c); return typeof v === "number" && Number.isFinite(v) ? v : null; };
export const str = (c: Cell): string | null => { const v = val(c); return typeof v === "string" ? v.replace(/ /g, " ").trim() || null : null; };
export const dateOf = (c: Cell): string | null => { const v = val(c); return v instanceof Date ? v.toISOString().slice(0, 10) : null; };

/** Formeltext (ohne führendes =) falls Zelle eine Formel ist. */
export function formula(c: Cell): string | null {
  const v = c.value as unknown;
  if (v && typeof v === "object" && !(v instanceof Date)) {
    const o = v as { formula?: string; sharedFormula?: string };
    if (o.formula) return o.formula;
    if (o.sharedFormula) return `(geteilte Formel ${o.sharedFormula})`;
  }
  return null;
}
export const isSum = (c: Cell) => /^SUM\(/i.test(formula(c) ?? "");
/** Reine Rechenausdrücke wie -41.97-36-44 (keine Zellbezüge/Funktionen). */
export const isArithmetic = (f: string | null) => !!f && /^[-+(\d.][-+*/()\d.\s]*$/.test(f) && /[-+*/]/.test(f.slice(1));

export const cents = (euro: number) => { const x = euro * 100; return (x < 0 ? -1 : 1) * Math.round(Math.abs(x) + 1e-9); };
/** Stabiler 64-Bit-Hash (zwei FNV-1a-Läufe), browser- und node-tauglich; nur für Idempotenz-Schlüssel. */
export function sha(s: string): string {
  let h1 = 0x811c9dc5, h2 = 0x01000193 ^ 0xdeadbeef;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c ^ (i & 0xff), 0x85ebca6b) >>> 0;
  }
  return h1.toString(16).padStart(8, "0") + h2.toString(16).padStart(8, "0");
}

const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
export function monthFromSheet(name: string): string | null {
  const m = /^(\p{L}+) '(\d\d)$/u.exec(name.trim());
  if (!m) return null;
  const i = MONTHS.indexOf(m[1]!);
  return i < 0 ? null : `20${m[2]}-${String(i + 1).padStart(2, "0")}-01`;
}
export const colLetter = (n: number): string => { let s = ""; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; };
