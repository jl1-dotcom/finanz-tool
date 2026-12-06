"use client";
import { Camera, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { monthLabel } from "@/core/month";
import { formatInput, formatPercent } from "@/core/money";
import { parseAmountInput } from "@/core/month";
import { reconcileAccount, snapshotNet, totals, type Position } from "@/core/wealth";
import { newId, useStore } from "@/lib/store";
import { CLASS_COLORS } from "./charts";
import { Amount, usePrivacy } from "./privacy";
import { Card, CountUp } from "./ui";

const CLASSES = ["Cash", "Aktien", "bAV", "Gold", "Immobilien", "Krypto"];

function AmountField({ value, onChange, label }: { value: number; onChange: (c: number) => void; label: string }) {
  const { hidden } = usePrivacy();
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? (hidden ? "••••" : formatInput(value));
  return (
    <input className="input num !w-36 text-right" inputMode="decimal" aria-label={label} value={shown} readOnly={hidden}
      onFocus={() => setText(formatInput(value))}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => { if (text !== null) { const p = parseAmountInput(text); if (p) onChange(Math.abs(p.cents)); setText(null); } }}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} />
  );
}

export function VermoegenPage() {
  const { state, months, chain, upsertPosition, deletePosition, saveSnapshot, setGiro } = useStore();
  const t = useMemo(() => totals(state.positions), [state.positions]);
  const latest = months.at(-1) ?? "2026-01";
  const [snapMonth, setSnapMonth] = useState(latest);
  const [msg, setMsg] = useState("");
  const [nu, setNu] = useState({ name: "", assetClass: "Cash", liability: false });

  const history = useMemo(() => {
    const by = new Map<string, { net: number; estimated: boolean }>();
    for (const s of state.snapshots) { const c = by.get(s.month) ?? { net: 0, estimated: false }; c.net += s.amount; c.estimated ||= s.kind === "estimated"; by.set(s.month, c); }
    return [...by.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [state.snapshots]);

  const giro = state.positions.find((p) => p.id === state.giroPositionId);
  const computed = chain.get(snapMonth)?.closing ?? 0;
  const rec = giro ? reconcileAccount(computed, giro.amount) : null;

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nu.name.trim()) return;
    upsertPosition({ id: newId(), name: nu.name.trim(), assetClass: nu.liability ? "Kredite" : nu.assetClass, amount: 0, liability: nu.liability, active: true });
    setNu({ name: "", assetClass: "Cash", liability: false });
  };

  const groups = [...CLASSES, "Kredite"].map((c) => ({ c, items: state.positions.filter((p) => (p.liability ? "Kredite" : p.assetClass) === c) })).filter((g) => g.items.length);

  return (
    <div className="space-y-5">
      <header><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Vermögen</h1><p className="text-sm text-muted">Positionen pflegen und Monats-Snapshot speichern</p></header>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="text-sm text-muted">Netto-Vermögen</div>
          <div className="gradient-text mt-1 text-5xl font-semibold tracking-tight" data-testid="net"><CountUp cents={t.net} /></div>
          <p className="mt-3 text-sm text-muted">Assets <Amount cents={t.assets} round /> − Verbindlichkeiten <Amount cents={t.liabilities} round /></p>
        </Card>
        <Card title="Verteilung">
          <ul className="space-y-2 text-sm">
            {t.allocation.map((a) => (
              <li key={a.assetClass} className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 text-muted"><i className="size-2.5 rounded-full" style={{ background: CLASS_COLORS[a.assetClass] ?? "#94a3b8" }} />{a.assetClass}</span>
                <span className="num">{formatPercent(a.share)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card title="Positionen" subtitle="Beträge direkt ändern (Enter oder Feld verlassen speichert)">
        <div className="space-y-5">
          {groups.map(({ c, items }) => (
            <div key={c}>
              <h3 className="mb-1 text-xs font-medium uppercase tracking-wide text-faint">{c}</h3>
              <ul className="divide-y divide-[var(--card-edge)]">
                {items.map((p: Position) => (
                  <li key={p.id} className={`flex flex-wrap items-center gap-2 py-2 ${p.active ? "" : "opacity-50"}`}>
                    <div className="min-w-0 flex-1"><div className="truncate text-sm">{p.name}</div>{p.comment && <div className="truncate text-xs text-faint">{p.comment}</div>}</div>
                    <AmountField label={`${p.name} Betrag`} value={p.amount} onChange={(c2) => upsertPosition({ ...p, amount: c2 })} />
                    <label className="flex items-center gap-1 text-xs text-muted"><input type="checkbox" checked={p.active} onChange={(e) => upsertPosition({ ...p, active: e.target.checked })} />aktiv</label>
                    <button className="btn btn-ghost" onClick={() => deletePosition(p.id)} aria-label={`${p.name} löschen`}><Trash2 className="size-4" aria-hidden /></button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <form onSubmit={add} className="mt-5 grid gap-2 sm:grid-cols-[1fr_9rem_auto_auto]" aria-label="Position hinzufügen">
          <input className="input" placeholder="Neue Position" value={nu.name} onChange={(e) => setNu({ ...nu, name: e.target.value })} aria-label="Name der neuen Position" />
          <select className="input" value={nu.assetClass} disabled={nu.liability} onChange={(e) => setNu({ ...nu, assetClass: e.target.value })} aria-label="Assetklasse">{CLASSES.map((c) => <option key={c}>{c}</option>)}</select>
          <label className="flex items-center gap-2 text-sm text-muted"><input type="checkbox" checked={nu.liability} onChange={(e) => setNu({ ...nu, liability: e.target.checked })} />Verbindlichkeit</label>
          <button className="btn"><Plus className="size-4" aria-hidden />Hinzufügen</button>
        </form>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Monats-Snapshot" subtitle="Speichert die aktuellen Positionen je Assetklasse für einen Monat">
          <div className="flex flex-wrap items-center gap-2">
            <select className="input !w-auto" value={snapMonth} onChange={(e) => setSnapMonth(e.target.value)} aria-label="Snapshot-Monat">{[...months].reverse().map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}</select>
            <button className="btn btn-primary" onClick={() => { saveSnapshot(snapMonth); setMsg(`Snapshot für ${monthLabel(snapMonth)} gespeichert.`); }}><Camera className="size-4" aria-hidden />Snapshot speichern</button>
          </div>
          {msg && <p role="status" className="mt-3 text-sm text-accent">{msg}</p>}
          <ul className="mt-4 max-h-64 divide-y divide-[var(--card-edge)] overflow-auto text-sm">
            {history.map(([m, h]) => (
              <li key={m} className="flex items-center justify-between py-1.5">
                <span>{monthLabel(m)} {h.estimated && <span className="badge ml-1" title="rückgerechnet, nicht gemessen">geschätzt</span>}</span>
                <span className="num"><Amount cents={h.net} round /></span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Kontostand abstimmen" subtitle="Rechnerischer Kontostand der Monatsrechnung gegen dein manuell eingetragenes Konto">
          <label className="text-xs text-muted" htmlFor="giro">Konto (manueller Ist-Wert)</label>
          <select id="giro" className="input mb-3 mt-1" value={state.giroPositionId ?? ""} onChange={(e) => setGiro(e.target.value || null)}>
            <option value="">– wählen –</option>{state.positions.filter((p) => !p.liability).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          {rec ? (
            <dl className="grid grid-cols-3 gap-2 text-sm">
              <div><dt className="text-xs text-muted">Rechnerisch ({monthLabel(snapMonth)})</dt><dd className="font-medium"><Amount cents={rec.computed} /></dd></div>
              <div><dt className="text-xs text-muted">Manuell</dt><dd className="font-medium"><Amount cents={rec.manual} /></dd></div>
              <div><dt className="text-xs text-muted">Differenz</dt><dd className={`font-medium ${rec.diff === 0 ? "" : rec.diff > 0 ? "text-pos" : "text-neg"}`}><Amount cents={rec.diff} /></dd></div>
            </dl>
          ) : <p className="text-sm text-muted">Wähle ein Konto, um die Differenz zu sehen.</p>}
          <p className="mt-3 text-xs text-faint">Der Monatskontostand ist eine Rechengröße (Vormonat + Einnahmen − Ausgaben ± Umbuchungen). Eine Differenz ist kein Fehler, sondern Hinweis auf fehlende Buchungen oder Umbuchungen.</p>
        </Card>
      </div>
    </div>
  );
}
