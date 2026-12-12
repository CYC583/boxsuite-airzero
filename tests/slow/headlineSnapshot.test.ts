import { beforeEach, describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import {
  APP_DEFAULT_OPTIONS,
  EU_MODE_OPTIONS,
  compareWithStockSets,
  computeHeadline,
  savingAfterSwitchingCosts,
} from "@/engine/benchmarkHeadline";
import {
  getEuStockSuite,
  getReviewerLadderSuite,
  getSmbBaselineSuite,
  getStockLadderSuite,
  getUsStockSuite,
} from "@/engine/boxCatalog";
import { BoxSpec, Order } from "@/engine/types";
import { PerThousandWaste } from "@/engine/impactCalculator";
import { TRANSLATIONS } from "@/i18n/translations";
import { bestSimpleRule, plainObjectiveMatrices, searchOptimalityGap, searchVsSimpleRules } from "@/engine/simpleRules";

// These tests are CPU-bound for long stretches. Yield one I/O turn before each test so the
// Vitest worker can answer its RPC heartbeat (otherwise "Timeout calling onTaskUpdate").
beforeEach(() => new Promise<void>((resolve) => setImmediate(resolve)));

type Compact = { id: string; items: Array<[string, string, number, number, number, number]> };

function load(file: string): Order[] {
  const raw: Compact[] = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), "public/data", file), "utf8")
  );
  return raw.map((o) => ({
    orderId: o.id,
    items: o.items.map(([sku, category, lIn, wIn, hIn, weightLb]) => ({
      sku,
      category,
      lIn,
      wIn,
      hIn,
      weightLb,
    })),
  }));
}

// Formatting used by the published text (README, docs, translations.ts)
const massPct = (p: PerThousandWaste) =>
  ((1 - (p.optimizedBoardKg + p.optimizedLdpeKg) / (p.baselineBoardKg + p.baselineLdpeKg)) * 100).toFixed(1);
const plasticPct = (p: PerThousandWaste) => Math.round((1 - p.optimizedLdpeKg / p.baselineLdpeKg) * 100);
const capPct = (x: number) => (x * 100).toFixed(1);

const orders = load("olist-10k-mixed.json");
const stock6 = getUsStockSuite(6);
const stock10 = getUsStockSuite(10);
const usLfl = (k: number, suite?: BoxSpec[]) =>
  computeHeadline(orders, APP_DEFAULT_OPTIONS, k, 50000, "same-features", suite);
const euLfl = (k: number, n: 4 | 6 | 10) =>
  computeHeadline(orders, EU_MODE_OPTIONS, k, 50000, "same-features", getEuStockSuite(n));

// Filled by the tests below (one computation per test), read by the text-consistency checks
const r: Partial<Record<"usL4" | "usL10" | "us4v4" | "euL4" | "euL10", PerThousandWaste>> = {};

/**
 * Locks the numbers published in README.md / docs/DEVPOST_SUBMISSION.md and shown by the
 * app. If an engine change moves them, this fails and the docs must be updated in the same
 * commit (`npm run benchmark` prints the new values).
 */
