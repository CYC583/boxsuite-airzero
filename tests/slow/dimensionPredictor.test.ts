import { beforeEach, describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import {
  DimModel,
  SkuFeatures,
  evaluateDimModel,
  fitDimModel,
  hasNearTwin,
  isTestSku,
  isValidationSku,
  predictDims,
  productGroupKey,
  rowsFromCompactOrders,
} from "@/engine/dimensionPredictor";
import {
  CompactOrder,
  MEASURE_FIRST_NS,
  ShopMeasureFirstResult,
  buildMeasureFirstContext,
  evaluateShopMeasureFirst,
  summarizeMeasureFirst,
} from "@/engine/dimModelEval";
import { shopsFromJson } from "@/engine/perSellerBenchmark";
import { getCandidateCatalog } from "@/engine/boxCatalog";

// These tests are CPU-bound for long stretches. Yield one I/O turn before each test so the
// Vitest worker can answer its RPC heartbeat (otherwise "Timeout calling onTaskUpdate").
beforeEach(() => new Promise<void>((resolve) => setImmediate(resolve)));

const load = (f: string): CompactOrder[] =>
  JSON.parse(fs.readFileSync(path.resolve(process.cwd(), "public/data", f), "utf8"));

const mixed = load("olist-10k-mixed.json");
const multi = load("olist-3k-multi.json");
const all = rowsFromCompactOrders([...mixed, ...multi]);
const features: Record<string, SkuFeatures> = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), "public/data/olist-sku-features.json"), "utf8")
).bySku;

