/**
 * SKU Dimension Predictor — learned from real Olist product records.
 *
 * Problem: many small merchants know each product's category and shipping weight
 * (it is on every label) but have never measured L × W × H, so they cannot right-size
 * boxes. This module learns dims from (category, weight) using a category-conditioned
 * k-nearest-neighbour regressor in log-weight space. k is chosen on a validation split,
 * and a split-conformal scale factor (also fitted on validation) turns the median
 * prediction into a "conformal" prediction that covers the real item ≈90% of the time,
 * because an undersized box is worse than a slightly loose one.
 *
 * Pure functions only — trained offline by `scripts/train-dim-model.ts`, evaluated on a
 * held-out SKU split, and served to the browser as `public/data/dim-model.json`.
 */
import type { DecisionLevelMetrics } from "./dimModelEval";
import { BoxSpec, DimensionsIn } from "./types";

/** Training row: [category, weightLb, longest, middle, shortest] (dims sorted desc, inches) */
export type DimRow = [string, number, number, number, number];

type ModelPoint = [number, number, number, number];

export interface DimModel {
  version: 1;
  k: number;
  /** Per-category training points: [log(weightLb), longest, middle, shortest] sorted by log weight */
  byCategory: Record<string, ModelPoint[]>;
  /** Category-agnostic fallback pool (same layout) */
  global: ModelPoint[];
  /** Rescale neighbours by the cube root of the weight ratio (chosen on validation) */
  weightScaling?: boolean;
  /** Split-conformal multiplier on median dims for ≈(1 − alpha) coverage */
  conformalScale?: number;
  metrics?: DimModelMetrics;
  /** Suite designed from predicted vs true dims (see dimModelEval.ts) */
  decisionLevel?: DecisionLevelMetrics;
}

export interface DimPrediction {
  dims: DimensionsIn; // sorted: l >= w >= h
  neighbours: number;
  usedFallback: boolean;
}

type ModelKey = "globalMedian" | "categoryMedian" | "knn" | "knnConformal";

