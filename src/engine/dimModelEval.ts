/**
 * Decision-level evaluation of the SKU Dimension Predictor.
 *
 * The question a merchant actually cares about is not "how close is each predicted
 * dimension" but "if I design my box set from predicted dims instead of measuring every
 * SKU, how much of the waste and cost saving do I keep?" This designs a K=6 suite from
 * predicted dims for held-out real orders (SKUs never seen in training), then scores that
 * suite on the orders' TRUE dims against an oracle suite designed from true dims.
 */
import {
  DimRow,
  SkuFeatures,
  fitDimModel,
  predictDims,
  productGroupKey,
  rowDim,
  rowsFromCompactOrders,
} from "./dimensionPredictor";
import { wastePerThousandOrders } from "./impactCalculator";
import {
  baselinePackingOptions,
  evaluateSuiteOnOrders,
  matchedComparison,
  optimizeBoxSuite,
} from "./suiteOptimizer";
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

export interface FoldResult {
  heldOutOrders: number;
  heldOutSkusNeverSeen: number;
  baselinePpwrReadyRate: number;
  oracleTrueDims: SuiteScore;
  /** The served model (listing features when they won on validation) */
  knnPredictedDims: SuiteScore & { wasteSavingRecovered: number; costSavingRecovered: number };
  /** Weight-only k-NN, for the ablation */
  weightOnlyKnnDims: SuiteScore & { wasteSavingRecovered: number; costSavingRecovered: number };
  categoryMedianDims: SuiteScore & { wasteSavingRecovered: number; costSavingRecovered: number };
}

/** Hyper-parameters of a size model, as chosen on the SKU-level validation split */
export interface ModelConfig {
  k: number;
  weightScaling: boolean;
  featureWeight: number;
}

/** Mean and 95% t-interval across folds */
export interface Interval {
  mean: number;
  lo: number;
  hi: number;
}

