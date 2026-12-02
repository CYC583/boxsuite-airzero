import { beforeEach, describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import {
  DimModel,
  SkuFeatures,
  evaluateDimModel,
  fitDimModel,
  isTestSku,
  isValidationSku,
  predictDims,
  productGroupKey,
  rowsFromCompactOrders,
} from "@/engine/dimensionPredictor";
import {
  CompactOrder,
  FoldResult,
  decisionLevelFolds,
  evaluateFold,
  summarizeFolds,
} from "@/engine/dimModelEval";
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
    // Listing features (chosen on validation) improve on weight-only k-NN on unseen test SKUs
    expect(m.selectedFeatureWeight).toBeGreaterThan(0);
    expect(m.medianVolumeErrorFactor.knnFeatures).toBeLessThan(m.medianVolumeErrorFactor.knn);
    expect(m.sameBoxRate.knnFeatures).toBeGreaterThan(m.sameBoxRate.knn);
    expect(m.undersizeRate.knnFeatures).toBeLessThan(m.undersizeRate.knn);
    // Split conformal: calibrated on validation, coverage holds on unseen test SKUs
    expect(m.conformal.testCoverage).toBeGreaterThanOrEqual(1 - m.conformal.alpha - 0.02);
    // The published metrics are exactly what this code produces
    expect(served.metrics).toEqual(m);
  }, 120000); // 72-configuration validation search

  // The 25-fold decision-level test runs in chunks of 5 folds so no single test blocks the
  // worker for long (a 50 s synchronous run times out Vitest's worker RPC on slow CI hosts).
  describe("decision level: 25 held-out folds over all orders", () => {
    const m = () => served.metrics!;
    const cfg = () => ({
      k: m().selectedK,
      weightScaling: m().selectedWeightScaling,
      featureWeight: m().selectedFeatureWeight,
    });
    const wo = () => ({ ...m().weightOnly, featureWeight: 0 });
    const plan = decisionLevelFolds(mixed, multi, 400, 25);
    const results: FoldResult[] = [];
    for (let c = 0; c < 5; c++) {
      it(`folds ${c * 5 + 1}–${c * 5 + 5}`, () => {
        for (const evalRaw of plan.evalSets.slice(c * 5, c * 5 + 5)) {
          const f = evaluateFold(plan.all, evalRaw, cfg(), wo(), features);
          expect(f.knnPredictedDims.packedOrders).toBe(f.oracleTrueDims.packedOrders);
          results.push(f);
        }
      }, 120000);
    }
    it("keeps the saving, significantly above the category median, exactly as published", () => {
      const d = summarizeFolds(results, 400);
      expect(d.folds).toBe(25);
      // Design and oracle both optimise materials, the quantity scored: kept must stay below 100%
      expect(d.knnWasteSavingRecovered.lo).toBeGreaterThan(0.8);
      expect(d.knnWasteSavingRecovered.mean).toBeLessThan(1);
      expect(d.knnMinusCategoryMedian.lo).toBeGreaterThan(0); // significant at 95%
      const { foldResults: _a, ...pub } = served.decisionLevel!;
      const { foldResults: _b, ...now } = d;
      void _a;
      void _b;
      expect(pub).toEqual(now);
    });
  });

  it("reports the harder multi-item-only setup too, without overstating it", () => {
    const mm = served.metrics!;
    const c = { k: mm.selectedK, weightScaling: mm.selectedWeightScaling, featureWeight: mm.selectedFeatureWeight };
    const w = { ...mm.weightOnly, featureWeight: 0 };
    const plan = decisionLevelFolds(mixed, multi, 400, 7, undefined, "multi");
    const res = plan.evalSets.map((e) => evaluateFold(plan.all, e, c, w, features));
    const d = summarizeFolds(res, 400);
    expect(d.folds).toBe(7);
    expect(served.decisionLevelMultiOnly?.knnMinusCategoryMedian).toEqual(d.knnMinusCategoryMedian);
    expect(served.decisionLevelMultiOnly?.knnWasteSavingRecovered).toEqual(d.knnWasteSavingRecovered);
  }, 120000);

  it("matches the conclusions written in the UI and the writeup", () => {
    // If a retrain changes any of these, update MethodologyView + docs before updating this test
    const d = served.decisionLevel!;
    const mo = served.decisionLevelMultiOnly!;
    expect(d.knnMinusCategoryMedian.lo).toBeGreaterThan(0); // "significant at 95%"
    expect(d.knnMinusWeightOnly.lo).toBeLessThan(0); // "no measurable difference"
    expect(d.knnMinusWeightOnly.hi).toBeGreaterThan(0);
    expect(mo.knnMinusCategoryMedian.lo).toBeLessThan(0.02); // "borderline: lower bound near 0"
    expect(mo.knnMinusCategoryMedian.mean).toBeGreaterThan(0); // "+x pp on average"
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