export interface DimModelMetrics {
  trainSkus: number;
  validationSkus: number;
  /** All held-out test SKUs */
  testSkusTotal: number;
  /** Test SKUs that fit some stock box (the box-choice metrics use these) */
  testSkusWithStockBox: number;
  categories: number;
  /** k and weight scaling chosen by median volume error on validation (test never consulted) */
  selectedK: number;
  selectedWeightScaling: boolean;
  kSearch: Array<{ k: number; weightScaling: boolean; validationVolumeErrorFactor: number }>;
  conformal: {
    alpha: number;
    scale: number;
    /** Share of all test SKUs whose real dims fit inside the conformal prediction */
    testCoverage: number;
    /** Marginal coverage only: spread across categories with >= 30 test SKUs */
    perCategory: { categories: number; minCoverage: number; maxCoverage: number };
  };
  /** exp(median |log(predVol / trueVol)|), e.g. 1.45 = typically within ×1.45 */
  medianVolumeErrorFactor: Record<ModelKey, number>;
  /** Share of test SKUs whose predicted dims pick the same smallest-fitting stock box */
  sameBoxRate: Record<ModelKey, number>;
  /** Share of test SKUs where a stock box was chosen but is too small for the real item */
  undersizeRate: Record<ModelKey, number>;
  /** Share of test SKUs where the prediction is larger than every stock box */
  noBoxRate: Record<ModelKey, number>;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Sorted dim i (0 = longest) of a training row, typed as number */
export function rowDim(r: DimRow, i: number): number {
  return i === 0 ? r[2] : i === 1 ? r[3] : r[4];
}

export function sortDimsDesc(l: number, w: number, h: number): [number, number, number] {
  const s = [l, w, h].sort((a, b) => b - a);
  return [s[0], s[1], s[2]];
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

/** FNV-1a hash of a string mapped to [0, 1) */
function hashUnit(key: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return (h % 1000) / 1000;
}

/** Deterministic train/test split by SKU id, so the split never leaks */
export function isTestSku(sku: string, testShare = 0.2): boolean {
  return hashUnit(sku) < testShare;
}

/** Second, independent split of the training SKUs into fit / validation */
export function isValidationSku(sku: string, valShare = 0.2): boolean {
  return hashUnit(`${sku}#validation`) < valShare;
}

export function fitDimModel(rows: DimRow[], k = 9, weightScaling = true): DimModel {
  const byCategory: Record<string, ModelPoint[]> = {};
  const global: ModelPoint[] = [];
  for (const [cat, wt, a, b, c] of rows) {
    const pt: ModelPoint = [round2(Math.log(Math.max(0.05, wt))), round2(a), round2(b), round2(c)];
    (byCategory[cat] ??= []).push(pt);
    global.push(pt);
  }
  for (const pts of Object.values(byCategory)) pts.sort((x, y) => x[0] - y[0]);
  global.sort((x, y) => x[0] - y[0]);
  return { version: 1, k, byCategory, global, weightScaling };
}

/** k nearest points by |Δ log weight| in a list already sorted by log weight */
function nearest(pts: ModelPoint[], lw: number, k: number): ModelPoint[] {
  let lo = 0;
  let hi = pts.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (pts[mid][0] < lw) lo = mid + 1;
    else hi = mid;
  }
  let left = lo - 1;
  let right = lo;
  const out: ModelPoint[] = [];
  while (out.length < k && (left >= 0 || right < pts.length)) {
    const dl = left >= 0 ? lw - pts[left][0] : Infinity;
    const dr = right < pts.length ? pts[right][0] - lw : Infinity;
    if (dl <= dr) out.push(pts[left--]);
    else out.push(pts[right++]);
  }
  return out;
}

const globalCache = new WeakMap<DimModel, ModelPoint[]>();
/** Served models omit `global` to halve payload; rebuild it once from the category pools */
function globalPool(model: DimModel): ModelPoint[] {
  if (model.global.length > 0) return model.global;
  let pool = globalCache.get(model);
  if (!pool) {
    pool = Object.values(model.byCategory).flat().sort((x, y) => x[0] - y[0]);
    globalCache.set(model, pool);
  }
  return pool;
}

/**
 * Predict sorted dims for one SKU. Each neighbour's dims are rescaled by the cube root of
 * the weight ratio (similar-density assumption), then the per-axis median is taken.
 * "conformal" multiplies by the calibrated scale so ≈90% of real items fit inside.
 */
export function predictDims(
  model: DimModel,
  category: string,
  weightLb: number,
  mode: "median" | "conformal" = "median"
): DimPrediction {
  if (!Number.isFinite(weightLb) || weightLb <= 0) {
    throw new Error("predictDims: weightLb must be a positive number");
  }
  const lw = Math.log(Math.max(0.05, weightLb));
  const pool = model.byCategory[category];
  const usedFallback = !pool || pool.length < Math.min(5, model.k);
  const nb = nearest(usedFallback ? globalPool(model) : pool, lw, model.k);
  const axes: number[][] = [[], [], []];
  for (const [nlw, a, b, c] of nb) {
    const scale = model.weightScaling === false ? 1 : Math.exp((lw - nlw) / 3);
    axes[0].push(a * scale);
    axes[1].push(b * scale);
    axes[2].push(c * scale);
  }
  const scale = mode === "conformal" ? (model.conformalScale ?? 1) : 1;
  const [l, w, h] = axes.map((v) => round2(quantile(v.sort((x, y) => x - y), 0.5) * scale));
  const [sl, sw, sh] = sortDimsDesc(l, w, h);
  return { dims: { l: sl, w: sw, h: sh }, neighbours: nb.length, usedFallback };
}

/** Smallest-volume stock box whose inner dims fit the (sorted) item dims; null if none */
export function smallestFittingBox(dims: DimensionsIn, boxes: BoxSpec[]): BoxSpec | null {
  const [a, b, c] = sortDimsDesc(dims.l, dims.w, dims.h);
  let best: BoxSpec | null = null;
  let bestVol = Infinity;
  for (const box of boxes) {
    const [x, y, z] = sortDimsDesc(box.innerDims.l, box.innerDims.w, box.innerDims.h);
    if (a <= x && b <= y && c <= z && x * y * z < bestVol) {
      bestVol = x * y * z;
      best = box;
    }
  }
  return best;
}

function fits(dims: [number, number, number], box: BoxSpec | null): boolean {
  if (!box) return false;
  const [x, y, z] = sortDimsDesc(box.innerDims.l, box.innerDims.w, box.innerDims.h);
  return dims[0] <= x && dims[1] <= y && dims[2] <= z;
}

/**
 * Smallest s such that the real sorted dims fit inside s × predicted sorted dims, per item.
 * Split conformal: the ⌈(n+1)(1−α)⌉-th smallest of these on a calibration set gives a
 * multiplier with ≥ 1−α marginal coverage on exchangeable new items.
 */
export function conformalScale(
  model: DimModel,
  calibration: DimRow[],
  alpha = 0.1
): number {
  const ratios = calibration
    .map(([cat, wt, a, b, c]) => {
      const d = predictDims(model, cat, wt, "median").dims;
      return Math.max(a / d.l, b / d.w, c / d.h);
    })
    .sort((x, y) => x - y);
  if (ratios.length === 0) return 1;
  const rank = Math.min(ratios.length, Math.ceil((ratios.length + 1) * (1 - alpha)));
  return Math.round(Math.max(1, ratios[rank - 1]) * 1000) / 1000;
}

/**
 * Leak-free evaluation. Test SKUs (hash split) are scored once at the end; k and the
 * conformal scale are chosen on a separate validation split of the training SKUs.
 * Compared against two naive baselines (global median dims, per-category median dims).
 */
export function evaluateDimModel(
  labelled: Array<{ sku: string; row: DimRow }>,
  boxes: BoxSpec[],
  kGrid: number[] = [5, 9, 15, 25, 40, 60],
  alpha = 0.1
): DimModelMetrics {
  const testRows = labelled.filter((r) => isTestSku(r.sku)).map((r) => r.row);
  const trainLabelled = labelled.filter((r) => !isTestSku(r.sku));
  const fitRows = trainLabelled.filter((r) => !isValidationSku(r.sku)).map((r) => r.row);
  const valRows = trainLabelled.filter((r) => isValidationSku(r.sku)).map((r) => r.row);
  const trainRows = trainLabelled.map((r) => r.row);

  const med = (v: number[]) => quantile([...v].sort((x, y) => x - y), 0.5);
  const volErrFactor = (pairs: Array<[number, number]>) =>
    Math.round(Math.exp(med(pairs.map(([p, t]) => Math.abs(Math.log(p / t))))) * 100) / 100;

  // 1. Hyper-parameter search (k × weight-scaling ablation) on validation only
  const kSearch = kGrid.flatMap((k) =>
    [true, false].map((weightScaling) => {
      const m: DimModel = { ...fitDimModel(fitRows, k), weightScaling };
      const pairs = valRows.map(([cat, wt, a, b, c]): [number, number] => {
        const d = predictDims(m, cat, wt, "median").dims;
        return [d.l * d.w * d.h, a * b * c];
      });
      return { k, weightScaling, validationVolumeErrorFactor: volErrFactor(pairs) };
    })
  );
  const best = kSearch.reduce((b, x) =>
    x.validationVolumeErrorFactor < b.validationVolumeErrorFactor ? x : b
  );
  const selectedK = best.k;
  const selectedWeightScaling = best.weightScaling;

  // 2. Conformal scale calibrated on validation with a model that never saw it
  const scale = conformalScale(
    { ...fitDimModel(fitRows, selectedK), weightScaling: selectedWeightScaling },
    valRows,
    alpha
  );

  // 3. Final model on all training SKUs, scored once on test
  const model: DimModel = {
    ...fitDimModel(trainRows, selectedK),
    weightScaling: selectedWeightScaling,
    conformalScale: scale,
  };
  const medDims = (rs: DimRow[]) =>
    [0, 1, 2].map((i) => med(rs.map((r) => rowDim(r, i)))) as [number, number, number];
  const globalMed = medDims(trainRows);
  const catRows: Record<string, DimRow[]> = {};
  for (const r of trainRows) (catRows[r[0]] ??= []).push(r);
  const catMed: Record<string, [number, number, number]> = {};
  for (const [cat, rs] of Object.entries(catRows)) catMed[cat] = medDims(rs);

  const keys: ModelKey[] = ["globalMedian", "categoryMedian", "knn", "knnConformal"];
  const zero = () => ({ globalMedian: 0, categoryMedian: 0, knn: 0, knnConformal: 0 });
  const volPairs: Record<ModelKey, Array<[number, number]>> = {
    globalMedian: [],
    categoryMedian: [],
    knn: [],
    knnConformal: [],
  };
  const same = zero();
  const under = zero();
  const noBox = zero();
  let covered = 0;
  let n = 0;
  const catCover: Record<string, [number, number]> = {};

  for (const [cat, wt, a, b, c] of testRows) {
    const truth: [number, number, number] = [a, b, c];
    const conf = predictDims(model, cat, wt, "conformal").dims;
    const isCovered = a <= conf.l && b <= conf.w && c <= conf.h;
    if (isCovered) covered++;
    const cc = (catCover[cat] ??= [0, 0]);
    cc[0] += isCovered ? 1 : 0;
    cc[1] += 1;
    const trueBox = smallestFittingBox({ l: a, w: b, h: c }, boxes);
    if (!trueBox) continue; // larger than every stock box: not a box-choice decision
    n++;
    const knn = predictDims(model, cat, wt, "median").dims;
    const preds: Record<ModelKey, [number, number, number]> = {
      globalMedian: globalMed,
      categoryMedian: catMed[cat] ?? globalMed,
      knn: [knn.l, knn.w, knn.h],
      knnConformal: [conf.l, conf.w, conf.h],
    };
    for (const key of keys) {
      const p = preds[key];
      volPairs[key].push([p[0] * p[1] * p[2], a * b * c]);
      const box = smallestFittingBox({ l: p[0], w: p[1], h: p[2] }, boxes);
      if (box?.id === trueBox.id) same[key]++;
      if (!box) noBox[key]++;
      else if (!fits(truth, box)) under[key]++;
    }
  }

  const rate = (x: number) => Math.round((x / Math.max(1, n)) * 1000) / 1000;
  const mapKeys = (f: (k: ModelKey) => number) =>
    Object.fromEntries(keys.map((k) => [k, f(k)])) as Record<ModelKey, number>;
  const r3 = (x: number) => Math.round(x * 1000) / 1000;
  const bigCats = Object.values(catCover)
    .filter(([, total]) => total >= 30)
    .map(([hit, total]) => hit / total);
  return {
    trainSkus: trainRows.length,
    validationSkus: valRows.length,
    testSkusTotal: testRows.length,
    testSkusWithStockBox: n,
    categories: Object.keys(model.byCategory).length,
    selectedK,
    selectedWeightScaling,
    kSearch,
    conformal: {
      alpha,
      scale,
      testCoverage: r3(covered / Math.max(1, testRows.length)),
      perCategory: {
        categories: bigCats.length,
        minCoverage: r3(bigCats.length ? Math.min(...bigCats) : 0),
        maxCoverage: r3(bigCats.length ? Math.max(...bigCats) : 0),
      },
    },
    medianVolumeErrorFactor: mapKeys((k) => volErrFactor(volPairs[k])),
    sameBoxRate: mapKeys((k) => rate(same[k])),
    undersizeRate: mapKeys((k) => rate(under[k])),
    noBoxRate: mapKeys((k) => rate(noBox[k])),
  };
}

/** Load Olist compact orders into unique-SKU training rows (dims sorted desc). */
export function rowsFromCompactOrders(
  orders: Array<{ items: Array<[string, string, number, number, number, number]> }>
): Array<{ sku: string; row: DimRow }> {
  const seen = new Map<string, DimRow>();
  for (const o of orders) {
    for (const [sku, cat, l, w, h, wt] of o.items) {
      if (seen.has(sku)) continue;
      const [a, b, c] = sortDimsDesc(l, w, h);
      seen.set(sku, [cat, wt, a, b, c]);
    }
  }
  return [...seen.entries()].map(([sku, row]) => ({ sku, row }));
}
