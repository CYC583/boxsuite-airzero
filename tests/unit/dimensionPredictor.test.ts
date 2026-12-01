import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import {
  DimModel,
  evaluateDimModel,
  fitDimModel,
  isTestSku,
  isValidationSku,
  predictDims,
  rowsFromCompactOrders,
} from "@/engine/dimensionPredictor";
import { CompactOrder, decisionLevelEval } from "@/engine/dimModelEval";
import { getCandidateCatalog } from "@/engine/boxCatalog";

const load = (f: string): CompactOrder[] =>
  JSON.parse(fs.readFileSync(path.resolve(process.cwd(), "public/data", f), "utf8"));

const mixed = load("olist-10k-mixed.json");
const multi = load("olist-3k-multi.json");
const all = rowsFromCompactOrders([...mixed, ...multi]);

describe("SKU Dimension Predictor (category + weight -> L×W×H)", () => {
  const served: DimModel = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), "public/data/dim-model.json"), "utf8")
  );

  it("uses leak-free test and validation splits", () => {
    const test = all.filter((r) => isTestSku(r.sku));
    const train = all.filter((r) => !isTestSku(r.sku));
    const val = train.filter((r) => isValidationSku(r.sku));
    expect(test.length / all.length).toBeGreaterThan(0.15);
    expect(test.length / all.length).toBeLessThan(0.25);
    expect(val.length / train.length).toBeGreaterThan(0.15);
    const testSkus = new Set(test.map((r) => r.sku));
    expect(train.some((r) => testSkus.has(r.sku))).toBe(false);
  });

  it("selects k on validation and beats both naive baselines on test", () => {
    const m = evaluateDimModel(all, getCandidateCatalog({}));
    expect(m.kSearch.map((x) => x.k)).toContain(m.selectedK);
    expect(m.testSkusWithStockBox).toBeGreaterThan(1000);
    expect(m.testSkusTotal).toBeGreaterThanOrEqual(m.testSkusWithStockBox);
    expect(m.medianVolumeErrorFactor.knn).toBeLessThan(m.medianVolumeErrorFactor.categoryMedian);
    expect(m.medianVolumeErrorFactor.categoryMedian).toBeLessThan(
      m.medianVolumeErrorFactor.globalMedian
    );
    expect(m.sameBoxRate.knn).toBeGreaterThan(m.sameBoxRate.categoryMedian);
    expect(m.undersizeRate.knn).toBeLessThan(m.undersizeRate.categoryMedian);
    // Split conformal: calibrated on validation, coverage holds on unseen test SKUs
    expect(m.conformal.testCoverage).toBeGreaterThanOrEqual(1 - m.conformal.alpha - 0.02);
    // The published metrics are exactly what this code produces
    expect(served.metrics).toEqual(m);
  });

  it("keeps most of the box-suite saving across random held-out folds", () => {
    const d = decisionLevelEval(
      mixed,
      multi,
      served.metrics!.selectedK,
      400,
      7,
      undefined,
      served.metrics!.selectedWeightScaling
    );
    expect(d.folds).toBe(7);
    for (const f of d.foldResults) {
      expect(f.knnPredictedDims.packedOrders).toBe(f.oracleTrueDims.packedOrders);
    }
    expect(d.knnWasteSavingRecovered.lo).toBeGreaterThan(0.7);
    expect(d.knnCostSavingRecovered.mean).toBeGreaterThan(0.95);
    expect(d.knnWasteSavingRecovered.hi - d.knnWasteSavingRecovered.lo).toBeLessThan(
      d.categoryMedianWasteSavingRecovered.hi - d.categoryMedianWasteSavingRecovered.lo
    );
    expect(served.decisionLevel?.knnWasteSavingRecovered).toEqual(d.knnWasteSavingRecovered);
  }, 60000); // 7 folds × 3 suite optimizations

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
    const fresh = fitDimModel(all.map((r) => r.row), served.k, served.weightScaling);
    expect(served.byCategory).toEqual(fresh.byCategory);
  });
});
