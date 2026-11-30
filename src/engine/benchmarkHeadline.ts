/**
 * The exact computation behind the "Per 1,000 orders shipped" headline that the Step 2
 * dashboard shows on first load (3,000 real multi-item Olist orders, app default settings).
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
import { evaluateSuiteOnOrders, optimizeBoxSuite } from "./suiteOptimizer";
import { DEFAULT_LDPE_GRAMS_PER_LITER, ImpactDelta, Order, PackingOptions } from "./types";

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
  /** Orders still above the 50% cap after optimization, 0..1 */
  stillOverCapRate: number;
  annual: ImpactDelta;
  geometry: { cartonsChecked: number; cartonsInvalid: number };
  suite: string[];
}

export function computeHeadline(
  orders: Order[],
  options: PackingOptions = APP_DEFAULT_OPTIONS,
  k = APP_DEFAULT_K,
  annualOrders = APP_DEFAULT_ANNUAL_ORDERS
): HeadlineResult {
  const out = optimizeBoxSuite({
    orders,
    targetK: k,
    options,
    customBaselineSuite: getSmbBaselineSuite(options.boardGrade),
    annualizedOrders: annualOrders,
    // The UI always runs the full K sweep; the SA random stream is shared across that
    // sweep, so the target-K suite is only identical to the UI's when this is true.
    computeFullPareto: true,
  });
  const perThousand = wastePerThousandOrders(out.baselineMetrics, out.optimizedMetrics);

  // Verify every carton of every order, not just the UI sample
  const full = evaluateSuiteOnOrders(orders, out.optimizedSuite, options);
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
      packedByBoth: out.coverage.packedByBoth,
      unpackableByBaseline: out.coverage.unpackableByBaseline,
      unpackableByOptimized: out.coverage.unpackableByOptimized,
    },
    perThousand,
    stillOverCapRate: Math.round((1 - out.optimizedMetrics.ppwrComplianceRate) * 10000) / 10000,
    annual: computeImpactDelta(out.baselineMetrics, out.optimizedMetrics, annualOrders),
    geometry: { cartonsChecked, cartonsInvalid },
    suite: out.optimizedSuite.map((b) => b.id),
  };
}
