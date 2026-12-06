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

## Supabase einrichten (einmalig, ca. 15 Minuten)
1. **Projekt anlegen** auf supabase.com, Region **EU (Frankfurt)**.
2. **Schema:** Dashboard → SQL Editor → Inhalt von `supabase/migrations/0001_init.sql` einfügen und ausführen.
3. **Registrierung aus:** Authentication → Sign In / Providers → „Allow new users to sign up“ **ausschalten**.
4. **2FA:** Authentication → Multi-Factor → TOTP **aktivieren**.
5. **Dein Nutzer:** Authentication → Users → „Add user“ (E-Mail + starkes Passwort, „Auto Confirm“ an).
6. **Schlüssel:** Project Settings → API → *Project URL* und *anon/publishable key* kopieren
   (den `service_role`-Key **nirgends** eintragen).
7. **Lokal:** `.env.example` nach `.env.local` kopieren und beide Werte eintragen, dann `pnpm dev`.
   Beim ersten Start meldest du dich an und richtest 2FA ein (QR-Code in einer Authenticator-App scannen).
   Ohne die zwei Variablen läuft die App im Demo-Modus (Browser-Speicher, synthetische Daten).

Wie es geschützt ist: Zugriff nur mit Anmeldung **und** 2FA (Datenbank-Policy `aal2` auf allen Tabellen), Row Level Security
mit `user_id = auth.uid()`, `anon` ohne Rechte, keine Registrierung. Zusätzlich HTTP-Sicherheitsheader inkl. strenger
Content-Security-Policy (Verbindungen nur zu dir selbst und deiner Supabase-Instanz), keine Tracker/Analytics.

## Echte Daten übernehmen
Erst nach deiner bewussten Entscheidung und nachdem du den Importbericht geprüft hast:
1. Mit der Datenbank verbunden anmelden → Seite **Daten** → „Excel-Datei wählen“. Die Datei wird nur im Browser gelesen.
2. Zusammenfassung und Abweichungen prüfen, vorher „Alles als JSON“ exportieren (Sicherung).
3. „In App übernehmen“ – die Daten werden in deine Datenbank geschrieben (Statusanzeige „Gespeichert“ links unten).
Der Import ist wiederholbar: „Übernehmen“ ersetzt den Datenbestand durch den Excel-Stand.

## Backup
- **In der App:** Seite „Daten“ → „Alles als JSON“ (vollständig, wiederherstellbar) und „Buchungen als CSV“ (für Excel).
- **Datenbank:** Supabase → Database → Backups (täglich, je nach Tarif), oder lokal
  `pg_dump "<Connection String aus Project Settings → Database>" > backup.sql`. Backups enthalten echte Finanzdaten:
  nicht ins Repo legen, nicht teilen.
- Empfehlung: einmal im Monat nach dem Monatsabschluss JSON exportieren.

## Deployment (Vercel)
1. Repository auf GitHub (privat) mit Vercel verbinden: *Add New → Project*, Framework „Next.js“, Region **Frankfurt (fra1)**.
2. Unter *Settings → Environment Variables* `NEXT_PUBLIC_SUPABASE_URL` und `NEXT_PUBLIC_SUPABASE_ANON_KEY` eintragen.
3. Deploy. In Supabase → Authentication → URL Configuration die Vercel-Adresse als *Site URL* setzen.
4. Optional: Vercel *Deployment Protection* (Passwortschutz) zusätzlich aktivieren.
Updates: `git push` genügt; die Datenbank-Schemaänderungen kommen als neue Datei in `supabase/migrations/`.

## Datenbank (Details)
`supabase/migrations/0001_init.sql`: alle Tabellen mit Row Level Security, zusätzlich restriktive Policy „nur 2FA-Sitzungen“.
`supabase/config.toml`: Registrierung aus, TOTP an (für die lokale Supabase-CLI). Beträge sind `bigint` in Cent.