describe("US headline: like-for-like vs. 4 stock sizes (10,000 real mixed Olist orders)", () => {
  it("packaging mass −13.5%, LDPE 65.5 → 32.7 kg, within cap 7.2% → 25.4%, per-year kg and CO2e", () => {
    const h = usLfl(6);
    const p = h.perThousand;
    r.usL4 = p;
    expect(h.coverage.packedByBoth).toBe(9888);
    expect(p.baselineBoardKg).toBeCloseTo(648.11, 1);
    expect(p.optimizedBoardKg).toBeCloseTo(584.93, 1);
    expect(p.baselineLdpeKg).toBeCloseTo(65.51, 1);
    expect(p.optimizedLdpeKg).toBeCloseTo(32.650, 3); // 32.650 kg: shown as 32.7
    expect(p.baselineVoidLiters).toBeCloseTo(43757.34, 0);
    expect(p.optimizedVoidLiters).toBeCloseTo(21850.3, 0);
    expect(p.totalReductionPct).toBeCloseTo(0.1346, 3);
    expect(p.baselinePpwrRate).toBeCloseTo(0.0724, 3);
    expect(p.optimizedPpwrRate).toBeCloseTo(0.254, 3);
    expect(h.stillOverCapRate).toBeCloseTo(0.746, 3);
    expect(h.annual.totalPhysicalWasteSavedKg).toBeCloseTo(4802.39, 0);
    expect(h.annual.corrugatedCo2eSavedMT + h.annual.ldpeCo2eSavedMT).toBeCloseTo(11.79, 2);
    expect(h.savingPerOrderUsd.median).toBeCloseTo(5.83, 2);
  }, 120000);

  it("vs. 6 stock sizes: −8.2%, LDPE 61.4 → 32.7 kg, within cap 12.1% → 25.4%", () => {
    const p = usLfl(6, stock6).perThousand;
    expect(p.totalReductionPct).toBeCloseTo(0.0816, 3);
    expect(p.baselineLdpeKg).toBeCloseTo(61.44, 1);
    expect(p.baselinePpwrRate).toBeCloseTo(0.1208, 3);
  }, 120000);

  it("vs. 10 stock sizes: −6.6%, within cap 14.3% → 25.4%", () => {
    const p = usLfl(6, stock10).perThousand;
    r.usL10 = p;
    expect(p.totalReductionPct).toBeCloseTo(0.0658, 3);
    expect(p.baselineLdpeKg).toBeCloseTo(59.97, 1);
    expect(p.baselinePpwrRate).toBeCloseTo(0.1431, 3);
  }, 120000);

  it("equal K, 10 sizes vs. 10: −12.2% (661.1 → 580.3 kg), within cap 14.3% → 34.5%", () => {
    const p = usLfl(10, stock10).perThousand;
    expect(p.totalReductionPct).toBeCloseTo(0.1223, 3);
    expect(p.baselineBoardKg + p.baselineLdpeKg).toBeCloseTo(661.1, 0);
    expect(p.optimizedPpwrRate).toBeCloseTo(0.3447, 3);
  }, 120000);

  it("4 sizes vs. 4: −3.7%, LDPE 65.5 → 37.0 kg, within cap 7.2% → 16.9%", () => {
    const p = usLfl(4).perThousand;
    r.us4v4 = p;
    expect(p.totalReductionPct).toBeCloseTo(0.0369, 3);
    expect(p.optimizedLdpeKg).toBeCloseTo(36.96, 1);
    expect(p.baselinePpwrRate).toBeCloseTo(0.0724, 3);
    expect(p.optimizedPpwrRate).toBeCloseTo(0.1692, 3);
  }, 120000);

  it("off-the-shelf sizes only (no DIM-safe custom sizes, no multi-depth): −11.3%, within cap 7.2% → 11.5%", () => {
    const p = computeHeadline(
      orders,
      { ...APP_DEFAULT_OPTIONS, enableDimSafe: false, enableMultiDepth: false },
      6,
      50000,
      "same-features"
    ).perThousand;
    expect((p.totalReductionPct * 100).toFixed(1)).toBe("11.3");
    expect(p.optimizedLdpeKg).toBeCloseTo(51.3, 1);
    expect((p.baselinePpwrRate * 100).toFixed(1)).toBe("7.2");
    expect((p.optimizedPpwrRate * 100).toFixed(1)).toBe("11.5");
  }, 120000);

  it("switching costs: median order still saves $5.32 after multi-depth premium and labour, $2.06 with a $3.26 custom premium", () => {
    const h = usLfl(6);
    const cost = (customPremiumUsd: number) =>
      savingAfterSwitchingCosts(h, { multiDepthPremiumUsd: 0.51, customPremiumUsd, cutDownSeconds: 20, wageUsdPerHour: 17.44 });
    const none = savingAfterSwitchingCosts(h, { multiDepthPremiumUsd: 0, customPremiumUsd: 0, cutDownSeconds: 0, wageUsdPerHour: 0 });
    expect(none.medianUsd).toBe(h.savingPerOrderUsd.median);
    expect(none.shareMoreExpensive).toBe(h.savingPerOrderUsd.shareMoreExpensive);
    expect(cost(0)).toMatchObject({ medianUsd: 5.32, shareMoreExpensive: 0.068 });
    expect(cost(3.26)).toMatchObject({ medianUsd: 2.06, shareMoreExpensive: 0.321 });
  }, 120000);

  it("holds out of sample: designed on even orders, −13.2% on odd orders (−13.7% in sample on even)", () => {
    const even = orders.filter((_, i) => i % 2 === 0);
    const odd = orders.filter((_, i) => i % 2 === 1);
    const inS = computeHeadline(even, APP_DEFAULT_OPTIONS, 6, 50000, "same-features").perThousand;
    const out = computeHeadline(odd, APP_DEFAULT_OPTIONS, 6, 50000, "same-features", undefined, even).perThousand;
    expect((inS.totalReductionPct * 100).toFixed(1)).toBe("13.7");
    expect((out.totalReductionPct * 100).toFixed(1)).toBe("13.2");
    expect(capPct(out.optimizedPpwrRate)).toBe("25.7");
  }, 120000);
});

