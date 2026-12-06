"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useAuth } from "@/components/auth-gate";
import type { BudgetLine } from "@/core/budget";
import { balanceChain, newMonthEntries, shiftMonth, type Summary } from "@/core/month";
import type { Booking, MonthKey, Recurring } from "@/core/types";
import { makeSnapshot, type Position } from "@/core/wealth";
import { emptyState, RemoteRepo } from "./repo";
import { seedState, type AppState } from "./seed";

export type SyncStatus = "local" | "loading" | "saved" | "saving" | "error";

/** Demo-Speicher (localStorage, synthetische Daten). Die Schnittstelle bleibt gleich, wenn später Supabase angebunden wird. */
const KEY = "finanz-demo-v1";
type Api = {
  state: AppState;
  sync: { remote: boolean; status: SyncStatus; error: string };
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
  const { client } = useAuth();
  const remote = !!client;
  const [state, setState] = useState<AppState>(() => (remote ? emptyState() : seedState()));
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState<SyncStatus>(remote ? "loading" : "local");
  const [error, setError] = useState("");
  const repo = useRef<RemoteRepo | null>(null);
  const loaded = useRef(false);

  useEffect(() => {
    if (client) {
      // Datenbank-Modus: nichts im Browser speichern, Daten kommen aus Supabase.
      const r = new RemoteRepo(client);
      repo.current = r;
      r.load().then((st) => { setState(st); loaded.current = true; setStatus("saved"); setReady(true); })
        .catch((e: unknown) => { setError(e instanceof Error ? e.message : String(e)); setStatus("error"); });
      return;
    }
    try { const raw = localStorage.getItem(KEY); if (raw) setState({ ...seedState(), ...(JSON.parse(raw) as Partial<AppState>) }); } catch { /* ignorieren */ }
    setReady(true);
  }, [client]);

  useEffect(() => { if (ready && !remote) localStorage.setItem(KEY, JSON.stringify(state)); }, [state, ready, remote]);

  // Speichern: entprellt, nur Änderungen; erst nach erfolgreichem Laden (sonst würde ein Ladefehler Daten löschen).
  const stateRef = useRef(state); stateRef.current = state;
  const saving = useRef(false), dirty = useRef(false);
  const flush = useCallback(async () => {
    if (!repo.current || !loaded.current) return;
    if (saving.current) { dirty.current = true; return; }
    saving.current = true; setStatus("saving");
    try { await repo.current.save(stateRef.current); setStatus("saved"); setError(""); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); setStatus("error"); }
    finally { saving.current = false; if (dirty.current) { dirty.current = false; void flush(); } }
  }, []);
  useEffect(() => {
    if (!remote || !ready) return;
    const t = setTimeout(() => { void flush(); }, 700);
    return () => clearTimeout(t);
  }, [state, remote, ready, flush]);
  useEffect(() => {
    if (!remote) return;
    const warn = (e: BeforeUnloadEvent) => { if (saving.current || dirty.current) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [remote]);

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
    state, sync: { remote, status, error }, months, byMonth, chain,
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
    reset: useCallback(() => { if (remote) return; localStorage.removeItem(KEY); setState(seedState()); }, [remote]),
  };
  if (remote && !ready) {
    return (
      <main className="grid min-h-dvh place-items-center px-4 text-sm text-muted" role="status">
        {status === "error" ? <div className="glass max-w-md p-5"><p role="alert" className="text-[var(--neg)]">Daten konnten nicht geladen werden.</p><p className="mt-2 text-xs">{error}</p></div> : "Lade Daten …"}
      </main>
    );
  }
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}
export const newId = uid;
