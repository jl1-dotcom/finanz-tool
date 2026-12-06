import { expect, test } from "@playwright/test";

const num = (s: string | null) => Number((s ?? "").replace(/[^\d,\-−]/g, "").replace("−", "-").replace(",", ".")) ;

test("Neuen Monat anlegen, Buchung erfassen, bearbeiten, löschen", async ({ page }) => {
  await page.goto("/monat");
  await expect(page.getByRole("heading", { name: "Monat", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Neuer Monat" }).click();
  await expect(page.getByRole("status")).toContainText("wiederkehrende Posten übernommen");
  await expect(page.locator("#monthsel")).toHaveValue("2026-12");
  await expect(page.getByText("Miete").first()).toBeVisible();

  const expBefore = num(await page.getByTestId("expenses").innerText());
  await page.getByPlaceholder("Betrag, z. B. 12,50").fill("4+3,67");
  await page.getByPlaceholder("Bezeichnung").fill("Testkauf");
  await page.getByRole("button", { name: "Buchen" }).click();
  const row = page.getByRole("listitem").filter({ hasText: "Testkauf" });
  await expect(row).toContainText("4+3.67");           // Rechnung als Notiz
  await expect(row).toContainText("7,67");
  expect(num(await page.getByTestId("expenses").innerText())).toBeCloseTo(expBefore + 7.67, 2);

  await page.getByRole("button", { name: "Testkauf bearbeiten" }).click();
  const dlg = page.getByRole("dialog");
  await dlg.getByPlaceholder("Betrag, z. B. 12,50").fill("10");
  await dlg.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Testkauf" })).toContainText("10,00");

  await page.getByRole("button", { name: "Testkauf löschen" }).click();
  await expect(page.getByText("Testkauf")).toHaveCount(0);
  expect(num(await page.getByTestId("expenses").innerText())).toBeCloseTo(expBefore, 2);
});

test("Neuer Kontostand = Vormonat + Einnahmen − Ausgaben (Anzeige konsistent)", async ({ page }) => {
  await page.goto("/monat");
  await page.getByRole("button", { name: "Neuer Monat" }).click();
  const inc = num(await page.getByTestId("income").innerText());
  const exp = num(await page.getByTestId("expenses").innerText());
  const prev = num(await page.getByText("Kontostand Vormonat").locator("xpath=following-sibling::div").innerText());
  await page.waitForTimeout(1500); // Hochzählen abwarten
  const closing = num(await page.getByTestId("closing").innerText());
  expect(closing).toBeCloseTo(prev + inc - exp, 2);
});

test("Fehleingabe wird abgefangen", async ({ page }) => {
  await page.goto("/monat");
  await page.getByPlaceholder("Betrag, z. B. 12,50").fill("abc");
  await page.getByPlaceholder("Bezeichnung").fill("x");
  await page.getByRole("button", { name: "Buchen" }).click();
  await expect(page.locator("form [role=alert]")).toContainText("gültigen Betrag");
});

test("Vermögen: Position ändern und Snapshot speichern", async ({ page }) => {
  await page.goto("/vermoegen");
  await page.waitForTimeout(1500); // Hochzählen abwarten
  const net0 = num(await page.getByTestId("net").innerText());
  const f = page.getByLabel("Gold Betrag");
  await f.click(); await f.fill("5.000,00"); await f.press("Enter");
  await page.waitForTimeout(1500);
  const net1 = num(await page.getByTestId("net").innerText());
  expect(net1).toBeGreaterThan(net0);
  await page.getByRole("button", { name: "Snapshot speichern" }).click();
  await expect(page.getByRole("status")).toContainText("gespeichert");
});

test("Haushaltsrechnung: Soll ändern wirkt auf den Überschuss", async ({ page }) => {
  await page.goto("/haushalt");
  const s0 = num(await page.getByTestId("soll-surplus").innerText());
  const f = page.getByLabel("Mobilität Soll pro Monat");
  await f.click(); await f.fill("0"); await f.press("Enter");
  const s1 = num(await page.getByTestId("soll-surplus").innerText());
  expect(s1).toBeGreaterThan(s0);
});

test("Mobil: Navigation unten erreichbar, Seiten laden ohne Fehler", async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 1280) > 600, "nur Mobil");
  const errs: string[] = []; page.on("pageerror", (e) => errs.push(String(e)));
  await page.goto("/");
  await page.getByRole("navigation", { name: "Hauptnavigation mobil" }).getByRole("link", { name: "Monat" }).click();
  await expect(page.getByRole("heading", { name: "Monat", exact: true })).toBeVisible();
  expect(errs).toEqual([]);
});