describe("US status quo: 4 stock sizes, boxes only (no mailers, no diagonal)", () => {
  it("matches the published per-1,000-orders numbers on the same packable orders", () => {
    const h = computeHeadline(orders);
    const p = h.perThousand;
    expect(h.ordersInput).toBe(10000);
    expect(h.coverage.packedByBoth).toBe(9887);
    expect(h.coverage.unpackableByOptimized).toBeLessThanOrEqual(h.coverage.unpackableByBaseline);
    expect(p.baselineBoardKg).toBeCloseTo(660.43, 1);
    expect(p.optimizedBoardKg).toBeCloseTo(584.79, 1);
    expect(p.baselineLdpeKg).toBeCloseTo(66.88, 1);
    expect(p.optimizedLdpeKg).toBeCloseTo(32.64, 1);
    expect(p.totalReductionPct).toBeCloseTo(0.1511, 3);
    expect(p.baselinePpwrRate).toBeCloseTo(0.0527, 3);
    expect(p.optimizedPpwrRate).toBeCloseTo(0.2541, 3);
    expect(h.annual.totalPhysicalWasteSavedKg).toBeCloseTo(5493.83, 0);
    expect(h.annual.corrugatedCo2eSavedMT + h.annual.ldpeCo2eSavedMT).toBeCloseTo(13.61, 2);
    // Geometry verifier on every carton, and every ordered unit placed once
    expect(h.geometry.cartonsChecked).toBeGreaterThan(9900);
    expect(h.geometry.cartonsInvalid).toBe(0);
    expect(h.geometry.ordersChecked).toBeGreaterThan(9800);
    expect(h.geometry.ordersInvalid).toBe(0);
  }, 120000);

  it("holds out of sample (design on even orders, evaluate on odd): −14.7% vs. −15.5% in sample", () => {
    const even = orders.filter((_, i) => i % 2 === 0);
    const odd = orders.filter((_, i) => i % 2 === 1);
    const outSample = computeHeadline(odd, APP_DEFAULT_OPTIONS, 6, 50000, "status-quo", undefined, even);
    expect(outSample.perThousand.totalReductionPct).toBeCloseTo(0.1468, 3);
  }, 120000);

  it("in sample on the even half: −15.5%", () => {
    const even = orders.filter((_, i) => i % 2 === 0);
    expect(computeHeadline(even).perThousand.totalReductionPct).toBeCloseTo(0.1554, 3);
  }, 120000);
});

/** EU mode (metric FEFCO sizes, materials + 50% cap objective, no carrier). */
describe("EU headline: like-for-like vs. 4 metric stock sizes", () => {
  it("packaging mass −11.1%, plastic void fill −51% (65.1 → 31.8 kg), within cap 7.2% → 27.3%, per-year kg and CO2e", () => {
    const h = euLfl(6, 4);
    const p = h.perThousand;
    r.euL4 = p;
    expect(p.baselineLdpeKg).toBeCloseTo(65.08, 1);
    expect(p.optimizedLdpeKg).toBeCloseTo(31.84, 1);
    expect(p.baselineBoardKg).toBeCloseTo(642.4, 1);
    expect(p.optimizedBoardKg).toBeCloseTo(597.4, 1);
    expect(p.totalReductionPct).toBeCloseTo(0.1106, 3);
    expect(p.baselinePpwrRate).toBeCloseTo(0.0724, 3);
    expect(p.optimizedPpwrRate).toBeCloseTo(0.2729, 3);
    expect(h.stillOverCapRate).toBeCloseTo(0.7271, 3);
    expect(h.annual.totalPhysicalWasteSavedKg).toBeCloseTo(3911.97, 0);
    // European factors (FEFCO board 0.491, Plastics Europe LDPE 2.16 kg CO2e/kg)
    expect(h.annual.co2eFactorSet).toBe("eu-lca");
    expect(h.annual.corrugatedCo2eSavedMT + h.annual.ldpeCo2eSavedMT).toBeCloseTo(4.69, 2);
  }, 120000);

  it("vs. 6 metric stock sizes: −5.8%, LDPE 61.2 → 31.8 kg, within cap 13.3% → 27.3%", () => {
    const p = euLfl(6, 6).perThousand;
    expect(p.totalReductionPct).toBeCloseTo(0.0583, 3);
    expect(p.baselineLdpeKg).toBeCloseTo(61.22, 1);
    expect(p.baselinePpwrRate).toBeCloseTo(0.133, 3);
  }, 120000);

  it("vs. 10 metric stock sizes: −4.3%, within cap 16.5% → 27.3%", () => {
    const p = euLfl(6, 10).perThousand;
    r.euL10 = p;
    expect(p.totalReductionPct).toBeCloseTo(0.0427, 3);
    expect(p.baselinePpwrRate).toBeCloseTo(0.1654, 3);
    expect(p.optimizedPpwrRate).toBeCloseTo(0.2729, 3);
  }, 120000);

  it("equal K, 10 sizes vs. 10: −9.3% (657.3 → 596.1 kg), within cap 16.5% → 43.3%", () => {
    const p = euLfl(10, 10).perThousand;
    expect(p.totalReductionPct).toBeCloseTo(0.0931, 3);
    expect(p.baselineBoardKg + p.baselineLdpeKg).toBeCloseTo(657.3, 0);
    expect(p.optimizedPpwrRate).toBeCloseTo(0.4334, 3);
  }, 120000);

  // At K ≤ 4 the search returns the optimum of all size sets. Greedy + swaps stopped at a set of
  // the same mass as the stock boxes (707.2 kg, LDPE 36.4, cap 16.6%), 1.9% above the optimum of
  // the objective; the optimal set is lighter and has more orders within the cap, with more film.
  it("4 sizes vs. 4: −1.7% (707.5 → 695.2 kg), LDPE 65.1 → 39.3 kg, within cap 7.2% → 19.6%", () => {
    const p = euLfl(4, 4).perThousand;
    expect(massPct(p)).toBe("1.7");
    expect((p.totalReductionPct * 100).toFixed(1)).toBe(massPct(p));
    expect(p.baselineBoardKg + p.baselineLdpeKg).toBeCloseTo(707.5, 1);
    expect(p.optimizedBoardKg + p.optimizedLdpeKg).toBeCloseTo(695.2, 1);
    expect(p.optimizedLdpeKg).toBeCloseTo(39.31, 1);
    expect(p.baselinePpwrRate).toBeCloseTo(0.0724, 3);
    expect(p.optimizedPpwrRate).toBeCloseTo(0.1956, 3);
  }, 120000);

  it("holds out of sample: designed on even orders, −11.3% on odd orders (−10.8% in sample on even)", () => {
    const even = orders.filter((_, i) => i % 2 === 0);
    const odd = orders.filter((_, i) => i % 2 === 1);
    const stock = getEuStockSuite(4);
    const inS = computeHeadline(even, EU_MODE_OPTIONS, 6, 50000, "same-features", stock).perThousand;
    const out = computeHeadline(odd, EU_MODE_OPTIONS, 6, 50000, "same-features", stock, even).perThousand;
    expect((inS.totalReductionPct * 100).toFixed(1)).toBe("10.8");
    expect((out.totalReductionPct * 100).toFixed(1)).toBe("11.3");
    expect(capPct(out.optimizedPpwrRate)).toBe("27.7");
  }, 120000);
});

