/**
 * The exact computation behind the "Per 1,000 orders shipped" headline that the Step 2
 * dashboard shows on first load (10,000 real mixed Olist orders, app default settings).
 * Shared by `npm run benchmark` and the headline snapshot test so the published numbers
 * can be reproduced with one command.
 */
import { getSmbBaselineSuite } from "./boxCatalog";
import { verifyCartonGeometry } from "./geometryVerifier";
import {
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
  /** Orders still above the 50% cap after optimization, 0..1 */
  stillOverCapRate: number;
  annual: ImpactDelta;
  geometry: { cartonsChecked: number; cartonsInvalid: number };
  suite: string[];
}

function perOrderCost(m: { totalCostUsd: number; packedCount: number }): number {
  return Math.round((m.totalCostUsd / Math.max(1, m.packedCount)) * 100) / 100;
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
    // The UI always runs the full K sweep; the SA random stream is shared across that
    // sweep, so the target-K suite is only identical to the UI's when this is true.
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
  base.results.forEach((b, i) => {
    const o = full.results[i];
    if (b.success && o.success) savings.push(b.totalCostUsd - o.totalCostUsd);
  });
  savings.sort((x, y) => x - y);
  const q = (p: number) =>
    savings.length ? Math.round(savings[Math.floor((savings.length - 1) * p)] * 100) / 100 : 0;
  let cartonsChecked = 0;
  let cartonsInvalid = 0;
  for (const r of full.results) {
    for (const c of r.cartons) {
      cartonsChecked++;
      if (!verifyCartonGeometry(c).valid) cartonsInvalid++;
    }
  }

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
    savingPerOrderUsd: {
      p25: q(0.25),
      median: q(0.5),
      p75: q(0.75),
      shareMoreExpensive:
        Math.round((savings.filter((x) => x < 0).length / Math.max(1, savings.length)) * 1000) / 1000,
    },
    stillOverCapRate: Math.round((1 - matched.optimized.ppwrComplianceRate) * 10000) / 10000,
    annual: computeImpactDelta(matched.baseline, matched.optimized, annualOrders),
    geometry: { cartonsChecked, cartonsInvalid },
    suite: out.optimizedSuite.map((b) => b.id),
  };
}
