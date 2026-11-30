/**
 * Decision-level evaluation of the SKU Dimension Predictor.
 *
 * The question a merchant actually cares about is not "how close is each predicted
 * dimension" but "if I design my box set from predicted dims instead of measuring every
 * SKU, how much of the waste and cost saving do I keep?" This designs a K=6 suite from
 * predicted dims for held-out real orders (SKUs never seen in training), then scores that
 * suite on the orders' TRUE dims against an oracle suite designed from true dims.
 */
import { DimRow, fitDimModel, predictDims, rowDim, rowsFromCompactOrders } from "./dimensionPredictor";
import { wastePerThousandOrders } from "./impactCalculator";
import { evaluateSuiteOnOrders, optimizeBoxSuite } from "./suiteOptimizer";
import { BoxSpec, DEFAULT_LDPE_GRAMS_PER_LITER, Order, PackingOptions } from "./types";

export type CompactOrder = {
  id: string;
  items: Array<[string, string, number, number, number, number]>;
};

export interface SuiteScore {
  packedOrders: number;
  wasteReductionPct: number; // 0..1 vs baseline suite
  ppwrReadyRate: number; // 0..1
  costUsd: number;
}

export interface DecisionLevelMetrics {
  heldOutOrders: number;
  heldOutSkusNeverSeen: number;
  baselinePpwrReadyRate: number;
  oracleTrueDims: SuiteScore;
  knnPredictedDims: SuiteScore & { wasteSavingRecovered: number; costSavingRecovered: number };
  categoryMedianDims: SuiteScore & { wasteSavingRecovered: number; costSavingRecovered: number };
}

export const DIM_EVAL_OPTIONS: PackingOptions = {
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

export function decisionLevelEval(
  mixed: CompactOrder[],
  multi: CompactOrder[],
  k = 9,
  heldOut = 400
): DecisionLevelMetrics {
  const evalRaw = multi.slice(0, heldOut);
  const evalSkus = new Set(evalRaw.flatMap((o) => o.items.map((i) => i[0])));
  const trainRows = rowsFromCompactOrders([...mixed, ...multi])
    .filter((r) => !evalSkus.has(r.sku))
    .map((r) => r.row);
  const model = fitDimModel(trainRows, k);

  // Naive comparison: every SKU gets its category's median dims
  const byCat = new Map<string, DimRow[]>();
  for (const r of trainRows) {
    const list = byCat.get(r[0]);
    if (list) list.push(r);
    else byCat.set(r[0], [r]);
  }
  const catMed = new Map<string, [number, number, number]>();
  for (const [cat, rs] of byCat) {
    const med = (i: number) => {
      const v = rs.map((r) => rowDim(r, i)).sort((a, b) => a - b);
      return v[Math.floor(v.length / 2)];
    };
    catMed.set(cat, [med(0), med(1), med(2)]);
  }

  const toOrders = (mode: "truth" | "knn" | "catMedian"): Order[] =>
    evalRaw.map((o) => ({
      orderId: o.id,
      items: o.items.map(([sku, category, l, w, h, weightLb]) => {
        if (mode === "truth") return { sku, category, lIn: l, wIn: w, hIn: h, weightLb };
        let d: { l: number; w: number; h: number };
        if (mode === "knn") {
          d = predictDims(model, category, weightLb, 0.5).dims;
        } else {
          const m = catMed.get(category) ?? [l, w, h];
          d = { l: m[0], w: m[1], h: m[2] };
        }
        return { sku, category, lIn: d.l, wIn: d.w, hIn: d.h, weightLb };
      }),
    }));

  const truth = toOrders("truth");
  const designSuite = (orders: Order[]): BoxSpec[] =>
    optimizeBoxSuite({
      orders,
      targetK: 6,
      options: DIM_EVAL_OPTIONS,
      computeFullPareto: false,
      seed: 20261221,
    }).optimizedSuite;
  const oracle = optimizeBoxSuite({
    orders: truth,
    targetK: 6,
    options: DIM_EVAL_OPTIONS,
    computeFullPareto: false,
    seed: 20261221,
  });

  const score = (suite: BoxSpec[]): SuiteScore => {
    const m = evaluateSuiteOnOrders(truth, suite, DIM_EVAL_OPTIONS).metrics;
    const r = wastePerThousandOrders(oracle.baselineMetrics, m);
    return {
      packedOrders: m.packedCount,
      wasteReductionPct: r.totalReductionPct,
      ppwrReadyRate: r.optimizedPpwrRate,
      costUsd: m.totalCostUsd,
    };
  };

  const oracleScore = score(oracle.optimizedSuite);
  const baseCost = oracle.baselineMetrics.totalCostUsd;
  const withRecovery = (s: SuiteScore) => ({
    ...s,
    wasteSavingRecovered:
      Math.round((s.wasteReductionPct / Math.max(1e-9, oracleScore.wasteReductionPct)) * 1000) / 1000,
    costSavingRecovered:
      Math.round(((baseCost - s.costUsd) / Math.max(1e-9, baseCost - oracleScore.costUsd)) * 1000) /
      1000,
  });

  return {
    heldOutOrders: truth.length,
    heldOutSkusNeverSeen: evalSkus.size,
    baselinePpwrReadyRate: oracle.baselineMetrics.ppwrComplianceRate,
    oracleTrueDims: oracleScore,
    knnPredictedDims: withRecovery(score(designSuite(toOrders("knn")))),
    categoryMedianDims: withRecovery(score(designSuite(toOrders("catMedian")))),
  };
}
