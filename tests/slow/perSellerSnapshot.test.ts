import { beforeEach, describe, expect, it } from "vitest";
import fs from "fs";
import path from "path";
import { APP_DEFAULT_OPTIONS, EU_MODE_OPTIONS } from "@/engine/benchmarkHeadline";
import { getEuStockSuite, getReviewerLadderSuite, getStockLadderSuite, getUsStockSuite } from "@/engine/boxCatalog";
import { BoxCatalogId, BoxSpec, PackingOptions } from "@/engine/types";
import { TRANSLATIONS } from "@/i18n/translations";
import {
  SellerResult,
  Spread,
  benchmarkSeller,
  benchmarkSellerVsStockSets,
  shopsFromJson,
  spread,
  summarizeSellers,
} from "@/engine/perSellerBenchmark";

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

// Per-shop results against the hand-picked 10 stock sizes, kept by the tests below so the
// ladder tests can check the shared-design path (benchmarkSellerVsStockSets) against them
const vsHandPicked10: Partial<Record<"US" | "EU", SellerResult[]>> = {};

/** Published as e.g. "median −26.9%, middle half −13.7% to −42.0%, lighter in 25/25" */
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
  it("US vs 4 stock sizes: median −26.9% (−13.7% to −42.0%), later half −25.7%", async () => {
    const r = await perSellerBenchmarkYielding(APP_DEFAULT_OPTIONS, getUsStockSuite(4));
    expectSpread(r.mass, 0.2693, 0.1371, 0.4197, 25);
    expectSpread(r.laterHalfMass, 0.2569, 0.1168, 0.4161, 23);
    expect(r.plastic.median).toBeCloseTo(0.6438, 3);
  }, 180000);

  it("US vs 10 stock sizes: median −12.6% (−4.2% to −22.3%), later half −9.9% (middle half from ±0%)", async () => {
    const r = await perSellerBenchmarkYielding(APP_DEFAULT_OPTIONS, getUsStockSuite(10));
    vsHandPicked10.US = r.results;
    expectSpread(r.mass, 0.1257, 0.0423, 0.2228, 23);
    expectSpread(r.laterHalfMass, 0.0993, -0.0001, 0.2202, 18);
  }, 180000);

  it("EU vs 4 metric stock sizes: median −25.2% (−17.6% to −42.3%), later half −23.3%", async () => {
    const r = await perSellerBenchmarkYielding(EU_MODE_OPTIONS, getEuStockSuite(4));
    expectSpread(r.mass, 0.252, 0.1762, 0.4229, 24);
    expectSpread(r.laterHalfMass, 0.2326, 0.1603, 0.411, 24);
    expect(r.plastic.median).toBeCloseTo(0.6551, 3);
  }, 180000);

  it("EU vs 10 metric stock sizes: median −14.4% (−8.0% to −23.7%), later half −13.6%", async () => {
    const r = await perSellerBenchmarkYielding(EU_MODE_OPTIONS, getEuStockSuite(10));
    vsHandPicked10.EU = r.results;
    expectSpread(r.mass, 0.1443, 0.0803, 0.2373, 24);
    expectSpread(r.laterHalfMass, 0.1363, 0.0563, 0.2172, 20);
  }, 180000);
});

/**
 * The same 25 shops against stock ladders of 6 and 10 sizes: the rule-based ladder
 * (getStockLadderSuite) and the one a reviewer picked by hand after seeing the results
 * (getReviewerLadderSuite). Each shop's 6 sizes are designed once and compared with every stock
 * set; the hand-picked 10 sizes ride along to check that this gives exactly benchmarkSeller's numbers.
 */
