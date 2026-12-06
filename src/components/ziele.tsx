"use client";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { formatInput } from "@/core/money";
import { parseAmountInput } from "@/core/month";
import { goalProgress, type Goal } from "@/core/sparplan";
import { newId, useStore } from "@/lib/store";
import { Amount, usePrivacy } from "./privacy";
import { Card } from "./ui";

function Money({ label, value, onChange }: { label: string; value: number; onChange: (c: number) => void }) {
  const { hidden } = usePrivacy();
  return <input className="input num !w-32 text-right" aria-label={label} readOnly={hidden} key={`${value}${hidden}`} defaultValue={hidden ? "••••" : formatInput(value)}
    onBlur={(e) => { const p = parseAmountInput(e.target.value); if (p) onChange(Math.abs(p.cents)); }} onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} />;
}

export function ZielePage() {
  const { state, patch } = useStore();
  const [nu, setNu] = useState({ name: "", group: "Diverses", target: "" });
  const upd = (g: Goal) => patch({ goals: state.goals.map((x) => (x.id === g.id ? g : x)) });
  const groups = [...new Set(state.goals.map((g) => g.group || "Ohne Gruppe"))];
  const sumT = state.goals.reduce((s, g) => s + g.target, 0), sumS = state.goals.reduce((s, g) => s + Math.min(g.saved, g.target), 0);
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const t = parseAmountInput(nu.target);
    if (!nu.name.trim() || !t || t.cents <= 0) return;
    patch({ goals: [...state.goals, { id: newId(), name: nu.name.trim(), group: nu.group.trim() || "Diverses", target: t.cents, saved: 0 }] });
    setNu({ ...nu, name: "", target: "" });
  };
  return (
    <div className="space-y-5">
      <header><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Ziele</h1><p className="text-sm text-muted">Wunschliste mit Beträgen und Fortschritt</p></header>
      <Card>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><div className="text-sm text-muted">Gesamtfortschritt</div><div className="mt-1 text-3xl font-semibold"><Amount cents={sumS} round /> <span className="text-base font-normal text-muted">von <Amount cents={sumT} round /></span></div></div>
          <div className="num text-2xl font-semibold gradient-text">{sumT ? Math.round((sumS / sumT) * 100) : 0} %</div>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--grid)]" role="progressbar" aria-valuenow={sumT ? Math.round((sumS / sumT) * 100) : 0} aria-valuemin={0} aria-valuemax={100} aria-label="Gesamtfortschritt"><div className="h-full rounded-full bg-gradient-to-r from-accent to-accent2" style={{ width: `${sumT ? (sumS / sumT) * 100 : 0}%` }} /></div>
      </Card>
      {groups.map((grp) => (
        <Card key={grp} title={grp}>
          <ul className="divide-y divide-[var(--card-edge)]">
            {state.goals.filter((g) => (g.group || "Ohne Gruppe") === grp).map((g) => {
              const p = goalProgress(g);
              return (
                <li key={g.id} className="space-y-2 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="min-w-0 flex-1"><div className="truncate font-medium">{g.name}{p >= 1 && <span className="badge ml-2 text-pos">erreicht</span>}</div>{g.targetDate && <div className="text-xs text-faint">Ziel: {g.targetDate.slice(5, 7)}/{g.targetDate.slice(0, 4)}</div>}</div>
                    <label className="flex items-center gap-1 text-xs text-muted">gespart<Money label={`${g.name} gespart`} value={g.saved} onChange={(c) => upd({ ...g, saved: c })} /></label>
                    <label className="flex items-center gap-1 text-xs text-muted">Ziel<Money label={`${g.name} Zielbetrag`} value={g.target} onChange={(c) => upd({ ...g, target: c })} /></label>
                    <button className="btn btn-ghost" onClick={() => patch({ goals: state.goals.filter((x) => x.id !== g.id) })} aria-label={`${g.name} löschen`}><Trash2 className="size-4" aria-hidden /></button>
                  </div>
                  <div className="flex items-center gap-3"><div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--grid)]" role="progressbar" aria-valuenow={Math.round(p * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={`${g.name} Fortschritt`}><div className="h-full rounded-full bg-accent" style={{ width: `${p * 100}%` }} /></div><span className="num w-10 text-right text-xs text-muted">{Math.round(p * 100)} %</span></div>
                </li>
              );
            })}
          </ul>
        </Card>
      ))}
      <Card title="Ziel hinzufügen">
        <form onSubmit={add} className="grid gap-2 sm:grid-cols-[1fr_12rem_9rem_auto]" aria-label="Ziel hinzufügen">
          <input className="input" placeholder="Bezeichnung" value={nu.name} onChange={(e) => setNu({ ...nu, name: e.target.value })} aria-label="Bezeichnung" />
          <input className="input" placeholder="Gruppe" list="ziel-gruppen" value={nu.group} onChange={(e) => setNu({ ...nu, group: e.target.value })} aria-label="Gruppe" />
          <datalist id="ziel-gruppen">{groups.map((g) => <option key={g} value={g} />)}</datalist>
          <input className="input num" inputMode="decimal" placeholder="Zielbetrag" value={nu.target} onChange={(e) => setNu({ ...nu, target: e.target.value })} aria-label="Zielbetrag" />
          <button className="btn btn-primary"><Plus className="size-4" aria-hidden />Hinzufügen</button>
        </form>
      </Card>
    </div>
  );
}
