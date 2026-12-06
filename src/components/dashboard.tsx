"use client";
import { Info } from "lucide-react";
import { cagr, growth, savingsRate } from "@/core/finance";
import { formatPercent } from "@/core/money";
import type { MonthRow } from "@/lib/demo";
import { AllocationChart, CashflowChart, NetWorthChart, SalaryChart } from "./charts";
import { Amount } from "./privacy";
import { Card, CountUp, Delta } from "./ui";

function Stat({ label, cents }: { label: string; cents: number }) {
  return (
    <div className="glass p-4">
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-1 text-xl font-semibold"><Amount cents={cents} round /></div>
    </div>
  );
}

export function Dashboard({ rows, demo }: { rows: MonthRow[]; demo?: boolean }) {
  if (rows.length < 2) {
    return (
      <div className="space-y-5">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Dashboard</h1>
        <Card><p className="text-sm text-muted">Noch zu wenig Daten für das Dashboard. Erfasse Buchungen im Monat und speichere in „Vermögen“ einen Monatsstand – oder importiere deine Excel-Datei unter „Daten“.</p></Card>
      </div>
    );
  }
  const last = rows.at(-1)!, prev = rows.at(-2)!, yearAgo = rows.at(-13);
  const n = rows.length;
  const sum = (f: (r: MonthRow) => number) => rows.reduce((s, r) => s + f(r), 0);
  const expSum = sum((r) => r.expenses), plSum = sum((r) => r.profitLoss), salSum = sum((r) => r.salary);
  const income12 = rows.slice(-12).reduce((s, r) => s + r.salary, 0), pl12 = rows.slice(-12).reduce((s, r) => s + r.profitLoss, 0);
  const sr = savingsRate(income12, pl12);
  const cg = cagr((n - 1) / 12, rows[0]!.netWorth, last.netWorth);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Dashboard</h1>
          <p className="text-sm text-muted">Stand {last.label}</p>
        </div>
        {demo && <span className="flex items-center gap-1.5 rounded-full border border-[var(--card-edge)] px-3 py-1 text-xs text-muted"><Info className="size-3.5" aria-hidden />Synthetische Demodaten</span>}
      </header>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="relative overflow-hidden lg:col-span-2">
          <div className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-gradient-to-br from-accent/25 to-accent2/10 blur-3xl" aria-hidden />
          <div className="relative">
            <div className="text-sm text-muted">Netto-Vermögen</div>
            <div className="gradient-text mt-1 text-5xl font-semibold tracking-tight sm:text-6xl"><CountUp cents={last.netWorth} /></div>
            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1.5">
              <Delta label="zum Vormonat" ratio={growth(last.netWorth, prev.netWorth)} cents={last.netWorth - prev.netWorth} />
              {yearAgo && <Delta label="zum Vorjahr" ratio={growth(last.netWorth, yearAgo.netWorth)} cents={last.netWorth - yearAgo.netWorth} />}
            </div>
          </div>
        </Card>
        <Card title="Sparquote (12 Monate)">
          <div className="text-4xl font-semibold tracking-tight num">{sr === null ? "–" : formatPercent(sr)}</div>
          <p className="mt-2 text-sm text-muted">P/L im Verhältnis zu den Einnahmen</p>
          {cg !== null && <p className="mt-3 text-xs text-faint">Ø Vermögenswachstum (CAGR): <span className="num text-fg">{formatPercent(cg)}</span> p. a.</p>}
        </Card>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Ø Ausgaben / Monat" cents={Math.round(expSum / n)} />
        <Stat label="Σ Ausgaben" cents={expSum} />
        <Stat label="Ø Sparen / Monat" cents={Math.round(plSum / n)} />
        <Stat label="Σ Sparen" cents={plSum} />
        <div className="col-span-2 lg:col-span-1"><Stat label="Σ Netto-Gehalt" cents={salSum} /></div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2"><NetWorthChart rows={rows} /></div>
        <AllocationChart rows={rows} />
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <CashflowChart rows={rows} />
        <SalaryChart rows={rows} />
      </div>
      {rows.some((r) => r.estimated) && (
        <p className="px-1 text-xs text-faint"><span aria-hidden>▫</span> Monate mit rekonstruiertem Vermögen (vor Beginn der Vermögenserfassung) sind als „geschätzt“ markiert: {rows.filter((r) => r.estimated).length} Monate.</p>
      )}
    </div>
  );
}
