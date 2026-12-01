/**
 * Train & evaluate the SKU Dimension Predictor on the cleaned Olist benchmark.
 *
 *   npm run train:dims
 *
 * 1. SKU level: test = 20% of unique SKUs by hash; k and the conformal scale are chosen
 *    on a separate validation split of the training SKUs. Reports volume error, same-box
 *    rate and undersize rate vs. two naive baselines.
 * 2. Decision level: for 7 disjoint random folds of 400 held-out multi-item orders (their
 *    SKUs removed from training), design a K=6 box suite from *predicted* dims and score
 *    it on the *true* dims against a suite designed from true dims (the oracle).
 * 3. Writes the final model (trained on all SKUs) + metrics to public/data/dim-model.json.
 */
import fs from "fs";
import path from "path";
import { decisionLevelEval } from "../src/engine/dimModelEval";
import {
  DimModel,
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

  // 1. SKU level: k chosen on validation, conformal scale calibrated on validation,
  //    test SKUs scored once.
  const skuLevel = evaluateDimModel(all, getCandidateCatalog({}));

  // 2. Decision level: 7 disjoint random folds of 400 held-out orders, 95% t-intervals
  const decisionLevel = decisionLevelEval(
    mixed,
    multi,
    skuLevel.selectedK,
    400,
    7,
    undefined,
    skuLevel.selectedWeightScaling
  );

  // 3. Served model: all SKUs, selected k, conformal scale from the validation split.
  //    1-decimal points (~0.05" rounding) keep the lazily loaded payload small; the
  //    global pool is rebuilt in the browser from byCategory (see globalPool).
  const fitted = fitDimModel(all.map((r) => r.row), skuLevel.selectedK, skuLevel.selectedWeightScaling);
  const r1 = (pts: DimModel["global"]) =>
    pts.map((p) => p.map((x) => Math.round(x * 10) / 10) as [number, number, number, number]);
  const finalModel: DimModel = {
    ...fitted,
    byCategory: Object.fromEntries(
      Object.entries(fitted.byCategory).map(([c, pts]) => [c, r1(pts)])
    ),
    global: [],
    weightScaling: skuLevel.selectedWeightScaling,
    conformalScale: skuLevel.conformal.scale,
    metrics: skuLevel,
    decisionLevel: { ...decisionLevel, foldResults: decisionLevel.foldResults },
  };
  const out = path.join(DATA, "dim-model.json");
  fs.writeFileSync(out, JSON.stringify(finalModel));
  const { foldResults: _omit, ...summary } = decisionLevel;
  void _omit;
  console.log(JSON.stringify({ skuLevel, decisionLevel: summary }, null, 2));
  console.log(`Wrote ${out} (${(fs.statSync(out).size / 1024).toFixed(0)} KB)`);
}

main();
