"use client";
import { useMemo, useState } from "react";
import { Area, AreaChart, Bar, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatEUR, formatPercent } from "@/core/money";
import { ASSET_CLASSES, type MonthRow } from "@/lib/demo";
import { Card, RANGES, RangeTabs, type RangeId } from "./ui";
import { HIDDEN, usePrivacy } from "./privacy";

export const CLASS_COLORS: Record<string, string> = {
  Aktien: "#34d399", bAV: "#22d3ee", Cash: "#60a5fa", Gold: "#a78bfa", Immobilien: "#94a3b8",
};

const axis = { stroke: "var(--fg-faint)", fontSize: 11, tickLine: false, axisLine: false } as const;

function useRange(rows: MonthRow[]) {
  const [range, setRange] = useState<RangeId>("3J");
  const data = useMemo(() => {
    const m = RANGES.find((r) => r.id === range)!.months;
    return Number.isFinite(m) ? rows.slice(-m) : rows;
  }, [rows, range]);
  return { range, setRange, data };
}

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string }) {
  const { hidden } = usePrivacy();
  if (!active || !payload?.length) return null;
  return (
    <div className="glass !rounded-xl px-3 py-2 text-xs shadow-xl" role="status">
      <div className="mb-1 font-medium text-fg">{label}</div>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center justify-between gap-6">
          <span className="flex items-center gap-1.5 text-muted"><i className="inline-block size-2 rounded-full" style={{ background: p.color }} />{p.name}</span>
          <span className="num text-fg">{hidden ? HIDDEN : formatEUR(p.value * 100)}</span>
        </div>
      ))}
    </div>
  );
}

const tickEUR = (hidden: boolean) => (v: number) => (hidden ? "••" : new Intl.NumberFormat("de-DE", { maximumFractionDigits: 0 }).format(v));

