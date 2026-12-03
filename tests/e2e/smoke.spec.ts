import { test, expect } from "@playwright/test";

test.describe("BoxSuite V4 Full Button, Workflow & Responsive Check", () => {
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

    // 4. Step 3: Checkup & DXF + 3D Folding Preview + geometry re-check line
    await page.getByRole("button", { name: /Checkup & DXF/i }).click();
    await expect(
      page.getByText(/3D Fold Preview/i)
    ).toBeVisible();
    await expect(page.getByTestId("geometry-check-line")).toContainText(
      /0 overlaps · 0 outside the box/
    );
    await expect(page.getByText(/SHA-256/i)).toHaveCount(0);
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
    await expect(page.getByText(/Shipping \+ Packaging Saved/)).toHaveCount(0);
    await expect(page.getByText(/typical order/)).toHaveCount(0);
    await expect(page.getByTestId("per-thousand-receipt")).toBeVisible();
    await page.waitForTimeout(4000); // EU mode re-optimises on materials only
    await expect(page.getByTestId("per-thousand-receipt")).toBeVisible({ timeout: 60000 });
    const euText = await page.locator("main, body").first().innerText();
    expect(euText).not.toMatch(/\$\d/); // no dollar amounts anywhere in EU mode
    await page.getByRole("radio", { name: /US \(with costs\)/ }).click();
    await expect(page.getByText(/typical order/).first()).toBeVisible();

    // One-click sample store: 200 orders in the export, 9 cancelled/refunded are excluded
    await page.getByTestId("try-shopify-sample").click();
    await expect(page.getByText(/Shopify · 191 orders .* 9 cancelled\/refunded orders excluded/i).first()).toBeVisible({ timeout: 30000 });

    expect(errors).toEqual([]);
  });

  test("EU mode is metric and carrier-free on every step, with no page errors", async ({ page }) => {
    // Collect uncaught errors (e.g. React's "removeChild" DOM error seen once in production)
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    await page.goto("/");
    await page.getByRole("button", { name: /Optimize Suite/i }).click();
    await expect(page.getByText(/Per 1,000 orders shipped/i)).toBeVisible({ timeout: 30000 });

    // Flip market and language back and forth: conditional UI mounts and unmounts each time
    for (let i = 0; i < 3; i++) {
      await page.getByRole("radio", { name: /EU \(waste only\)|歐盟/ }).click();
      await page.getByRole("radio", { name: /US \(with costs\)|美國/ }).click();
      await page.getByRole("button", { name: i % 2 === 0 ? "繁中" : "EN", exact: true }).click();
    }
    await page.getByRole("button", { name: "EN", exact: true }).click();
    await page.getByRole("radio", { name: /EU \(waste only\)/ }).click();
    await expect(page.locator("table tbody tr").first()).toContainText("mm", { timeout: 60000 });
    await expect(page.getByTestId("per-thousand-receipt")).toBeVisible({ timeout: 60000 });

    const usTerms = /\$\d|\d"|\bin³|\bUPS\b|\bFedEx\b|\bUSPS\b|\bDHL\b|Carrier Billed|2026\/12\/21/;
    const step2 = await page.locator("main").innerText();
    expect(step2).not.toMatch(usTerms);

    // Step 3: the EU box check replaces the carrier round-up calculator
    await page.getByRole("button", { name: /Checkup & DXF/i }).click();
    await expect(page.getByTestId("eu-box-check")).toBeVisible();
    await expect(page.getByText(/Smallest metric stock size that fits/)).toBeVisible();
    const step3 = await page.locator("main").innerText();
    expect(step3).not.toMatch(usTerms);
    expect(step3).not.toMatch(/hidden carrier fees|round every fraction/i);

    // Step 1 in EU mode: no carrier comparison, metric labels
    await page.getByRole("button", { name: /See the Waste/ }).first().click();
    await page.getByRole("button", { name: /Inspect & Edit/ }).click();
    await expect(page.getByText(/Carrier Rate Comparison/i)).toHaveCount(0);

    expect(errors).toEqual([]);
  });

  test("without WebGL every 3D view shows a fallback card and Steps 2 and 3 still work", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    // A VM or GPU-blocklisted browser: every WebGL context request returns null
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        type: string,
        ...args: unknown[]
      ) {
        if (/webgl/i.test(type)) return null;
        return (original as (...a: unknown[]) => RenderingContext | null).call(this, type, ...args);
      } as typeof original;
    });

    await page.goto("/");

    // Step 1: the story card stays, the 3D stage becomes an inline card instead of a blank area
    await expect(page.getByRole("heading", { level: 1 })).toContainText("% air, filled with plastic");
    const fallback = page.getByTestId("webgl-fallback");
    await expect(fallback).toBeVisible();
    await expect(fallback).toHaveAttribute("data-reason", "no-webgl");
    await expect(fallback).toContainText("3D preview could not load on this device");
    await expect(fallback).toContainText("Step 2 (box-set optimization) and Step 3 (DXF export) still work");
    await expect(page.locator("canvas")).toHaveCount(0);

    await page.getByRole("button", { name: "繁中", exact: true }).click();
    await expect(fallback).toContainText("此裝置無法載入 3D 預覽");
    await page.getByRole("button", { name: "EN", exact: true }).click();

    // The one primary call to action leads straight to the 10,000-order result
    await page.getByRole("button", { name: /Step 2: Results on 10,000 Real Orders/ }).click();
    await expect(page.getByText("Recommended Box Sizes to Order")).toBeVisible();
    await expect(page.locator("table tbody tr").first()).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId("per-thousand-receipt")).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId("webgl-fallback")).toBeVisible(); // pallet view

    // Step 3: DXF export still there, the fold preview falls back too
    await page.getByRole("button", { name: /Checkup & DXF/i }).click();
    await expect(page.getByRole("button", { name: /Download 1:1 Factory .DXF/i })).toBeVisible();
    await expect(page.getByTestId("webgl-fallback")).toBeVisible();

    expect(errors).toEqual([]);
  });

  test("a lost WebGL context swaps the 3D studio for the fallback card, and it can retry", async ({ page }) => {
    await page.goto("/");
    const canvas = page.locator("canvas").first();
    const fallback = page.getByTestId("webgl-fallback");
    await expect(canvas.or(fallback)).toBeVisible({ timeout: 30000 });
    test.skip(await fallback.isVisible(), "this browser has no WebGL, so there is no context to lose");

    await canvas.evaluate((el: HTMLCanvasElement) => {
      const gl = (el.getContext("webgl2") ?? el.getContext("webgl")) as WebGLRenderingContext | null;
      const lose = gl?.getExtension("WEBGL_lose_context");
      if (lose) lose.loseContext();
      else el.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
    });
    await expect(fallback).toBeVisible();
    await expect(fallback).toHaveAttribute("data-reason", "context-lost");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("% air, filled with plastic");

    await fallback.getByRole("button", { name: /Try 3D again/ }).click();
    await expect(page.locator("canvas").first()).toBeVisible({ timeout: 30000 });
    await expect(fallback).toHaveCount(0);
  });
});
