import { beforeEach, describe, expect, it } from "vitest";
import fs from "fs";
import path from "path";
import { APP_DEFAULT_OPTIONS, EU_MODE_OPTIONS } from "@/engine/benchmarkHeadline";
import { getEuStockSuite, getUsStockSuite } from "@/engine/boxCatalog";
import { BoxSpec, PackingOptions } from "@/engine/types";
import { SellerResult, Spread, benchmarkSeller, shopsFromJson, spread, summarizeSellers } from "@/engine/perSellerBenchmark";

// CPU-bound tests: yield one I/O turn first so the Vitest worker can answer its heartbeat
beforeEach(() => new Promise<void>((resolve) => setImmediate(resolve)));

const shops = shopsFromJson(
  JSON.parse(fs.readFileSync(path.resolve(process.cwd(), "data/olist-top-sellers.json"), "utf8"))
);

/**
 * Same as perSellerBenchmark(), but yields one I/O turn between shops. One config takes up to
 * ~80 s on a 2-core CI runner; done in one synchronous block it starves Vitest's worker RPC
 * ("Timeout calling onTaskUpdate") even though every assertion passes.
 */
async function perSellerBenchmarkYielding(options: PackingOptions, stock: BoxSpec[]) {
  const results: SellerResult[] = [];
  for (const shop of shops) {
    results.push(benchmarkSeller(shop, options, stock));
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
  return summarizeSellers(results);
}

/** Published as e.g. "median −28.1%, middle half −13.5% to −42.0%, lighter in 25/25" */
function expectSpread(s: Spread, median: number, p25: number, p75: number, positive: number) {
  expect(s.n).toBe(25);
  expect(s.median).toBeCloseTo(median, 3);
  expect(s.p25).toBeCloseTo(p25, 3);
  expect(s.p75).toBeCloseTo(p75, 3);
  expect(s.positive).toBe(positive);
}

describe("per-shop data: 25 largest Olist sellers", () => {
  it("has 25 shops, 23,354 orders, every shop's orders sorted by date", () => {
    expect(shops.length).toBe(25);
    expect(shops.reduce((n, s) => n + s.orders.length, 0)).toBe(23354);
    expect(Math.min(...shops.map((s) => s.orders.length))).toBe(499);
    expect(new Set(shops.map((s) => s.seller)).size).toBe(25);
  });

  it("spread() takes order statistics by rank", () => {
    const s = spread([5, 1, 4, 2, 3, -1, 0, 6, 7]);
    expect([s.min, s.p25, s.median, s.p75, s.max, s.positive]).toEqual([-1, 1, 3, 5, 7, 7]);
  });
});

describe("per shop, K = 6, like-for-like (packaging mass reduction across 25 shops)", () => {
  it("US vs 4 stock sizes: median −28.1% (−13.5% to −42.0%), later half −25.7%", async () => {
    const r = await perSellerBenchmarkYielding(APP_DEFAULT_OPTIONS, getUsStockSuite(4));
    expectSpread(r.mass, 0.2811, 0.135, 0.4197, 25);
    expectSpread(r.laterHalfMass, 0.2569, 0.1168, 0.4161, 23);
    expect(r.plastic.median).toBeCloseTo(0.6438, 3);
  }, 180000);

  it("US vs 10 stock sizes: median −12.6% (−4.2% to −22.3%), later half −10.4% (middle half from ±0%)", async () => {
    const r = await perSellerBenchmarkYielding(APP_DEFAULT_OPTIONS, getUsStockSuite(10));
    expectSpread(r.mass, 0.1257, 0.0423, 0.2228, 21);
    expectSpread(r.laterHalfMass, 0.1043, -0.0001, 0.2202, 18);
  }, 180000);

  it("EU vs 4 metric stock sizes: median −25.2% (−17.6% to −42.3%), later half −23.3%", async () => {
    const r = await perSellerBenchmarkYielding(EU_MODE_OPTIONS, getEuStockSuite(4));
    expectSpread(r.mass, 0.252, 0.1762, 0.4229, 24);
    expectSpread(r.laterHalfMass, 0.2326, 0.1603, 0.411, 24);
    expect(r.plastic.median).toBeCloseTo(0.6551, 3);
  }, 180000);

  it("EU vs 10 metric stock sizes: median −13.5% (−8.0% to −23.7%), later half −13.6%", async () => {
    const r = await perSellerBenchmarkYielding(EU_MODE_OPTIONS, getEuStockSuite(10));
    expectSpread(r.mass, 0.1347, 0.0803, 0.2373, 24);
    expectSpread(r.laterHalfMass, 0.1363, 0.0563, 0.2172, 20);
  }, 180000);
});
