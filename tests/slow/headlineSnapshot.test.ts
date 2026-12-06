import { beforeEach, describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { APP_DEFAULT_OPTIONS, EU_MODE_OPTIONS, computeHeadline } from "@/engine/benchmarkHeadline";
import { getEuStockSuite, getSmbBaselineSuite } from "@/engine/boxCatalog";
import { BoxSpec, Order } from "@/engine/types";
import { PerThousandWaste } from "@/engine/impactCalculator";
import { TRANSLATIONS } from "@/i18n/translations";
import { searchVsSimpleRules } from "@/engine/simpleRules";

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
const stock6: BoxSpec[] = [
  { id: "BASE-8x6x4", name: "8×6×4", innerDims: { l: 8, w: 6, h: 4 }, boardGrade: "32-ECT-C", maxWeightLb: 30 },
  { id: "BASE-10x8x6", name: "10×8×6", innerDims: { l: 10, w: 8, h: 6 }, boardGrade: "32-ECT-C", maxWeightLb: 40 },
  ...getSmbBaselineSuite("32-ECT-C"),
];
const s10: Array<[number, number, number, number]> = [
  [6, 4, 3, 20], [8, 6, 4, 30], [9, 6, 4, 30], [10, 8, 6, 40], [12, 9, 6, 40],
  [12, 10, 8, 45], [14, 10, 8, 50], [16, 12, 10, 55], [22, 18, 14, 65], [30, 24, 18, 85],
];
const stock10: BoxSpec[] = s10.map(([l, w, hh, maxWeightLb]) => ({
  id: `BASE-${l}x${w}x${hh}`,
  name: `${l}×${w}×${hh}`,
  innerDims: { l, w, h: hh },
  boardGrade: l >= 30 ? "44-ECT-C" : "32-ECT-C",
  maxWeightLb,
}));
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

  it("4 sizes vs. 4: −3.2%, LDPE 65.5 → 37.5 kg, within cap 7.2% → 16.1%", () => {
    const p = usLfl(4).perThousand;
    r.us4v4 = p;
    expect(p.totalReductionPct).toBeCloseTo(0.0315, 3);
    expect(p.optimizedLdpeKg).toBeCloseTo(37.46, 1);
    expect(p.baselinePpwrRate).toBeCloseTo(0.0724, 3);
    expect(p.optimizedPpwrRate).toBeCloseTo(0.161, 3);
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

  it("holds out of sample (design on even orders, evaluate on odd): −15.2% vs. −15.9% in sample", () => {
    const even = orders.filter((_, i) => i % 2 === 0);
    const odd = orders.filter((_, i) => i % 2 === 1);
    const outSample = computeHeadline(odd, APP_DEFAULT_OPTIONS, 6, 50000, "status-quo", undefined, even);
    expect(outSample.perThousand.totalReductionPct).toBeCloseTo(0.1518, 3);
  }, 120000);

  it("in sample on the even half: −15.9%", () => {
    const even = orders.filter((_, i) => i % 2 === 0);
    expect(computeHeadline(even).perThousand.totalReductionPct).toBeCloseTo(0.1586, 3);
  }, 120000);
});

/**
 * EU mode (metric FEFCO sizes, materials + 50% cap objective, no carrier). Mass saving is
 * small like-for-like; the gain is plastic and the share of orders within the cap.
 */
describe("EU headline: like-for-like vs. 4 metric stock sizes", () => {
  it("plastic void fill −44% (65.1 → 36.5 kg), within cap 7.2% → 30.3%, mass −7.2%, per-year kg and CO2e", () => {
    const h = euLfl(6, 4);
    const p = h.perThousand;
    r.euL4 = p;
    expect(p.baselineLdpeKg).toBeCloseTo(65.08, 1);
    expect(p.optimizedLdpeKg).toBeCloseTo(36.5, 1);
    expect(p.baselineBoardKg).toBeCloseTo(642.4, 1);
    expect(p.optimizedBoardKg).toBeCloseTo(619.83, 1);
    expect(p.totalReductionPct).toBeCloseTo(0.0723, 3);
    expect(p.baselinePpwrRate).toBeCloseTo(0.0724, 3);
    expect(p.optimizedPpwrRate).toBeCloseTo(0.3025, 3);
    expect(h.stillOverCapRate).toBeCloseTo(0.6975, 3);
    expect(h.annual.totalPhysicalWasteSavedKg).toBeCloseTo(2557.22, 0);
    // European factors (FEFCO board 0.491, Plastics Europe LDPE 2.16 kg CO2e/kg)
    expect(h.annual.co2eFactorSet).toBe("eu-lca");
    expect(h.annual.corrugatedCo2eSavedMT + h.annual.ldpeCo2eSavedMT).toBeCloseTo(3.64, 2);
  }, 120000);

  it("vs. 6 metric stock sizes: −1.8%, LDPE 61.2 → 36.5 kg, within cap 13.3% → 30.3%", () => {
    const p = euLfl(6, 6).perThousand;
    expect(p.totalReductionPct).toBeCloseTo(0.0178, 3);
    expect(p.baselineLdpeKg).toBeCloseTo(61.22, 1);
    expect(p.baselinePpwrRate).toBeCloseTo(0.133, 3);
  }, 120000);

  it("vs. 10 metric stock sizes: −0.1%, within cap 16.5% → 30.3%", () => {
    const p = euLfl(6, 10).perThousand;
    r.euL10 = p;
    expect(p.totalReductionPct).toBeCloseTo(0.0015, 3);
    expect(p.baselinePpwrRate).toBeCloseTo(0.1654, 3);
    expect(p.optimizedPpwrRate).toBeCloseTo(0.3025, 3);
  }, 120000);

  it("4 sizes vs. 4: +0.3% mass (heavier), LDPE 65.1 → 40.2 kg, within cap 7.2% → 18.7%", () => {
    const p = euLfl(4, 4).perThousand;
    expect(massPct(p)).toBe("-0.3");
    // Not clamped to 0: a heavier set must show up as a negative reduction in the app and benchmark
    expect(p.totalReductionPct).toBeLessThan(0);
    expect((p.totalReductionPct * 100).toFixed(1)).toBe(massPct(p));
    expect(p.optimizedLdpeKg).toBeCloseTo(40.15, 1);
    expect(p.baselinePpwrRate).toBeCloseTo(0.0724, 3);
    expect(p.optimizedPpwrRate).toBeCloseTo(0.1867, 3);
  }, 120000);
});

describe("EU status quo and carrier independence", () => {
  const statusQuo = (carrier: "UPS" | "DHL") =>
    computeHeadline(orders, { ...EU_MODE_OPTIONS, carrier }, 6, 50000, "status-quo", getEuStockSuite(4)).perThousand;
  let ups: PerThousandWaste;

  it("vs. 4 metric stock sizes, boxes only: −9.0%, within cap 5.3% → 30.3%", () => {
    ups = statusQuo("UPS");
    expect(ups.totalReductionPct).toBeCloseTo(0.0895, 3);
    expect(ups.baselinePpwrRate).toBeCloseTo(0.0527, 3);
    expect(ups.optimizedPpwrRate).toBeCloseTo(0.3025, 3);
    expect(ups.optimizedLdpeKg).toBeCloseTo(36.5, 1);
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
  it("US, K = 6: stock 713.6, stock multi-depth 690.3, most-used rule 643.6, search 617.6 kg", () => {
    const { atDefaultK, byK } = searchVsSimpleRules(orders, APP_DEFAULT_OPTIONS, getSmbBaselineSuite("32-ECT-C"), false);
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
  }, 240000);

  it("EU, K = 6: stock 707.5, stock multi-depth 678.1 (LDPE 36.0), most-used rule 822.2, search 656.3 kg", () => {
    const { atDefaultK, byK } = searchVsSimpleRules(orders, EU_MODE_OPTIONS, getEuStockSuite(4), true);
    const [stock, stockMd, rule, search] = atDefaultK.rows;
    expect(atDefaultK.comparedOrders).toBe(9883);
    expect(stock.totalKg).toBeCloseTo(707.5, 1);
    expect(stockMd.totalKg).toBeCloseTo(678.1, 1);
    // Multi-depth stock boxes need as little plastic as the searched set: the EU plastic gain is multi-depth's
    expect(stockMd.ldpeKg).toBeCloseTo(36.0, 1);
    expect(search.ldpeKg).toBeCloseTo(36.5, 1);
    expect(stockMd.withinCapRate).toBeCloseTo(0.167, 3);
    expect(search.withinCapRate).toBeCloseTo(0.303, 3);
    expect(rule.totalKg).toBeCloseTo(822.2, 1);
    expect(search.totalKg).toBeCloseTo(656.3, 1);
    for (const p of byK) expect(p.search.totalKg).toBeLessThan(p.rule.totalKg);
  }, 240000);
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
