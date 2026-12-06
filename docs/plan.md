# Plan – Finance-Tool (Web-App statt Excel)

Status: **Entwurf zur Freigabe.** Es wurde noch nichts gebaut. Grundlage: `docs/analyse.md` (lokal, nicht im Repo).

## 1. Stack
Wie im Auftrag: Next.js (App Router) · TypeScript strict · Tailwind · shadcn/ui · Recharts · Framer Motion · Supabase (Postgres + Auth, Region EU/Frankfurt) · Vercel · Vitest · Playwright.
Zusatz, begründet: `zod` (Validierung), `exceljs` bzw. `xlsx`-Parser nur im lokalen Importskript (nicht im Web-Bundle), `date-fns` (de-DE). Kein Stack-Wechsel nötig; Rechenlogik liegt framework-frei in `packages/core` (reine Funktionen, später Live-Kurse ergänzbar).

## 2. Repo-Struktur
```
/apps/web            Next.js (App Router)
/packages/core       reine Rechenfunktionen + Typen (Vitest)
/packages/import     Excel-Importer + Importbericht (CLI, lokal)
/supabase/migrations SQL inkl. RLS
/docs                analyse.md (gitignored), plan.md
/data                (gitignored) Original-Excel, Berichte, Exporte
```
`.gitignore` ist bereits angelegt (`data/`, `.env*`, `*.xlsx`, `*.csv`, Exporte, `docs/analyse.md`).

## 3. Datenmodell (Postgres, alle Tabellen mit `user_id`, RLS: `user_id = auth.uid()`)
Geld: `bigint` Cent (nie float). Prozente/Faktoren: `numeric(9,6)`.

| Tabelle | Zweck / wichtige Spalten |
|---|---|
| `months` | `month date` (1. des Monats, unique je User), `opening_balance_cents` (nur Startmonat gesetzt, sonst berechnet), `note`, `layout_epoch` (Import) |
| `entries` | Buchung: `month`, `kind` (`income`/`expense`/`transfer`), `group` (Enum: gehalt, kindergeld, einnahme_laufend, einmalzahlung, laufend, miete_auto, sonstiges, abhebung, einkauf_essen, ruecklage, umbuchung), `label`, `amount_cents` (Einnahme +, Ausgabe −), `booked_on date`, `expr` (Originalausdruck), `recurring_id`, `source_sheet/source_cell` |
| `recurring_items` | Vorlage für „Neuer Monat“: `group`, `label`, `amount_cents`, `day`, `active`, `from_month`, `to_month` |
| `month_check` (Import) | je Monat Summen aus `Daten_Cashflow` (Einnahmen, Ausgaben, P/L, Kontostand) für den Abgleich |
| `positions` | Vermögensposition: `name`, `asset_class` (cash, gold, aktien, krypto, bav, immobilien, **liability**), `pledged`, `comment`, `sort`, `active` |
| `snapshots` | `month`, `position_id` (nullable), `asset_class`, `amount_cents`, `kind` (`position`/`class_total`/`estimated`). Historie vor Detailpflege = Klassensumme |
| `budget_lines` | Haushaltsrechnung: `category`, `type`, `monthly_cents`, `mapping` (Gruppen/Labels → Ist) |
| `funds` | WKN, Name, Art, Benchmark, TER, Ausschüttung, Faktor, `monthly_rate_cents`, `dividend_yield` |
| `savings_years` | `year`, `deposit_cents`, `total_cents`, `dividends_cents`, `is_actual`, `scenario` |
| `settings` | `key`, `value jsonb`: Zielrendite, Dividendenrendite (2 %), Steuersatz (26,375 %), Halbjahresfaktor (0,5), Dynamik (2 %), Prognosehorizont, Einzahlungsstrategie |
| `goals` | `name`, `group`, `target_cents`, `saved_cents`, `target_date`, `priority` |
| `salary_scenarios` | optional: Entgeltgruppe, Stunden, Brutto-Faktor, netto (aus `Budget`) |
| `import_runs`, `import_findings` | Idempotenz (Hash je Quelle: `sheet+cell+value`), Befunde mit Schwere |