describe("per shop vs. stock ladders of 6 and 10 sizes (K = 6, like-for-like)", () => {
  async function vsLadders(mode: "US" | "EU", options: PackingOptions, catalog: BoxCatalogId | undefined, handPicked10: BoxSpec[]) {
    const stocks = [
      handPicked10,
      getStockLadderSuite(6, catalog),
      getStockLadderSuite(10, catalog),
      getReviewerLadderSuite(6, catalog),
      getReviewerLadderSuite(10, catalog),
    ];
    const perStock: SellerResult[][] = stocks.map(() => []);
    for (const shop of shops) {
      benchmarkSellerVsStockSets(shop, options, stocks).forEach((res, j) => perStock[j].push(res));
      await new Promise<void>((resolve) => setImmediate(resolve));
    }
    expect(perStock[0]).toEqual(vsHandPicked10[mode]);
    const [, rule6, rule10, reviewer6, reviewer10] = perStock.map(summarizeSellers);
    // The headline sentence shown in the app (Step 2, assumptions) is these two medians
    const pct = (x: number) => (x * 100).toFixed(1);
    const range = [reviewer6.laterHalfMass.median, rule6.laterHalfMass.median].sort((a, b) => a - b).map(pct);
    const key = mode === "US" ? "benchmarkLine" : "benchmarkLineEu";
    expect(TRANSLATIONS.en.step2[key]).toContain(`against 6 stock sizes, the median is −${range[0]}% to −${range[1]}%`);
    expect(TRANSLATIONS["zh-TW"].step2[key]).toContain(`對 6 款現貨箱：中位數 −${range[0]}% 到 −${range[1]}%`);
    return { rule6, rule10, reviewer6, reviewer10 };
  }

  it("US, later half: rule ladder −17.3% (6 sizes) and −14.3% (10); reviewer's ladder −11.3% (21/25 shops lighter) and −5.0% (17/25)", async () => {
    const r = await vsLadders("US", APP_DEFAULT_OPTIONS, undefined, getUsStockSuite(10));
    expectSpread(r.rule6.laterHalfMass, 0.1732, 0.124, 0.205, 25);
    expectSpread(r.rule6.mass, 0.178, 0.1402, 0.2219, 25);
    expectSpread(r.rule10.laterHalfMass, 0.1432, 0.0685, 0.2019, 23);
    expectSpread(r.rule10.mass, 0.1354, 0.0673, 0.2124, 24);
    expectSpread(r.reviewer6.laterHalfMass, 0.1133, 0.0555, 0.2281, 21);
    expectSpread(r.reviewer6.mass, 0.1361, 0.062, 0.2308, 25);
    expectSpread(r.reviewer10.laterHalfMass, 0.0503, -0.0093, 0.1207, 17);
    expectSpread(r.reviewer10.mass, 0.0534, 0.013, 0.122, 20);
    // Worst shop on its later orders: 11.3% heavier than the reviewer's 10-size ladder
    expect(r.reviewer10.laterHalfMass.min).toBeCloseTo(-0.1127, 3);
  }, 240000);

  it("EU, later half: rule ladder −15.5% (6 sizes) and −6.4% (10); reviewer's ladder −15.2% (24/25) and −6.2% (22/25)", async () => {
    const r = await vsLadders("EU", EU_MODE_OPTIONS, "eu-metric", getEuStockSuite(10));
    expectSpread(r.rule6.laterHalfMass, 0.1552, 0.0914, 0.2152, 25);
    expectSpread(r.rule6.mass, 0.1883, 0.1221, 0.2322, 25);
    expectSpread(r.rule10.laterHalfMass, 0.0636, 0.0241, 0.1073, 21);
    expectSpread(r.rule10.mass, 0.0677, 0.0353, 0.1029, 23);
    expectSpread(r.reviewer6.laterHalfMass, 0.1518, 0.08, 0.2536, 24);
    expectSpread(r.reviewer6.mass, 0.1672, 0.0919, 0.2512, 25);
    expectSpread(r.reviewer10.laterHalfMass, 0.0622, 0.0209, 0.1209, 22);
    expectSpread(r.reviewer10.mass, 0.0642, 0.0486, 0.1533, 23);
    expect(r.reviewer10.laterHalfMass.min).toBeCloseTo(-0.1077, 3);
  }, 240000);
});
