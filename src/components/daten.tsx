"use client";
import { Download, FileUp, RotateCcw, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { entriesToCsv } from "@/core/export";
import { bundleToState } from "@/lib/from-bundle";
import { seedState, type AppState } from "@/lib/seed";
import { useStore } from "@/lib/store";
import type { Bundle } from "../../scripts/import/types";
import { Card } from "./ui";

function download(name: string, mime: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a); a.click(); a.remove(); URL.revokeObjectURL(url);
}

type Summary = { bundle: Bundle; months: number; entries: number; transfers: number; deviating: number; warnings: string[]; info: number };

export function DatenPage() {
  const { state, replaceAll, reset, sync } = useStore();
  const [sum, setSum] = useState<Summary | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const fileX = useRef<HTMLInputElement>(null), fileJ = useRef<HTMLInputElement>(null);

  async function onExcel(f: File) {
    setBusy(true); setErr(""); setMsg(""); setSum(null);
    try {
      // Importer wird erst hier geladen (groß); die Datei verlässt den Browser nicht.
      const [{ buildBundleFromBuffer }, { reconcile }] = await Promise.all([import("../../scripts/import/run"), import("../../scripts/import/report")]);
      const bundle = await buildBundleFromBuffer(await f.arrayBuffer());
      const rows = reconcile(bundle);
      setSum({ bundle, months: rows.length, entries: bundle.entries.length, transfers: bundle.entries.filter((e) => e.kind === "transfer").length, deviating: rows.filter((r) => !r.ok).length,
        warnings: bundle.findings.filter((x) => x.severity !== "info").map((x) => `[${x.area}]${x.month ? ` ${x.month.slice(0, 7)}` : ""} ${x.message}`), info: bundle.findings.filter((x) => x.severity === "info").length });
    } catch (e) { setErr(`Die Datei konnte nicht gelesen werden: ${e instanceof Error ? e.message : String(e)}`); }
    finally { setBusy(false); }
  }
  async function onJson(f: File) {
    setErr(""); setMsg("");
    try {
      const data = JSON.parse(await f.text()) as Partial<AppState>;
      if (!Array.isArray(data.entries) || !Array.isArray(data.positions)) throw new Error("Kein gültiger App-Export");
      replaceAll({ ...seedState(), ...data } as AppState); setMsg("Export wiederhergestellt.");
    } catch (e) { setErr(`Import fehlgeschlagen: ${e instanceof Error ? e.message : String(e)}`); }
  }
  const apply = () => { if (!sum) return; replaceAll(bundleToState(sum.bundle, state)); setMsg(`${sum.entries} Buchungen aus ${sum.months} Monaten übernommen.`); setSum(null); };

  return (
    <div className="space-y-5">
      <header><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Daten</h1><p className="text-sm text-muted">Import, Export und Sicherung</p></header>
      {msg && <p role="status" className="glass px-4 py-2 text-sm text-accent">{msg}</p>}
      {err && <p role="alert" className="glass px-4 py-2 text-sm text-neg">{err}</p>}

      <Card title="Excel-Import" subtitle="Die Datei wird nur in deinem Browser gelesen und nicht hochgeladen">
        <input ref={fileX} type="file" accept=".xlsx" className="sr-only" aria-label="Excel-Datei wählen" onChange={(e) => e.target.files?.[0] && onExcel(e.target.files[0])} />
        <button className="btn btn-primary" onClick={() => fileX.current?.click()} disabled={busy}><FileUp className="size-4" aria-hidden />{busy ? "Lese Datei …" : "Excel-Datei wählen"}</button>
        {sum && (
          <div className="mt-4 space-y-3 text-sm" data-testid="import-summary">
            <p><strong>{sum.months}</strong> Monate, <strong>{sum.entries}</strong> Buchungen ({sum.transfers} Umbuchungen/Abgleiche). Abweichungen zu <code>Daten_Cashflow</code> in <strong>{sum.deviating}</strong> Monaten, {sum.warnings.length} Warnungen, {sum.info} Hinweise.</p>
            <details><summary className="cursor-pointer text-muted">Warnungen anzeigen ({sum.warnings.length})</summary><ul className="mt-2 max-h-64 list-disc space-y-1 overflow-auto pl-5 text-xs text-muted">{sum.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul></details>
            <p className="text-xs text-faint">„In App übernehmen“ ersetzt die aktuell gespeicherten Daten (Buchungen, Vermögen, Sparplan, Ziele, Budget). Vorher bitte ein JSON-Backup exportieren.</p>
            <div className="flex gap-2"><button className="btn btn-primary" onClick={apply}><Upload className="size-4" aria-hidden />In App übernehmen</button><button className="btn" onClick={() => setSum(null)}>Verwerfen</button></div>
          </div>
        )}
      </Card>

      <div className="grid gap-5 md:grid-cols-2">
        <Card title="Export" subtitle="Sicherung und Weiterverarbeitung">
          <div className="flex flex-wrap gap-2">
            <button className="btn" onClick={() => download("buchungen.csv", "text/csv;charset=utf-8", entriesToCsv(state.entries))}><Download className="size-4" aria-hidden />Buchungen als CSV</button>
            <button className="btn" onClick={() => download("finanzen-export.json", "application/json", JSON.stringify(state, null, 1))}><Download className="size-4" aria-hidden />Alles als JSON</button>
          </div>
          <p className="mt-3 text-xs text-faint">Die CSV ist für deutsches Excel gedacht (Semikolon, Dezimalkomma). Exporte enthalten echte Finanzdaten – nicht ins Repo legen, nicht teilen.</p>
        </Card>
        <Card title="Wiederherstellen" subtitle="JSON-Export zurückspielen">
          <input ref={fileJ} type="file" accept=".json,application/json" className="sr-only" aria-label="JSON-Export wählen" onChange={(e) => e.target.files?.[0] && onJson(e.target.files[0])} />
          <div className="flex flex-wrap gap-2">
            <button className="btn" onClick={() => fileJ.current?.click()}><Upload className="size-4" aria-hidden />JSON-Export wählen</button>
            {!sync.remote && <button className="btn" onClick={() => { if (confirm("Alle lokalen Daten durch Demodaten ersetzen?")) { reset(); setMsg("Auf Demodaten zurückgesetzt."); } }}><RotateCcw className="size-4" aria-hidden />Auf Demodaten zurücksetzen</button>}
          </div>
        </Card>
      </div>
      <p className="px-1 text-xs text-faint">{sync.remote ? "Speicherort: deine Supabase-Datenbank (EU), geschützt durch Anmeldung, 2FA und Row Level Security." : "Speicherort: aktuell nur dieser Browser (localStorage, Demodaten). Mit gesetzten Supabase-Variablen werden stattdessen die Datenbank und die Anmeldung genutzt."}</p>
    </div>
  );
}
