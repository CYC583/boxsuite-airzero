import { test, expect } from "@playwright/test";

test.describe("BoxSuite V4 Full Button, Workflow & Responsive Audit", () => {
  test("verifies all 3 workflow steps, every key button, bilingual switch, and 680px split-pane layout", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    await page.goto("/");

    // 1. Step 1 Full-Bleed 3D Studio + Floating HUD + Drop Test + CoG + Vision Scanner
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "% air, filled with plastic"
    );
    await expect(page.getByRole("button", { name: /Flaps/i })).toBeVisible();
    await page.getByRole("button", { name: /Flaps/i }).click();
    await page.getByRole("button", { name: /Drop Test/i }).click();
    await page.getByRole("button", { name: /CoG/i }).click();
    await page.getByRole("button", { name: /Scan A4/i }).click();
    await expect(
      page.getByText(/A4 Photo Footprint Scanner/i)
    ).toBeVisible();
    await page.getByRole("button", { name: /Inject Scanned Item/i }).click();
    await page.getByRole("button", { name: /Real Olist/i }).click();

    // Open Inspect, Rates & Edit drawer and verify 3-Carrier Showdown + Sandbox
    await page.getByRole("button", { name: /Inspect, Rates & Edit/i }).click();
    await expect(page.getByText(/Carrier Rate Comparison/i)).toBeVisible();

    // Open Packing Slip Modal & close it
    await page.getByRole("button", { name: /Slip/i }).click();
    await expect(
      page.getByText(/Packing Slip \(Print/i)
    ).toBeVisible();
    await page.getByRole("button", { name: "Close" }).click();

    // 2. Bilingual Switch (zh-TW -> EN)
    await page.getByRole("button", { name: "繁中", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "是空氣，塞的是塑膠"
    );
    await page.getByRole("button", { name: "EN", exact: true }).click();

    // 3. Step 2: Optimize Suite + 3D Pallet + Sensitivity Matrix + Click-to-3D
    await page.getByRole("button", { name: /Optimize Suite/i }).click();
    await expect(
      page.getByText("Recommended Box Sizes to Order")
    ).toBeVisible();
    await expect(page.locator("table tbody tr").first()).toBeVisible({
      timeout: 15000,
    });
    await expect(
      page.getByText(/3D Warehouse Pallet Load Simulation/i)
    ).toBeVisible();
    await expect(
      page.getByText(/Fragile-Padding Sensitivity Stress Test/i)
    ).toBeVisible();
    await expect(
      page.getByText(/Solver Comparison: three packing methods/i)
    ).toBeVisible();
    await page.getByRole("button", { name: /Replay Live Race/i }).click();

    // 4. Step 3: Checkup & DXF + 3D Folding Preview + SHA-256 Evidence Gate
    await page.getByRole("button", { name: /Checkup & DXF/i }).click();
    await expect(
      page.getByText(/3D Fold Preview/i)
    ).toBeVisible();
    await expect(
      page.getByText(/SHA-256 Integrity Checksum/i)
    ).toBeVisible();
    await page.getByRole("button", { name: /Verify Integrity/i }).click();
    await expect(page.getByText(/HASH VERIFIED/i)).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Download 1:1 Factory .DXF/i })
    ).toBeVisible();

    // 5. Tab 4: How We Calculate
    await page.getByRole("button", { name: "How We Calculate" }).click();
    await expect(page.getByText("How We Calculate Everything")).toBeVisible();

    // 6. Responsive 680px split-pane check (no clipped header controls, zero horizontal overflow)
    await page.setViewportSize({ width: 680, height: 820 });
    await expect(page.getByRole("button", { name: "繁中" })).toBeInViewport();
    await expect(page.getByRole("button", { name: /Checkup & DXF/i })).toBeInViewport();
    const overflow680 = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1
    );
    expect(overflow680).toBe(false);

    expect(errors).toEqual([]);
  });

  test("imports a Shopify orders + products export and re-optimizes", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));

    await page.goto("/");
    await page.getByRole("button", { name: /Optimize Suite/i }).click();
    await expect(page.getByText(/Per 1,000 orders shipped/i)).toBeVisible({ timeout: 30000 });

    // Only one of the two Shopify files: a clear error, data unchanged
    await page
      .locator('input[type="file"][accept*=".csv"]')
      .setInputFiles(["public/data/sample-shopify-orders.csv"]);
    await expect(page.getByText(/select both the orders export and the products export/i)).toBeVisible();

    // Both files together: orders imported, sizes estimated by the ML model
    await page
      .locator('input[type="file"][accept*=".csv"]')
      .setInputFiles([
        "public/data/sample-shopify-orders.csv",
        "public/data/sample-shopify-products.csv",
      ]);
    await expect(page.getByText(/Shopify · 4 orders · 6 SKU sizes estimated by ML/i).first()).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByText(/ML-estimated sizes on 4 orders \(Shopify/i)).toBeVisible({ timeout: 30000 });
    const notes = page.getByTestId("shopify-import-notes");
    await expect(notes).toContainText("Kitchen → housewares");
    await expect(notes).toContainText(/Measure these first/);
    await expect(page.getByTestId("small-sample-warning")).toBeVisible();

    // EU mode hides every amount from the US rate model; waste figures stay
    await page.getByRole("radio", { name: /EU \(waste only\)/ }).click();
    await expect(page.getByText(/EU mode: amounts from the US rate model are hidden/)).toBeVisible();
    await expect(page.getByText(/typical order/)).toHaveCount(0);
    await expect(page.getByTestId("per-thousand-receipt")).toBeVisible();
    await page.waitForTimeout(4000); // EU mode re-optimises on materials only
    await expect(page.getByTestId("per-thousand-receipt")).toBeVisible({ timeout: 60000 });
    const euText = await page.locator("main, body").first().innerText();
    expect(euText).not.toMatch(/\$\d/); // no dollar amounts anywhere in EU mode
    await page.getByRole("radio", { name: /US \(with costs\)/ }).click();
    await expect(page.getByText(/typical order/).first()).toBeVisible();

    expect(errors).toEqual([]);
  });
});