export interface DecisionLevelMetrics {
  folds: number;
  ordersPerFold: number;
  knnWasteSavingRecovered: Interval;
  weightOnlyWasteSavingRecovered: Interval;
  categoryMedianWasteSavingRecovered: Interval;
  /** Paired per-fold difference served model − category median (positive = model keeps more) */
  knnMinusCategoryMedian: Interval;
  /** Paired per-fold difference served model − weight-only k-NN (the listing-feature gain) */
  knnMinusWeightOnly: Interval;
  knnCostSavingRecovered: Interval;
  foldResults: FoldResult[];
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

// Two-sided 95% Student-t critical values by degrees of freedom (normal value only beyond 40)
const T95: Record<number, number> = {
  1: 12.706, 2: 4.303, 3: 3.182, 4: 2.776, 5: 2.571, 6: 2.447, 7: 2.365, 8: 2.306, 9: 2.262,
  10: 2.228, 11: 2.201, 12: 2.179, 13: 2.16, 14: 2.145, 15: 2.131, 16: 2.12, 17: 2.11,
  18: 2.101, 19: 2.093, 20: 2.086, 21: 2.08, 22: 2.074, 23: 2.069, 24: 2.064, 25: 2.06,
  26: 2.056, 27: 2.052, 28: 2.048, 29: 2.045, 30: 2.042, 40: 2.021,
};
const tCrit = (df: number) => T95[df] ?? (df < 40 ? T95[30] : 1.96);

export function interval(xs: number[]): Interval {
  const n = xs.length;
  const mean = xs.reduce((a, b) => a + b, 0) / Math.max(1, n);
  if (n < 2) return { mean, lo: mean, hi: mean };
  const sd = Math.sqrt(xs.reduce((a, x) => a + (x - mean) ** 2, 0) / (n - 1));
  const half = tCrit(n - 1) * (sd / Math.sqrt(n));
  const r = (x: number) => Math.round(x * 1000) / 1000;
  return { mean: r(mean), lo: r(mean - half), hi: r(mean + half) };
}

/** Deterministic seeded shuffle (Mulberry32) */
function shuffled<T>(arr: T[], seed: number): T[] {
  let s = seed >>> 0;
  const rnd = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** One held-out fold: the fold's SKUs are removed from training entirely */
export function evaluateFold(
  allOrders: CompactOrder[],
  evalRaw: CompactOrder[],
  served: ModelConfig,
  weightOnly: ModelConfig,
  featuresBySku?: Record<string, SkuFeatures>
): FoldResult {
  const evalSkus = new Set(evalRaw.flatMap((o) => o.items.map((i) => i[0])));
  // Remove the fold's SKUs and any identical "twin" products (same group) from training
  const evalGroups = new Set(rowsFromCompactOrders(evalRaw).map((r) => productGroupKey(r.row)));
  const trainL = rowsFromCompactOrders(allOrders).filter(
    (r) => !evalSkus.has(r.sku) && !evalGroups.has(productGroupKey(r.row))
  );
  const trainRows = trainL.map((r) => r.row);
  const trainF = trainL.map((r) => featuresBySku?.[r.sku] ?? null);
  const model = fitDimModel(
    trainRows,
    served.k,
    served.weightScaling,
    served.featureWeight > 0 ? trainF : undefined,
    served.featureWeight
  );
  const weightOnlyModel = fitDimModel(trainRows, weightOnly.k, weightOnly.weightScaling);

  // Naive comparison: every SKU gets its category's median dims (global median if unseen)
  const median = (rs: DimRow[], i: number) => {
    const v = rs.map((r) => rowDim(r, i)).sort((a, b) => a - b);
    return v[Math.floor(v.length / 2)];
  };
  const globalMed: [number, number, number] = [0, 1, 2].map((i) =>
    median(trainRows, i)
  ) as [number, number, number];
  const byCat = new Map<string, DimRow[]>();
  for (const r of trainRows) {
    const list = byCat.get(r[0]);
    if (list) list.push(r);
    else byCat.set(r[0], [r]);
  }
  const catMed = new Map<string, [number, number, number]>();
  for (const [cat, rs] of byCat) catMed.set(cat, [median(rs, 0), median(rs, 1), median(rs, 2)]);

  const toOrders = (mode: "truth" | "knn" | "weightOnly" | "catMedian"): Order[] =>
    evalRaw.map((o) => ({
      orderId: o.id,
      items: o.items.map(([sku, category, l, w, h, weightLb]) => {
        if (mode === "truth") return { sku, category, lIn: l, wIn: w, hIn: h, weightLb };
        let d: { l: number; w: number; h: number };
        if (mode === "knn") {
          d = predictDims(model, category, weightLb, "median", featuresBySku?.[sku]).dims;
        } else if (mode === "weightOnly") {
          d = predictDims(weightOnlyModel, category, weightLb, "median").dims;
        } else {
          const m = catMed.get(category) ?? globalMed;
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
  // Score every suite on the TRUE dims, over orders the oracle comparison covers
  const baselineResults = evaluateSuiteOnOrders(
    truth,
    oracle.baselineSuite,
    baselinePackingOptions(DIM_EVAL_OPTIONS)
  ).results;

  const score = (suite: BoxSpec[]): SuiteScore => {
    const res = evaluateSuiteOnOrders(truth, suite, DIM_EVAL_OPTIONS).results;
    const m = matchedComparison(baselineResults, res);
    const r = wastePerThousandOrders(m.baseline, m.optimized);
    return {
      packedOrders: m.coverage.packedByBoth,
      wasteReductionPct: r.totalReductionPct,
      ppwrReadyRate: r.optimizedPpwrRate,
      costUsd: m.optimized.totalCostUsd,
    };
  };
  const baseCostOn = (suite: BoxSpec[]) => {
    const res = evaluateSuiteOnOrders(truth, suite, DIM_EVAL_OPTIONS).results;
    return matchedComparison(baselineResults, res).baseline.totalCostUsd;
  };

  const oracleScore = score(oracle.optimizedSuite);
  const withRecovery = (suite: BoxSpec[]) => {
    const s = score(suite);
    const baseCost = baseCostOn(suite);
    const oracleSaving = baseCostOn(oracle.optimizedSuite) - oracleScore.costUsd;
    return {
      ...s,
      wasteSavingRecovered:
        Math.round((s.wasteReductionPct / Math.max(1e-9, oracleScore.wasteReductionPct)) * 1000) / 1000,
      costSavingRecovered:
        Math.round(((baseCost - s.costUsd) / Math.max(1e-9, oracleSaving)) * 1000) / 1000,
    };
  };

  return {
    heldOutOrders: truth.length,
    heldOutSkusNeverSeen: evalSkus.size,
    baselinePpwrReadyRate: matchedComparison(
      baselineResults,
      evaluateSuiteOnOrders(truth, oracle.optimizedSuite, DIM_EVAL_OPTIONS).results
    ).baseline.ppwrComplianceRate,
    oracleTrueDims: oracleScore,
    knnPredictedDims: withRecovery(designSuite(toOrders("knn"))),
    weightOnlyKnnDims: withRecovery(designSuite(toOrders("weightOnly"))),
    categoryMedianDims: withRecovery(designSuite(toOrders("catMedian"))),
  };
}

/**
 * Decision-level evaluation over many disjoint, randomly sampled folds of held-out orders
 * (all 13,000 benchmark orders, deduplicated), reported as mean with a 95% t-interval and
 * paired per-fold comparisons against weight-only k-NN and the category-median baseline.
 *
 * The folds' *evaluation* orders are disjoint, but their training sets overlap heavily
 * (each removes only its own orders' SKUs), so the folds are not fully independent and the
 * t-intervals should be read as somewhat optimistic.
 */
/** The disjoint evaluation folds used by decisionLevelEval (exposed so tests can run them in chunks) */
export function decisionLevelFolds(
  mixed: CompactOrder[],
  multi: CompactOrder[],
  ordersPerFold = 400,
  folds = 25,
  seed = 20261201,
  poolSource: "all" | "multi" = "all"
): { all: CompactOrder[]; evalSets: CompactOrder[][] } {
  const byId = new Map<string, CompactOrder>();
  for (const o of [...mixed, ...multi]) if (!byId.has(o.id)) byId.set(o.id, o);
  const all = [...byId.values()];
  const pool = shuffled(poolSource === "multi" ? multi : all, seed);
  const n = Math.min(folds, Math.floor(pool.length / ordersPerFold));
  const evalSets: CompactOrder[][] = [];
  for (let f = 0; f < n; f++) evalSets.push(pool.slice(f * ordersPerFold, (f + 1) * ordersPerFold));
  return { all, evalSets };
}

/** Mean, 95% t-intervals and paired differences over a set of fold results */
export function summarizeFolds(foldResults: FoldResult[], ordersPerFold: number): DecisionLevelMetrics {
  const waste = (pick: (r: FoldResult) => { wasteSavingRecovered: number }) =>
    foldResults.map((r) => pick(r).wasteSavingRecovered);
  const diff = (a: number[], b: number[]) => a.map((x, i) => x - b[i]);
  const servedW = waste((r) => r.knnPredictedDims);
  const weightW = waste((r) => r.weightOnlyKnnDims);
  const catW = waste((r) => r.categoryMedianDims);
  return {
    folds: foldResults.length,
    ordersPerFold,
    knnWasteSavingRecovered: interval(servedW),
    weightOnlyWasteSavingRecovered: interval(weightW),
    categoryMedianWasteSavingRecovered: interval(catW),
    knnMinusCategoryMedian: interval(diff(servedW, catW)),
    knnMinusWeightOnly: interval(diff(servedW, weightW)),
    knnCostSavingRecovered: interval(foldResults.map((r) => r.knnPredictedDims.costSavingRecovered)),
    foldResults,
  };
}

/**
 * Decision-level evaluation over many disjoint, randomly sampled folds of held-out orders
 * (all 13,000 benchmark orders, deduplicated), reported as mean with a 95% t-interval and
 * paired per-fold comparisons against weight-only k-NN and the category-median baseline.
 *
 * The folds' *evaluation* orders are disjoint, but their training sets overlap heavily
 * (each removes only its own orders' SKUs), so the folds are not fully independent and the
 * t-intervals should be read as somewhat optimistic.
 */
export function decisionLevelEval(
  mixed: CompactOrder[],
  multi: CompactOrder[],
  served: ModelConfig,
  weightOnly: ModelConfig,
  featuresBySku?: Record<string, SkuFeatures>,
  ordersPerFold = 400,
  folds = 25,
  seed = 20261201,
  /** "all": folds drawn from every order; "multi": only multi-item orders (the harder case) */
  poolSource: "all" | "multi" = "all"
): DecisionLevelMetrics {
  const { all, evalSets } = decisionLevelFolds(mixed, multi, ordersPerFold, folds, seed, poolSource);
  const foldResults = evalSets.map((evalRaw) =>
    evaluateFold(all, evalRaw, served, weightOnly, featuresBySku)
  );
  return summarizeFolds(foldResults, ordersPerFold);
}