export function NetWorthChart({ rows }: { rows: MonthRow[] }) {
  const { range, setRange, data } = useRange(rows);
  const { hidden } = usePrivacy();
  const d = data.map((r) => ({ label: r.short, ...Object.fromEntries(ASSET_CLASSES.map((c) => [c, r.assets[c] / 100])) }));
  return (
    <Card title="Vermögensverlauf" subtitle="Gestapelt nach Assetklasse" action={<RangeTabs value={range} onChange={setRange} label="Vermögensverlauf" />}>
      <div className="h-72" role="img" aria-label="Gestapeltes Flächendiagramm des Vermögensverlaufs nach Assetklasse">
        <ResponsiveContainer>
          <AreaChart data={d} margin={{ left: 0, right: 8, top: 8 }}>
            <defs>{ASSET_CLASSES.map((c) => (
              <linearGradient key={c} id={`g-${c}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={CLASS_COLORS[c]} stopOpacity={0.55} /><stop offset="100%" stopColor={CLASS_COLORS[c]} stopOpacity={0.06} />
              </linearGradient>))}
            </defs>
            <CartesianGrid stroke="var(--grid)" vertical={false} />
            <XAxis dataKey="label" {...axis} minTickGap={32} />
            <YAxis {...axis} tickFormatter={tickEUR(hidden)} width={52} />
            <Tooltip content={<ChartTooltip />} />
            {ASSET_CLASSES.map((c) => <Area key={c} type="monotone" dataKey={c} stackId="1" stroke={CLASS_COLORS[c]} strokeWidth={1.5} fill={`url(#g-${c})`} />)}
            <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: "var(--fg-muted)" }} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

export function AllocationChart({ rows }: { rows: MonthRow[] }) {
  const { hidden } = usePrivacy();
  const last = rows.at(-1)!;
  const data = ASSET_CLASSES.map((c) => ({ name: c, value: last.assets[c] / 100 })).filter((x) => x.value > 0).sort((a, b) => b.value - a.value);
  const total = data.reduce((s, x) => s + x.value, 0);
  return (
    <Card title="Verteilung" subtitle="Brutto-Vermögen nach Assetklasse">
      <div className="flex flex-col items-center gap-5">
        <div className="h-48 w-48 shrink-0" role="img" aria-label="Ringdiagramm Vermögensverteilung">
          <ResponsiveContainer>
            <PieChart>
              <Pie data={data} dataKey="value" innerRadius="64%" outerRadius="94%" paddingAngle={2} stroke="none" cornerRadius={6}>
                {data.map((x) => <Cell key={x.name} fill={CLASS_COLORS[x.name]} />)}
              </Pie>
              <Tooltip content={<ChartTooltip />} />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <ul className="w-full space-y-2 text-sm">
          {data.map((x) => (
            <li key={x.name} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-muted"><i className="size-2.5 rounded-full" style={{ background: CLASS_COLORS[x.name] }} />{x.name}</span>
              <span className="num text-fg">{formatPercent(x.value / total)}<span className="ml-2 text-xs text-faint">{hidden ? HIDDEN : formatEUR(x.value * 100, { round: true })}</span></span>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

export function CashflowChart({ rows }: { rows: MonthRow[] }) {
  const { range, setRange, data } = useRange(rows);
  const { hidden } = usePrivacy();
  const d = data.map((r) => ({ label: r.short, Cash: r.cash / 100, Ausgaben: r.expenses / 100, "P/L": r.profitLoss / 100 }));
  return (
    <Card title="Cash, Ausgaben und P/L" subtitle="Kontostand je Monatsende" action={<RangeTabs value={range} onChange={setRange} label="Cashflow" />}>
      <div className="h-72" role="img" aria-label="Kombidiagramm Cash als Säulen, Ausgaben und P/L als Linien">
        <ResponsiveContainer>
          <ComposedChart data={d} margin={{ left: 0, right: 8, top: 8 }}>
            <CartesianGrid stroke="var(--grid)" vertical={false} />
            <XAxis dataKey="label" {...axis} minTickGap={32} />
            <YAxis {...axis} tickFormatter={tickEUR(hidden)} width={52} />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: "var(--grid)" }} />
            <Bar dataKey="Cash" fill="var(--accent)" fillOpacity={0.35} radius={[4, 4, 0, 0]} />
            <Line type="monotone" dataKey="Ausgaben" stroke="#60a5fa" strokeWidth={2} dot={false} />
            <Line type="monotone" dataKey="P/L" stroke="var(--accent-2)" strokeWidth={2} strokeDasharray="5 4" dot={false} />
            <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: "var(--fg-muted)" }} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

export function SalaryChart({ rows }: { rows: MonthRow[] }) {
  const { range, setRange, data } = useRange(rows);
  const { hidden } = usePrivacy();
  const d = data.map((r) => ({ label: r.short, "Gehalt netto": r.salary / 100, "YTD (Kalenderjahr)": r.salaryYtd / 100 }));
  return (
    <Card title="Gehaltsverlauf" subtitle="Netto je Monat und kumuliert pro Kalenderjahr" action={<RangeTabs value={range} onChange={setRange} label="Gehalt" />}>
      <div className="h-64" role="img" aria-label="Säulen Netto-Gehalt, Linie Jahressumme">
        <ResponsiveContainer>
          <ComposedChart data={d} margin={{ left: 0, right: 8, top: 8 }}>
            <CartesianGrid stroke="var(--grid)" vertical={false} />
            <XAxis dataKey="label" {...axis} minTickGap={32} />
            <YAxis {...axis} tickFormatter={tickEUR(hidden)} width={52} />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: "var(--grid)" }} />
            <Bar dataKey="Gehalt netto" fill="var(--accent-2)" fillOpacity={0.45} radius={[4, 4, 0, 0]} />
            <Line type="monotone" dataKey="YTD (Kalenderjahr)" stroke="var(--accent)" strokeWidth={2} dot={false} />
            <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: "var(--fg-muted)" }} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