**Abgeleitet, nicht gespeichert:** Einnahmen/Ausgaben/P/L je Monat, Kontostand-Kette, Netto-Vermögen, Klassen-Verteilung, YTD, Sparquote, Wachstum, CAGR.

Kontostand je Monat = Vorjahr-Ende + Σ(entries) – die Kette läuft aus `entries` (inkl. `transfer`); Abweichungen zur Datei erscheinen im Importbericht.

## 4. Rechenkern (`packages/core`, alles getestet)
`monthTotals`, `closingBalance` (Vormonat + Einnahmen − Ausgaben ± Umbuchungen), `netWorth`, `allocation`, `growth` (Vormonat/Vorjahr), `cagr` (= Excel `RRI`), `ytd`, `savingsRate`, `weightedTer` (inkl. aller Fonds), `projectYear` (Wertentwicklung/Dividende nach den vorgegebenen Formeln, Renditen/Steuer/Dynamik aus `settings`), `budgetVsActual`, `evalExpression` (sichere Arithmetik für Zahlenausdrücke, **kein `eval`**), `roundCents`.
Rundung: halb-weg-von-null je Buchung; Monatssummen = Σ gerundete Beträge. Toleranz im Abgleich ±1 Cent je Buchung, Abweichungen werden gemeldet (Frage F12).

## 5. Import (lokal, wiederholbar, idempotent)
`pnpm import --file data/Financial_Masterdata.xlsx --dry-run|--commit`
1. **Epochen-Parser** (E0–E6, siehe Analyse) mit Layout-Erkennung je Blatt; unbekanntes Layout → Befund, kein stiller Import.
2. Buchungen: nur Zellen mit Betrag + Label; Rechenausdrücke → `evalExpression`, Ausdruck als `expr`/Notiz; gemischte Formeln (Referenzen) → gecachter Wert + Formeltext als Notiz.
3. C8-Anpassungen → `transfer`-Buchung „Umbuchung (aus Excel)“; Jan '20-Bruch ebenso.
4. Monatssummen & Historie aus `Daten_Cashflow` / `Daten_Vermögen` (Klassen-Snapshots; Nov '26 als Positions-Snapshot aus `Vermögensaufstellung`; vor Nov '21 nur auf Wunsch, als `estimated`).
5. Sparplan: Fonds, Ist-Jahre 2021–2025, Einstellungen als `settings` (Formeln werden **nicht** übernommen, sondern neu gerechnet). `Zukünftige Anschaffungen` → `goals` (nur Beträge; `#VALUE!`-Spalten verworfen).
6. Idempotenz: stabiler Schlüssel `hash(sheet, zelle, wert)`, `upsert`; Wiederholung = 0 neue Zeilen (Test).
7. **Importbericht** (`data/import-report.md`/`.csv`, gitignored): je Monat Σ Buchungen gegen `Daten_Cashflow` (Einnahmen, Ausgaben, P/L, Kontostand), Differenz, Ursache-Hinweis; Liste: Summenzeile≠Posten, hart überschriebene Zellen, `#VALUE!/#DIV/0!`, externe Verknüpfungen/Namen, Ausdrücke. **Nie stille Korrektur.**
8. Upload echter Daten erst nach ausdrücklicher Freigabe; bis dahin Import gegen lokale Supabase/SQLite-Dry-Run.

## 6. Seiten ↔ Blätter
Siehe Analyse §7. Dashboard · Monat · Haushaltsrechnung · Vermögen · Sparplan · Ziele · Daten (Import/Export CSV+JSON) · Einstellungen (Renditen etc.). Alle 8 Diagramme abgebildet (Analyse §6).

