/**
 * Decision-level evaluation of the SKU size model, per shop: "measure your best sellers first,
 * let the model estimate the rest".
 *
 * The question a merchant cares about is not "how close is each predicted dimension" but "if I
 * design my box set without measuring every product, how much of the saving do I keep?". For
 * each of the 25 largest Olist sellers (data/olist-top-sellers.json):
 *
 *  - the seller's own products (and identical "twin" listings) are removed from the size
 *    model's training data, so every estimate is for products the model never saw;
 *  - a 6-size box set is designed from the seller's earlier half of orders, with each product's
 *    dims either measured (true) or estimated, and scored on the seller's later half with TRUE
 *    dims, against the same 4 stock sizes as the per-shop benchmark (US mode);
 *  - "kept" = mean saving / mean saving when every product is measured.
 *
 * Comparisons: a generic box set designed from other shops' orders (no shop data at all), one
 * median size for every product, the model alone (nothing measured), and the top-N products by
 * units shipped measured with the rest filled by the model or by one median size.
 *
 * An earlier version drew random folds of orders from the pooled 10,000-order sample. There a
 * box set designed with no size estimates at all kept as much as the model did (the pooled sample
 * is one population), so that test could not tell methods apart and was retired.
 */
import { APP_DEFAULT_OPTIONS } from "./benchmarkHeadline";
import { getSmbBaselineSuite } from "./boxCatalog";
import {
  DimRow,
  SkuFeatures,
  fitDimModel,
  predictDims,
  productGroupKey,
  rowsFromCompactOrders,
  sortDimsDesc,
} from "./dimensionPredictor";
import { wastePerThousandOrders } from "./impactCalculator";
import { SellerShop, spread } from "./perSellerBenchmark";
import {
  baselinePackingOptions,
  evaluateSuiteOnOrders,
  matchedComparison,
  optimizeBoxSuite,
} from "./suiteOptimizer";
import { BoxSpec, Order, OrderItem, PackingOptions } from "./types";

export type CompactOrder = {
  id: string;
  items: Array<[string, string, number, number, number, number]>;
};

/** Hyper-parameters of a size model, as chosen on the SKU-level validation split */
export interface ModelConfig {
  k: number;
  weightScaling: boolean;
  featureWeight: number;
}

/** Mean and 95% t-interval */
export interface Interval {
  mean: number;
  lo: number;
  hi: number;
}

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

/** How many best-selling products are measured, in the curve the app and docs report */
export const MEASURE_FIRST_NS = [1, 3, 5, 10, 20] as const;
/** Box sizes in the evaluated set (the app default) */
export const MEASURE_FIRST_K = 6;

const r4 = (x: number) => Math.round(x * 10000) / 10000 + 0;

export interface ShopMeasureFirstResult {
  seller: string;
  /** Distinct products in the design (earlier) half */
  skus: number;
  /** Packaging-mass reduction vs 4 stock sizes on the later half (0..1), by how dims were known */
  allMeasured: number;
  genericSet: number;
  globalMedian: number;
  modelOnly: number;
  weightOnlyModel: number;
  measured: Array<{
    n: number;
    /** Share of the design half's units these n products account for */
    unitShare: number;
    restGlobalMedian: number;
    restModel: number;
    /** Rest from the median size of their category in the training pool (no model) */
    restCategoryMedian: number;
    /** Rest copied from the measured product nearest in weight, scaled by the weight ratio (no model) */
    restNearestMeasured: number;
  }>;
}

export interface MeasureFirstMetrics {
  shops: number;
  boxSizes: number;
  medianSkus: number;
  /** Mean reduction with every product measured */
  allMeasuredMean: number;
  /** Mean saving / mean saving with every product measured */
  kept: { genericSet: number; globalMedian: number; modelOnly: number; weightOnlyModel: number };
  /** Paired per-shop difference model alone − generic set (positive = the model alone is better) */
  modelOnlyMinusGeneric: Interval & { shopsBetter: number };
  measured: Array<{
    n: number;
    medianUnitShare: number;
    keptRestGlobalMedian: number;
    keptRestModel: number;
    keptRestCategoryMedian: number;
    keptRestNearestMeasured: number;
    /** Paired per-shop difference rest-by-model − rest-by-median: what the model adds */
    modelGain: Interval & { shopsBetter: number };
    /** Paired per-shop difference rest-by-model − generic set */
    vsGeneric: Interval & { shopsBetter: number };
    /** Paired per-shop difference rest-by-model − rest-by-category-median (a baseline with no model) */
    vsCategoryMedian: Interval & { shopsBetter: number };
    /** Paired per-shop difference rest-by-model − rest-by-nearest-measured-product (no model) */
    vsNearestMeasured: Interval & { shopsBetter: number };
  }>;
  shopResults: ShopMeasureFirstResult[];
}

export interface MeasureFirstContext {
  /** Unique products from every order source; each shop removes its own before fitting */
  rows: Array<{ sku: string; row: DimRow }>;
  features: Record<string, SkuFeatures>;
  served: ModelConfig;
  weightOnly: ModelConfig;
  /** Designed on other shops' orders with true dims; contains none of the evaluated shops */
  genericSet: BoxSpec[];
  genericOrders: number;
  options: PackingOptions;
  stock: BoxSpec[];
}

