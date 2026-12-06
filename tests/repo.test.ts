import { describe, expect, it } from "vitest";
import { diffRows, stateToTables, tablesToState, uuidFor } from "@/lib/repo";
import { seedState } from "@/lib/seed";

describe("Repository-Abbildung", () => {
  it("uuidFor ist stabil, eindeutig und lässt UUIDs unverändert", () => {
    expect(uuidFor("s1")).toBe(uuidFor("s1"));
    expect(uuidFor("s1")).not.toBe(uuidFor("s2"));
    expect(uuidFor("s1")).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
    const u = "123e4567-e89b-42d3-a456-426614174000";
    expect(uuidFor(u)).toBe(u);
  });

  it("Zustand → Tabellen → Zustand → Tabellen ist verlustfrei", () => {
    const s = seedState();
    const t1 = stateToTables(s);
    const back = tablesToState(t1);
    expect(stateToTables(back)).toEqual(t1);
    expect(back.entries).toHaveLength(s.entries.length);
    expect(back.entries.reduce((a, e) => a + e.amount, 0)).toBe(s.entries.reduce((a, e) => a + e.amount, 0));
    expect(back.opening).toBe(s.opening);
    expect(back.giroPositionId).toBe(uuidFor(s.giroPositionId!));
    expect(back.demo).toBe(false);
  });

  it("Verbindlichkeiten werden positiv gespeichert und kommen als Verbindlichkeit zurück", () => {
    const s = seedState();
    s.positions.push({ id: "k1", name: "Kredit", assetClass: "Kredite", amount: -12345, liability: true, active: true });
    const back = tablesToState(stateToTables(s));
    const k = back.positions.find((p) => p.name === "Kredit")!;
    expect(k.liability).toBe(true);
    expect(k.amount).toBe(12345);
  });

  it("Diff sendet nur Änderungen und Löschungen", () => {
    const s = seedState();
    const t = stateToTables(s);
    const prev = new Map(t.entries.map((r) => [String(r.id), JSON.stringify(r)]));
    expect(diffRows("entries", prev, t.entries)).toEqual({ upserts: [], deletes: [] });
    const changed = t.entries.map((r, i) => (i === 0 ? { ...r, amount_cents: 1 } : r)).slice(1 - 1);
    const dropped = changed.slice(0, -1);
    const plan = diffRows("entries", prev, dropped);
    expect(plan.upserts).toHaveLength(1);
    expect(plan.deletes).toEqual([String(t.entries.at(-1)!.id)]);
  });
});