## 7. Design (Auszug, Freigabe vor Ausbau)
Dark Mode Standard + gleichwertiger Light Mode; fast schwarzer Hintergrund (#07090c), Glas-Karten (backdrop-blur, 1 px Lichtrand, weicher Schatten), Akzent Smaragd→Cyan; Rot/Grün nur zusammen mit Vorzeichen/Icon; KPI mit `tabular-nums`; Zahlen-Count-up und Seitenübergänge (Framer Motion, `prefers-reduced-motion` respektiert); Diagramme mit Tooltip + Zeitraumfilter 1J/3J/5J/Alles; mobile first, Tastaturbedienung, Kontrast ≥ 4,5:1; Schalter „Beträge ausblenden“ (blur/Platzhalter, auch in Tooltips/Titel/aria).
**Dashboard-Prototyp mit synthetischen Daten** wird zuerst gezeigt (Phase 1) – als Screenshot (Desktop/Handy, dunkel/hell) und lokal startbar.

## 8. Phasen
| Phase | Inhalt | Abnahme |
|---|---|---|
| 0 | Repo, Tooling, CI-Lint, `.gitignore`, synthetische Seeds | `pnpm test` leer grün |
| 1 | Design-System + **Dashboard mit Fake-Daten** → **deine Design-Freigabe** | Screenshots, Lighthouse a11y |
| 2 | `core` (Rechenregeln, Tests inkl. lokaler Abnahmewert-Tests) | Vitest grün |
| 3 | Supabase-Schema + RLS + Auth (nur eigener Account, 2FA, keine Registrierung) | RLS-Tests (anonym/fremd = 0 Zeilen) |
| 4 | Import + Importbericht (lokal) | Abnahmewerte exakt (Vermögen, Nov '26) |
| 5 | Monat (inkl. „Neuer Monat“, Schnellerfassung mobil) | Playwright: neuen Monat anlegen |
| 6 | Vermögen (Positionen, Snapshot) · Haushaltsrechnung | Playwright |
| 7 | Sparplan (Regler, Ist/Prognose) · Ziele · Daten (Import/Export) | Tests |
| 8 | README (Setup, Import, Backup, Deployment), Tests/E2E, Mobile-Check; Deployment **nur nach Freigabe** | Checkliste „Fertig, wenn“ |

Nach jeder Phase: Tests, Browserprüfung (Playwright-Screenshots), Kurzbericht.

## 9. Sicherheit / Datenschutz
- Keine echten Werte/Namen/Adressen in Code, Tests, Seeds, Logs, Doku im Repo. Test-Fixtures synthetisch; Abnahmewert-Tests lesen die lokale Excel und werden in CI übersprungen (`describe.skipIf(!process.env.LOCAL_DATA)`).
- RLS auf allen Tabellen, öffentliche Registrierung deaktiviert, TOTP-2FA verpflichtend (MFA-Level `aal2` in Middleware), Service-Role-Key nie im Client.
- Keine Tracker/Analytics; strenge CSP; Logs ohne Beträge; Exporte lokal und gitignored.
- Backup: `pg_dump` per Skript + JSON-Export, README beschreibt Wiederherstellung.

## 10. Risiken
Layout-Vielfalt (6 Epochen) → Dry-Run + Bericht je Monat; manuelle Umbuchungen (F1) bestimmen die Cash-Kette; Altwerte (rückgerechnetes Vermögen) → Kennzeichnung; Live-Kurse später über Adapter-Interface `PriceProvider` (nicht in v1).

## 11. Entscheidungen, die ich von dir brauche (Kurzliste)
F1 Umbuchungen als eigener Typ · F2 Begriff „Kontostand“ vs. Giro · F3 Vermögen vor Nov '21 · F4 Gold-Wert Okt '26 · F5 Archivblätter · F6 Reise-Unterledger · F7 Sparquote-Definition · F8 Kategorien Haushaltsrechnung · F9 Sparplan-Korrekturen (TER, `U61` +50.000) · F10 Kindergeld · F11 persönliche Angaben · F12 Rundungsregel/Toleranz (je Buchung runden, ±1 Cent melden).
Detail: `docs/analyse.md` §8.

**Ich warte auf dein OK (und die Antworten oben, mindestens F1, F3, F4, F9), bevor ich Phase 0 starte.**
