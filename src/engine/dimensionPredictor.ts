/**
 * SKU Dimension Predictor — learned from real Olist product records.
 *
 * Problem: many small merchants know each product's category and shipping weight
 * (it is on every label) but have never measured L × W × H, so they cannot right-size
 * boxes. This module learns dims from (category, weight) — plus, when available, three
 * currency-free listing features (product name length, description length, photo count)
 * that both Olist and a Shopify products export have — using a category-conditioned
 * k-nearest-neighbour regressor. k, weight scaling and the listing-feature weight are
 * chosen on a validation split (a feature weight of 0 is the weight-only model),
 * and a split-conformal scale factor (also fitted on validation) turns the median
 * prediction into a "conformal" prediction that covers the real item ≈90% of the time,
 * because an undersized box is worse than a slightly loose one.
 *
 * Pure functions only — trained offline by `scripts/train-dim-model.ts`, evaluated on a
 * held-out SKU split, and served to the browser as `public/data/dim-model.json`.
 */
import type { MeasureFirstMetrics } from "./dimModelEval";
import { BoxSpec, DimensionsIn } from "./types";

/** Training row: [category, weightLb, longest, middle, shortest] (dims sorted desc, inches) */
export type DimRow = [string, number, number, number, number];

/** Listing features: [name length, description length, photo count]; null = unknown */
export type SkuFeatures = [number | null, number | null, number | null];

/** [log(weightLb), longest, middle, shortest, ...standardised listing features (v2)] */
type ModelPoint = number[];

export interface DimModel {
  version: 1 | 2;
  k: number;
  /** v2: weight of the standardised listing features in the neighbour distance (0 = weight only) */
  featureWeight?: number;
  /** v2: mean / sd of log(1 + feature) on the training SKUs, and the sd of log weight */
  featureStats?: { mean: number[]; sd: number[]; weightSd: number };
  /** Per-category training points: [log(weightLb), longest, middle, shortest] sorted by log weight */
  byCategory: Record<string, ModelPoint[]>;
  /** Category-agnostic fallback pool (same layout) */
  global: ModelPoint[];
  /** Rescale neighbours by the cube root of the weight ratio (chosen on validation) */
  weightScaling?: boolean;
  /** Split-conformal multiplier on median dims for ≈(1 − alpha) coverage */
  conformalScale?: number;
  metrics?: DimModelMetrics;
  /** Per shop: box set designed with the top-N products measured and the rest estimated (dimModelEval.ts) */
  measureFirst?: MeasureFirstMetrics;
}

export interface DimPrediction {
  dims: DimensionsIn; // sorted: l >= w >= h
  neighbours: number;
  usedFallback: boolean;
}

type ModelKey = "globalMedian" | "categoryMedian" | "knn" | "knnFeatures" | "knnConformal";

/** The SKU-level metrics on one part of the test SKUs (see DimModelMetrics.noNearTwin) */
export interface NearTwinSubsetMetrics {
  /** Test SKUs in this part, and its share of all test SKUs */
  testSkus: number;
  shareOfTest: number;
  /** Those that fit some stock box; the three metrics below are over these, as in the main table */
  testSkusWithStockBox: number;
  medianVolumeErrorFactor: Record<"categoryMedian" | "knn" | "knnFeatures", number>;
  sameBoxRate: Record<"categoryMedian" | "knn" | "knnFeatures", number>;
  undersizeRate: Record<"categoryMedian" | "knn" | "knnFeatures", number>;
}

export interface DimModelMetrics {
  trainSkus: number;
  validationSkus: number;
  /** All held-out test SKUs */
  testSkusTotal: number;
  /** Test SKUs that fit some stock box (the box-choice metrics use these) */
  testSkusWithStockBox: number;
  categories: number;
  /** Served model: k, weight scaling and listing-feature weight chosen on validation (test never consulted) */
  selectedK: number;
  selectedWeightScaling: boolean;
  selectedFeatureWeight: number;
  /** Best weight-only configuration (feature weight 0), reported as the "knn" row */
  weightOnly: { k: number; weightScaling: boolean };
  kSearch: Array<{
    k: number;
    weightScaling: boolean;
    featureWeight: number;
    validationVolumeErrorFactor: number;
  }>;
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
  /**
   * The same metrics on the test SKUs that have no near-twin among the training SKUs, and on
   * those that have one. The split by product group only keeps exact duplicates (category +
   * weight + dims) on one side. A near-twin (hasNearTwin) is a training SKU of the same category
   * with the same three sorted dimensions at any weight, or with the same listing fingerprint
   * (name length, description length and photo count, all three known and equal): in practice
   * another variant of the same listing. The served model and the split are unchanged; this
   * only reports where the listing features' gain comes from.
   */
  noNearTwin: NearTwinSubsetMetrics;
  nearTwin: NearTwinSubsetMetrics;
}