const toCompact = (orders: Order[]): CompactOrder[] =>
  orders.map((o) => ({
    id: o.orderId,
    items: o.items.map((i) => [i.sku, i.category, i.lIn, i.wIn, i.hIn, i.weightLb]),
  }));

const fromCompact = (orders: CompactOrder[]): Order[] =>
  orders.map((o) => ({
    orderId: o.id,
    items: o.items.map(([sku, category, lIn, wIn, hIn, weightLb]) => ({ sku, category, lIn, wIn, hIn, weightLb })),
  }));

function designSet(orders: Order[], options: PackingOptions, stock: BoxSpec[]): BoxSpec[] {
  return optimizeBoxSuite({
    orders,
    targetK: MEASURE_FIRST_K,
    options,
    customBaselineSuite: stock,
    baselineMode: "same-features",
    computeFullPareto: false,
  }).optimizedSuite;
}

/**
 * Shared inputs: the training pool and the generic box set. `pooledForGeneric` is the order
 * sample the generic set is designed from (the 10,000 mixed orders); orders of the evaluated
 * shops, or holding any of their products, are dropped from it first.
 */
export function buildMeasureFirstContext(
  pooled: CompactOrder[],
  pooledForGeneric: CompactOrder[],
  shops: SellerShop[],
  features: Record<string, SkuFeatures>,
  served: ModelConfig,
  weightOnly: ModelConfig,
  options: PackingOptions = APP_DEFAULT_OPTIONS,
  stock: BoxSpec[] = getSmbBaselineSuite(options.boardGrade)
): MeasureFirstContext {
  const shopOrders = shops.flatMap((s) => s.orders);
  const rows = rowsFromCompactOrders([...pooled, ...toCompact(shopOrders)]);
  const shopIds = new Set(shopOrders.map((o) => o.orderId));
  const shopSkus = new Set(shopOrders.flatMap((o) => o.items.map((i) => i.sku)));
  const genericSource = fromCompact(
    pooledForGeneric.filter((o) => !shopIds.has(o.id) && !o.items.some((i) => shopSkus.has(i[0])))
  );
  if (genericSource.length === 0) throw new Error("buildMeasureFirstContext: no orders left for the generic set");
  return {
    rows,
    features,
    served,
    weightOnly,
    genericSet: designSet(genericSource, options, stock),
    genericOrders: genericSource.length,
    options,
    stock,
  };
}

