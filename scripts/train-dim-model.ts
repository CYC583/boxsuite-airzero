/**
 * Train & evaluate the SKU Dimension Predictor on the cleaned Olist benchmark.
 *
 *   npm run train:dims
 *
 * 1. SKU level: test = 20% of product groups (category + weight + sorted dims, so variant
 *    listings with identical attributes never straddle train and test); k, weight scaling, the listing-feature
 *    weight (name / description length, photo count; 0 = weight only) and the conformal
 *    scale are chosen on a separate validation split of the training SKUs. Reports volume
 *    error, same-box rate and undersize rate vs. weight-only k-NN and two naive baselines,
 *    and the same three separately for test SKUs with and without a near-twin in training
 *    (same category and same sorted dims, or same listing fingerprint): the group split only
 *    removes exact duplicates, and the listing features' gain is on the SKUs with a near-twin.
 * 2. Decision level, per shop: for each of the 25 largest sellers (their products removed from
 *    training), design a 6-size box set from the earlier half of its orders with the top-N
 *    products measured and the rest estimated, and score it on the later half's true dims.
 * 3. Writes the final model (trained on all SKUs) + metrics to public/data/dim-model.json.
 */
import fs from "fs";
import path from "path";
import {
  buildMeasureFirstContext,
  evaluateShopMeasureFirst,
  summarizeMeasureFirst,
} from "../src/engine/dimModelEval";
import { shopsFromJson } from "../src/engine/perSellerBenchmark";
import {
  DimModel,
  SkuFeatures,
  evaluateDimModel,
  fitDimModel,
  rowsFromCompactOrders,
} from "../src/engine/dimensionPredictor";
import { getCandidateCatalog } from "../src/engine/boxCatalog";

type Compact = { id: string; items: Array<[string, string, number, number, number, number]> };

const DATA = path.resolve(process.cwd(), "public/data");
const load = (f: string): Compact[] => JSON.parse(fs.readFileSync(path.join(DATA, f), "utf8"));

function main() {
  const mixed = load("olist-10k-mixed.json");
  const multi = load("olist-3k-multi.json");
  const all = rowsFromCompactOrders([...mixed, ...multi]);
  // Listing features per SKU (npm run prepare:features)
  const features: Record<string, SkuFeatures> = JSON.parse(
    fs.readFileSync(path.join(DATA, "olist-sku-features.json"), "utf8")
  ).bySku;

  // 1. SKU level: hyper-parameters chosen on validation, conformal scale calibrated on
  //    validation, test SKUs scored once.
  const skuLevel = evaluateDimModel(all, getCandidateCatalog({}), undefined, undefined, features);

  // 2. Decision level, per shop (leave-one-seller-out)
  const served = {
    k: skuLevel.selectedK,
    weightScaling: skuLevel.selectedWeightScaling,
    featureWeight: skuLevel.selectedFeatureWeight,
  };
  const weightOnly = { ...skuLevel.weightOnly, featureWeight: 0 };
  const shops = shopsFromJson(
    JSON.parse(fs.readFileSync(path.resolve(process.cwd(), "data/olist-top-sellers.json"), "utf8"))
  );
  const ctx = buildMeasureFirstContext([...mixed, ...multi], mixed, shops, features, served, weightOnly);
  const measureFirst = summarizeMeasureFirst(shops.map((s) => evaluateShopMeasureFirst(s, ctx)));

  // 3. Served model: all SKUs, selected k, conformal scale from the validation split.
  //    Points are served exactly as fitted (2 decimals), so the browser runs the same model
  //    that was evaluated; the global pool is rebuilt in the browser from byCategory.
  const fitted = fitDimModel(
    all.map((r) => r.row),
    served.k,
    served.weightScaling,
    served.featureWeight > 0 ? all.map((r) => features[r.sku] ?? null) : undefined,
    served.featureWeight
  );
  const finalModel: DimModel = {
    ...fitted,
    byCategory: fitted.byCategory,
    global: [],
    weightScaling: skuLevel.selectedWeightScaling,
    conformalScale: skuLevel.conformal.scale,
    metrics: skuLevel,
    measureFirst,
  };
  const out = path.join(DATA, "dim-model.json");
  fs.writeFileSync(out, JSON.stringify(finalModel));
  const { shopResults: _omit, ...summary } = measureFirst;
  void _omit;
  console.log(
    JSON.stringify({ skuLevel, measureFirst: { genericOrders: ctx.genericOrders, ...summary } }, null, 2)
  );
  console.log(`Wrote ${out} (${(fs.statSync(out).size / 1024).toFixed(0)} KB)`);
}

main();
