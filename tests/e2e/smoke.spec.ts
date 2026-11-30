import { test, expect } from "@playwright/test";

test.describe("BoxSuite AirZero E2E Workbench", () => {
  test("loads hero 3D workbench, switches bilingual UI, toggles tariff time machine, and renders Olist benchmark", async ({
    page,
  }) => {
    await page.goto("/");

    // Hero title visible in English by default
    await expect(
      page.getByRole("heading", { level: 1 })
    ).toContainText("Stop shipping air");

    // Verify dual 3D comparison headers & PPWR badges
    await expect(page.getByText("Traditional 3-Box SMB Baseline")).toBeVisible();
    await expect(page.getByText("BoxSuite Optimized Carton")).toBeVisible();

    // Switch to Traditional Chinese (zh-TW) and verify clean translation
    await page.getByRole("button", { name: "繁中" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "終結寄送空氣"
    );
    await expect(page.getByText("傳統中小電商 3 箱基準組")).toBeVisible();

    // Switch back to English
    await page.getByRole("button", { name: "EN" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Stop shipping air"
    );

    // Toggle Tariff Time Machine to 2024 Legacy and back
    await page.getByRole("button", { name: "2024 Legacy" }).first().click();
    await page.getByRole("button", { name: "2026/12/21 Active" }).first().click();

    // Wait for Olist benchmark table to populate with optimized boxes
    await expect(
      page.getByText("Optimized K-Box Procurement Specification")
    ).toBeVisible();
    await expect(page.locator("table tbody tr").first()).toBeVisible({
      timeout: 15000,
    });
  });
});
