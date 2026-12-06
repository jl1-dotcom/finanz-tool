/** Schreibt ein Bundle idempotent in die Datenbank. Echte Daten nur nach ausdrücklicher Freigabe laden. */
import type { Bundle } from "./types";

export type Db = { query: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> };

export async function loadBundle(db: Db, b: Bundle): Promise<{ newEntries: number; existingEntries: number }> {
  const q = (s: string, p?: unknown[]) => db.query(s, p);
  await q(`insert into settings_meta (opening_balance_cents, opening_month) values ($1, $2)
           on conflict (user_id) do update set opening_balance_cents = excluded.opening_balance_cents, opening_month = excluded.opening_month`, [b.openingBalanceCents, b.months[0]?.month ?? null]);

  for (const m of b.months) {
    await q(`insert into months (month, layout_epoch) values ($1, $2) on conflict (user_id, month) do update set layout_epoch = excluded.layout_epoch`, [m.month, m.epoch]);
    await q(`insert into month_checks (month, excel_cash_cents, excel_salary_cents, excel_expenses_cents, excel_pl_cents, excel_wealth_estimate_cents)
             values ($1,$2,$3,$4,$5,$6) on conflict (user_id, month) do update set excel_cash_cents = excluded.excel_cash_cents,
             excel_salary_cents = excluded.excel_salary_cents, excel_expenses_cents = excluded.excel_expenses_cents,
             excel_pl_cents = excluded.excel_pl_cents, excel_wealth_estimate_cents = excluded.excel_wealth_estimate_cents`,
      [m.month, m.excelCashCents, m.excelSalaryCents, m.excelExpensesCents, m.excelPlCents, m.excelWealthEstimateCents]);
  }

  let newEntries = 0, existing = 0;
  for (const e of b.entries) {
    const r = await q(`insert into entries (month, kind, "group", label, amount_cents, booked_on, expr, import_key, source_sheet, source_cell)
                       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) on conflict (user_id, import_key) do nothing returning id`,
      [e.month, e.kind, e.group, e.label, e.amountCents, e.bookedOn, e.expr, e.key, e.sourceSheet, e.sourceCell]);
    if (r.rows.length) newEntries++; else existing++;
  }

  const posId = new Map<string, string>();
  let sort = 0;
  const upsertPos = async (name: string, cls: string, liability: boolean, pledged: boolean | null, comment: string | null, amount: number, order: number) => {
    const ex = await q(`select id from positions where name = $1 and is_liability = $2 and sort = $3`, [name, liability, order]);
    if (ex.rows.length) {
      await q(`update positions set asset_class = $2, comment = $3, amount_cents = $4 where id = $1`, [ex.rows[0]!.id, cls, comment, amount]);
      return ex.rows[0]!.id as string;
    }
    const r = await q(`insert into positions (name, asset_class, is_liability, pledged, comment, amount_cents, sort) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [name, cls, liability, pledged, comment, amount, order]);
    return r.rows[0]!.id as string;
  };
  for (const p of b.positions) posId.set(p.name, await upsertPos(p.name, p.assetClass, false, p.pledged ?? null, p.comment ?? null, p.amountCents, sort++));
  for (const l of b.liabilities) posId.set(`L:${l.name}:${sort}`, await upsertPos(l.name, "Kredite", true, null, l.comment ?? null, Math.abs(l.amountCents), sort++));
  const lastMonth = b.months.at(-1)?.month;
  for (const p of b.positions) if (lastMonth)
    await q(`insert into snapshots (month, kind, asset_class, position_id, amount_cents, import_key) values ($1,'position',$2,$3,$4,$5) on conflict (user_id, import_key) do nothing`,
      [lastMonth, p.assetClass, posId.get(p.name), p.amountCents, `pos|${lastMonth}|${p.name}`]);
  for (const s of b.snapshots)
    await q(`insert into snapshots (month, kind, asset_class, amount_cents, import_key) values ($1,$2,$3,$4,$5) on conflict (user_id, import_key) do update set amount_cents = excluded.amount_cents`,
      [s.month, s.kind, s.assetClass, s.amountCents, `cls|${s.kind}|${s.month}|${s.assetClass}`]);

  for (const f of b.funds)
    await q(`insert into funds (wkn, name, type, benchmark, ter, distributing, factor, monthly_rate_cents, dividend_yield, ter_in_weighting) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
             on conflict (user_id, wkn) do update set name = excluded.name, ter = excluded.ter, monthly_rate_cents = excluded.monthly_rate_cents, dividend_yield = excluded.dividend_yield`,
      [f.wkn, f.name, f.type, f.benchmark, f.ter, f.distributing, f.factor, f.monthlyRateCents, f.dividendYield, f.terInWeighting]);
  for (const y of b.savingsYears)
    await q(`insert into savings_years (year, deposit_cents, performance_cents, total_cents, dividends_cents, is_actual) values ($1,$2,$3,$4,$5,$6)
             on conflict (user_id, year) do update set deposit_cents = excluded.deposit_cents, performance_cents = excluded.performance_cents, total_cents = excluded.total_cents, dividends_cents = excluded.dividends_cents`,
      [y.year, y.depositCents, y.performanceCents, y.totalCents, y.dividendsCents, y.actual]);
  for (const [k, v] of Object.entries(b.settings))
    await q(`insert into app_settings (key, value) values ($1, $2::jsonb) on conflict (user_id, key) do nothing`, [k, JSON.stringify(v)]); // vorhandene Einstellungen nicht überschreiben
  for (const g of b.goals)
    await q(`insert into goals (name, group_name, target_cents) values ($1,$2,$3) on conflict (user_id, group_name, name) do update set target_cents = excluded.target_cents`, [g.name, g.group, g.targetCents]);
  let bs = 0;
  for (const l of b.budgetLines)
    await q(`insert into budget_lines (category, type, monthly_cents, mapping, sort) values ($1,$2,$3,$4::jsonb,$5)
             on conflict (user_id, type, category) do nothing`, [l.category, l.type, l.monthlyCents, JSON.stringify(l.mapping), bs++]);
  for (const s of b.salaryScenarios)
    await q(`insert into salary_scenarios (grade, gross35_cents, net35_cents, gross40_cents, net40_cents) values ($1,$2,$3,$4,$5)
             on conflict (user_id, grade) do update set gross35_cents = excluded.gross35_cents, net35_cents = excluded.net35_cents, gross40_cents = excluded.gross40_cents, net40_cents = excluded.net40_cents`,
      [s.grade, s.gross35Cents, s.net35Cents, s.gross40Cents, s.net40Cents]);
  const existingRec = await q(`select count(*)::int as n from recurring_items`);
  if (!(existingRec.rows[0]!.n as number))
    for (const r of b.recurring)
      await q(`insert into recurring_items (kind, "group", label, amount_cents) values ($1,$2,$3,$4)`, [r.kind, r.group, r.label, r.amountCents]);

  await q(`insert into import_runs (entries_new, entries_existing, findings) values ($1,$2,$3::jsonb)`, [newEntries, existing, JSON.stringify(b.findings.filter((f) => f.severity !== "info"))]);
  return { newEntries, existingEntries: existing };
}
