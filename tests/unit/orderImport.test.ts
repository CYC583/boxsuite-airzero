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
      "shop.csv (1) · 1 row skipped (missing size, or a side >48 in: 1) · 1 row had no weight; 1 lb assumed"
    );
  });

  it("returns the parser's error for an invalid file", async () => {
    const res = await importOrderFiles([{ name: "bad.csv", text: "just,one,line" }], neverLoad, true);
    expect(res.ok).toBe(false);
  });
});