describe("EU status quo and carrier independence", () => {
  const statusQuo = (carrier: "UPS" | "DHL") =>
    computeHeadline(orders, { ...EU_MODE_OPTIONS, carrier }, 6, 50000, "status-quo", getEuStockSuite(4)).perThousand;
  let ups: PerThousandWaste;

  it("vs. 4 metric stock sizes, boxes only: −12.7%, within cap 5.3% → 27.3%", () => {
    ups = statusQuo("UPS");
    expect(ups.totalReductionPct).toBeCloseTo(0.1271, 3);
    expect(ups.baselinePpwrRate).toBeCloseTo(0.0527, 3);
    expect(ups.optimizedPpwrRate).toBeCloseTo(0.2729, 3);
    expect(ups.optimizedLdpeKg).toBeCloseTo(31.84, 1);
  }, 120000);

  it("gives identical numbers with DHL selected", () => {
    const dhl = statusQuo("DHL");
    expect(dhl.totalReductionPct).toBe(ups.totalReductionPct);
    expect(dhl.optimizedPpwrRate).toBe(ups.optimizedPpwrRate);
    expect(dhl.optimizedLdpeKg).toBe(ups.optimizedLdpeKg);
  }, 120000);
});

/**
 * What the search adds over simple rules (README / RESULTS_DETAIL "Search vs. simple rules" and
 * docs/charts/search-vs-rules.*): same candidates and packing features for every set.
 */
