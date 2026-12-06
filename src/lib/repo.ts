/** Abbildung App-Zustand ⇄ Supabase-Tabellen (rein, testbar) und Synchronisierung per Diff. */
import type { SupabaseClient } from "@supabase/supabase-js";
import { monthKey } from "@/core/month";
import { DEFAULT_SPAR } from "@/core/sparplan";
import type { AppState } from "./seed";

type Row = Record<string, unknown>;
export type Tables = Record<TableName, Row[]>;
type TableName = "settings_meta" | "months" | "recurring_items" | "entries" | "positions" | "snapshots" | "budget_lines" | "funds" | "savings_years" | "app_settings" | "goals";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Beliebige ID → stabile UUID (128 Bit, cyrb128). UUIDs bleiben unverändert. */
export function uuidFor(id: string): string {
  if (UUID.test(id)) return id.toLowerCase();
  let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
  for (let i = 0; i < id.length; i++) {
    const k = id.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067); h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213); h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067); h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213); h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  const hex = [h1, h2, h3, h4].map((x) => (x >>> 0).toString(16).padStart(8, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

const day1 = (m: string) => `${m}-01`;
const ym = (d: unknown) => String(d).slice(0, 7);
const num = (v: unknown) => Number(v ?? 0);

export function emptyState(): AppState {
  const now = monthKey(new Date());
  return { opening: 0, openingMonth: now, entries: [], recurring: [], positions: [], snapshots: [], budget: [], giroPositionId: null, funds: [], savingsYears: [], spar: DEFAULT_SPAR, goals: [], demo: false };
}

export function stateToTables(s: AppState): Tables {
  const months = [...new Set(s.entries.map((e) => e.month))].sort();
  return {
    settings_meta: [{ opening_balance_cents: s.opening, opening_month: day1(s.openingMonth) }],
    months: months.map((m) => ({ month: day1(m) })),
    recurring_items: s.recurring.map((r) => ({ id: uuidFor(r.id), kind: r.kind, group: r.group, label: r.label, amount_cents: r.amount, active: r.active })),
    entries: s.entries.map((e) => ({ id: uuidFor(e.id), month: day1(e.month), kind: e.kind, group: e.group, label: e.label, amount_cents: e.amount, booked_on: e.bookedOn ?? null, expr: e.expr ?? null })),
    positions: s.positions.map((p, i) => ({ id: uuidFor(p.id), name: p.name, asset_class: p.assetClass, is_liability: !!p.liability, comment: p.comment ?? null, amount_cents: p.liability ? Math.abs(p.amount) : p.amount, sort: i, active: p.active })),
    snapshots: s.snapshots.map((x) => { const key = `${x.kind}|${x.month}|${x.assetClass}`; return { id: uuidFor(`snap|${key}`), month: day1(x.month), kind: x.kind, asset_class: x.assetClass, amount_cents: x.amount, import_key: key }; }),
    budget_lines: s.budget.map((b, i) => ({ id: uuidFor(b.id), category: b.category, type: b.type, monthly_cents: b.monthly, mapping: b.mapping, sort: i })),
    funds: s.funds.map((f) => ({ id: uuidFor(f.id), wkn: f.wkn, name: f.name, type: f.type, ter: f.ter, distributing: f.distributing, monthly_rate_cents: f.rate, dividend_yield: f.dividendYield, ter_in_weighting: f.terInWeighting })),
    savings_years: s.savingsYears.map((y) => ({ year: y.year, deposit_cents: y.deposit, performance_cents: y.performance, total_cents: y.total, dividends_cents: y.dividends, is_actual: y.actual })),
    app_settings: [{ key: "spar", value: s.spar }, { key: "giro_position", value: { id: s.giroPositionId ? uuidFor(s.giroPositionId) : null } }],
    goals: s.goals.map((g) => ({ id: uuidFor(g.id), name: g.name, group_name: g.group, target_cents: g.target, saved_cents: g.saved, target_date: g.targetDate ?? null })),
  };
}

export function tablesToState(t: Tables): AppState {
  const base = emptyState();
  const meta = t.settings_meta[0];
  const settings = new Map(t.app_settings.map((r) => [String(r.key), r.value as unknown]));
  const giro = (settings.get("giro_position") as { id?: string | null } | undefined)?.id ?? null;
  const entries = t.entries.map((r) => ({
    id: String(r.id), month: ym(r.month), kind: r.kind as AppState["entries"][number]["kind"], group: r.group as AppState["entries"][number]["group"],
    label: String(r.label), amount: num(r.amount_cents), ...(r.booked_on ? { bookedOn: String(r.booked_on) } : {}), ...(r.expr ? { expr: String(r.expr) } : {}),
  }));
  return {
    ...base,
    opening: num(meta?.opening_balance_cents), openingMonth: meta?.opening_month ? ym(meta.opening_month) : (entries.map((e) => e.month).sort()[0] ?? base.openingMonth),
    entries,
    recurring: t.recurring_items.map((r) => ({ id: String(r.id), kind: r.kind as "income" | "expense", group: r.group as AppState["recurring"][number]["group"], label: String(r.label), amount: num(r.amount_cents), active: !!r.active })),
    positions: [...t.positions].sort((a, b) => num(a.sort) - num(b.sort)).map((r) => ({
      id: String(r.id), name: String(r.name), assetClass: String(r.asset_class), amount: num(r.amount_cents), active: !!r.active,
      ...(r.is_liability ? { liability: true } : {}), ...(r.comment ? { comment: String(r.comment) } : {}),
    })),
    snapshots: t.snapshots.map((r) => ({ month: ym(r.month), assetClass: String(r.asset_class), amount: num(r.amount_cents), kind: r.kind as AppState["snapshots"][number]["kind"] })),
    budget: [...t.budget_lines].sort((a, b) => num(a.sort) - num(b.sort)).map((r) => ({ id: String(r.id), category: String(r.category), type: r.type as "income" | "expense", monthly: num(r.monthly_cents), mapping: r.mapping as { groups: string[]; labelPatterns: string[] } })),
    giroPositionId: giro,
    funds: t.funds.map((r) => ({ id: String(r.id), wkn: String(r.wkn), name: String(r.name), type: String(r.type ?? ""), ter: num(r.ter), distributing: !!r.distributing, rate: num(r.monthly_rate_cents), dividendYield: num(r.dividend_yield), terInWeighting: !!r.ter_in_weighting })),
    savingsYears: t.savings_years.map((r) => ({ year: num(r.year), deposit: num(r.deposit_cents), performance: num(r.performance_cents), total: num(r.total_cents), dividends: num(r.dividends_cents), actual: !!r.is_actual })).sort((a, b) => a.year - b.year),
    spar: { ...DEFAULT_SPAR, ...((settings.get("spar") as object | undefined) ?? {}) },
    goals: t.goals.map((r) => ({ id: String(r.id), name: String(r.name), group: String(r.group_name ?? ""), target: num(r.target_cents), saved: num(r.saved_cents), ...(r.target_date ? { targetDate: String(r.target_date) } : {}) })),
  };
}

/** Schlüssel je Tabelle für Diff/Upsert. */
const KEYS: Record<TableName, string[]> = {
  settings_meta: [], months: ["month"], recurring_items: ["id"], entries: ["id"], positions: ["id"], snapshots: ["id"],
  budget_lines: ["id"], funds: ["id"], savings_years: ["year"], app_settings: ["key"], goals: ["id"],
};
const ORDER: TableName[] = ["settings_meta", "months", "recurring_items", "entries", "positions", "snapshots", "budget_lines", "funds", "savings_years", "app_settings", "goals"];
const keyOf = (t: TableName, r: Row) => (KEYS[t].length ? KEYS[t].map((k) => String(r[k])).join("|") : "_");

export type Plan = { upserts: Row[]; deletes: string[] };
/** Vergleicht die Zeilen mit dem zuletzt synchronisierten Stand: nur Geändertes wird gesendet. */
export function diffRows(t: TableName, prev: Map<string, string>, rows: Row[]): Plan {
  const upserts: Row[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    const k = keyOf(t, r); seen.add(k);
    if (prev.get(k) !== JSON.stringify(r)) upserts.push(r);
  }
  return { upserts, deletes: [...prev.keys()].filter((k) => !seen.has(k)) };
}

const PAGE = 1000;
export class RemoteRepo {
  private synced = new Map<TableName, Map<string, string>>();
  constructor(private db: SupabaseClient) {}

  private remember(t: Tables) {
    for (const name of ORDER) this.synced.set(name, new Map(t[name].map((r) => [keyOf(name, r), JSON.stringify(r)])));
  }

  async load(): Promise<AppState> {
    const out = {} as Tables;
    for (const name of ORDER) {
      const rows: Row[] = [];
      for (let from = 0; ; from += PAGE) {
        const { data, error } = await this.db.from(name).select("*").range(from, from + PAGE - 1);
        if (error) throw new Error(`${name}: ${error.message}`);
        rows.push(...(data as Row[]));
        if ((data?.length ?? 0) < PAGE) break;
      }
      out[name] = rows;
    }
    const state = tablesToState(out);
    this.remember(stateToTables(state)); // Vergleichsbasis = kanonische Abbildung des geladenen Zustands
    return state;
  }

  /** Schreibt nur Änderungen seit dem letzten load/save. Reihenfolge beachtet Fremdschlüssel (Monate vor Buchungen). */
  async save(s: AppState): Promise<{ upserted: number; deleted: number }> {
    const tables = stateToTables(s);
    let upserted = 0, deleted = 0;
    const plans = ORDER.map((n) => [n, diffRows(n, this.synced.get(n) ?? new Map(), tables[n])] as const);
    for (const [name, plan] of plans) {
      for (let i = 0; i < plan.upserts.length; i += 500) {
        const chunk = plan.upserts.slice(i, i + 500);
        const onConflict = name === "settings_meta" ? "user_id" : name === "months" ? "user_id,month" : name === "savings_years" ? "user_id,year" : name === "app_settings" ? "user_id,key" : "id";
        const { error } = await this.db.from(name).upsert(chunk, { onConflict });
        if (error) throw new Error(`${name}: ${error.message}`);
        upserted += chunk.length;
      }
    }
    for (const [name, plan] of [...plans].reverse()) {
      if (!plan.deletes.length || name === "settings_meta" || name === "months") continue; // Monate bleiben (leer harmlos)
      const col = KEYS[name][0]!;
      for (let i = 0; i < plan.deletes.length; i += 200) {
        const chunk = plan.deletes.slice(i, i + 200);
        const { error } = await this.db.from(name).delete().in(col, chunk);
        if (error) throw new Error(`${name}: ${error.message}`);
        deleted += chunk.length;
      }
    }
    this.remember(tables);
    return { upserted, deleted };
  }
}
