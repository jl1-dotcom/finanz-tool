"use client";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { useMemo, useState } from "react";
import { annual, budgetVsActual } from "@/core/budget";
import { formatInput } from "@/core/money";
import { parseAmountInput, shiftMonth } from "@/core/month";
import { useStore } from "@/lib/store";
import { Amount, usePrivacy } from "./privacy";
import { Card } from "./ui";

function Soll({ value, onChange, label }: { value: number; onChange: (c: number) => void; label: string }) {
  const { hidden } = usePrivacy();
  const [t, setT] = useState<string | null>(null);
  return (
    <input className="input num !w-28 text-right" inputMode="decimal" aria-label={label} readOnly={hidden}
      value={t ?? (hidden ? "••••" : formatInput(value))}
      onFocus={() => setT(formatInput(value))} onChange={(e) => setT(e.target.value)}
      onBlur={() => { if (t !== null) { const p = parseAmountInput(t); if (p) onChange(Math.abs(p.cents)); setT(null); } }}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} />
  );
}

export function HaushaltPage() {
  const { state, months, setBudget } = useStore();
  const [n, setN] = useState(6);
  const latest = months.at(-1) ?? "2026-01";
  const range = useMemo(() => new Set(Array.from({ length: n }, (_, i) => shiftMonth(latest, -i))), [latest, n]);
  const res = useMemo(() => budgetVsActual(state.budget, state.entries.filter((e) => range.has(e.month)), n), [state.budget, state.entries, range, n]);
  const setSoll = (id: string, c: number) => setBudget(state.budget.map((b) => (b.id === id ? { ...b, monthly: c } : b)));

  const table = (type: "income" | "expense", title: string) => {
    const rows = res.rows.filter((r) => r.type === type);
    const sumP = rows.reduce((s, r) => s + r.plannedMonthly, 0), sumA = rows.reduce((s, r) => s + r.actualMonthly, 0);
    return (
      <Card title={title}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[34rem] text-sm">
            <thead><tr className="text-left text-xs text-faint"><th className="pb-2 font-normal">Kategorie</th><th className="pb-2 text-right font-normal">Soll / Monat</th><th className="pb-2 text-right font-normal">Ist / Monat</th><th className="pb-2 text-right font-normal">Differenz</th><th className="pb-2 text-right font-normal">Soll p. a.</th></tr></thead>
            <tbody className="divide-y divide-[var(--card-edge)]">
              {rows.map((r) => {
                // Ausgaben: Ist über Soll = schlecht; Einnahmen: Ist unter Soll = schlecht
                const bad = type === "expense" ? r.diff > 0 : r.diff < 0;
                const Icon = r.diff > 0 ? ArrowUpRight : ArrowDownRight;
                return (
                  <tr key={r.id}>
                    <td className="py-2 pr-2">{r.category}</td>
                    <td className="py-2 text-right"><Soll label={`${r.category} Soll pro Monat`} value={r.plannedMonthly} onChange={(c) => setSoll(r.id, c)} /></td>
                    <td className="py-2 text-right"><Amount cents={r.actualMonthly} /></td>
                    <td className={`py-2 text-right ${r.diff === 0 ? "" : bad ? "text-neg" : "text-pos"}`}>{r.diff !== 0 && <Icon className="mr-1 inline size-3.5" aria-hidden />}<Amount cents={r.diff} /></td>
                    <td className="py-2 text-right text-muted"><Amount cents={annual(r.plannedMonthly)} round /></td>
                  </tr>
                );
              })}
              <tr className="font-medium"><td className="py-2">Summe</td><td className="py-2 text-right"><Amount cents={sumP} /></td><td className="py-2 text-right"><Amount cents={sumA} /></td><td className="py-2 text-right"><Amount cents={sumA - sumP} /></td><td className="py-2 text-right text-muted"><Amount cents={annual(sumP)} round /></td></tr>
            </tbody>
          </table>
        </div>
      </Card>
    );
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Haushaltsrechnung</h1><p className="text-sm text-muted">Soll-Budget gegen Ist aus den Buchungen (Monatsdurchschnitt)</p></div>
        <div role="radiogroup" aria-label="Zeitraum Ist-Werte" className="flex gap-1.5">
          {[3, 6, 12].map((k) => <button key={k} role="radio" aria-checked={n === k} className="pill" aria-pressed={n === k} onClick={() => setN(k)}>{k} Monate</button>)}
        </div>
      </header>
      <div className="grid gap-5 sm:grid-cols-2">
        <Card title="Überschuss Soll / Monat"><div className="text-3xl font-semibold" data-testid="soll-surplus"><Amount cents={res.plannedSurplus} /></div></Card>
        <Card title={`Überschuss Ist / Monat (Ø ${n} Monate)`}><div className={`text-3xl font-semibold ${res.actualSurplus >= 0 ? "text-pos" : "text-neg"}`}><Amount cents={res.actualSurplus} /></div>{res.unassignedMonthly !== 0 && <p className="mt-1 text-xs text-faint">Nicht zugeordnete Ausgaben/Monat: <Amount cents={res.unassignedMonthly} /> (in Kategorien-Zuordnung ergänzen)</p>}</Card>
      </div>
      {table("income", "Einnahmen")}
      {table("expense", "Ausgaben")}
    </div>
  );
}
