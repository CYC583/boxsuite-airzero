/**
 * Train & evaluate the SKU Dimension Predictor on the cleaned Olist benchmark.
 *
 *   npm run train:dims
 *
 * 1. SKU-level hold-out (20% of unique SKUs by hash): volume error, same-box rate and
 *    undersize rate vs. two naive baselines.
 * 2. Decision-level hold-out: design a K=6 box suite from *predicted* dims for 400 real
 *    multi-item orders whose SKUs were never seen in training, then evaluate that suite on
 *    the orders' *true* dims, versus a suite designed from true dims (the oracle).
 * 3. Writes the final model (trained on all SKUs) + metrics to public/data/dim-model.json.
 */
import fs from "fs";
import path from "path";
import { decisionLevelEval } from "../src/engine/dimModelEval";
import {
  DimModel,
  evaluateDimModel,
  fitDimModel,
  isTestSku,
  rowsFromCompactOrders,
} from "../src/engine/dimensionPredictor";
import { getCandidateCatalog } from "../src/engine/boxCatalog";

type Compact = { id: string; items: Array<[string, string, number, number, number, number]> };

const DATA = path.resolve(process.cwd(), "public/data");
const load = (f: string): Compact[] => JSON.parse(fs.readFileSync(path.join(DATA, f), "utf8"));
const K_NEIGHBOURS = 9;
const SAFETY_Q = 0.75;

function main() {
  const mixed = load("olist-10k-mixed.json");
  const multi = load("olist-3k-multi.json");
  const all = rowsFromCompactOrders([...mixed, ...multi]);
  const train = all.filter((r) => !isTestSku(r.sku)).map((r) => r.row);
  const test = all.filter((r) => isTestSku(r.sku)).map((r) => r.row);

  const skuLevel = evaluateDimModel(train, test, getCandidateCatalog({}), K_NEIGHBOURS, SAFETY_Q);
  const decisionLevel = decisionLevelEval(mixed, multi, K_NEIGHBOURS);

  // Serve 1-decimal points (~0.05" rounding) to keep the lazily loaded browser payload small
  const fitted = fitDimModel(all.map((r) => r.row), K_NEIGHBOURS);
  const r1 = (pts: DimModel["global"]) =>
    pts.map((p) => p.map((x) => Math.round(x * 10) / 10) as [number, number, number, number]);
  const finalModel: DimModel = {
    ...fitted,
    byCategory: Object.fromEntries(
      Object.entries(fitted.byCategory).map(([c, pts]) => [c, r1(pts)])
    ),
    global: [], // rebuilt in the browser from byCategory (see globalPool)
    metrics: skuLevel,
    decisionLevel,
  };
  const out = path.join(DATA, "dim-model.json");
  fs.writeFileSync(out, JSON.stringify(finalModel));
  console.log(JSON.stringify({ skuLevel, decisionLevel }, null, 2));
  console.log(`Wrote ${out} (${(fs.statSync(out).size / 1024).toFixed(0)} KB)`);
}

main();