// `+ 0` turns -0 into 0, so a model survives a JSON round trip unchanged
const round2 = (n: number) => Math.round(n * 100) / 100 + 0;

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

/**
 * Product group of a training row: category + weight + sorted dims. Olist lists many variants
 * of one product as separate SKUs with identical attributes; splitting by group (not SKU id)
 * keeps such "twins" on the same side, so a test SKU never has an identical twin in training.
 */
export function productGroupKey(row: DimRow): string {
  return row.join("|");
}

/**
 * Near-twin keys of a SKU: category + sorted dims (weight left out), and category + listing
 * fingerprint (null unless name length, description length and photo count are all known;
 * as in predictDims, an empty or zero value counts as unknown).
 */
export function nearTwinKeys(row: DimRow, features?: SkuFeatures | null): { dims: string; listing: string | null } {
  const known = !!features && features.every((v) => v !== null && v !== undefined && Number.isFinite(v) && v > 0);
  return {
    dims: `${row[0]}|${row[2]}|${row[3]}|${row[4]}`,
    listing: known ? `${row[0]}|${features!.join("|")}` : null,
  };
}

/**
 * For each SKU in `rows`: does `training` hold a near-twin, i.e. a SKU of the same category with
 * the same three sorted dimensions (any weight) or the same listing fingerprint?
 */
export function hasNearTwin(
  rows: DimRow[],
  features: Array<SkuFeatures | null | undefined>,
  training: DimRow[],
  trainingFeatures: Array<SkuFeatures | null | undefined>
): boolean[] {
  const dims = new Set<string>();
  const listings = new Set<string>();
  training.forEach((row, i) => {
    const k = nearTwinKeys(row, trainingFeatures[i]);
    dims.add(k.dims);
    if (k.listing !== null) listings.add(k.listing);
  });
  return rows.map((row, i) => {
    const k = nearTwinKeys(row, features[i]);
    return dims.has(k.dims) || (k.listing !== null && listings.has(k.listing));
  });
}

/** Deterministic train/test split by a key (the product group), so the split never leaks */
export function isTestSku(key: string, testShare = 0.2): boolean {
  return hashUnit(key) < testShare;
}

/** Second, independent split of the training groups into fit / validation */
export function isValidationSku(key: string, valShare = 0.2): boolean {
  return hashUnit(`${key}#validation`) < valShare;
}

const logW = (wt: number) => Math.log(Math.max(0.05, wt));
const lf = (x: number) => Math.log1p(x);
/** Standardised features are clamped to ±3 sd so an out-of-range value cannot dominate the distance */
const clampZ = (z: number) => Math.max(-3, Math.min(3, z));

function meanSd(xs: number[]): [number, number] {
  const n = Math.max(1, xs.length);
  const mean = xs.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(xs.reduce((a, x) => a + (x - mean) ** 2, 0) / n) || 1;
  return [mean, sd];
}

/**
 * Fit the model. With `features` (aligned with `rows`) and featureWeight > 0 the points also
 * carry standardised listing features (missing training values are imputed at the mean).
 */
