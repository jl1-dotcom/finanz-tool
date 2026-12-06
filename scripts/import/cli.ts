import { mkdirSync, writeFileSync } from "node:fs";
import { buildBundle } from "./file";
import { buildReport } from "./report";

async function main() {
  const file = process.argv[2] ?? "data/Financial_Masterdata.xlsx";
  const bundle = await buildBundle(file);
  mkdirSync("data", { recursive: true });
  writeFileSync("data/bundle.json", JSON.stringify(bundle, null, 1));
  writeFileSync("data/import-report.md", buildReport(bundle));
  const w = bundle.findings.filter((f) => f.severity !== "info").length;
  console.log(`Monate: ${bundle.months.length}, Buchungen: ${bundle.entries.length}, Befunde: ${bundle.findings.length} (${w} Warnungen/Fehler)`);
  console.log("Bericht: data/import-report.md");
}
main();
