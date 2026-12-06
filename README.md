# Finanz-Tool

Private Web-App (nur ein Nutzer), die die Excel-Datei für Buchungen, Vermögen und Sparplan ablöst. Oberfläche Deutsch, EUR, de-DE.
Stack: Next.js (App Router) · TypeScript strict · Tailwind · Recharts · Framer Motion · Supabase (Postgres + Auth, EU) · Vercel.

> **Datenschutz:** `data/`, `.env*`, Exporte und `docs/analyse.md` sind in `.gitignore`. Keine echten Werte im Repo.
> Echte Daten werden erst nach ausdrücklicher Freigabe in eine Datenbank geladen.

## Setup
```bash
pnpm install
pnpm dev            # http://localhost:3000 (Dashboard mit synthetischen Demodaten)
pnpm test           # Vitest (Rechenkern, Importer, Schema/RLS mit PGlite)
pnpm lint           # TypeScript
pnpm e2e            # Playwright (nutzt den vorinstallierten Chromium, siehe playwright.config.ts)
```

## Import aus Excel (lokal, wiederholbar)
1. Excel nach `data/Financial_Masterdata.xlsx` legen (gitignored).
2. `pnpm run import` erzeugt `data/bundle.json` und `data/import-report.md`.
3. **Importbericht lesen:** je Monat Summe der Buchungen gegen `Daten_Cashflow`; Abweichungen, hart eingetragene Werte,
   Seitenrechnungen, Handkorrekturen und ignorierte Verknüpfungen stehen dort. Abweichungen werden als sichtbare Buchungen
   („Importabgleich“, „Rundungsausgleich“, „Umbuchung (aus Excel)“) geführt, nie still korrigiert.
4. Optional `data/mapping.json`: Zuordnung Haushalts-Kategorien → Buchungsgruppen/Bezeichnungen (lokal, gitignored).
5. Lokale Abnahmetests: `data/acceptance.json` (Sollwerte) – `pnpm test` führt sie nur aus, wenn Excel + Datei vorhanden sind.
Der Lader (`scripts/import/load.ts`) schreibt idempotent (stabile Schlüssel je Buchung, `on conflict do nothing`).

## Datenbank
`supabase/migrations/0001_init.sql`: alle Tabellen mit Row Level Security (`user_id = auth.uid()`), zusätzlich restriktive Policy
„nur 2FA-Sitzungen (aal2)“; `anon` hat keinen Zugriff. `supabase/config.toml`: Registrierung aus, TOTP an.
Backup: `pg_dump` der Supabase-Datenbank oder JSON/CSV-Export in der App (Seite „Daten“, folgt).
Deployment (Vercel + Supabase EU) folgt nach Freigabe.