export function fitDimModel(
  rows: DimRow[],
  k = 9,
  weightScaling = true,
  features?: Array<SkuFeatures | null | undefined>,
  featureWeight = 0
): DimModel {
  const useFeatures = !!features && featureWeight > 0;
  let featureStats: DimModel["featureStats"];
  if (useFeatures) {
    const mean: number[] = [];
    const sd: number[] = [];
    for (let j = 0; j < 3; j++) {
      const vals = features!
        .map((f) => f?.[j])
        .filter((v): v is number => v !== null && v !== undefined)
        .map(lf);
      const [m, s] = meanSd(vals);
      mean.push(round2(m));
      sd.push(Math.max(0.01, round2(s)));
    }
    const [, wsd] = meanSd(rows.map((r) => logW(r[1])));
    featureStats = { mean, sd, weightSd: Math.max(0.01, round2(wsd)) };
  }
  const byCategory: Record<string, ModelPoint[]> = {};
  const global: ModelPoint[] = [];
  rows.forEach(([cat, wt, a, b, c], i) => {
    const pt: ModelPoint = [round2(logW(wt)), round2(a), round2(b), round2(c)];
    if (featureStats) {
      const f = features![i];
      for (let j = 0; j < 3; j++) {
        const v = f?.[j];
        pt.push(
          v === null || v === undefined
            ? 0
            : round2(clampZ((lf(v) - featureStats.mean[j]) / featureStats.sd[j]))
        );
      }
    }
    (byCategory[cat] ??= []).push(pt);
    global.push(pt);
  });
  for (const pts of Object.values(byCategory)) pts.sort((x, y) => x[0] - y[0]);
  global.sort((x, y) => x[0] - y[0]);
  return useFeatures
    ? { version: 2, k, byCategory, global, weightScaling, featureWeight, featureStats }
    : { version: 1, k, byCategory, global, weightScaling };
}

/**
 * k nearest points by a weighted distance on standardised log weight and the listing
 * features the query actually has (unknown features are left out, not imputed).
 */
function nearestWithFeatures(
  pts: ModelPoint[],
  lw: number,
  zq: Array<number | null>,
  fw: number,
  weightSd: number,
  k: number
): ModelPoint[] {
  const scored = pts.map((p) => {
    let d = ((lw - p[0]) / weightSd) ** 2;
    for (let j = 0; j < zq.length; j++) {
      const z = zq[j];
      if (z !== null) d += fw * (z - (p[4 + j] ?? 0)) ** 2;
    }
    return [d, p] as const;
  });
  scored.sort((a, b) => a[0] - b[0]);
  return scored.slice(0, k).map(([, p]) => p);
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
  mode: "median" | "conformal" = "median",
  features?: SkuFeatures | null
): DimPrediction {
  if (!Number.isFinite(weightLb) || weightLb <= 0) {
    throw new Error("predictDims: weightLb must be a positive number");
  }
  const lw = Math.log(Math.max(0.05, weightLb));
  const pool = model.byCategory[category];
  const usedFallback = !pool || pool.length < Math.min(5, model.k);
  const stats = model.featureStats;
  const zq =
    stats && model.featureWeight && features
      ? features.map((v, j) =>
          v === null || v === undefined || !Number.isFinite(v) || v <= 0
            ? null
            : clampZ((lf(v) - stats.mean[j]) / stats.sd[j])
        )
      : null;
  const searchPool = usedFallback ? globalPool(model) : pool;
  const nb =
    zq && stats && zq.some((z) => z !== null)
      ? nearestWithFeatures(searchPool, lw, zq, model.featureWeight!, stats.weightSd, model.k)
      : nearest(searchPool, lw, model.k);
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
  alpha = 0.1,
  features?: Array<SkuFeatures | null | undefined>
): number {
  const ratios = calibration
    .map(([cat, wt, a, b, c], i) => {
      const d = predictDims(model, cat, wt, "median", features?.[i]).dims;
      return Math.max(a / d.l, b / d.w, c / d.h);
    })
    .sort((x, y) => x - y);
  if (ratios.length === 0) return 1;
  const rank = Math.min(ratios.length, Math.ceil((ratios.length + 1) * (1 - alpha)));
  return Math.round(Math.max(1, ratios[rank - 1]) * 1000) / 1000;
}

/**
 * Leak-free evaluation. Test SKUs (hash split by product group) are scored once at the end; k and the
 * conformal scale are chosen on a separate validation split of the training SKUs.
 * Compared against two naive baselines (global median dims, per-category median dims).
 */
