import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import {
  DimModel,
  evaluateDimModel,
  fitDimModel,
  isTestSku,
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
  it("uses a leak-free SKU split", () => {
    const test = all.filter((r) => isTestSku(r.sku));
    const train = all.filter((r) => !isTestSku(r.sku));
    expect(test.length / all.length).toBeGreaterThan(0.15);
    expect(test.length / all.length).toBeLessThan(0.25);
    const trainSkus = new Set(train.map((r) => r.sku));
    expect(test.some((r) => trainSkus.has(r.sku))).toBe(false);
  });

  it("beats both naive baselines on held-out SKUs", () => {
    const train = all.filter((r) => !isTestSku(r.sku)).map((r) => r.row);
    const test = all.filter((r) => isTestSku(r.sku)).map((r) => r.row);
    const m = evaluateDimModel(train, test, getCandidateCatalog({}), 9, 0.75);
    expect(m.testSkus).toBeGreaterThan(1000);
    expect(m.medianVolumeErrorFactor.knn).toBeLessThan(m.medianVolumeErrorFactor.categoryMedian);
    expect(m.medianVolumeErrorFactor.categoryMedian).toBeLessThan(
      m.medianVolumeErrorFactor.globalMedian
    );
    expect(m.sameBoxRate.knn).toBeGreaterThan(m.sameBoxRate.categoryMedian);
    // Safety quantile trades a little accuracy for far fewer too-small boxes
    expect(m.undersizeRate.knnSafe).toBeLessThan(m.undersizeRate.knn * 0.6);
  });

  it("keeps most of the box-suite saving when SKUs are never measured", () => {
    const d = decisionLevelEval(mixed, multi, 9, 400);
    expect(d.knnPredictedDims.packedOrders).toBe(d.oracleTrueDims.packedOrders);
    expect(d.knnPredictedDims.wasteSavingRecovered).toBeGreaterThan(0.85);
    expect(d.knnPredictedDims.costSavingRecovered).toBeGreaterThan(0.9);
    expect(d.knnPredictedDims.ppwrReadyRate).toBeGreaterThan(d.baselinePpwrReadyRate * 3);
  });

  it("serves a model whose predictions are sane and deterministic", () => {
    const served: DimModel = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), "public/data/dim-model.json"), "utf8")
    );
    expect(served.global.length).toBe(0); // rebuilt lazily in the browser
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
    // Unknown category falls back to the global pool instead of failing
    expect(predictDims(served, "unknown_category_xyz", 1).usedFallback).toBe(true);
    // Invalid weight is rejected loudly, not silently
    expect(() => predictDims(served, "health_beauty", 0)).toThrow();
    // Freshly fitted model agrees with the served one (only rounding differs)
    const fresh = predictDims(fitDimModel(all.map((r) => r.row), 9), "health_beauty", 0.6);
    expect(Math.abs(fresh.dims.l - a.dims.l)).toBeLessThan(0.3);
  });
});
