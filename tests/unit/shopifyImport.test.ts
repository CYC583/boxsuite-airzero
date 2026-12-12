import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import {
  importShopifyExports,
  mapShopifyType,
  parseCsvRows,
  parseWeightValue,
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
    expect(mapShopifyType("Dog Toys")).toBe("pet_shop");
    expect(mapShopifyType("Car Accessories")).toBe("auto");
    expect(mapShopifyType("Sheet Mask")).toBe("health_beauty");
    expect(mapShopifyType("Ring Light")).toBe("electronics");
    expect(mapShopifyType("Bath Bomb")).toBe("health_beauty");
    expect(mapShopifyType("Mousepad")).toBe("computers_accessories");
    expect(mapShopifyType("Wall Art")).toBe("furniture_decor");
    expect(mapShopifyType("Cardholder")).toBe("fashion_bags_accessories");
    expect(mapShopifyType("Shoe Rack")).toBe("furniture_decor");
    expect(mapShopifyType("Apparel & Accessories > Clothing > Shirts")).toBe("fashion_male_clothing");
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

  it("keeps Type per product, matches SKU-less lines by title, and flags caps and heavy items", () => {
    const products = [
      "Handle,Title,Type,Variant SKU,Variant Grams",
      "mug,Ceramic Mug,Kitchen,MUG-1,400",
      "sofa,Big Sofa,,SOFA-1,40000", // blank Type must NOT inherit "Kitchen"
      "tee,Logo Tee,Apparel & Accessories > Clothing > Shirts,,180", // no SKU
    ].join("\n");
    const orders = [
      "Name,Lineitem quantity,Lineitem name,Lineitem sku",
      "#1,1,Big Sofa,SOFA-1",
      "#2,2,Logo Tee - M,", // matched by title
      "#3,25,Ceramic Mug,MUG-1", // capped at 20
      "#4,1,Mystery Item,", // no SKU, no title match → skipped
    ].join("\n");
    const res = importShopifyExports(orders, products, model);
    expect(res.error).toBeUndefined();
    const sofa = res.orders.find((o) => o.orderId === "#1")!.items[0];
    expect(sofa.category).toBe("other");
    expect(res.orders.find((o) => o.orderId === "#2")!.items).toHaveLength(2);
    expect(res.orders.find((o) => o.orderId === "#2")!.items[0].category).toBe("fashion_male_clothing");
    expect(res.orders.find((o) => o.orderId === "#3")!.items).toHaveLength(20);
    expect(res.cappedLineItems).toBe(1);
    expect(res.skippedLineItems).toBe(1);
    expect(res.heavySkus).toEqual(["SOFA-1"]);
    // Measure-first list: best sellers by units (the ranking validated per shop), weak estimates flagged
    expect(res.measureFirst.map((m) => m.sku)).toEqual(["MUG-1", "tee", "SOFA-1"]);
    expect(res.measureFirst[0]).toMatchObject({ units: 20, measured: false });
    expect(res.measureFirst[0].unitShare).toBeCloseTo(20 / 23, 6);
    expect(res.measureFirst.find((m) => m.sku === "SOFA-1")).toMatchObject({ reason: "unknown-type" });
  });

  it("uses the merchant's measured sizes for those SKUs and estimates the rest", () => {
    const orders = read("sample-shopify-orders.csv");
    const products = read("sample-shopify-products.csv");
    const base = importShopifyExports(orders, products, model);
    const res = importShopifyExports(orders, products, model, { "MUG-SPK": { l: 4, w: 6, h: 5 } });
    expect(res.error).toBeUndefined();
    expect(res.skusMeasured).toBe(1);
    expect(res.skusEstimated).toBe(base.skusEstimated - 1);
    const mugs = res.orders.flatMap((o) => o.items).filter((i) => i.sku === "MUG-SPK");
    expect(mugs.length).toBeGreaterThan(0);
    for (const m of mugs) expect([m.lIn, m.wIn, m.hIn]).toEqual([6, 5, 4]); // sorted, as entered
    expect(res.measureFirst.find((m) => m.sku === "MUG-SPK")?.measured).toBe(true);
    // Every other SKU keeps exactly the estimate it had without measurements
    const others = (r: typeof res) => r.orders.flatMap((o) => o.items).filter((i) => i.sku !== "MUG-SPK");
    expect(others(res)).toEqual(others(base));
    // A measurement for a SKU that is not in the orders changes nothing
    expect(importShopifyExports(orders, products, model, { NOPE: { l: 1, w: 1, h: 1 } }).orders).toEqual(base.orders);
  });

  it("rejects a measured size that is not three positive numbers within the limit", () => {
    const orders = read("sample-shopify-orders.csv");
    const products = read("sample-shopify-products.csv");
    for (const bad of [{ l: 0, w: 5, h: 5 }, { l: NaN, w: 5, h: 5 }, { l: 49, w: 5, h: 5 }, { l: -2, w: 5, h: 5 }]) {
      expect(() => importShopifyExports(orders, products, model, { "MUG-SPK": bad })).toThrow(/MUG-SPK/);
    }
    // Only the object's own keys count: an inherited (prototype) value is never read
    const inherited = Object.create({ "MUG-SPK": { l: 0, w: 0, h: 0 } }) as Record<string, { l: number; w: number; h: number }>;
    expect(importShopifyExports(orders, products, model, inherited).skusMeasured).toBe(0);
  });

  it("drops cancelled/refunded orders, counts bad quantities, and reads Variant Weight + unit", () => {
    const products = [
      "Handle,Title,Type,Variant SKU,Variant Weight,Variant Weight Unit",
      "bed,Dog Bed,Dog Bed,BED-1,2.5,kg",
      "binder,Ring Binder,Ring Binder,BIN-1,12,oz",
    ].join("\n");
    const orders = [
      "Name,Financial Status,Cancelled at,Lineitem quantity,Lineitem name,Lineitem sku",
      "#1,paid,,1,Dog Bed,BED-1",
      "#1,,,1,Ring Binder,BIN-1",
      "#2,refunded,,1,Dog Bed,BED-1",
      "#3,paid,2026-11-01,1,Dog Bed,BED-1",
      "#3,,,2,Ring Binder,BIN-1", // later row of a cancelled order
      "#4,paid,,-3,Ring Binder,BIN-1",
    ].join("\n");
    const res = importShopifyExports(orders, products, model);
    expect(res.error).toBeUndefined();
    expect(res.orders.map((o) => o.orderId)).toEqual(["#1"]);
    expect(res.excludedOrders).toBe(2);
    expect(res.skippedLineItems).toBe(1); // the negative quantity
    const [bed, binder] = res.orders[0].items;
    expect(bed.category).toBe("pet_shop");
    expect(bed.weightLb).toBeCloseTo(2500 / 453.59237, 3);
    expect(binder.category).toBe("stationery");
  });

  it("reads a decimal-comma Variant Weight and counts weights it cannot read", () => {
    expect(parseWeightValue("1,5")).toBe(1.5);
    expect(parseWeightValue("1,500")).toBe(1500);
    expect(parseWeightValue("1.5kg")).toBeNaN();
    const products = [
      "Handle,Title,Type,Variant SKU,Variant Weight,Variant Weight Unit,Tags",
      'mug,Mug,Mug,MUG-1,"0,4",kg,fragile',
      "lamp,Lamp,Lamp,LAMP-1,1.5kg,kg,",
    ].join("\n");
    const orders = [
      "Name,Lineitem quantity,Lineitem name,Lineitem sku",
      "#1,1,Mug,MUG-1",
      "#2,1,Lamp,LAMP-1",
    ].join("\n");
    const res = importShopifyExports(orders, products, model);
    expect(res.orders.map((o) => o.orderId)).toEqual(["#1"]);
    expect(res.orders[0].items[0].weightLb).toBeCloseTo(400 / 453.59237, 3);
    expect(res.unparsedWeightVariants).toBe(1);
    expect(res.fragileTaggedSkus).toBe(1);
  });

  it("imports the 200-order store sample: every product mapped, cancelled/refunded excluded", () => {
    const res = importShopifyExports(
      read("sample-shopify-store-orders.csv"),
      read("sample-shopify-store-products.csv"),
      model
    );
    expect(res.error).toBeUndefined();
    expect(res.excludedOrders).toBeGreaterThan(0);
    expect(res.orders.length + res.excludedOrders).toBe(200);
    expect(res.skippedLineItems).toBe(0); // SKU-less lines are matched by title
    expect(res.typeMapping.filter((m) => m.category === "other")).toEqual([]);
    // Title, description and image rows feed the size model's listing features
    expect(res.skusWithListingFeatures).toBe(20);
  });

  it("treats an empty description or no images as unknown, not as 0", () => {
    const orders = "Name,Lineitem quantity,Lineitem name,Lineitem sku\n#1,1,Sofa,SOFA-1\n";
    const products = (body: string, img: string) =>
      `Handle,Title,Body (HTML),Type,Variant SKU,Variant Grams,Image Src\nsofa,Sofa,${body},Home Decor,SOFA-1,13600,${img}\n`;
    const empty = importShopifyExports(orders, products("", ""), model).orders[0].items[0];
    // Same result as a product with only a title: the empty fields are left out of the distance
    const titleOnly = importShopifyExports(
      orders,
      "Handle,Title,Type,Variant SKU,Variant Grams\nsofa,Sofa,Home Decor,SOFA-1,13600\n",
      model
    ).orders[0].items[0];
    expect([empty.lIn, empty.wIn, empty.hIn]).toEqual([titleOnly.lIn, titleOnly.wIn, titleOnly.hIn]);
  });

  it("reads 'ships-in-own-packaging' and 'fragile' product tags", () => {
    const products = [
      "Handle,Title,Type,Tags,Variant SKU,Variant Grams",
      'kettle,Kettle,Kitchen,"ships-in-own-packaging, gift",KET-1,1400',
      "vase,Glass Vase,Home Decor,fragile,VASE-1,900",
    ].join("\n");
    const orders = "Name,Lineitem quantity,Lineitem name,Lineitem sku\n#1,1,Kettle,KET-1\n#2,1,Glass Vase,VASE-1\n";
    const res = importShopifyExports(orders, products, model);
    expect(res.sippTaggedSkus).toBe(1);
    const [kettle, vase] = res.orders.map((o) => o.items[0]);
    expect(kettle.sippEligible).toBe(true);
    expect(vase.sippEligible).toBe(false);
    expect(vase.fragile).toBe(true);
  });

  it("rejects files that are not Shopify exports instead of guessing", () => {
    const res = importShopifyExports("order_id,length_in\n1,2\n", read("sample-shopify-products.csv"), model);
    expect(res.orders).toHaveLength(0);
    expect(res.error).toMatch(/orders export/);
  });
});
