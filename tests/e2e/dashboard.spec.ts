import { expect, test } from "@playwright/test";

test("Dashboard zeigt Kennzahlen, Zeitraumfilter und Ausblenden", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(page.getByText("Netto-Vermögen")).toBeVisible();
  const range = page.getByRole("radiogroup", { name: /Vermögensverlauf/ });
  await range.getByRole("radio", { name: "1J" }).click();
  await expect(range.getByRole("radio", { name: "1J" })).toHaveAttribute("aria-checked", "true");

  const toggle = page.getByRole("button", { name: "Beträge ausblenden" }).first();
  await toggle.click();
  await expect(page.getByText("•••• €").first()).toBeVisible();
  await expect(page.locator("main")).not.toContainText(/\d\.\d{3},\d{2}\s€/);
});

test("Theme-Wechsel: dunkel ist Standard", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});