/** One shop: design on its earlier half with dims measured / estimated, score on its later half */
export function evaluateShopMeasureFirst(shop: SellerShop, ctx: MeasureFirstContext): ShopMeasureFirstResult {
  const { options, stock, features } = ctx;
  const skus = new Set(shop.orders.flatMap((o) => o.items.map((i) => i.sku)));
  // The shop's products and any identical "twin" listings are unseen by the model
  const groups = new Set(ctx.rows.filter((r) => skus.has(r.sku)).map((r) => productGroupKey(r.row)));
  const train = ctx.rows.filter((r) => !skus.has(r.sku) && !groups.has(productGroupKey(r.row)));
  const trainRows = train.map((r) => r.row);
  const model = fitDimModel(
    trainRows,
    ctx.served.k,
    ctx.served.weightScaling,
    ctx.served.featureWeight > 0 ? train.map((r) => features[r.sku] ?? null) : undefined,
    ctx.served.featureWeight
  );
  const weightOnlyModel = fitDimModel(trainRows, ctx.weightOnly.k, ctx.weightOnly.weightScaling);
  const median = (i: number) => {
    const v = trainRows.map((r) => r[2 + i] as number).sort((a, b) => a - b);
    return v[Math.floor(v.length / 2)];
  };
  const globalMedian = [median(0), median(1), median(2)];
  // Category median: the same training pool, by category (5+ products), else the global median
  const byCategory = new Map<string, DimRow[]>();
  for (const r of trainRows) {
    const list = byCategory.get(r[0] as string);
    if (list) list.push(r);
    else byCategory.set(r[0] as string, [r]);
  }
  const categoryMedian = (category: string) => {
    const rs = byCategory.get(category);
    if (!rs || rs.length < 5) return globalMedian;
    return [0, 1, 2].map((i) => {
      const v = rs.map((r) => r[2 + i] as number).sort((a, b) => a - b);
      return v[Math.floor(v.length / 2)];
    });
  };

  const half = Math.floor(shop.orders.length / 2);
  const earlier = shop.orders.slice(0, half);
  const later = shop.orders.slice(half);
  const baseResults = evaluateSuiteOnOrders(later, stock, baselinePackingOptions(options, "same-features")).results;
  const score = (suite: BoxSpec[]) => {
    const m = matchedComparison(baseResults, evaluateSuiteOnOrders(later, suite, options).results);
    return r4(wastePerThousandOrders(m.baseline, m.optimized).totalReductionPct);
  };
  /** Earlier half with each item's dims from `dims` (null = keep the measured dims) */
  const designFrom = (dims: (it: OrderItem) => number[] | null) =>
    score(
      designSet(
        earlier.map((o) => ({
          ...o,
          items: o.items.map((it) => {
            const d = dims(it);
            if (!d) return it;
            const [l, w, h] = sortDimsDesc(d[0], d[1], d[2]);
            return { ...it, lIn: l, wIn: w, hIn: h };
          }),
        })),
        options,
        stock
      )
    );
  const byModel = (it: OrderItem) => {
    const d = predictDims(model, it.category, it.weightLb, "median", features[it.sku] ?? null).dims;
    return [d.l, d.w, d.h];
  };

  const units = new Map<string, number>();
  for (const it of earlier.flatMap((o) => o.items)) units.set(it.sku, (units.get(it.sku) ?? 0) + 1);
  const ranked = [...units.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const totalUnits = ranked.reduce((a, [, u]) => a + u, 0);

  return {
    seller: shop.seller,
    skus: units.size,
    allMeasured: designFrom(() => null),
    genericSet: score(ctx.genericSet),
    globalMedian: designFrom(() => globalMedian),
    modelOnly: designFrom(byModel),
    weightOnlyModel: designFrom((it) => {
      const d = predictDims(weightOnlyModel, it.category, it.weightLb, "median").dims;
      return [d.l, d.w, d.h];
    }),
    measured: MEASURE_FIRST_NS.map((n) => {
      const top = ranked.slice(0, n);
      const measured = new Set(top.map(([s]) => s));
      const measuredItems = [
        ...new Map(earlier.flatMap((o) => o.items).filter((it) => measured.has(it.sku)).map((it) => [it.sku, it])).values(),
      ];
      // Copy the measured product nearest in log weight, scaled by the cube root of the weight
      // ratio (clamped to 0.5–2): what a shop could do by hand, with no model
      const nearestMeasured = (it: OrderItem) => {
        let best = measuredItems[0];
        let bestGap = Infinity;
        for (const q of measuredItems) {
          const gap = Math.abs(Math.log(q.weightLb + 1e-3) - Math.log(it.weightLb + 1e-3));
          if (gap < bestGap) {
            bestGap = gap;
            best = q;
          }
        }
        const s = Math.min(2, Math.max(0.5, Math.cbrt((it.weightLb + 1e-3) / (best.weightLb + 1e-3))));
        return [best.lIn * s, best.wIn * s, best.hIn * s];
      };
      return {
        n,
        unitShare: r4(top.reduce((a, [, u]) => a + u, 0) / Math.max(1, totalUnits)),
        restGlobalMedian: designFrom((it) => (measured.has(it.sku) ? null : globalMedian)),
        restModel: designFrom((it) => (measured.has(it.sku) ? null : byModel(it))),
        restCategoryMedian: designFrom((it) => (measured.has(it.sku) ? null : categoryMedian(it.category))),
        restNearestMeasured: designFrom((it) => (measured.has(it.sku) ? null : nearestMeasured(it))),
      };
    }),
  };
}

const pairedDiff = (a: number[], b: number[]) => {
  const d = a.map((x, i) => x - b[i]);
  return { ...interval(d), shopsBetter: d.filter((x) => x > 1e-9).length };
};

/** Means, "kept" ratios and paired per-shop differences over the shops */
export function summarizeMeasureFirst(results: ShopMeasureFirstResult[]): MeasureFirstMetrics {
  if (results.length === 0) throw new Error("summarizeMeasureFirst: no shops");
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
  const col = (f: (r: ShopMeasureFirstResult) => number) => results.map(f);
  const all = col((r) => r.allMeasured);
  const allMean = mean(all);
  const kept = (v: number[]) => r4(mean(v) / allMean);
  const generic = col((r) => r.genericSet);
  const modelOnly = col((r) => r.modelOnly);
  return {
    shops: results.length,
    boxSizes: MEASURE_FIRST_K,
    medianSkus: spread(col((r) => r.skus)).median,
    allMeasuredMean: r4(allMean),
    kept: {
      genericSet: kept(generic),
      globalMedian: kept(col((r) => r.globalMedian)),
      modelOnly: kept(modelOnly),
      weightOnlyModel: kept(col((r) => r.weightOnlyModel)),
    },
    modelOnlyMinusGeneric: pairedDiff(modelOnly, generic),
    measured: MEASURE_FIRST_NS.map((n, j) => {
      const med = col((r) => r.measured[j].restGlobalMedian);
      const mod = col((r) => r.measured[j].restModel);
      const cat = col((r) => r.measured[j].restCategoryMedian);
      const near = col((r) => r.measured[j].restNearestMeasured);
      return {
        n,
        medianUnitShare: spread(col((r) => r.measured[j].unitShare)).median,
        keptRestGlobalMedian: kept(med),
        keptRestModel: kept(mod),
        keptRestCategoryMedian: kept(cat),
        keptRestNearestMeasured: kept(near),
        modelGain: pairedDiff(mod, med),
        vsGeneric: pairedDiff(mod, generic),
        vsCategoryMedian: pairedDiff(mod, cat),
        vsNearestMeasured: pairedDiff(mod, near),
      };
    }),
    shopResults: results,
  };
}
