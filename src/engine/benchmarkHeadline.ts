/**
 * The exact computation behind the "Per 1,000 orders shipped" headline that the Step 2
 * dashboard shows on first load (10,000 real mixed Olist orders, app default settings).
 * Shared by `npm run benchmark` and the headline snapshot test so the published numbers
 * can be reproduced with one command.
 */
import { getSmbBaselineSuite } from "./boxCatalog";
import { verifyCartonGeometry, verifyOrderPacking } from "./geometryVerifier";
import {
  co2eFactorSetFor,
  computeImpactDelta,
  PerThousandWaste,
  wastePerThousandOrders,
} from "./impactCalculator";
import {
  BaselineMode,
  baselinePackingOptions,
  evaluateSuiteOnOrders,
  matchedComparison,
  optimizeBoxSuite,
} from "./suiteOptimizer";
import {
  BoxSpec,
  DEFAULT_LDPE_GRAMS_PER_LITER,
  ImpactDelta,
  Order,
  PackingOptions,
} from "./types";

/** Mirrors the initial UI state in src/app/page.tsx */
export const APP_DEFAULT_OPTIONS: PackingOptions = {
  carrier: "UPS",
  regime: "current-2026-12-21",
  boardGrade: "32-ECT-C",
  bufferPaddingCm: 0.5,
  enableDimSafe: true,
  enableDiagonalRotation: true,
  enableMultiBoxSplit: true,
  enableMultiDepth: true,
  enableSipp: false,
  mailerPolicy: "curbside-paper",
  ldpeGramsPerLiter: DEFAULT_LDPE_GRAMS_PER_LITER,
  includeBulgeTolerance: false,
  carrierRateDiscount: 0.75,
};
/** EU mode as the UI runs it: metric FEFCO sizes, materials + 50% cap objective, no DIM-safe sizes */
export const EU_MODE_OPTIONS: PackingOptions = {
  ...APP_DEFAULT_OPTIONS,
  objective: "materials",
  enableDimSafe: false,
  catalog: "eu-metric",
};
export const APP_DEFAULT_K = 6;
export const APP_DEFAULT_ANNUAL_ORDERS = 50000;

export interface HeadlineResult {
  ordersInput: number;
  coverage: { packedByBoth: number; unpackableByBaseline: number; unpackableByOptimized: number };
  perThousand: PerThousandWaste;
  /** Average empty-space ratio per order, 0..1 */
  avgEmptySpace: { baseline: number; optimized: number };
  /** Shipping + packaging cost per order at the configured carrier rate factor */
  costPerOrderUsd: { baseline: number; optimized: number };
  /** Per-order saving distribution on matched orders (mean is skewed by large parcels) */
  savingPerOrderUsd: { p25: number; median: number; p75: number; shareMoreExpensive: number };
  /**
   * Cost model transparency: median cost per order on each side and the share of
   * matched orders that hit the carrier's Additional Handling Surcharge (large boxes).
   */
  costDetail: {
    medianBaselineUsd: number;
    medianOptimizedUsd: number;
    baselineAhsShare: number;
    optimizedAhsShare: number;
  };
  /** Optimized orders that need a multi-depth cut-down at the packing bench, per 1,000 matched orders */
  multiDepthCutsPerThousand: number;
  /** Orders still above the 50% cap after optimization, 0..1 */
  stillOverCapRate: number;
  annual: ImpactDelta;
  geometry: {
    cartonsChecked: number;
    cartonsInvalid: number;
    /** Orders whose packing loses/duplicates a unit or changes an item's size */
    ordersChecked: number;
    ordersInvalid: number;
  };
  suite: string[];
  /**
   * Per matched order, what a switching-cost check needs: the modelled saving and how many of
   * BoxSuite's cartons are multi-depth (pre-scored) or custom (DIM-safe) sizes. The cost model
   * prices every box by board area, with no premium for either.
   */
  switching: { savingUsd: number[]; multiDepthCartons: number[]; customCartons: number[]; cutDown: boolean[] };
}

export interface SwitchingCosts {
  /** Extra price per multi-depth carton vs. a plain box of the same size */
  multiDepthPremiumUsd: number;
  /** Extra price per custom-size carton vs. a stock box */
  customPremiumUsd: number;
  /** Packing-bench time per multi-depth cut-down, and the hourly wage it costs */
  cutDownSeconds: number;
  wageUsdPerHour: number;
}

