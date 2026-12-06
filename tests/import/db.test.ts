import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { loadBundle, type Db } from "../../scripts/import/load";
import type { Bundle } from "../../scripts/import/types";

const A = "00000000-0000-0000-0000-00000000000a";
const B = "00000000-0000-0000-0000-00000000000b";

const AUTH_STUB = `
  create schema auth;
  create role anon nologin; create role authenticated nologin;
  create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on all functions in schema auth to anon, authenticated;
`;

const bundle: Bundle = {
  generatedAt: "t", openingBalanceCents: 100000,
  months: [{ month: "2030-01-01", sheet: "s", epoch: "E4-E6", excelCashCents: 1, excelSalaryCents: 1, excelExpensesCents: 1, excelPlCents: 1, excelWealthEstimateCents: null }],
  entries: [
    { key: "k1", month: "2030-01-01", kind: "income", group: "gehalt", label: "Gehalt", amountCents: 300000, bookedOn: null, expr: "=3000", sourceSheet: "s", sourceCell: "H4" },
    { key: "k2", month: "2030-01-01", kind: "expense", group: "sonstiges", label: "Test", amountCents: -1999, bookedOn: null, expr: null, sourceSheet: "s", sourceCell: "K12" },
  ],
  positions: [{ name: "Konto A", assetClass: "Cash", pledged: false, comment: null, amountCents: 5000 }],
  liabilities: [], snapshots: [{ month: "2030-01-01", assetClass: "Cash", amountCents: 5000, kind: "class_total" }],
  funds: [], savingsYears: [], settings: { returnRate: 0.1 }, goals: [], budgetLines: [], recurring: [{ group: "gehalt", label: "Gehalt", amountCents: 300000, kind: "income" }], salaryScenarios: [], findings: [],
};

let pg: PGlite;
const as = async (sub: string | null, aal: "aal1" | "aal2" = "aal2", role: "authenticated" | "anon" = "authenticated") => {
  await pg.query(`select set_config('request.jwt.claims', $1, false)`, [sub ? JSON.stringify({ sub, aal }) : ""]);
  await pg.query(`set role ${role}`);
};
const db: Db = { query: (s, p) => pg.query(s, p as unknown[]) as Promise<{ rows: Record<string, unknown>[] }> };

beforeAll(async () => {
  pg = new PGlite();
  await pg.exec(AUTH_STUB);
  await pg.exec(readFileSync("supabase/migrations/0001_init.sql", "utf8"));
  await pg.exec(readFileSync("supabase/migrations/0002_positions_names.sql", "utf8"));
});

describe("Schema, RLS und Import-Lader (synthetisch)", () => {
  it("lädt ein Bundle und ist wiederholbar (keine Duplikate)", async () => {
    await as(A);
    const first = await loadBundle(db, bundle);
    expect(first).toEqual({ newEntries: 2, existingEntries: 0 });
    const second = await loadBundle(db, bundle);
    expect(second).toEqual({ newEntries: 0, existingEntries: 2 });
    const n = await pg.query<{ n: number }>("select count(*)::int as n from entries");
    expect(n.rows[0]!.n).toBe(2);
    const rec = await pg.query<{ n: number }>("select count(*)::int as n from recurring_items");
    expect(rec.rows[0]!.n).toBe(1);
  });

  it("fremder Nutzer sieht nichts und kann nichts ändern", async () => {
    await as(B);
    for (const t of ["entries", "months", "positions", "snapshots", "app_settings", "recurring_items", "settings_meta"])
      expect((await pg.query<{ n: number }>(`select count(*)::int as n from ${t}`)).rows[0]!.n).toBe(0);
    const upd = await pg.query("update entries set label = 'x' returning id");
    expect(upd.rows.length).toBe(0);
    const del = await pg.query("delete from entries returning id");
    expect(del.rows.length).toBe(0);
  });

  it("fremde user_id kann nicht untergeschoben werden", async () => {
    await as(B);
    await expect(pg.query(`insert into app_settings (user_id, key, value) values ('${A}', 'x', '1')`)).rejects.toThrow(/row-level security/);
  });

  it("anon hat keinen Zugriff", async () => {
    await as(null, "aal1", "anon");
    await expect(pg.query("select * from entries")).rejects.toThrow(/permission denied/);
  });

  it("ohne 2FA (aal1) sind Daten weder les- noch schreibbar", async () => {
    await as(A, "aal1");
    expect((await pg.query<{ n: number }>("select count(*)::int as n from entries")).rows[0]!.n).toBe(0);
    await expect(pg.query(`insert into app_settings (key, value) values ('y', '1')`)).rejects.toThrow(/row-level security/);
  });

  it("alle Tabellen im public-Schema haben RLS aktiv", async () => {
    await pg.query("reset role");
    const r = await pg.query<{ relname: string }>(`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`);
    expect(r.rows).toEqual([]);
  });

  it("Positionen mit gleichem Namen sind erlaubt (z. B. mehrere Kreditkarten)", async () => {
    await as(A);
    for (let k = 0; k < 3; k++) await db.query(`insert into positions (name, asset_class, is_liability, amount_cents, sort) values ('Kreditkarte','Kredite',true,100,$1)`, [k]);
    const r = await db.query(`select count(*)::int as n from positions where name = 'Kreditkarte'`);
    expect(r.rows[0]!.n).toBe(3);
  });
});
