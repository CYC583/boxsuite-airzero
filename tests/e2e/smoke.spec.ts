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
      "% air, padded with plastic pillows"
    );
    await expect(page.getByTestId("hero-packaging")).toContainText(/→/);
    // One main landmark on every step, and a skip link that leads to it
    await expect(page.locator("main#main-content")).toHaveCount(1);
    await expect(page.getByRole("link", { name: "Skip to main content" })).toHaveAttribute("href", "#main-content");
    // Specialist tools live under "More tools" so the first view stays clean
    await expect(page.getByRole("button", { name: /Flaps/i })).toHaveCount(0);
    await page.getByRole("button", { name: /More tools/i }).click();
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
    const inspect = page.getByRole("button", { name: /Inspect, Rates & Edit/i });
    await expect(inspect).toHaveAttribute("aria-expanded", "false");
    await inspect.click();
    await expect(inspect).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByText(/Carrier Rate Comparison/i)).toBeVisible();
    // Focus lands in the panel that just opened
    await expect(page.locator("#studio-inspector")).toBeFocused();

    // Open Packing Slip Modal & close it
    await page.getByRole("button", { name: /Slip/i }).click();
    await expect(
      page.getByText(/Packing Slip \(Print/i)
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByText(/Packing Slip \(Print/i)).toHaveCount(0);

    // 2. Bilingual Switch (zh-TW -> EN)
    await page.getByRole("button", { name: "繁中", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "% 是空氣，"
    );
    await page.getByRole("button", { name: "EN", exact: true }).click();

    // 3. Step 2: Optimize Suite + 3D Pallet + Sensitivity Matrix + Click-to-3D
    await page.getByRole("button", { name: /^0?2?\s*Best Boxes$/i }).click();
    await expect(
      page.getByText("Recommended Box Sizes to Order")
    ).toBeVisible();
    await expect(page.locator("table tbody tr").first()).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByTestId("k-charts").locator("figure")).toHaveCount(2);
    await expect(page.getByTestId("md-legend")).toContainText("Multi-depth");
    // Every form control on the step has a name
    await expect(page.getByRole("slider", { name: /How many box sizes/i })).toBeVisible();
    await expect(page.getByRole("spinbutton", { name: /Custom yearly order volume/i })).toBeVisible();
    // "More analysis" starts open; it folds away and opens again
    const more = page.getByTestId("more-analysis");
    await expect(more).toHaveAttribute("open", "");
    await more.locator("summary").click();
    await expect(page.getByText(/3D Warehouse Pallet Load Simulation/i)).toHaveCount(0);
    await more.locator("summary").click();
    await expect(
      page.getByText(/3D Warehouse Pallet Load Simulation/i)
    ).toBeVisible({ timeout: 15000 }); // three.js chunk compiles on first use under `next dev`
    await expect(page.getByTestId("pallet-caption")).toContainText("compare pallets per 1,000 orders");
    await expect(
      page.getByText(/Fragile-Padding Sensitivity Stress Test/i)
    ).toBeVisible();
    // The search comparison is computed when its place scrolls near the screen
    await page.getByTestId("more-analysis").evaluate((el) => el.scrollIntoView({ block: "end" }));
    await expect(
      page.getByText(/Why search: BoxSuite vs\. two simple ways to pick sizes/i)
    ).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId("median-step-note")).toContainText("carrier rates move in steps");
    // With "reduce motion" on, the replay shows the finished search at once
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.getByRole("button", { name: /Replay the search/i }).click();
    await expect(page.getByRole("button", { name: /Replay the search/i })).toBeEnabled();
    await page.emulateMedia({ reducedMotion: null });
    // The last thing on the page is the way to Step 3
    await expect(page.getByRole("button", { name: /Step 3: Check & Cut/ })).toBeVisible();

    // 4. Step 3: Checkup & DXF + 3D Folding Preview + geometry re-check line
    await page.getByRole("button", { name: /^0?3?\s*Check & Cut$/i }).click();
    await expect(
      page.getByText(/3D Fold Preview/i)
    ).toBeVisible();
    const chips = page.getByTestId("recommended-chips").getByRole("button");
    await expect(chips.first()).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("cut-file-note")).toContainText("from Step 2");
    const length = page.getByRole("spinbutton", { name: /Box Length/i });
    await length.fill("11.5");
    await length.blur();
    await expect(page.getByRole("slider", { name: /Box Length/i })).toHaveValue("11.5");
    await expect(page.getByTestId("cut-file-note")).toHaveCount(0); // no longer one of the Step 2 boxes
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
    await expect(page.getByRole("button", { name: /^0?3?\s*Check & Cut$/i })).toBeInViewport();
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
    await page.getByRole("button", { name: /^0?2?\s*Best Boxes$/i }).click();
    await expect(page.getByText(/Per 1,000 orders shipped/i)).toBeVisible({ timeout: 30000 });

    // A CSV with the wrong columns: the error names them, says nothing was loaded, offers the sample
    await page
      .locator('input[type="file"][accept*=".csv"]')
      .setInputFiles([{ name: "bad.csv", mimeType: "text/csv", buffer: Buffer.from("foo,bar\n1,2\n") }]);
    await expect(page.getByRole("alert").filter({ hasText: "Your file has these columns: foo, bar." })).toBeVisible();
    await expect(page.getByTestId("csv-error-state")).toContainText("Your file was not loaded. The results still show");
    await expect(page.getByRole("button", { name: /Download the sample CSV/ })).toBeVisible();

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
    await expect(notes).toContainText(/Measure these \d+ best sellers/);
    await expect(page.getByTestId("small-sample-warning")).toBeVisible();

    // Measure-first: a half-filled row is refused, a full row re-runs the import with that size
    const form = page.getByTestId("measure-first-form");
    const firstRow = form.getByRole("textbox");
    await firstRow.nth(0).fill("8");
    await page.getByTestId("apply-measured").click();
    await expect(form.getByRole("alert")).toBeVisible();
    await firstRow.nth(1).fill("5");
    await firstRow.nth(2).fill("1.5");
    await page.getByTestId("apply-measured").click();
    await expect(page.getByText(/Shopify · 4 orders · 1 SKU measured, 5 SKU sizes estimated by ML/i).first()).toBeVisible({
      timeout: 30000,
    });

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

  test("every Step 1 example draws both boxes; a Step 2 row opens in 3D with the same numbers", async ({ page }) => {
    await page.goto("/");
    const stage = page.locator("main canvas");
    const fallback = page.getByTestId("webgl-fallback");
    await expect(stage.or(fallback).first()).toBeVisible({ timeout: 30000 });
    // The labels under the boxes follow the 3D scene (they are not parked in the top-left corner)
    if ((await stage.count()) > 0) {
      const label = page.getByText("CURRENT", { exact: true }).first();
      await expect(label).toBeVisible({ timeout: 15000 });
      const at = await label.boundingBox();
      expect(at !== null && at.y > 200 && at.x > 100).toBe(true);
    }
    // Each example packs at the default padding: the stage is never left empty
    for (const name of [/Angled/, /Fold-Down/, /3-Item Order/]) {
      await page.getByRole("button", { name }).click();
      await expect(page.getByTestId("hero-packaging")).toContainText(/→/);
      await expect(page.getByTestId("stage-empty")).toHaveCount(0);
    }
    // The angled example: a 15 in tripod leaves the stock box 98% empty and gets a flat box instead
    await page.getByRole("button", { name: /Angled/ }).click();
    await expect(page.getByTestId("hero-packaging")).toContainText(/Air 98% → \d+%/);

    // Step 2 row -> Step 1: same empty-space figures, the Step 2 box, the same saving
    await page.getByRole("button", { name: /^0?2?\s*Best Boxes$/i }).click();
    const row = page.locator("table").filter({ hasText: "Empty Air Change" }).locator("tbody tr").first();
    await expect(row).toBeVisible({ timeout: 30000 });
    const cells = await row.locator("td").allInnerTexts();
    const [basePct, optPct] = (cells[1].match(/[\d.]+/g) ?? []).map(Number);
    const boxId = cells[2].trim();
    const saved = cells[3].replace(/[^\d.]/g, "");
    await row.getByRole("button", { name: /Inspect 3D/ }).click();
    // The row shows one decimal, the 3D view whole percents: either neighbour is the same number
    const near = (x: number) => `(${Math.floor(x)}|${Math.ceil(x)})`;
    await expect(page.getByRole("heading", { level: 1 })).toContainText(new RegExp(`${near(basePct)}% air`));
    const hero = page.getByTestId("hero-packaging");
    await expect(hero).toContainText(`in your Step 2 box ${boxId}`);
    await expect(hero).toContainText(new RegExp(`Air ${near(basePct)}% → ${near(optPct)}%`));
    await expect(hero).toContainText(`shipping + packaging −$${saved}`);
  });

  test("going back to Step 1 and leaving it again throws nothing", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(`${e.message}\n${e.stack ?? ""}`));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    await page.goto("/");
    await expect(page.locator("main canvas").or(page.getByTestId("webgl-fallback")).first()).toBeVisible({ timeout: 30000 });
    for (const next of [/^0?2?\s*Best Boxes$/i, /See the Waste/, /^0?3?\s*Check & Cut$/i, /See the Waste/, /How We Calculate/]) {
      await page.getByRole("button", { name: next }).first().click();
      await page.waitForTimeout(2500); // long enough for the 3D view to mount, and for the old one to be torn down
    }
    expect(errors).toEqual([]);
  });

  test("opened straight on Step 2 (a reload), the search comparison still loads when scrolled to", async ({ page }) => {
    // The orders are not loaded yet when the card first renders on this path
    await page.goto("/#step2");
    await expect(page.getByTestId("per-thousand-receipt")).toBeVisible({ timeout: 60000 });
    await page.getByTestId("more-analysis").evaluate((el) => el.scrollIntoView({ block: "end" }));
    await expect(page.getByText(/Why search: BoxSuite vs\. two simple ways to pick sizes/i)).toBeVisible({ timeout: 30000 });
  });

  test("language and step survive a reload; Back moves between steps; typed sizes are checked", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "繁中", exact: true }).click();
    await page.getByRole("button", { name: /體檢刀模/ }).click();
    await expect(page).toHaveURL(/#step3$/);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "zh-Hant-TW");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("刀模");
    await page.getByRole("button", { name: "EN", exact: true }).click();

    // An out-of-range size is named and not applied; leaving the field clamps it
    const length = page.getByRole("spinbutton", { name: /Box Length/i });
    const before = await page.getByRole("slider", { name: /Box Length/i }).inputValue();
    await length.fill("999");
    await expect(page.getByRole("alert").filter({ hasText: "Enter a number from 6 to 36" })).toBeVisible();
    await expect(page.getByRole("slider", { name: /Box Length/i })).toHaveValue(before);
    await length.blur();
    await expect(length).toHaveValue("36");
    await expect(page.getByRole("alert").filter({ hasText: "Enter a number from" })).toHaveCount(0);

    // Back goes to the previous step, not out of the app
    await page.getByRole("button", { name: /^0?2?\s*Best Boxes$/i }).click();
    await expect(page).toHaveURL(/#step2$/);
    await page.goBack();
    await expect(page).toHaveURL(/#step3$/);
    await expect(page.getByText(/3D Fold Preview/i)).toBeVisible();
  });

  test("phone: the guided tour keeps its card on screen at every step", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/");
    await page.getByRole("button", { name: "Quick Tour" }).click();
    const dialog = page.getByRole("dialog");
    for (let i = 0; i < 4; i++) {
      await expect(dialog.getByText(`${i + 1} / 4`).first()).toBeVisible();
      const next = dialog.getByRole("button", { name: i < 3 ? "Next" : "Done" });
      await expect(next).toBeInViewport({ ratio: 1 });
      await page.waitForTimeout(400); // the card re-anchors after the target scrolls into view
      await expect(next).toBeInViewport({ ratio: 1 });
      await next.click();
    }
    await expect(dialog).toHaveCount(0);
  });

  test("phone width: cards instead of wide tables, short step names, nothing wider than the screen", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/");
    // Step 1: the story card folds down to its headline and one number
    const fold = page.getByRole("button", { name: /Hide details to see the boxes/ });
    await fold.click();
    await expect(page.getByRole("button", { name: /Real Olist/i })).toBeHidden();
    await expect(page.getByTestId("hero-packaging")).toContainText(/→/);
    await page.getByRole("button", { name: /Show details and examples/ }).click();
    await expect(page.getByRole("button", { name: /Real Olist/i })).toBeVisible();
    // The other steps show a short name, and keep the full one for screen readers
    const step2 = page.getByRole("button", { name: /^0?2?\s*Best Boxes$/i });
    await expect(step2).toContainText("Boxes");
    await step2.click();
    await expect(page.getByTestId("box-cards")).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId("win-cards").getByRole("button").first()).toBeVisible();
    for (const tab of [/^0?3?\s*Check & Cut$/i, /How We Calculate/]) {
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      expect(overflow).toBe(false);
      await page.getByRole("button", { name: tab }).click();
    }
    await expect(page.getByTestId("method-toc").getByRole("link")).toHaveCount(6);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)).toBe(false);
  });

  test("EU mode is metric and carrier-free on every step, with no page errors", async ({ page }) => {
    // Collect uncaught errors (e.g. React's "removeChild" DOM error seen once in production)
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    await page.goto("/");
    await page.getByRole("button", { name: /^0?2?\s*Best Boxes$/i }).click();
    await expect(page.getByText(/Per 1,000 orders shipped/i)).toBeVisible({ timeout: 30000 });

    // Flip market and language back and forth: conditional UI mounts and unmounts each time
    for (let i = 0; i < 3; i++) {
      await page.getByRole("radio", { name: /EU \(waste only\)|歐盟/ }).click();
      await page.getByRole("radio", { name: /US \(with costs\)|美國/ }).click();
      await page.getByRole("button", { name: i % 2 === 0 ? "繁中" : "EN", exact: true }).click();
      // Screen readers read the page in the language shown
      await expect(page.locator("html")).toHaveAttribute("lang", i % 2 === 0 ? "zh-Hant-TW" : "en");
    }
    await page.getByRole("button", { name: "EN", exact: true }).click();
    await page.getByRole("radio", { name: /EU \(waste only\)/ }).click();
    await expect(page.locator("table tbody tr").first()).toContainText("mm", { timeout: 60000 });
    await expect(page.getByTestId("per-thousand-receipt")).toBeVisible({ timeout: 60000 });

    const usTerms = /\$\d|\d"|\bin³|\bUPS\b|\bFedEx\b|\bUSPS\b|\bDHL\b|Carrier Billed|2026\/12\/21/;
    const step2 = await page.locator("main").innerText();
    expect(step2).not.toMatch(usTerms);

    // Step 3: the EU box check replaces the carrier round-up calculator
    await page.getByRole("button", { name: /^0?3?\s*Check & Cut$/i }).click();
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
    await expect(page.getByRole("heading", { level: 1 })).toContainText("% air, padded with plastic pillows");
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
    await expect(page.getByTestId("webgl-fallback")).toBeVisible(); // pallet view ("More analysis" starts open)

    // Step 3: DXF export still there, the fold preview falls back too
    await page.getByRole("button", { name: /^0?3?\s*Check & Cut$/i }).click();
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
    await expect(page.getByRole("heading", { level: 1 })).toContainText("% air, padded with plastic pillows");

    await fallback.getByRole("button", { name: /Try 3D again/ }).click();
    await expect(page.locator("canvas").first()).toBeVisible({ timeout: 30000 });
    await expect(fallback).toHaveCount(0);
  });
});
