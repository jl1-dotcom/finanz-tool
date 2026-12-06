import os from "node:os";
import ExcelJS from "exceljs";
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const num = (s: string | null) => Number((s ?? "").replace(/[^\d,\-−]/g, "").replace("−", "-").replace(",", "."));

test("Sparplan: Ist/Prognose getrennt, Regler wirken", async ({ page }) => {
  await page.goto("/sparplan");
  await expect(page.getByRole("heading", { name: "Sparplan" })).toBeVisible();
  await expect(page.getByText("Ist", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Prognose", { exact: true }).first()).toBeVisible();
  await page.waitForTimeout(1500);
  const before = num(await page.getByTestId("end-total").innerText());
  const slider = page.getByLabel("Zielrendite p. a.");
  await slider.focus();
  for (let i = 0; i < 5; i++) await slider.press("ArrowRight");
  await page.waitForTimeout(1500);
  expect(num(await page.getByTestId("end-total").innerText())).toBeGreaterThan(before);
  await expect(page.getByText("Gewichtete TER")).toBeVisible();
});

test("Ziele: hinzufügen, Fortschritt ändern", async ({ page }) => {
  await page.goto("/ziele");
  await page.getByLabel("Bezeichnung", { exact: true }).fill("Testziel");
  await page.getByLabel("Zielbetrag", { exact: true }).fill("1.000,00");
  await page.getByRole("button", { name: "Hinzufügen" }).click();
  const f = page.getByLabel("Testziel gespart");
  await f.fill("250"); await f.press("Enter");
  await expect(page.getByRole("progressbar", { name: "Testziel Fortschritt" })).toHaveAttribute("aria-valuenow", "25");
  await page.getByRole("button", { name: "Testziel löschen" }).click();
  await expect(page.getByText("Testziel")).toHaveCount(0);
});

test("Daten: CSV-Export", async ({ page }) => {
  await page.goto("/daten");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Buchungen als CSV" }).click()]);
  expect(dl.suggestedFilename()).toBe("buchungen.csv");
  const text = readFileSync(await dl.path(), "utf8");
  expect(text).toContain("Monat;Datum;Art;Gruppe;Bezeichnung;Betrag EUR;Notiz");
  expect(text).toMatch(/Ausgabe;.*;-\d+,\d{2};/);
});

test("Daten: Excel-Import (synthetische Datei) und Übernahme", async ({ page }, info) => {
  const wb = new ExcelJS.Workbook();
  const dc = wb.addWorksheet("Daten_Cashflow");
  dc.addRow(["Monat", "Verfügbares Cash", "YDT Gehalt", "Gehalt (netto)", "Ausgaben", "P/L", "Vermögen"]);
  dc.addRow(["Januar '30", 1500, 3000, 3000, 1500, 1500, 5000]);
  const m = wb.addWorksheet("Januar '30");
  m.getCell("B4").value = "Kontostand Vormonat"; m.getCell("B11").value = "Laufende Zahlungen";
  m.getCell("H4").value = 3000; m.getCell("H5").value = 0; m.getCell("H5").value = 0;
  m.getCell("J12").value = "Miete"; m.getCell("K12").value = -1500; m.getCell("K20").value = { formula: "SUM(K12:K19)", result: -1500 };
  const path = `${os.tmpdir()}/finanz-synthetisch-${info.project.name}.xlsx`;
  await wb.xlsx.writeFile(path);

  await page.goto("/daten");
  await page.getByLabel("Excel-Datei wählen").setInputFiles(path);
  await expect(page.getByTestId("import-summary")).toContainText("1 Monate");
  await expect(page.getByTestId("import-summary")).toContainText("2 Buchungen");
  await page.getByRole("button", { name: "In App übernehmen" }).click();
  await expect(page.getByRole("status")).toContainText("2 Buchungen");
  await page.goto("/monat");
  await expect(page.locator("#monthsel")).toHaveValue("2030-01");
  await expect(page.getByText("Miete").first()).toBeVisible();
});
