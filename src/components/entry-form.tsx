"use client";
import { Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { parseAmountInput } from "@/core/month";
import { formatEUR, formatInput } from "@/core/money";
import { GROUPS, groupKind, type Booking, type Group, type MonthKey } from "@/core/types";

const today = () => new Date().toISOString().slice(0, 10);

/** Schnelle Erfassung: Betrag zuerst (Ausdrücke wie 4+3,67 erlaubt), Gruppe per Chip, Bezeichnung, Datum. */
export function EntryForm({ month, initial, onSubmit, onCancel, autoFocus }: {
  month: MonthKey; initial?: Booking; onSubmit: (e: Omit<Booking, "id">) => void; onCancel?: () => void; autoFocus?: boolean;
}) {
  const [amount, setAmount] = useState(initial ? formatInput(initial.amount) : "");
  const [group, setGroup] = useState<Group>(initial?.group ?? "einkauf_essen");
  const [label, setLabel] = useState(initial?.label ?? "");
  const [date, setDate] = useState(initial?.bookedOn ?? (today().startsWith(month) ? today() : `${month}-01`));
  const [err, setErr] = useState("");
  const amountRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (autoFocus) amountRef.current?.focus(); }, [autoFocus]);

  const parsed = parseAmountInput(amount);
  const kind = groupKind(group);

  function submit(ev: React.FormEvent) {
    ev.preventDefault();
    if (!parsed || parsed.cents === 0) { setErr("Bitte einen gültigen Betrag eingeben (z. B. 12,50 oder 4+3,67)."); amountRef.current?.focus(); return; }
    if (!label.trim()) { setErr("Bitte eine Bezeichnung eingeben."); return; }
    // Vorzeichen: Ausgabe negativ, Einnahme positiv; „+“ vor dem Betrag = Erstattung (bei Ausgaben); Umbuchung wie eingegeben.
    const raw = amount.trim();
    const mag = Math.abs(parsed.cents);
    const cents = kind === "income" ? mag : kind === "expense" ? (raw.startsWith("+") ? mag : -mag) : parsed.cents;
    setErr("");
    onSubmit({ month, kind, group, label: label.trim(), amount: cents, bookedOn: date, expr: parsed.expr ?? undefined });
    if (!initial) { setAmount(""); setLabel(""); amountRef.current?.focus(); }
  }

  return (
    <form onSubmit={submit} className="space-y-3" aria-label={initial ? "Buchung bearbeiten" : "Neue Buchung"}>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Gruppe">
        {GROUPS.map((g) => (
          <button type="button" key={g.id} className="pill" aria-pressed={group === g.id} onClick={() => setGroup(g.id)}>{g.label}</button>
        ))}
      </div>
      <div className="grid gap-2 sm:grid-cols-[12rem_1fr_10rem_auto]">
        <label className="block"><span className="sr-only">Betrag</span>
          <input ref={amountRef} className="input num" inputMode="decimal" placeholder="Betrag, z. B. 12,50" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={!!err && !parsed} />
        </label>
        <label className="block"><span className="sr-only">Bezeichnung</span>
          <input className="input" placeholder="Bezeichnung" value={label} onChange={(e) => setLabel(e.target.value)} />
        </label>
        <label className="block"><span className="sr-only">Datum</span>
          <input type="date" className="input" value={date} min={`${month}-01`} max={`${month}-31`} onChange={(e) => setDate(e.target.value)} />
        </label>
        <button className="btn btn-primary" type="submit"><Plus className="size-4" aria-hidden />{initial ? "Speichern" : "Buchen"}</button>
      </div>
      <div className="flex items-center justify-between text-xs text-faint" aria-live="polite">
        <span>{parsed ? `= ${formatEUR(kind === "expense" && !amount.trim().startsWith("+") ? -Math.abs(parsed.cents) : Math.abs(parsed.cents))}${parsed.expr ? " (Rechnung wird als Notiz gespeichert)" : ""}` : amount ? "Betrag nicht lesbar" : "Ausgaben werden automatisch negativ gebucht; „+“ vor dem Betrag = Erstattung."}</span>
        {onCancel && <button type="button" className="btn btn-ghost" onClick={onCancel}>Abbrechen</button>}
      </div>
      {err && <p role="alert" className="text-sm text-neg">{err}</p>}
    </form>
  );
}
