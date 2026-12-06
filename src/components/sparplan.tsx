"use client";
import { useMemo, useState } from "react";
import { Bar, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatEUR, formatInput, formatPercent } from "@/core/money";
import { parseAmountInput } from "@/core/month";
import { project } from "@/core/projection";
import { fundsWeightedTer, totalCagr, totalMonthlyRate } from "@/core/sparplan";
import { useStore } from "@/lib/store";
import { Amount, HIDDEN, usePrivacy } from "./privacy";
import { Card, CountUp } from "./ui";

const COLORS = ["#34d399", "#22d3ee", "#60a5fa", "#a78bfa", "#94a3b8", "#f0abfc", "#fbbf24", "#fb7185", "#2dd4bf", "#818cf8"];

function Slider({ id, label, value, min, max, step, onChange, format }: { id: string; label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; format: (v: number) => string }) {
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between"><label htmlFor={id} className="text-sm text-muted">{label}</label><output htmlFor={id} className="num text-sm font-medium">{format(value)}</output></div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-[var(--accent)]" />
    </div>
  );
}

export function SparplanPage() {
  const { state, patch } = useStore();
  const { hidden } = usePrivacy();
  const s = state.spar;
  const [horizon, setHorizon] = useState<10 | 20 | 0>(20);

  const lastActual = state.savingsYears.at(-1)?.year ?? s.firstProjectionYear - 1;
  const rows = useMemo(() => project(state.savingsYears, lastActual + 1, Math.max(s.horizonYear, lastActual + 1), s.monthlyDeposit * 12, s), [state.savingsYears, lastActual, s]);
  const shown = rows.filter((r) => (horizon === 0 ? true : r.year <= lastActual + horizon));
  const cum = (() => { let c = 0; return shown.map((r) => (c += r.deposit)); })();
  const chart = shown.map((r, i) => ({ year: String(r.year), Ist: r.actual ? r.total / 100 : null, Prognose: r.actual ? null : r.total / 100, Einzahlungen: cum[i]! / 100 }));
  const ter = fundsWeightedTer(state.funds);
  const lastRow = rows.find((r) => r.year === lastActual), endRow = rows.at(-1)!;
  const cagrActual = totalCagr(rows, state.savingsYears[0]?.year ?? lastActual, lastActual);
  const set = (p: Partial<typeof s>) => patch({ spar: { ...s, ...p } });

  return (
    <div className="space-y-5">
      <header><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Sparplan</h1><p className="text-sm text-muted">Fonds, Ist-Entwicklung und Prognose – Prognosen sind Szenarien, keine Erwartung</p></header>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="glass p-4"><div className="text-xs text-muted">Depotwert {lastActual} (Ist)</div><div className="mt-1 text-xl font-semibold"><CountUp cents={lastRow?.total ?? 0} round /></div></div>
        <div className="glass p-4"><div className="text-xs text-muted">Prognose {endRow.year}</div><div className="mt-1 text-xl font-semibold" data-testid="end-total"><CountUp cents={endRow.total} round /></div></div>
        <div className="glass p-4"><div className="text-xs text-muted">Gewichtete TER</div><div className="num mt-1 text-xl font-semibold">{(ter * 100).toFixed(3).replace(".", ",")} %</div></div>
        <div className="glass p-4"><div className="text-xs text-muted">Ø Wachstum Ist (CAGR)</div><div className="num mt-1 text-xl font-semibold">{cagrActual === null ? "–" : formatPercent(cagrActual)}</div></div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Szenario" subtitle="Regler wirken nur auf die Prognose, nicht auf Ist-Jahre" className="lg:col-span-1">
          <div className="space-y-5">
            <Slider id="ret" label="Zielrendite p. a." value={s.returnRate} min={0} max={0.15} step={0.005} onChange={(v) => set({ returnRate: v })} format={(v) => formatPercent(v)} />
            <Slider id="dep" label="Sparrate pro Monat" value={s.monthlyDeposit} min={0} max={500000} step={5000} onChange={(v) => set({ monthlyDeposit: v })} format={(v) => (hidden ? HIDDEN : formatEUR(v, { round: true }))} />
            <Slider id="dyn" label="Dynamik (Steigerung der Rate p. a.)" value={s.contributionGrowth} min={0} max={0.1} step={0.005} onChange={(v) => set({ contributionGrowth: v })} format={(v) => formatPercent(v)} />
            <Slider id="hor" label="Prognose bis" value={s.horizonYear} min={lastActual + 5} max={2068} step={1} onChange={(v) => set({ horizonYear: v })} format={(v) => String(v)} />
          </div>
          <details className="mt-5 text-sm">
            <summary className="cursor-pointer text-muted">Weitere Einstellungen (Dividende, Steuer)</summary>
            <div className="mt-3 grid grid-cols-2 gap-3">
              {([["Dividendenrendite", "dividendYield"], ["Steuersatz", "taxRate"], ["Anteil Einzahlung im Jahr", "inYearFactor"]] as const).map(([l, k]) => (
                <label key={k} className="block text-xs text-muted">{l} (%)
                  <input className="input num mt-1" inputMode="decimal" defaultValue={(s[k] * 100).toFixed(3).replace(/\.?0+$/, "").replace(".", ",")}
                    onBlur={(e) => { const p = parseAmountInput(e.target.value); if (p) set({ [k]: p.cents / 10000 } as never); }} />
                </label>
              ))}
            </div>
            <p className="mt-2 text-xs text-faint">Wertentwicklung = Vorjahr × Rendite + Einzahlung × Rendite × Anteil. Dividende (netto) = (Vorjahr × Dividendenrendite + Einzahlung × Dividendenrendite × Anteil) × (1 − Steuersatz).</p>
          </details>
        </Card>

        <Card title="Depot-Entwicklung" subtitle="Ist (kräftig) und Prognose (blass) getrennt" className="lg:col-span-2"
          action={<div className="flex gap-1.5" role="group" aria-label="Zeitraum">{([[10, "10 J"], [20, "20 J"], [0, "Alles"]] as const).map(([v, l]) => <button key={l} className="pill" aria-pressed={horizon === v} onClick={() => setHorizon(v)}>{l}</button>)}</div>}>
          <div className="h-80" role="img" aria-label="Säulen Depotwert je Jahr, getrennt nach Ist und Prognose, Linie kumulierte Einzahlungen">
            <ResponsiveContainer>
              <ComposedChart data={chart} margin={{ left: 0, right: 8, top: 8 }}>
                <CartesianGrid stroke="var(--grid)" vertical={false} />
                <XAxis dataKey="year" stroke="var(--fg-faint)" fontSize={11} tickLine={false} axisLine={false} minTickGap={16} />
                <YAxis stroke="var(--fg-faint)" fontSize={11} tickLine={false} axisLine={false} width={56} tickFormatter={(v: number) => (hidden ? "••" : new Intl.NumberFormat("de-DE", { maximumFractionDigits: 0 }).format(v))} />
                <Tooltip cursor={{ fill: "var(--grid)" }} content={({ active, payload, label }) => !active || !payload?.length ? null : (
                  <div className="glass !rounded-xl px-3 py-2 text-xs" role="status"><div className="mb-1 font-medium">{label}</div>
                    {payload.filter((p) => p.value !== null && p.value !== undefined).map((p) => <div key={String(p.name)} className="flex justify-between gap-6"><span className="text-muted">{p.name}</span><span className="num">{hidden ? HIDDEN : formatEUR(Number(p.value) * 100)}</span></div>)}
                  </div>)} />
                <Bar dataKey="Ist" fill="var(--accent)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Prognose" fill="var(--accent-2)" fillOpacity={0.32} stroke="var(--accent-2)" strokeDasharray="3 3" radius={[4, 4, 0, 0]} />
                <Line type="monotone" dataKey="Einzahlungen" stroke="#a78bfa" strokeWidth={2} dot={false} />
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: "var(--fg-muted)" }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card title="Jahreswerte" subtitle="Ist-Jahre sind gekennzeichnet; alle anderen Jahre sind Prognose">
        <div className="max-h-96 overflow-auto">
          <table className="w-full min-w-[40rem] text-sm">
            <thead className="sticky top-0 bg-[var(--bg)] text-left text-xs text-faint"><tr><th className="py-2 font-normal">Jahr</th><th className="font-normal">Art</th><th className="text-right font-normal">Einzahlung</th><th className="text-right font-normal">Wertentwicklung</th><th className="text-right font-normal">Total</th><th className="text-right font-normal">Dividenden (netto)</th></tr></thead>
            <tbody className="divide-y divide-[var(--card-edge)]">
              {rows.map((r) => (
                <tr key={r.year} className={r.actual ? "" : "text-muted"}>
                  <td className="py-1.5">{r.year}</td><td><span className="badge">{r.actual ? "Ist" : "Prognose"}</span></td>
                  <td className="text-right"><Amount cents={r.deposit} round /></td><td className="text-right"><Amount cents={r.performance} round /></td><td className="text-right font-medium"><Amount cents={r.total} round /></td><td className="text-right"><Amount cents={r.dividends} round /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Fonds" subtitle={`Summe Sparrate ${hidden ? HIDDEN : formatEUR(totalMonthlyRate(state.funds), { round: true })} / Monat`} className="lg:col-span-2">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[38rem] text-sm">
              <thead className="text-left text-xs text-faint"><tr><th className="py-2 font-normal">Fonds</th><th className="font-normal">WKN</th><th className="text-right font-normal">TER</th><th className="text-right font-normal">Rate / Monat</th><th className="text-right font-normal">Div.-Rendite</th><th className="text-center font-normal" title="Excel-Verhalten: Fonds ohne Haken fehlen im Zähler der gewichteten TER">in TER</th></tr></thead>
              <tbody className="divide-y divide-[var(--card-edge)]">
                {state.funds.map((f) => (
                  <tr key={f.id}>
                    <td className="max-w-[16rem] truncate py-2 pr-2" title={f.name}>{f.name}<div className="text-xs text-faint">{f.type}{f.distributing ? " · ausschüttend" : ""}</div></td>
                    <td className="num text-muted">{f.wkn}</td>
                    <td className="num text-right">{(f.ter * 100).toFixed(2).replace(".", ",")} %</td>
                    <td className="text-right"><input className="input num !w-24 text-right" aria-label={`${f.name} Rate pro Monat`} readOnly={hidden} defaultValue={hidden ? "••••" : formatInput(f.rate)} key={String(hidden)}
                      onBlur={(e) => { const p = parseAmountInput(e.target.value); if (p) patch({ funds: state.funds.map((x) => (x.id === f.id ? { ...x, rate: Math.abs(p.cents) } : x)) }); }} onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} /></td>
                    <td className="num text-right">{(f.dividendYield * 100).toFixed(2).replace(".", ",")} %</td>
                    <td className="text-center"><input type="checkbox" aria-label={`${f.name} in TER-Gewichtung`} checked={f.terInWeighting} onChange={(e) => patch({ funds: state.funds.map((x) => (x.id === f.id ? { ...x, terInWeighting: e.target.checked } : x)) })} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <Card title="Verteilung der Sparrate">
          <div className="mx-auto h-44 w-44" role="img" aria-label="Ringdiagramm der monatlichen Sparraten je Fonds">
            <ResponsiveContainer><PieChart><Pie data={state.funds.filter((f) => f.rate > 0).map((f) => ({ name: f.name, value: f.rate }))} dataKey="value" innerRadius="62%" outerRadius="94%" paddingAngle={2} stroke="none" cornerRadius={5}>
              {state.funds.filter((f) => f.rate > 0).map((f, i) => <Cell key={f.id} fill={COLORS[i % COLORS.length]} />)}</Pie></PieChart></ResponsiveContainer>
          </div>
          <ul className="mt-3 space-y-1 text-xs">{state.funds.filter((f) => f.rate > 0).map((f, i) => <li key={f.id} className="flex items-center gap-2 text-muted"><i className="size-2 shrink-0 rounded-full" style={{ background: COLORS[i % COLORS.length] }} /><span className="truncate">{f.name}</span><span className="num ml-auto">{formatPercent(f.rate / (totalMonthlyRate(state.funds) || 1))}</span></li>)}</ul>
        </Card>
      </div>
    </div>
  );
}