/**
 * The per-order saving after costs the rate model leaves out: box premiums for multi-depth and
 * custom sizes, and labour for cutting a multi-depth box down. Same matched orders as the headline.
 */
export function savingAfterSwitchingCosts(h: HeadlineResult, c: SwitchingCosts) {
  const { savingUsd, multiDepthCartons, customCartons, cutDown } = h.switching;
  const cutUsd = (c.cutDownSeconds / 3600) * c.wageUsdPerHour;
  const extra = savingUsd.map(
    (_, i) =>
      multiDepthCartons[i] * c.multiDepthPremiumUsd + customCartons[i] * c.customPremiumUsd + (cutDown[i] ? cutUsd : 0)
  );
  const net = savingUsd.map((s, i) => s - extra[i]).sort((a, b) => a - b);
  const n = Math.max(1, net.length);
  return {
    medianUsd: net.length ? Math.round(net[Math.floor((net.length - 1) / 2)] * 100) / 100 : 0,
    shareMoreExpensive: Math.round((net.filter((x) => x < 0).length / n) * 1000) / 1000,
    /** Average extra cost per order, USD */
    extraPerOrderUsd: Math.round((extra.reduce((a, b) => a + b, 0) / n) * 1000) / 1000,
  };
}

function perOrderCost(m: { totalCostUsd: number; packedCount: number }): number {
  return Math.round((m.totalCostUsd / Math.max(1, m.packedCount)) * 100) / 100;
}

export interface StockSetComparison {
  perThousand: PerThousandWaste;
  /** Orders both box sets can pack: the comparison set for this stock set */
  packedByBoth: number;
}

/**
 * BoxSuite's K sizes against several stock sets, like-for-like (the stock boxes get the same
 * mailers and diagonal placement), each as its own matched pair. The box set does not depend on
 * the stock side, so it is designed once; each entry equals what
 * computeHeadline(orders, options, k, …, "same-features", stock, designOrders) reports for that
 * stock set (the slow tests check this on one set).
 */
export function compareWithStockSets(
  orders: Order[],
  options: PackingOptions,
  k: number,
  stockSets: BoxSpec[][],
  /** Optional out-of-sample split: design on these orders, evaluate on `orders` */
  designOrders?: Order[]
): StockSetComparison[] {
  if (stockSets.length === 0) return [];
  const out = optimizeBoxSuite({
    orders: designOrders ?? orders,
    targetK: k,
    options,
    customBaselineSuite: stockSets[0],
    baselineMode: "same-features",
  });
  const full = evaluateSuiteOnOrders(orders, out.optimizedSuite, options);
  const stockOptions = baselinePackingOptions(options, "same-features");
  return stockSets.map((stock) => {
    const base = evaluateSuiteOnOrders(orders, stock, stockOptions);
    const matched = matchedComparison(base.results, full.results);
    return {
      perThousand: wastePerThousandOrders(matched.baseline, matched.optimized),
      packedByBoth: matched.coverage.packedByBoth,
    };
  });
}