describe("Search vs. simple rules (per 1,000 orders, orders every set can pack)", () => {
  it("US, K = 6: stock 713.6, stock multi-depth 690.3, most-used rule 643.6, search 617.6 kg", async () => {
    // Two CPU-bound halves with a yield between, so no single block outlasts Vitest's 60 s worker RPC
    const plain = plainObjectiveMatrices(orders, APP_DEFAULT_OPTIONS);
    await new Promise<void>((resolve) => setImmediate(resolve));
    const { atDefaultK, byK } = searchVsSimpleRules(orders, APP_DEFAULT_OPTIONS, getSmbBaselineSuite("32-ECT-C"), false, plain);
    const [stock, stockMd, rule, search] = atDefaultK.rows;
    expect(atDefaultK.comparedOrders).toBe(9888);
    expect(stock.totalKg).toBeCloseTo(713.6, 1);
    expect(stockMd.totalKg).toBeCloseTo(690.3, 1);
    expect(stockMd.ldpeKg).toBeCloseTo(40.4, 1);
    expect(rule.totalKg).toBeCloseTo(643.6, 1);
    expect(search.totalKg).toBeCloseTo(617.6, 1);
    // The rule is slightly better on the cap at K = 6 (26.2% vs. 25.4%), and the two are level at K = 8
    expect(rule.withinCapRate).toBeCloseTo(0.262, 3);
    expect(search.withinCapRate).toBeCloseTo(0.254, 3);
    const k8 = byK.find((p) => p.k === 8)!;
    expect(((1 - k8.search.totalKg / k8.rule.totalKg) * 100).toFixed(1)).toBe("0.2");
    // The search is never heavier than the rule at any K
    for (const p of byK) expect(p.search.totalKg).toBeLessThanOrEqual(p.rule.totalKg);
    // Volume-quantile rule: heavier than the 4 stock sizes
    const volume = atDefaultK.rows[4];
    expect(volume.totalKg).toBeCloseTo(827.7, 1);
    for (const p of byK) expect(p.search.totalKg).toBeLessThan(p.volumeRule.totalKg);
    // Most-used sizes with each vote weighted by the board mass of the box voted for: the rule to
    // beat. At K = 6 it is 625.4 kg and the search is only 1.3% lighter, not the 4.0% the count
    // rule suggests; at K = 3 it is 0.5% lighter than the search, whose US objective buys cheaper
    // shipping with mass ($33.83 vs. $34.20 an order).
    const boardMass = atDefaultK.rows[8];
    expect(boardMass.name).toBe("6 most-used sizes by board mass (rule)");
    expect(boardMass.totalKg).toBeCloseTo(625.4, 1);
    expect(boardMass.ldpeKg).toBeCloseTo(32.36, 1);
    expect(boardMass.withinCapRate).toBeCloseTo(0.2501, 3);
    expect(byK.find((p) => p.k === 6)!.boardMassRule.totalKg).toBeCloseTo(boardMass.totalKg, 6);
    const lighterBy = (a: { totalKg: number }, b: { totalKg: number }) => ((1 - a.totalKg / b.totalKg) * 100).toFixed(1);
    expect(byK.map((p) => lighterBy(p.search, p.boardMassRule))).toEqual(["-0.5", "9.1", "1.3", "2.7", "0.5", "0.9"]);
    // Against the best of the three rules at each K (the count rule at K = 8, board mass elsewhere)
    expect(byK.map((p) => lighterBy(p.search, bestSimpleRule(p)))).toEqual(["-0.5", "9.1", "1.3", "0.2", "0.5", "0.9"]);
    expect(bestSimpleRule(byK.find((p) => p.k === 8)!).name).toBe("8 most-used sizes (rule)");
    const k3b = byK.find((p) => p.k === 3)!;
    expect(k3b.search.costUsdPerOrder).toBeCloseTo(33.83, 2);
    expect(k3b.boardMassRule.costUsdPerOrder).toBeCloseTo(34.2, 2);
    // Ablation: greedy alone gives the same set at K = 6–12. Swaps lower the weighted objective at
    // K = 3–4 (cost + cap, not mass alone): at K = 3 the swapped set is 2.1% heavier, at K = 4 0.6%
    // lighter. Both are already the optimum of all size sets, so the exact search at K ≤ 4 keeps them.
    const greedy = atDefaultK.rows[5];
    expect(greedy.totalKg).toBeCloseTo(search.totalKg, 6);
    const k3 = byK.find((p) => p.k === 3)!;
    expect(((1 - k3.search.totalKg / k3.greedyOnly.totalKg) * 100).toFixed(1)).toBe("-2.1");
    const k4 = byK.find((p) => p.k === 4)!;
    expect(((1 - k4.search.totalKg / k4.greedyOnly.totalKg) * 100).toFixed(1)).toBe("0.6");
    for (const p of byK.filter((q) => q.k >= 6)) expect(p.greedyOnly.totalKg).toBeCloseTo(p.search.totalKg, 6);
    // The same search on a plain objective (smallest boxes, or least board + plastic) is as light or
    // a little lighter: the mass gain comes from choosing sizes with a 3D fit check, not from the
    // weighting. The weighted objective trades up to 1.4% mass for less plastic and lower shipping.
    const [volObj, massObj] = [atDefaultK.rows[6], atDefaultK.rows[7]];
    expect(volObj.totalKg).toBeCloseTo(609.1, 1);
    expect(massObj.totalKg).toBeCloseTo(609.1, 1);
    expect(massObj.withinCapRate).toBeCloseTo(0.262, 3);
    expect(massObj.ldpeKg).toBeCloseTo(33.6, 1);
    expect(search.costUsdPerOrder).toBeCloseTo(30.26, 2);
    expect(massObj.costUsdPerOrder).toBeCloseTo(30.63, 2);
    for (const p of byK.filter((q) => q.k >= 6)) {
      expect(p.search.totalKg / p.massObjective.totalKg - 1).toBeLessThan(0.015);
      expect(p.search.ldpeKg).toBeLessThan(p.massObjective.ldpeKg);
      expect(p.search.costUsdPerOrder).toBeLessThan(p.massObjective.costUsdPerOrder);
    }
    for (const p of byK.filter((q) => q.k >= 8)) expect(p.search.withinCapRate).toBeGreaterThan(p.massObjective.withinCapRate);
    // At 3 sizes the weighted objective buys cheaper shipping with mass: 5.2% heavier, $2.26 / order cheaper
    const k3m = byK.find((p) => p.k === 3)!;
    expect(((k3m.search.totalKg / k3m.massObjective.totalKg - 1) * 100).toFixed(1)).toBe("5.2");
    expect((k3m.massObjective.costUsdPerOrder - k3m.search.costUsdPerOrder).toFixed(2)).toBe("2.26");
    // The box-volume objective at K = 3 is the one plain-objective number the exact search moved:
    // its optimum is 792.5 kg (greedy + swaps had stopped at 763.0 kg, the least-kg set)
    expect(k3m.volumeObjective.totalKg).toBeCloseTo(792.5, 1);
    expect(k3m.massObjective.totalKg).toBeCloseTo(763.0, 1);
  }, 360000);

  it("EU, K = 6: stock 707.5, stock multi-depth 678.1 (LDPE 36.0), most-used rule 822.2, search 629.2 kg (LDPE 31.8)", async () => {
    const plain = plainObjectiveMatrices(orders, EU_MODE_OPTIONS);
    await new Promise<void>((resolve) => setImmediate(resolve));
    const { atDefaultK, byK } = searchVsSimpleRules(orders, EU_MODE_OPTIONS, getEuStockSuite(4), true, plain);
    const [stock, stockMd, rule, search] = atDefaultK.rows;
    expect(atDefaultK.comparedOrders).toBe(9883);
    expect(stock.totalKg).toBeCloseTo(707.5, 1);
    expect(stockMd.totalKg).toBeCloseTo(678.1, 1);
    // Pre-scored (multi-depth) stock boxes take most of the plastic out; the searched set goes further
    expect(stockMd.ldpeKg).toBeCloseTo(36.0, 1);
    expect(search.ldpeKg).toBeCloseTo(31.84, 1);
    expect(stockMd.withinCapRate).toBeCloseTo(0.1673, 3);
    expect(search.withinCapRate).toBeCloseTo(0.2729, 3);
    expect(rule.totalKg).toBeCloseTo(822.2, 1);
    expect(search.totalKg).toBeCloseTo(629.24, 1);
    expect(((1 - search.totalKg / stockMd.totalKg) * 100).toFixed(1)).toBe("7.2");
    for (const p of byK) expect(p.search.totalKg).toBeLessThan(p.rule.totalKg);
    expect(atDefaultK.rows[4].totalKg).toBeCloseTo(830.9, 1);
    for (const p of byK) expect(p.search.totalKg).toBeLessThan(p.volumeRule.totalKg);
    // Ablation: greedy alone gives the same set at K = 6–12; swaps only change K = 3 (2.1% lighter).
    // At K = 4 no single swap improves the greedy set (707.2 kg), but checking every combination
    // finds a set 1.7% lighter (695.2 kg) with 19.6% of orders within the cap instead of 16.6%.
    expect(atDefaultK.rows[5].totalKg).toBeCloseTo(search.totalKg, 6);
    const k3 = byK.find((p) => p.k === 3)!;
    expect(((1 - k3.search.totalKg / k3.greedyOnly.totalKg) * 100).toFixed(1)).toBe("2.1");
    const k4 = byK.find((p) => p.k === 4)!;
    expect(k4.greedyOnly.totalKg).toBeCloseTo(707.2, 1);
    expect(k4.greedyOnly.withinCapRate).toBeCloseTo(0.1663, 3);
    expect(k4.search.totalKg).toBeCloseTo(695.2, 1);
    expect(k4.search.ldpeKg).toBeCloseTo(39.31, 1);
    expect(k4.search.withinCapRate).toBeCloseTo(0.1956, 3);
    expect(((1 - k4.search.totalKg / k4.greedyOnly.totalKg) * 100).toFixed(1)).toBe("1.7");
    for (const p of byK.filter((q) => q.k >= 6)) expect(p.greedyOnly.totalKg).toBeCloseTo(p.search.totalKg, 6);
    // Board-mass most-used rule: 670.1 kg at K = 6, so the search is 6.1% lighter than the best
    // simple rule, not the 23.5% the count rule suggests; 0.6–1.5% lighter from 8 sizes up. The
    // rule has fewer orders within the cap at every K from 6 up (23.2% vs. 27.3% at K = 6).
    const boardMass = atDefaultK.rows[8];
    expect(boardMass.name).toBe("6 most-used sizes by board mass (rule)");
    expect(boardMass.totalKg).toBeCloseTo(670.1, 1);
    expect(boardMass.ldpeKg).toBeCloseTo(35.68, 1);
    expect(boardMass.withinCapRate).toBeCloseTo(0.2324, 3);
    const lighterBy = (a: { totalKg: number }, b: { totalKg: number }) => ((1 - a.totalKg / b.totalKg) * 100).toFixed(1);
    expect(byK.map((p) => lighterBy(p.search, p.boardMassRule))).toEqual(["9.0", "11.6", "6.1", "1.0", "1.5", "0.6"]);
    for (const p of byK) {
      expect(bestSimpleRule(p)).toBe(p.boardMassRule);
      expect(p.search.totalKg).toBeLessThan(p.boardMassRule.totalKg);
    }
    for (const p of byK.filter((q) => q.k >= 6)) expect(p.search.withinCapRate).toBeGreaterThan(p.boardMassRule.withinCapRate + 0.03);
    // Plain objectives: within 2% of the weighted search on mass, but fewer orders within the cap
    const [volObj, massObj] = [atDefaultK.rows[6], atDefaultK.rows[7]];
    expect(volObj.totalKg).toBeCloseTo(626.2, 1);
    expect(volObj.withinCapRate).toBeCloseTo(0.235, 3);
    expect(massObj.totalKg).toBeCloseTo(625.6, 1);
    expect(massObj.withinCapRate).toBeCloseTo(0.26, 3);
    for (const p of byK.filter((q) => q.k >= 6)) {
      expect(p.search.totalKg / p.massObjective.totalKg - 1).toBeLessThan(0.02);
      expect(p.search.withinCapRate).toBeGreaterThan(p.massObjective.withinCapRate);
      expect(p.search.withinCapRate).toBeGreaterThan(p.volumeObjective.withinCapRate);
    }
    const k10 = byK.find((p) => p.k === 10)!;
    expect(k10.massObjective.totalKg).toBeCloseTo(589.5, 1);
    expect(k10.massObjective.withinCapRate).toBeCloseTo(0.385, 3);
    // Plain objectives at K = 4, now also the optimum of their own tables: 698.6 kg, cap 18.6%
    expect(k4.massObjective.totalKg).toBeCloseTo(698.6, 1);
    expect(k4.volumeObjective.totalKg).toBeCloseTo(698.6, 1);
    expect(k4.massObjective.withinCapRate).toBeCloseTo(0.186, 3);
  }, 360000);
});

