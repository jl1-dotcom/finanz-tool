-- Finanz-Tool: Schema mit Row Level Security. Geld immer als bigint Cent.
-- Alle Tabellen gehören genau einem Nutzer (user_id); Zugriff nur für eingeloggte Nutzer mit 2FA (aal2).

create type entry_kind as enum ('income', 'expense', 'transfer');
create type entry_group as enum (
  'gehalt', 'kindergeld', 'einnahme_laufend', 'einmalzahlung',
  'laufend', 'miete_auto', 'sonstiges', 'abhebung', 'einkauf_essen', 'umbuchung'
);
create type snapshot_kind as enum ('position', 'class_total', 'estimated');

create table settings_meta (  -- Einstellung des Kontos (opening balance etc.)
  user_id uuid primary key default auth.uid(),
  opening_balance_cents bigint not null default 0,
  opening_month date,
  updated_at timestamptz not null default now()
);

create table months (
  user_id uuid not null default auth.uid(),
  month date not null check (month = date_trunc('month', month)::date),
  note text,
  layout_epoch text,
  created_at timestamptz not null default now(),
  primary key (user_id, month)
);

create table month_checks (   -- Importabgleich: Werte aus Daten_Cashflow
  user_id uuid not null default auth.uid(),
  month date not null,
  excel_cash_cents bigint, excel_salary_cents bigint, excel_expenses_cents bigint, excel_pl_cents bigint,
  excel_wealth_estimate_cents bigint,
  primary key (user_id, month)
);

create table recurring_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  kind entry_kind not null check (kind <> 'transfer'),
  "group" entry_group not null,
  label text not null,
  amount_cents bigint not null,
  day smallint check (day between 1 and 31),
  active boolean not null default true,
  from_month date, to_month date
);

create table entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  month date not null,
  kind entry_kind not null,
  "group" entry_group not null,
  label text not null,
  amount_cents bigint not null,            -- Einnahme +, Ausgabe −, Umbuchung ±
  booked_on date,
  expr text,                               -- Originalausdruck/Formel (Notiz)
  recurring_id uuid references recurring_items(id) on delete set null,
  import_key text,                         -- Idempotenz des Imports
  source_sheet text, source_cell text,
  created_at timestamptz not null default now(),
  unique (user_id, import_key),
  foreign key (user_id, month) references months(user_id, month) on delete cascade
);
create index entries_user_month on entries (user_id, month);

create table positions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  name text not null,
  asset_class text not null,
  is_liability boolean not null default false,
  pledged boolean,
  comment text,
  amount_cents bigint not null default 0,   -- aktueller Stand (Verbindlichkeiten als positiver Betrag)
  sort int not null default 0,
  active boolean not null default true
);  -- Namen dürfen doppelt vorkommen (z. B. mehrere Kreditkarten)

create table snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  month date not null,
  kind snapshot_kind not null,
  asset_class text not null,
  position_id uuid references positions(id) on delete cascade,
  amount_cents bigint not null,
  import_key text,
  unique (user_id, import_key)
);
create index snapshots_user_month on snapshots (user_id, month);

create table budget_lines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  category text not null,
  type text not null check (type in ('income', 'expense')),
  monthly_cents bigint not null default 0,
  mapping jsonb not null default '{"groups":[],"labelPatterns":[]}',
  sort int not null default 0,
  unique (user_id, type, category)
);

create table funds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  wkn text not null, name text not null, type text, benchmark text,
  ter numeric(9,6) not null default 0,
  distributing boolean not null default false,
  factor text,
  monthly_rate_cents bigint not null default 0,
  dividend_yield numeric(9,6) not null default 0,
  ter_in_weighting boolean not null default true,
  unique (user_id, wkn)
);

create table savings_years (
  user_id uuid not null default auth.uid(),
  year int not null,
  deposit_cents bigint not null, performance_cents bigint not null,
  total_cents bigint not null, dividends_cents bigint not null,
  is_actual boolean not null default true,
  primary key (user_id, year)
);

create table app_settings (   -- editierbare Einstellungen (Renditen, Steuer, Dynamik …)
  user_id uuid not null default auth.uid(),
  key text not null,
  value jsonb not null,
  primary key (user_id, key)
);

create table goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  name text not null, group_name text,
  target_cents bigint not null, saved_cents bigint not null default 0,
  target_date date, done boolean not null default false,
  unique (user_id, group_name, name)
);

create table salary_scenarios (
  user_id uuid not null default auth.uid(),
  grade text not null,
  gross35_cents bigint, net35_cents bigint, gross40_cents bigint, net40_cents bigint,
  primary key (user_id, grade)
);

create table import_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  ran_at timestamptz not null default now(),
  entries_new int not null default 0, entries_existing int not null default 0,
  findings jsonb not null default '[]'
);

-- Row Level Security: auf ALLEN Tabellen. anon hat keinerlei Zugriff.
do $$
declare t text;
begin
  for t in select unnest(array[
    'settings_meta','months','month_checks','recurring_items','entries','positions','snapshots',
    'budget_lines','funds','savings_years','app_settings','goals','salary_scenarios','import_runs'])
  loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format('create policy %I on %I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t || '_owner', t);
    -- 2FA verpflichtend: nur Sitzungen mit aal2 dürfen lesen/schreiben
    execute format('create policy %I on %I as restrictive for all to authenticated using ((auth.jwt() ->> ''aal'') = ''aal2'') with check ((auth.jwt() ->> ''aal'') = ''aal2'')', t || '_mfa', t);
    execute format('revoke all on %I from anon', t);
    execute format('grant select, insert, update, delete on %I to authenticated', t);
  end loop;
end $$;
