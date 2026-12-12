import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { importOrderFiles } from "@/lib/orderImport";
import type { DimModel } from "@/engine/dimensionPredictor";

const read = (f: string) => fs.readFileSync(path.resolve(process.cwd(), "public/data", f), "utf8");
const model: DimModel = JSON.parse(read("dim-model.json"));
const loadModel = async () => model;
const neverLoad = async (): Promise<DimModel> => {
  throw new Error("the size model must not be loaded for a plain CSV");
};

describe("Order import (file detection, Shopify join, summary for the UI)", () => {
  it("imports the Shopify sample pair in either order and returns notes", async () => {
    const files = [
      { name: "products.csv", text: read("sample-shopify-products.csv") },
      { name: "orders.csv", text: read("sample-shopify-orders.csv") },
    ];
    const res = await importOrderFiles(files, loadModel, false);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.orders).toHaveLength(4);
    expect(res.summary).toMatch(
      /^Shopify · 4 orders · 6 SKU sizes estimated by ML \(6 with title\/description\/photo features\) · 1 line item skipped/
    );
    expect(res.shopifyNotes?.typeMapping.length).toBeGreaterThan(0);
  });

  it("re-runs a Shopify import with measured sizes and says so; a bad size is an error, not a crash", async () => {
    const files = [
      { name: "orders.csv", text: read("sample-shopify-orders.csv") },
      { name: "products.csv", text: read("sample-shopify-products.csv") },
    ];
    const res = await importOrderFiles(files, loadModel, false, { "MUG-SPK": { l: 6, w: 5, h: 4 } });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.summary).toMatch(/^Shopify · 4 orders · 1 SKU measured, 5 SKU sizes estimated by ML/);
    expect(res.shopifyNotes?.measureFirst.find((m) => m.sku === "MUG-SPK")?.measured).toBe(true);
    const bad = await importOrderFiles(files, loadModel, false, { "MUG-SPK": { l: 0, w: 5, h: 4 } });
    expect(bad.ok).toBe(false);
  });

  it("asks for both Shopify files instead of guessing when only one is selected", async () => {
    const res = await importOrderFiles(
      [{ name: "orders.csv", text: read("sample-shopify-orders.csv") }],
      loadModel,
      false
    );
    expect(res).toEqual({
      ok: false,
      error: "For Shopify, select both the orders export and the products export together.",
    });
  });

  it("imports a plain CSV without loading the model and reports what it skipped", async () => {
    const csv = [
      "order_id,length_cm,width_cm,height_cm,quantity",
      "A,20,15,10,1",
      "B,200,30,30,1",
    ].join("\n");
    const res = await importOrderFiles([{ name: "shop.csv", text: csv }], neverLoad, false);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.shopifyNotes).toBeNull();
    expect(res.summary).toBe(
      "shop.csv (1) · 1 row skipped (a side >122 cm / 48 in) · 1 row had no weight; 0.45 kg (1 lb) assumed"
    );
  });

  it("returns the parser's error for an invalid file", async () => {
    const res = await importOrderFiles([{ name: "bad.csv", text: "just,one,line" }], neverLoad, true);
    expect(res.ok).toBe(false);
  });

  it("reads unit-suffixed headers, tab-separated text and mm sizes, and counts flags", async () => {
    const tsv = [
      "Order ID\tLength (mm)\tWidth (mm)\tHeight (mm)\tWeight (kg)\tShips in own packaging\tFragile",
      "A\t200\t150\t100\t0.5\tyes\t",
      "B\t120\t80\t60\t0.2\tyes\t",
      "B\t120\t80\t60\t0.2\t\tyes",
    ].join("\n");
    const res = await importOrderFiles([{ name: "shop.tsv", text: tsv }], neverLoad, false);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.orders).toHaveLength(2);
    const a = res.orders[0].items[0];
    expect(a.lIn).toBeCloseTo(20 / 2.54, 2);
    expect(a.weightLb).toBeCloseTo(500 / 453.59237, 2);
    expect(res.hasSippFlags).toBe(true);
    expect(res.summary).toContain("2 rows marked to ship in own packaging (option turned on)");
    expect(res.summary).toContain("1 row marked fragile");
    // B's flag sits on a two-item order, so it cannot take effect
    expect(res.warnings).toEqual([
      "1 own-packaging flag is on multi-item orders and has no effect: only single-item orders can ship in their own packaging.",
    ]);
  });

  it("explains a failed CSV in plain words: the columns it found, or why every row was dropped", async () => {
    const csv = (text: string, isZh = false) => importOrderFiles([{ name: "x.csv", text }], neverLoad, isZh);
    const err = async (text: string, isZh = false) => {
      const res = await csv(text, isZh);
      expect(res.ok).toBe(false);
      return res.ok ? "" : res.error;
    };

    const wrong = await err("foo,bar\n1,2\n");
    expect(wrong).toContain("Your file has these columns: foo, bar.");
    expect(wrong).toContain("order_id");
    expect(await err("foo,bar\n1,2\n", true)).toContain("你的檔案有這些欄：foo, bar。");

    // Column names come from the file: long ones are clipped and only the first 8 are listed
    const header = ["h".repeat(40), ...Array.from({ length: 10 }, (_, i) => `c${i}`)].join(",");
    const many = await err(`${header}\n1\n`);
    expect(many).toContain(`${"h".repeat(24)}…, c0, c1, c2, c3, c4, c5, c6… (+3 more)`);
    expect(many).not.toContain("h".repeat(25));

    // Every row dropped: the count and the reasons
    const none = await err("order_id,length_in,width_in,height_in\nA,-5,4,3\nB,0,0,0\nC,60,4,3\n");
    expect(none).toBe(
      "3 rows read, none usable: 2 rows with no order id, or a size that is 0, negative or blank; 1 row with a side over 122 cm (48 in)."
    );

    expect(await err("")).toContain("This file has no orders");
    expect(await err('order_id,length_cm,width_cm,height_cm\n"A,20,15,10\n')).toContain("never closed");
  });
});