/**
 * Is the search optimal? Every set of K − 1 candidate sizes is scored on the same cost matrix
 * (169,911 sets in US mode at K = 6, 98,280 in EU mode). Costs are means over the orders a single
 * box can pack. The app returns the optimum itself at K ≤ 4 and greedy + swaps from K = 5.
 */
describe("Search vs. the optimum of its own objective (every combination checked)", () => {
  it("US: greedy + swaps is the optimum at K = 3, 4, 5 and 6", () => {
    const gaps = searchOptimalityGap(orders, APP_DEFAULT_OPTIONS, [3, 4, 5, 6]);
    expect(gaps.map((g) => g.combinations)).toEqual([465, 4495, 31465, 169911]);
    for (const g of gaps) {
      expect(g.sameSet).toBe(true);
      expect(g.gap).toBe(0);
      expect(g.searchGap).toBe(0);
      expect(g.greedyCost).toBeGreaterThanOrEqual(g.optimalCost);
    }
    // Greedy alone is 4.9% and 0.6% above the optimum at K = 3 and 4; the swaps close both
    expect(gaps.slice(0, 2).map((g) => ((g.greedyCost / g.optimalCost - 1) * 100).toFixed(2))).toEqual(["4.89", "0.58"]);
    expect(gaps[3].optimalSuite).toEqual(["DS-10x8x6", "DS-12x10x8", "DS-16x12x10", "DS-20x16x12", "DS-24x18x14"]);
  }, 120000);

  it("EU: optimum at K = 3 and 6; greedy + swaps is 1.90% above it at K = 4 (the app returns the optimum) and 0.19% at K = 5", () => {
    const gaps = searchOptimalityGap(orders, EU_MODE_OPTIONS, [3, 4, 5, 6]);
    expect(gaps.map((g) => g.combinations)).toEqual([378, 3276, 20475, 98280]);
    const [k3, k4, k5, k6] = gaps;
    for (const g of [k3, k6]) {
      expect(g.sameSet).toBe(true);
      expect(g.gap).toBe(0);
      expect(g.searchGap).toBe(0);
    }
    // K = 4: no single swap leaves the greedy set, yet another set is 1.90% cheaper
    expect(k4.sameSet).toBe(false);
    expect((k4.gap * 100).toFixed(2)).toBe("1.90");
    expect(k4.searchGap).toBe(0);
    expect(k4.optimalSuite).toEqual(["EU-300x200x200", "EU-450x350x250", "EU-550x400x300"]);
    // K = 5 is not enumerated in the app (20,475 sets here, more for larger K): the published
    // K = 5 point of the EU size curve is 0.19% above the optimum of the objective
    expect(k5.sameSet).toBe(false);
    expect((k5.gap * 100).toFixed(2)).toBe("0.19");
    expect(k5.searchGap).toBe(k5.gap);
    expect(k6.optimalSuite).toEqual(["EU-250x200x150", "EU-350x250x250", "EU-450x350x250", "EU-500x400x300", "EU-600x400x400"]);
  }, 120000);
});

