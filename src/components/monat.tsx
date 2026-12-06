"use client";
import { ArrowRight, CalendarPlus, ChevronLeft, ChevronRight, Pencil, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { monthLabel, shiftMonth } from "@/core/month";
import { GROUPS, type Booking, type Group } from "@/core/types";
import { useStore } from "@/lib/store";
import { EntryForm } from "./entry-form";
import { Amount } from "./privacy";
import { Card, CountUp } from "./ui";

const INCOME_GROUPS: Group[] = ["gehalt", "kindergeld", "einnahme_laufend", "einmalzahlung"];
const EXPENSE_GROUPS: Group[] = ["laufend", "miete_auto", "sonstiges", "abhebung", "einkauf_essen"];

export function MonatPage() {
  const { months, byMonth, chain, state, addEntry, updateEntry, deleteEntry, startMonth } = useStore();
  const latest = months.at(-1) ?? "2026-01";
  const [month, setMonth] = useState(latest);
  const [editing, setEditing] = useState<Booking | null>(null);
  const [toast, setToast] = useState("");
  const entries = byMonth.get(month) ?? [];
  const sum = chain.get(month) ?? { income: 0, expenses: 0, profitLoss: 0, transfers: 0, opening: (chain.get(shiftMonth(month, -1))?.closing ?? state.opening), closing: chain.get(shiftMonth(month, -1))?.closing ?? state.opening };
  const grouped = useMemo(() => {
    const m = new Map<Group, Booking[]>();
    for (const e of entries) (m.get(e.group) ?? m.set(e.group, []).get(e.group)!).push(e);
    for (const l of m.values()) l.sort((a, b) => (a.bookedOn ?? "").localeCompare(b.bookedOn ?? ""));
    return m;
  }, [entries]);

  const flash = (t: string) => { setToast(t); setTimeout(() => setToast(""), 3500); };
  const newMonth = () => {
    const next = shiftMonth(latest, 1);
    const n = startMonth(next); setMonth(next);
    flash(`${monthLabel(next)} angelegt – ${n} wiederkehrende Posten übernommen.`);
  };
  const fill = () => { const n = startMonth(month); flash(n ? `${n} wiederkehrende Posten übernommen.` : "Alle wiederkehrenden Posten sind bereits vorhanden."); };
  const exists = byMonth.has(month);

  const renderGroup = (g: Group) => {
    const list = grouped.get(g) ?? [];
    if (!list.length) return null;
    const label = GROUPS.find((x) => x.id === g)!.label;
    const total = list.reduce((s, e) => s + e.amount, 0);
    return (
      <Card key={g} title={label} action={<span className="text-sm font-medium"><Amount cents={total} /></span>}>
        <ul className="divide-y divide-[var(--card-edge)]">
          {list.map((e) => (
            <li key={e.id} className="flex items-center gap-2 py-2">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm">{e.label}</div>
                <div className="text-xs text-faint">{e.bookedOn?.slice(8, 10)}.{e.bookedOn?.slice(5, 7)}.{e.expr ? ` · ${e.expr}` : ""}</div>
              </div>
              <span className={`num text-sm ${e.amount > 0 ? "text-pos" : ""}`}><Amount cents={e.amount} /></span>
              <button className="btn btn-ghost" onClick={() => setEditing(e)} aria-label={`${e.label} bearbeiten`}><Pencil className="size-4" aria-hidden /></button>
              <button className="btn btn-ghost" onClick={() => deleteEntry(e.id)} aria-label={`${e.label} löschen`}><Trash2 className="size-4" aria-hidden /></button>
            </li>
          ))}
        </ul>
      </Card>
    );
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Monat</h1>
          <p className="text-sm text-muted">Einnahmen und Buchungen erfassen</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn btn-ghost" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Vormonat"><ChevronLeft className="size-5" aria-hidden /></button>
          <label className="sr-only" htmlFor="monthsel">Monat wählen</label>
          <select id="monthsel" className="input !w-auto" value={month} onChange={(e) => setMonth(e.target.value)}>
            {[...months].reverse().map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
          </select>
          <button className="btn btn-ghost" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Folgemonat"><ChevronRight className="size-5" aria-hidden /></button>
          <button className="btn btn-primary" onClick={newMonth}><CalendarPlus className="size-4" aria-hidden />Neuer Monat</button>
        </div>
      </header>
      {toast && <p role="status" className="glass px-4 py-2 text-sm text-accent">{toast}</p>}

      <Card className="relative overflow-hidden">
        <div className="pointer-events-none absolute -right-20 -top-20 size-60 rounded-full bg-gradient-to-br from-accent/20 to-accent2/10 blur-3xl" aria-hidden />
        <div className="relative flex flex-wrap items-center gap-x-6 gap-y-3">
          <div><div className="text-xs text-muted">Kontostand Vormonat</div><div className="text-xl font-semibold"><Amount cents={sum.opening} /></div></div>
          <ArrowRight className="size-5 text-faint" aria-hidden />
          <div><div className="text-xs text-muted">Neuer Kontostand</div><div className="gradient-text text-4xl font-semibold tracking-tight" data-testid="closing"><CountUp cents={sum.closing} /></div></div>
        </div>
        <dl className="relative mt-5 grid grid-cols-3 gap-3 text-sm">
          <div><dt className="text-xs text-muted">Einnahmen</dt><dd className="text-base font-medium" data-testid="income"><Amount cents={sum.income} /></dd></div>
          <div><dt className="text-xs text-muted">Ausgaben</dt><dd className="text-base font-medium" data-testid="expenses"><Amount cents={sum.expenses} /></dd></div>
          <div><dt className="text-xs text-muted">Profit / Loss</dt><dd className={`text-base font-medium ${sum.profitLoss >= 0 ? "text-pos" : "text-neg"}`} data-testid="pl">{sum.profitLoss >= 0 ? "▲ " : "▼ "}<Amount cents={sum.profitLoss} /></dd></div>
        </dl>
        {sum.transfers !== 0 && <p className="relative mt-3 text-xs text-faint">Umbuchungen (nicht in P/L): <Amount cents={sum.transfers} /></p>}
      </Card>

      <Card title="Schnelle Erfassung" subtitle={`Buchung in ${monthLabel(month)}`}>
        <EntryForm key={month} month={month} onSubmit={addEntry} autoFocus={false} />
        <div className="mt-3"><button className="btn" onClick={fill}><CalendarPlus className="size-4" aria-hidden />Wiederkehrende Posten übernehmen</button></div>
      </Card>

      {editing && (
        <div role="dialog" aria-modal="true" aria-label="Buchung bearbeiten" className="fixed inset-0 z-50 grid place-items-end bg-black/50 p-3 sm:place-items-center" onKeyDown={(e) => e.key === "Escape" && setEditing(null)}>
          <div className="glass w-full max-w-2xl p-5">
            <EntryForm month={editing.month} initial={editing} autoFocus onCancel={() => setEditing(null)} onSubmit={(e) => { updateEntry({ ...editing, ...e }); setEditing(null); }} />
          </div>
        </div>
      )}

      {!exists || !entries.length ? <p className="px-1 text-sm text-muted">Noch keine Buchungen in diesem Monat. Mit „Neuer Monat“ oder „Wiederkehrende Posten übernehmen“ starten.</p> : (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="space-y-5">
            <h2 className="px-1 text-sm font-medium text-muted">Einnahmen</h2>
            {INCOME_GROUPS.map(renderGroup)}
            {renderGroup("umbuchung")}
          </div>
          <div className="space-y-5">
            <h2 className="px-1 text-sm font-medium text-muted">Ausgaben</h2>
            {EXPENSE_GROUPS.map(renderGroup)}
          </div>
        </div>
      )}
    </div>
  );
}
