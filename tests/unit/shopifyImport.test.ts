import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import {
  importShopifyExports,
  mapShopifyType,
  parseCsvRows,
} from "@/engine/shopifyImport";
import { DimModel } from "@/engine/dimensionPredictor";
import { optimizeBoxSuite } from "@/engine/suiteOptimizer";
import { APP_DEFAULT_OPTIONS } from "@/engine/benchmarkHeadline";

const read = (f: string) =>
  fs.readFileSync(path.resolve(process.cwd(), "public/data", f), "utf8");
const model: DimModel = JSON.parse(read("dim-model.json"));

describe("Shopify CSV import (orders + products exports, sizes from the ML model)", () => {
  it("parses quoted fields with commas, escaped quotes and CRLF", () => {
    const rows = parseCsvRows('a,b\r\n"x, y","say ""hi"""\r\n');
    expect(rows).toEqual([
      ["a", "b"],
      ["x, y", 'say "hi"'],
    ]);
  });

  it("maps free-text product types to size-model categories", () => {
    expect(mapShopifyType("Skin Care")).toBe("health_beauty");
    expect(mapShopifyType("Bedding & Pillow")).toBe("bed_bath_table");
    expect(mapShopifyType("Something Odd")).toBe("other");
  });

  it("matches whole words only, so near-miss substrings are not misclassified", () => {
    expect(mapShopifyType("Office Chair")).toBe("furniture_decor"); // not "hair"
    expect(mapShopifyType("Carpet")).toBe("furniture_decor"); // not "pet"
    expect(mapShopifyType("Scarf")).toBe("fashion_bags_accessories"); // not "car"
    expect(mapShopifyType("Pencil Case")).toBe("stationery"); // not a phone case
    expect(mapShopifyType("Bookcase")).toBe("furniture_decor");
    expect(mapShopifyType("Cardigan")).toBe("fashion_male_clothing"); // not "card"
    expect(mapShopifyType("Phone Cases")).toBe("telephony");
    expect(mapShopifyType("Dog Toys")).toBe("toys");
    expect(mapShopifyType("Car Accessories")).toBe("auto");
  });

  it("joins the sample exports, expands quantities and reports skipped SKUs", () => {
    const res = importShopifyExports(
      read("sample-shopify-orders.csv"),
      read("sample-shopify-products.csv"),
      model
    );
    expect(res.error).toBeUndefined();
    expect(res.orders.map((o) => o.orderId)).toEqual(["#1001", "#1002", "#1003", "#1004"]);
    const o1 = res.orders[0];
    expect(o1.items.filter((i) => i.sku === "MUG-SPK")).toHaveLength(2);
    expect(res.orders[2].items.filter((i) => i.sku === "SOAP-LAV")).toHaveLength(3);
    expect(res.skippedLineItems).toBe(1); // OLD-SKU is not in the products export
    expect(res.skusEstimated).toBe(6);
    expect(res.typeMapping).toContainEqual({ type: "Kitchen", category: "housewares" });
    expect(res.measureFirst.length).toBeGreaterThan(0);
    expect(res.measureFirst.length).toBeLessThanOrEqual(10);
    for (const o of res.orders) {
      for (const it of o.items) {
        expect(it.lIn).toBeGreaterThan(0);
        expect(it.lIn).toBeGreaterThanOrEqual(it.wIn);
        expect(it.weightLb).toBeGreaterThan(0);
      }
    }
    // The imported orders run through the optimizer end to end
    const out = optimizeBoxSuite({
      orders: res.orders,
      targetK: 3,
      options: APP_DEFAULT_OPTIONS,
      computeFullPareto: false,
    });
    expect(out.coverage.packedByBoth).toBeGreaterThan(0);
  });

  it("rejects files that are not Shopify exports instead of guessing", () => {
    const res = importShopifyExports("order_id,length_in\n1,2\n", read("sample-shopify-products.csv"), model);
    expect(res.orders).toHaveLength(0);
    expect(res.error).toMatch(/orders export/);
  });
});