/**
 * Stock ladders of 6 and 10 sizes, like-for-like. The hand-picked 6- and 10-size stock sets only
 * add small boxes to the 4-size set. Two ladders that also cover medium and large sizes: one from
 * a rule that looks at neither the orders nor the results, and the one a reviewer picked by hand
 * after seeing the results. The answer depends a lot on which one the stock side gets.
 */
describe("BoxSuite vs. stock ladders of 6 and 10 sizes (pooled, like-for-like)", () => {
  const kg = (p: PerThousandWaste) => [p.baselineBoardKg + p.baselineLdpeKg, p.optimizedBoardKg + p.optimizedLdpeKg];
  const cases = [
    {
      name: "US: 6 vs. 6 −10.7% (rule ladder) / −4.5% (reviewer's); 10 vs. 10 −9.7% / −4.8%; 6 vs. 10 −3.9% / +1.3%",
      options: APP_DEFAULT_OPTIONS,
      catalog: undefined,
      hand10: stock10,
      ten: "usL10",
      handPicked6Kg: 672.4,
      // [stock kg, BoxSuite kg, reduction]: 6 vs. 6, 10 vs. 10, then the default 6 sizes vs. 10 stock
      rule: { six: [691.7, 617.6, 0.1072], ten: [642.6, 580.3, 0.097], sixVsTen: 0.039 },
      reviewer: { six: [646.8, 617.6, 0.0452], ten: [609.4, 580.3, 0.0478], sixVsTen: -0.0134 },
    },
    {
      name: "EU: 6 vs. 6 −11.1% (rule ladder) / −5.0% (reviewer's); 10 vs. 10 −5.0% / −4.4%; 6 vs. 10 +0.3% / +0.9%",
      options: EU_MODE_OPTIONS,
      catalog: "eu-metric",
      hand10: getEuStockSuite(10),
      ten: "euL10",
      handPicked6Kg: 668.2,
      rule: { six: [708.2, 629.2, 0.1115], ten: [627.5, 596.1, 0.05], sixVsTen: -0.0028 },
      reviewer: { six: [662.4, 629.2, 0.05], ten: [623.3, 596.1, 0.0437], sixVsTen: -0.0095 },
    },
  ] as const;
  for (const c of cases) {
    it(c.name, async () => {
      const ladder = (n: 6 | 10) => getStockLadderSuite(n, c.catalog);
      const reviewer = (n: 6 | 10) => getReviewerLadderSuite(n, c.catalog);
      const six = compareWithStockSets(orders, c.options, 6, [c.hand10, ladder(6), reviewer(6), ladder(10), reviewer(10)]).map((x) => x.perThousand);
      await new Promise<void>((resolve) => setImmediate(resolve));
      const ten = compareWithStockSets(orders, c.options, 10, [ladder(10), reviewer(10)]).map((x) => x.perThousand);
      // The shared-design path gives exactly what computeHeadline gives for the same stock set
      expect(six[0]).toEqual((r as Required<typeof r>)[c.ten]);
      const expectPair = (p: PerThousandWaste, [stockKg, boxsuiteKg, reduction]: readonly [number, number, number]) => {
        expect(kg(p)[0]).toBeCloseTo(stockKg, 1);
        expect(kg(p)[1]).toBeCloseTo(boxsuiteKg, 1);
        expect(p.totalReductionPct).toBeCloseTo(reduction, 3);
      };
      expectPair(six[1], c.rule.six);
      expectPair(six[2], c.reviewer.six);
      expectPair(ten[0], c.rule.ten);
      expectPair(ten[1], c.reviewer.ten);
      // The default 6 sizes against 10 stock sizes: level with or heavier than the reviewer's ladder
      expect(six[3].totalReductionPct).toBeCloseTo(c.rule.sixVsTen, 3);
      expect(six[4].totalReductionPct).toBeCloseTo(c.reviewer.sixVsTen, 3);
      expect(six[4].totalReductionPct).toBeLessThan(0);
      // Reading it: the reviewer's ladder is the lightest stock set at both sizes. The rule-based
      // 6-size ladder is heavier than the hand-picked 6-size set, so at 6 sizes the rule does not
      // give a stronger baseline; at 10 sizes it does.
      expect(kg(six[2])[0]).toBeLessThan(kg(six[1])[0]);
      expect(kg(ten[1])[0]).toBeLessThan(kg(ten[0])[0]);
      expect(kg(six[1])[0]).toBeGreaterThan(c.handPicked6Kg);
      expect(kg(ten[0])[0]).toBeLessThan(kg(six[0])[0]);
    }, 240000);
  }
});

