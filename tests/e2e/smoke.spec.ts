import { test, expect } from "@playwright/test";

test.describe("BoxSuite Guided 3-Step CAD Studio E2E", () => {
  test("walks through Step 1 -> Step 2 -> Step 3 -> How We Calculate in EN and zh-TW", async ({
    page,
  }) => {
    await page.goto("/");

    // Step 1: Plain-language 3D demo
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "You are paying to ship air."
    );
    await expect(page.getByText("What Stores Use Today")).toBeVisible();
    await expect(page.getByText("Right-Sized by BoxSuite")).toBeVisible();

    // Switch to Traditional Chinese
    await page.getByRole("button", { name: "繁中" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "你寄出的包裹，一大半都是空氣。"
    );

    // Switch back to EN and advance to Step 2
    await page.getByRole("button", { name: "EN" }).click();
    await page.getByRole("button", { name: /Step 2: Find Your Best Boxes/i }).click();

    await expect(
      page.getByText("Recommended Box Sizes to Order")
    ).toBeVisible();
    await expect(page.locator("table tbody tr").first()).toBeVisible({
      timeout: 15000,
    });

    // Advance to Step 3: Box Checkup & DXF Blueprint
    await page.getByRole("button", { name: /Step 3: Box Checkup/i }).click();
    await expect(
      page.getByText("1:1 Flat Cardboard Cut Blueprint (FEFCO 0201)")
    ).toBeVisible();

    // Open Tab 4: How We Calculate
    await page.getByRole("button", { name: "How We Calculate" }).click();
    await expect(page.getByText("How We Calculate Everything")).toBeVisible();
  });
});
