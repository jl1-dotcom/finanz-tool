/** Sichere Arithmetik für Excel-Ausdrücke wie "-41.97-36-44" (kein eval). Liefert null bei Fehler. */
export function evalExpression(src: string): number | null {
  const s = src.replace(/^=/, "").replace(/\s+/g, "").replace(/,/g, ".");
  if (!s || !/^[-+*/().\d]+$/.test(s)) return null;
  let i = 0;
  const peek = () => s[i];
  function expr(): number {
    let v = term();
    while (peek() === "+" || peek() === "-") { const op = s[i++]; const r = term(); v = op === "+" ? v + r : v - r; }
    return v;
  }
  function term(): number {
    let v = unary();
    while (peek() === "*" || peek() === "/") { const op = s[i++]; const r = unary(); v = op === "*" ? v * r : v / r; }
    return v;
  }
  function unary(): number {
    if (peek() === "-") { i++; return -unary(); }
    if (peek() === "+") { i++; return unary(); }
    if (peek() === "(") { i++; const v = expr(); if (s[i++] !== ")") throw new Error("paren"); return v; }
    const m = /^\d*\.?\d+/.exec(s.slice(i)) ?? /^\d+\.?/.exec(s.slice(i));
    if (!m) throw new Error("num");
    i += m[0].length;
    return parseFloat(m[0]);
  }
  try {
    const v = expr();
    return i === s.length && Number.isFinite(v) ? v : null;
  } catch { return null; }
}