/** The benchmark lines hard-coded in translations.ts must equal what computeHeadline produces. */
describe("Benchmark text in translations.ts matches computeHeadline", () => {
  // Both modes use one sentence shape: packaging mass first (the headline), then plastic, the cap,
  // and the 10-stock-size check, all against the same like-for-like 4-stock-size baseline
  const lineCases = [
    { name: "US", key: "benchmarkLine", main: "usL4", ten: "usL10" },
    { name: "EU", key: "benchmarkLineEu", main: "euL4", ten: "euL10" },
  ] as const;
  for (const c of lineCases) {
    it(`${c.name} line (EN and 繁中)`, () => {
      const res = r as Required<typeof r>;
      const main = res[c.main];
      const ten = res[c.ten];
      const cap = `${capPct(main.baselinePpwrRate)}% → ${capPct(main.optimizedPpwrRate)}%`;
      const en = TRANSLATIONS.en.step2[c.key];
      expect(en).toContain(`packaging mass −${massPct(main)}%, plastic air pillows −${plasticPct(main)}%`);
      expect(en).toContain(cap);
      expect(en).toContain(`vs. 10 stock sizes: packaging mass −${massPct(ten)}%`);
      const zh = TRANSLATIONS["zh-TW"].step2[c.key];
      expect(zh).toContain(`包材總重 −${massPct(main)}%，塑膠氣泡袋 −${plasticPct(main)}%`);
      expect(zh).toContain(cap);
      expect(zh).toContain(`對 10 款現貨箱：包材總重 −${massPct(ten)}%`);
    });
  }
});
