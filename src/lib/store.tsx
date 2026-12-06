"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { BudgetLine } from "@/core/budget";
import { balanceChain, newMonthEntries, shiftMonth, type Summary } from "@/core/month";
import type { Booking, MonthKey, Recurring } from "@/core/types";
import { makeSnapshot, type Position } from "@/core/wealth";
import { seedState, type AppState } from "./seed";

/** Demo-Speicher (localStorage, synthetische Daten). Die Schnittstelle bleibt gleich, wenn später Supabase angebunden wird. */
const KEY = "finanz-demo-v1";
type Api = {
  state: AppState;
  months: MonthKey[];
  byMonth: Map<MonthKey, Booking[]>;
  chain: Map<MonthKey, Summary>;
  addEntry: (e: Omit<Booking, "id">) => void;
  updateEntry: (e: Booking) => void;
  deleteEntry: (id: string) => void;
  startMonth: (m: MonthKey) => number;
  setRecurring: (r: Recurring[]) => void;
  upsertPosition: (p: Position) => void;
  deletePosition: (id: string) => void;
  saveSnapshot: (m: MonthKey) => void;
  setBudget: (b: BudgetLine[]) => void;
  setGiro: (id: string | null) => void;
  patch: (p: Partial<AppState>) => void;
  replaceAll: (s: AppState) => void;
  reset: () => void;
};
const Ctx = createContext<Api | null>(null);
export const useStore = () => { const c = useContext(Ctx); if (!c) throw new Error("StoreProvider fehlt"); return c; };
const uid = () => (globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2));

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(() => seedState());
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try { const raw = localStorage.getItem(KEY); if (raw) setState({ ...seedState(), ...(JSON.parse(raw) as Partial<AppState>) }); } catch { /* ignorieren */ }
    setReady(true);
  }, []);
  useEffect(() => { if (ready) localStorage.setItem(KEY, JSON.stringify(state)); }, [state, ready]);

  const byMonth = useMemo(() => {
    const m = new Map<MonthKey, Booking[]>();
    for (const e of state.entries) (m.get(e.month) ?? m.set(e.month, []).get(e.month)!).push(e);
    // Monate ohne Buchungen innerhalb des Bereichs auffüllen, damit die Kette lückenlos ist
    const keys = [...m.keys()].sort();
    if (keys.length) for (let k = keys[0]!; k <= keys.at(-1)!; k = shiftMonth(k, 1)) if (!m.has(k)) m.set(k, []);
    return m;
  }, [state.entries]);
  const chain = useMemo(() => balanceChain(byMonth, state.opening), [byMonth, state.opening]);
  const months = useMemo(() => [...byMonth.keys()].sort(), [byMonth]);

  const api: Api = {
    state, months, byMonth, chain,
    addEntry: useCallback((e) => setState((s) => ({ ...s, entries: [...s.entries, { ...e, id: uid() }] })), []),
    updateEntry: useCallback((e) => setState((s) => ({ ...s, entries: s.entries.map((x) => (x.id === e.id ? e : x)) })), []),
    deleteEntry: useCallback((id) => setState((s) => ({ ...s, entries: s.entries.filter((x) => x.id !== id) })), []),
    startMonth: (m) => {
      const fresh = newMonthEntries(m, state.recurring, state.entries.filter((e) => e.month === m), uid);
      setState((s) => ({ ...s, entries: [...s.entries, ...fresh] }));
      return fresh.length;
    },
    setRecurring: useCallback((recurring) => setState((s) => ({ ...s, recurring })), []),
    upsertPosition: useCallback((p) => setState((s) => ({ ...s, positions: s.positions.some((x) => x.id === p.id) ? s.positions.map((x) => (x.id === p.id ? p : x)) : [...s.positions, p] })), []),
    deletePosition: useCallback((id) => setState((s) => ({ ...s, positions: s.positions.filter((x) => x.id !== id), giroPositionId: s.giroPositionId === id ? null : s.giroPositionId })), []),
    saveSnapshot: useCallback((m) => setState((s) => ({ ...s, snapshots: [...s.snapshots.filter((x) => x.month !== m), ...makeSnapshot(m, s.positions)] })), []),
    setBudget: useCallback((budget) => setState((s) => ({ ...s, budget })), []),
    setGiro: useCallback((giroPositionId) => setState((s) => ({ ...s, giroPositionId })), []),
    patch: useCallback((p) => setState((s) => ({ ...s, ...p })), []),
    replaceAll: useCallback((s) => setState(s), []),
    reset: useCallback(() => { localStorage.removeItem(KEY); setState(seedState()); }, []),
  };
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}
export const newId = uid;