export function evaluateDimModel(
  labelled: Array<{ sku: string; row: DimRow }>,
  boxes: BoxSpec[],
  kGrid: number[] = [5, 9, 15, 25, 40, 60],
  alpha = 0.1,
  featuresBySku?: Record<string, SkuFeatures>,
  featureWeightGrid: number[] = [0, 0.05, 0.1, 0.15, 0.25, 0.4]
): DimModelMetrics {
  type L = { sku: string; row: DimRow };
  const feat = (xs: L[]) => xs.map((r) => featuresBySku?.[r.sku] ?? null);
  const g = (r: L) => productGroupKey(r.row);
  const testL = labelled.filter((r) => isTestSku(g(r)));
  const trainL = labelled.filter((r) => !isTestSku(g(r)));
  const fitL = trainL.filter((r) => !isValidationSku(g(r)));
  const valL = trainL.filter((r) => isValidationSku(g(r)));
  const testRows = testL.map((r) => r.row);
  const fitRows = fitL.map((r) => r.row);
  const valRows = valL.map((r) => r.row);
  const trainRows = trainL.map((r) => r.row);
  const testF = feat(testL);
  const fitF = feat(fitL);
  const valF = feat(valL);
  const trainF = feat(trainL);
  const fwGrid = featuresBySku ? featureWeightGrid : [0];

  const med = (v: number[]) => quantile([...v].sort((x, y) => x - y), 0.5);
  const volErrFactor = (pairs: Array<[number, number]>) =>
    Math.round(Math.exp(med(pairs.map(([p, t]) => Math.abs(Math.log(p / t))))) * 100) / 100;
  const fit = (rows: DimRow[], f: Array<SkuFeatures | null>, k: number, ws: boolean, fw: number) =>
    fitDimModel(rows, k, ws, fw > 0 ? f : undefined, fw);

  // 1. Hyper-parameter search (k × weight scaling × listing-feature weight) on validation only
  const kSearch = kGrid.flatMap((k) =>
    [true, false].flatMap((weightScaling) =>
      fwGrid.map((featureWeight) => {
        const m = fit(fitRows, fitF, k, weightScaling, featureWeight);
        const pairs = valRows.map(([cat, wt, a, b, c], i): [number, number] => {
          const d = predictDims(m, cat, wt, "median", valF[i]).dims;
          return [d.l * d.w * d.h, a * b * c];
        });
        return { k, weightScaling, featureWeight, validationVolumeErrorFactor: volErrFactor(pairs) };
      })
    )
  );
  const argmin = (xs: typeof kSearch) =>
    xs.reduce((b, x) => (x.validationVolumeErrorFactor < b.validationVolumeErrorFactor ? x : b));
  const best = argmin(kSearch);
  const bestWeightOnly = argmin(kSearch.filter((x) => x.featureWeight === 0));

  // 2. Conformal scale calibrated on validation with a model that never saw it
  const scale = conformalScale(
    fit(fitRows, fitF, best.k, best.weightScaling, best.featureWeight),
    valRows,
    alpha,
    valF
  );

  // 3. Final models on all training SKUs, scored once on test
  const model: DimModel = {
    ...fit(trainRows, trainF, best.k, best.weightScaling, best.featureWeight),
    conformalScale: scale,
  };
  const weightOnlyModel = fit(trainRows, trainF, bestWeightOnly.k, bestWeightOnly.weightScaling, 0);
  const medDims = (rs: DimRow[]) =>
    [0, 1, 2].map((i) => med(rs.map((r) => rowDim(r, i)))) as [number, number, number];
  const globalMed = medDims(trainRows);
  const catRows: Record<string, DimRow[]> = {};
  for (const r of trainRows) (catRows[r[0]] ??= []).push(r);
  const catMed: Record<string, [number, number, number]> = {};
  for (const [cat, rs] of Object.entries(catRows)) catMed[cat] = medDims(rs);

  const keys: ModelKey[] = ["globalMedian", "categoryMedian", "knn", "knnFeatures", "knnConformal"];
  const zero = (): Record<ModelKey, number> => ({
    globalMedian: 0,
    categoryMedian: 0,
    knn: 0,
    knnFeatures: 0,
    knnConformal: 0,
  });
  const volPairs: Record<ModelKey, Array<[number, number]>> = {
    globalMedian: [],
    categoryMedian: [],
    knn: [],
    knnFeatures: [],
    knnConformal: [],
  };
  const same = zero();
  const under = zero();
  const noBox = zero();
  let covered = 0;
  let n = 0;
  const catCover: Record<string, [number, number]> = {};
  // The same counts, split by whether the test SKU has a near-twin in training (index 1) or not (0)
  const subsetKeys = ["categoryMedian", "knn", "knnFeatures"] as const;
  const twin = hasNearTwin(testRows, testF, trainRows, trainF);
  const subsets = [0, 1].map(() => ({
    skus: 0,
    n: 0,
    volPairs: { categoryMedian: [], knn: [], knnFeatures: [] } as Record<(typeof subsetKeys)[number], Array<[number, number]>>,
    same: { categoryMedian: 0, knn: 0, knnFeatures: 0 },
    under: { categoryMedian: 0, knn: 0, knnFeatures: 0 },
  }));

  testRows.forEach(([cat, wt, a, b, c], i) => {
    const truth: [number, number, number] = [a, b, c];
    const conf = predictDims(model, cat, wt, "conformal", testF[i]).dims;
    const isCovered = a <= conf.l && b <= conf.w && c <= conf.h;
    if (isCovered) covered++;
    const cc = (catCover[cat] ??= [0, 0]);
    cc[0] += isCovered ? 1 : 0;
    cc[1] += 1;
    const subset = subsets[twin[i] ? 1 : 0];
    subset.skus++;
    const trueBox = smallestFittingBox({ l: a, w: b, h: c }, boxes);
    if (!trueBox) return; // larger than every stock box: not a box-choice decision
    n++;
    subset.n++;
    const wOnly = predictDims(weightOnlyModel, cat, wt, "median").dims;
    const withF = predictDims(model, cat, wt, "median", testF[i]).dims;
    const preds: Record<ModelKey, [number, number, number]> = {
      globalMedian: globalMed,
      categoryMedian: catMed[cat] ?? globalMed,
      knn: [wOnly.l, wOnly.w, wOnly.h],
      knnFeatures: [withF.l, withF.w, withF.h],
      knnConformal: [conf.l, conf.w, conf.h],
    };
    for (const key of keys) {
      const p = preds[key];
      volPairs[key].push([p[0] * p[1] * p[2], a * b * c]);
      const box = smallestFittingBox({ l: p[0], w: p[1], h: p[2] }, boxes);
      if (box?.id === trueBox.id) same[key]++;
      if (!box) noBox[key]++;
      else if (!fits(truth, box)) under[key]++;
      if (key === "categoryMedian" || key === "knn" || key === "knnFeatures") {
        subset.volPairs[key].push([p[0] * p[1] * p[2], a * b * c]);
        if (box?.id === trueBox.id) subset.same[key]++;
        if (box && !fits(truth, box)) subset.under[key]++;
      }
    }
  });

  const rate = (x: number) => Math.round((x / Math.max(1, n)) * 1000) / 1000;
  const mapKeys = (f: (k: ModelKey) => number) =>
    Object.fromEntries(keys.map((k) => [k, f(k)])) as Record<ModelKey, number>;
  const r3 = (x: number) => Math.round(x * 1000) / 1000;
  const bigCats = Object.values(catCover)
    .filter(([, total]) => total >= 30)
    .map(([hit, total]) => hit / total);
  const subsetMetrics = (x: (typeof subsets)[number]): NearTwinSubsetMetrics => {
    const each = (f: (k: (typeof subsetKeys)[number]) => number) =>
      Object.fromEntries(subsetKeys.map((k) => [k, f(k)])) as Record<(typeof subsetKeys)[number], number>;
    return {
      testSkus: x.skus,
      shareOfTest: r3(x.skus / Math.max(1, testRows.length)),
      testSkusWithStockBox: x.n,
      medianVolumeErrorFactor: each((k) => volErrFactor(x.volPairs[k])),
      sameBoxRate: each((k) => r3(x.same[k] / Math.max(1, x.n))),
      undersizeRate: each((k) => r3(x.under[k] / Math.max(1, x.n))),
    };
  };
  return {
    trainSkus: trainRows.length,
    validationSkus: valRows.length,
    testSkusTotal: testRows.length,
    testSkusWithStockBox: n,
    categories: Object.keys(model.byCategory).length,
    selectedK: best.k,
    selectedWeightScaling: best.weightScaling,
    selectedFeatureWeight: best.featureWeight,
    weightOnly: { k: bestWeightOnly.k, weightScaling: bestWeightOnly.weightScaling },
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
    noNearTwin: subsetMetrics(subsets[0]),
    nearTwin: subsetMetrics(subsets[1]),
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