describe("SKU Dimension Predictor (category + weight + listing features -> L×W×H)", () => {
  const served: DimModel = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), "public/data/dim-model.json"), "utf8")
  );

  it("splits by product group, so no test SKU has an identical twin in training", () => {
    const g = (r: (typeof all)[number]) => productGroupKey(r.row);
    const test = all.filter((r) => isTestSku(g(r)));
    const train = all.filter((r) => !isTestSku(g(r)));
    const val = train.filter((r) => isValidationSku(g(r)));
    expect(test.length / all.length).toBeGreaterThan(0.15);
    expect(test.length / all.length).toBeLessThan(0.25);
    expect(val.length / train.length).toBeGreaterThan(0.15);
    const testSkus = new Set(test.map((r) => r.sku));
    expect(train.some((r) => testSkus.has(r.sku))).toBe(false);
    // Same category + weight + dims (variant listings) never straddle the split
    const testGroups = new Set(test.map(g));
    expect(train.some((r) => testGroups.has(g(r)))).toBe(false);
    // ...and there are such twins in the data, so this matters
    expect(all.length - new Set(all.map(g)).size).toBeGreaterThan(100);
  });

  it("selects hyper-parameters on validation and beats weight-only k-NN and both baselines on test", () => {
    const m = evaluateDimModel(all, getCandidateCatalog({}), undefined, undefined, features);
    expect(m.kSearch.map((x) => x.k)).toContain(m.selectedK);
    expect(m.testSkusWithStockBox).toBeGreaterThan(1000);
    expect(m.testSkusTotal).toBeGreaterThanOrEqual(m.testSkusWithStockBox);
    expect(m.medianVolumeErrorFactor.knn).toBeLessThan(m.medianVolumeErrorFactor.categoryMedian);
    expect(m.medianVolumeErrorFactor.categoryMedian).toBeLessThan(
      m.medianVolumeErrorFactor.globalMedian
    );
    expect(m.sameBoxRate.knn).toBeGreaterThan(m.sameBoxRate.categoryMedian);
    expect(m.undersizeRate.knn).toBeLessThan(m.undersizeRate.categoryMedian);
    // Listing features (chosen on validation) improve on weight-only k-NN on unseen test SKUs.
    // The next test shows where that gain comes from: test SKUs with a near-twin in training.
    expect(m.selectedFeatureWeight).toBeGreaterThan(0);
    expect(m.medianVolumeErrorFactor.knnFeatures).toBeLessThan(m.medianVolumeErrorFactor.knn);
    expect(m.sameBoxRate.knnFeatures).toBeGreaterThan(m.sameBoxRate.knn);
    expect(m.undersizeRate.knnFeatures).toBeLessThan(m.undersizeRate.knn);
    // Split conformal: calibrated on validation, coverage holds on unseen test SKUs
    expect(m.conformal.testCoverage).toBeGreaterThanOrEqual(1 - m.conformal.alpha - 0.02);
    // The published metrics are exactly what this code produces
    expect(served.metrics).toEqual(m);
  }, 120000); // 72-configuration validation search

  it("listing features only help test SKUs that have a near-twin in training; on the other 55.5% they add nothing", () => {
    const m = served.metrics!; // the test above checks these equal a fresh evaluation
    const { noNearTwin: without, nearTwin: withTwin } = m;
    // The two parts are the whole test set, counted here independently of evaluateDimModel
    const g = (r: (typeof all)[number]) => productGroupKey(r.row);
    const test = all.filter((r) => isTestSku(g(r)));
    const train = all.filter((r) => !isTestSku(g(r)));
    const f = (xs: typeof all) => xs.map((r) => features[r.sku] ?? null);
    const twin = hasNearTwin(test.map((r) => r.row), f(test), train.map((r) => r.row), f(train));
    expect(twin.filter(Boolean).length).toBe(withTwin.testSkus);
    expect(without.testSkus + withTwin.testSkus).toBe(m.testSkusTotal);
    expect(without.testSkusWithStockBox + withTwin.testSkusWithStockBox).toBe(m.testSkusWithStockBox);
    // A near-twin shares the category and either all three sorted dims or the listing fingerprint
    const trainDims = new Set(train.map((r) => `${r.row[0]}|${r.row.slice(2).join("|")}`));
    const trainListings = new Set(train.map((r) => `${r.row[0]}|${(features[r.sku] ?? []).join("|")}`));
    test.forEach((r, i) => {
      const sameDims = trainDims.has(`${r.row[0]}|${r.row.slice(2).join("|")}`);
      const fp = features[r.sku];
      const sameListing = !!fp && fp.every((v) => v !== null) && trainListings.has(`${r.row[0]}|${fp.join("|")}`);
      expect(twin[i]).toBe(sameDims || sameListing);
    });

    // Published: 770 of 1,732 test SKUs (44.5%) have a near-twin, 962 (55.5%) do not
    expect([withTwin.testSkus, withTwin.shareOfTest, withTwin.testSkusWithStockBox]).toEqual([770, 0.445, 769]);
    expect([without.testSkus, without.shareOfTest, without.testSkusWithStockBox]).toEqual([962, 0.555, 948]);
    // No near-twin: category median ×2.08, weight-only k-NN ×1.61, k-NN + listing features ×1.63
    expect(without.medianVolumeErrorFactor).toEqual({ categoryMedian: 2.08, knn: 1.61, knnFeatures: 1.63 });
    expect(without.sameBoxRate).toEqual({ categoryMedian: 0.059, knn: 0.131, knnFeatures: 0.119 });
    expect(without.undersizeRate).toEqual({ categoryMedian: 0.611, knn: 0.573, knnFeatures: 0.577 });
    // With a near-twin: ×1.79, ×1.70, ×1.41; same box 15.3% → 33.0%
    expect(withTwin.medianVolumeErrorFactor).toEqual({ categoryMedian: 1.79, knn: 1.7, knnFeatures: 1.41 });
    expect(withTwin.sameBoxRate).toEqual({ categoryMedian: 0.111, knn: 0.153, knnFeatures: 0.33 });
    expect(withTwin.undersizeRate).toEqual({ categoryMedian: 0.56, knn: 0.514, knnFeatures: 0.364 });

    // The conclusion the write-up must carry. Without a near-twin the listing features are no
    // better than weight alone on any of the three measures (slightly worse on each); weight
    // still beats the category median. The whole per-SKU gain is on SKUs with a near-twin.
    expect(without.medianVolumeErrorFactor.knnFeatures).toBeGreaterThanOrEqual(without.medianVolumeErrorFactor.knn);
    expect(without.sameBoxRate.knnFeatures).toBeLessThanOrEqual(without.sameBoxRate.knn);
    expect(without.undersizeRate.knnFeatures).toBeGreaterThanOrEqual(without.undersizeRate.knn);
    expect(without.medianVolumeErrorFactor.knn).toBeLessThan(without.medianVolumeErrorFactor.categoryMedian);
    expect(withTwin.medianVolumeErrorFactor.knnFeatures).toBeLessThan(withTwin.medianVolumeErrorFactor.knn - 0.2);
    expect(withTwin.sameBoxRate.knnFeatures).toBeGreaterThan(2 * withTwin.sameBoxRate.knn);
  });

  // Per shop, leave-one-seller-out. Runs in chunks of 5 shops so no single test blocks the
  // worker for long (a long synchronous run times out Vitest's worker RPC on slow CI hosts).
  describe("decision level: measure the best sellers first, per shop", () => {
    const shops = shopsFromJson(
      JSON.parse(fs.readFileSync(path.resolve(process.cwd(), "data/olist-top-sellers.json"), "utf8"))
    );
    let ctx: ReturnType<typeof buildMeasureFirstContext> | undefined;
    const context = () => {
      const m = served.metrics!;
      ctx ??= buildMeasureFirstContext(
        [...mixed, ...multi],
        mixed,
        shops,
        features,
        { k: m.selectedK, weightScaling: m.selectedWeightScaling, featureWeight: m.selectedFeatureWeight },
        { ...m.weightOnly, featureWeight: 0 }
      );
      return ctx;
    };
    const results: ShopMeasureFirstResult[] = [];
    for (let c = 0; c < 5; c++) {
      it(`shops ${c * 5 + 1}–${c * 5 + 5}`, () => {
        for (const shop of shops.slice(c * 5, c * 5 + 5)) results.push(evaluateShopMeasureFirst(shop, context()));
      }, 120000);
    }
    it("reproduces the published per-shop results exactly", () => {
      expect(results.length).toBe(25);
      expect(served.measureFirst).toEqual(summarizeMeasureFirst(results));
    });
  });

  it("matches the conclusions written in the UI and the writeup", () => {
    // If a retrain changes any of these, update MethodologyView + docs before updating this test
    const mf = served.measureFirst!;
    expect(mf.shops).toBe(25);
    expect(mf.measured.map((x) => x.n)).toEqual([...MEASURE_FIRST_NS]);
    const at = (n: number) => mf.measured.find((x) => x.n === n)!;
    // The model alone, measuring nothing, is not better than a generic box set: never sell it so
    expect(mf.kept.modelOnly).toBeLessThan(mf.kept.genericSet);
    expect(mf.modelOnlyMinusGeneric.lo).toBeLessThan(0);
    // Measure the top 3 / top 5 sellers, model for the rest: ~96% kept, model adds a significant gain
    for (const n of [3, 5]) {
      expect(at(n).keptRestModel).toBeGreaterThan(0.95);
      expect(at(n).modelGain.lo).toBeGreaterThan(0); // "significant at 95%"
      expect(at(n).vsGeneric.lo).toBeGreaterThan(0);
      expect(at(n).keptRestGlobalMedian).toBeLessThan(0.8);
    }
    expect(at(1).modelGain.lo).toBeGreaterThan(0);
    // Two rules with no model do about as well: the model is never significantly better than
    // the category median or than copying the nearest measured product. The UI and the writeup
    // say so; if a retrain makes either significant, update them before this test.
    for (const x of mf.measured) {
      expect(x.vsCategoryMedian.lo).toBeLessThan(0);
      expect(x.vsNearestMeasured.lo).toBeLessThan(0);
    }
    expect(at(5).keptRestNearestMeasured).toBeGreaterThan(at(5).keptRestModel);
    expect(at(5).keptRestCategoryMedian).toBeGreaterThan(0.9);
  });

  it("serves a model whose predictions are sane and deterministic", () => {
    expect(served.global.length).toBe(0); // rebuilt lazily in the browser
    expect(served.k).toBe(served.metrics!.selectedK);
    expect(served.conformalScale).toBe(served.metrics!.conformal.scale);
    const a = predictDims(served, "health_beauty", 0.6);
    expect(predictDims(served, "health_beauty", 0.6)).toEqual(a);
    expect(a.dims.l).toBeGreaterThanOrEqual(a.dims.w);
    expect(a.dims.w).toBeGreaterThanOrEqual(a.dims.h);
    expect(a.dims.h).toBeGreaterThan(0);
    // Heavier item in the same category predicts a larger volume
    const heavy = predictDims(served, "health_beauty", 6);
    expect(heavy.dims.l * heavy.dims.w * heavy.dims.h).toBeGreaterThan(
      a.dims.l * a.dims.w * a.dims.h
    );
    // Conformal prediction is the median scaled up
    const c = predictDims(served, "health_beauty", 0.6, "conformal");
    expect(c.dims.l).toBeGreaterThan(a.dims.l);
    // Unknown category falls back to the global pool instead of failing
    expect(predictDims(served, "unknown_category_xyz", 1).usedFallback).toBe(true);
    // Invalid weight is rejected loudly, not silently
    expect(() => predictDims(served, "health_beauty", 0)).toThrow();
    // The served model is exactly the fitted one (no extra rounding), so every prediction
    // in the browser comes from the model whose metrics are published.
    const fresh = fitDimModel(
      all.map((r) => r.row),
      served.k,
      served.weightScaling,
      all.map((r) => features[r.sku] ?? null),
      served.featureWeight
    );
    expect(served.byCategory).toEqual(fresh.byCategory);
    expect(served.featureStats).toEqual(fresh.featureStats);
    // Listing features change the neighbours; without them the model falls back to weight only
    const short = predictDims(served, "health_beauty", 0.6, "median", [20, 150, 1]);
    const long = predictDims(served, "health_beauty", 0.6, "median", [60, 3000, 8]);
    expect(short.dims).not.toEqual(long.dims);
    expect(predictDims(served, "health_beauty", 0.6, "median", [null, null, null])).toEqual(a);
  });
});
