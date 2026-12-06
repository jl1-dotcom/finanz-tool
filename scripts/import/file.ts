import { existsSync, readFileSync } from "node:fs";
import type { Mapping } from "./others";
import { buildBundleFromBuffer } from "./run";

/** Node-Variante: liest die Excel-Datei und optional data/mapping.json (beides lokal, gitignored). */
export async function buildBundle(file: string, mapping?: Mapping) {
  const buf = readFileSync(file);
  if (!mapping && existsSync("data/mapping.json")) mapping = JSON.parse(readFileSync("data/mapping.json", "utf8")) as Mapping;
  return buildBundleFromBuffer(buf, mapping);
}
