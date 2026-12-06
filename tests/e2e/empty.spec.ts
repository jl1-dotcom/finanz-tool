import { expect, test } from "@playwright/test";

// Leerer Zustand (z. B. frisch angelegtes Datenbank-Konto): keine Seite darf abstürzen.
test("Alle Seiten funktionieren ohne Daten", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem("finanz-demo-v1", JSON.stringify({
      opening: 0, openingMonth: "2030-01", entries: [], recurring: [], positions: [], snapshots: [], budget: [],
      giroPositionId: null, funds: [], savingsYears: [], goals: [], demo: false,
    }));
  });
  for (const path of ["/", "/monat", "/haushalt", "/vermoegen", "/sparplan", "/ziele", "/daten"]) {
    await page.goto(path);
    await expect(page.locator("main h1").first()).toBeVisible();
  }
  expect(errors).toEqual([]);
});