export function computeHeadline(
  orders: Order[],
  options: PackingOptions = APP_DEFAULT_OPTIONS,
  k = APP_DEFAULT_K,
  annualOrders = APP_DEFAULT_ANNUAL_ORDERS,
  baselineMode: BaselineMode = "status-quo",
  baselineSuite: BoxSpec[] = getSmbBaselineSuite(options.boardGrade),
  /** Optional out-of-sample split: design on these orders, evaluate on `orders` */
  designOrders?: Order[]
): HeadlineResult {
  const out = optimizeBoxSuite({
    orders: designOrders ?? orders,
    targetK: k,
    options,
    customBaselineSuite: baselineSuite,
    baselineMode,
    annualizedOrders: annualOrders,
    // The UI always runs the full K sweep. The search is deterministic, so the target-K
    // suite does not depend on it; running the sweep keeps this call the same as the UI's.
    computeFullPareto: true,
  });

  // Evaluate both box sets on `orders` (the held-out half when designOrders is given),
  // on orders both can pack, and verify every carton — not just the UI sample.
  const full = evaluateSuiteOnOrders(orders, out.optimizedSuite, options);
  const base = evaluateSuiteOnOrders(
    orders,
    out.baselineSuite,
    baselinePackingOptions(options, baselineMode)
  );
  const matched = matchedComparison(base.results, full.results);
  const perThousand = wastePerThousandOrders(matched.baseline, matched.optimized);
  const savings: number[] = [];
  const baseCosts: number[] = [];
  const optCosts: number[] = [];
  let baseAhs = 0;
  let optAhs = 0;
  let cuts = 0;
  const switching: HeadlineResult["switching"] = { savingUsd: [], multiDepthCartons: [], customCartons: [], cutDown: [] };
  base.results.forEach((b, i) => {
    const o = full.results[i];
    if (b.success && o.success) {
      savings.push(b.totalCostUsd - o.totalCostUsd);
      switching.savingUsd.push(b.totalCostUsd - o.totalCostUsd);
      switching.multiDepthCartons.push(o.cartons.filter((c) => c.boxSpec.isMultiDepth).length);
      switching.customCartons.push(o.cartons.filter((c) => c.boxSpec.isDimSafe).length);
      switching.cutDown.push(o.usedMultiDepthCut);
      baseCosts.push(b.totalCostUsd);
      optCosts.push(o.totalCostUsd);
      if (b.ahsTriggered) baseAhs++;
      if (o.ahsTriggered) optAhs++;
      if (o.usedMultiDepthCut) cuts++;
    }
  });
  const med = (xs: number[]) => {
    if (!xs.length) return 0;
    const v = [...xs].sort((x, y) => x - y);
    return Math.round(v[Math.floor((v.length - 1) / 2)] * 100) / 100;
  };
  savings.sort((x, y) => x - y);
  const q = (p: number) =>
    savings.length ? Math.round(savings[Math.floor((savings.length - 1) * p)] * 100) / 100 : 0;
  let cartonsChecked = 0;
  let cartonsInvalid = 0;
  let ordersChecked = 0;
  let ordersInvalid = 0;
  const padIn = Math.max(0, options.bufferPaddingCm) / 2.54;
  full.results.forEach((r, i) => {
    for (const c of r.cartons) {
      cartonsChecked++;
      if (!verifyCartonGeometry(c).valid) cartonsInvalid++;
    }
    if (r.success) {
      ordersChecked++;
      if (!verifyOrderPacking(orders[i], r, padIn).valid) ordersInvalid++;
    }
  });

  return {
    ordersInput: orders.length,
    coverage: {
      packedByBoth: matched.coverage.packedByBoth,
      unpackableByBaseline: matched.coverage.unpackableByBaseline,
      unpackableByOptimized: matched.coverage.unpackableByOptimized,
    },
    perThousand,
    avgEmptySpace: {
      baseline: matched.baseline.avgEmptySpaceRatio,
      optimized: matched.optimized.avgEmptySpaceRatio,
    },
    costPerOrderUsd: {
      baseline: perOrderCost(matched.baseline),
      optimized: perOrderCost(matched.optimized),
    },
    multiDepthCutsPerThousand: Math.round((cuts / Math.max(1, optCosts.length)) * 1000),
    costDetail: {
      medianBaselineUsd: med(baseCosts),
      medianOptimizedUsd: med(optCosts),
      baselineAhsShare: Math.round((baseAhs / Math.max(1, baseCosts.length)) * 1000) / 1000,
      optimizedAhsShare: Math.round((optAhs / Math.max(1, optCosts.length)) * 1000) / 1000,
    },
    savingPerOrderUsd: {
      p25: q(0.25),
      median: q(0.5),
      p75: q(0.75),
      shareMoreExpensive:
        Math.round((savings.filter((x) => x < 0).length / Math.max(1, savings.length)) * 1000) / 1000,
    },
    stillOverCapRate: Math.round((1 - matched.optimized.ppwrComplianceRate) * 10000) / 10000,
    annual: computeImpactDelta(
      matched.baseline,
      matched.optimized,
      annualOrders,
      co2eFactorSetFor(options.catalog)
    ),
    geometry: { cartonsChecked, cartonsInvalid, ordersChecked, ordersInvalid },
    suite: out.optimizedSuite.map((b) => b.id),
    switching,
  };
}
