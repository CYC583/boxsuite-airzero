/**
 * Reproduce every published headline number:
 *
 *   npm run benchmark
 *
 * Replays real Olist orders with the app's default settings (UPS, 0.5 cm padding, K = 6
 * vs. the 4-box stock set) on BOTH datasets, plus a K-matched (4 vs 4) comparison, and
 * runs the geometry verifier on every carton.
 */
import fs from "fs";
import path from "path";
import { APP_DEFAULT_OPTIONS, computeHeadline } from "../src/engine/benchmarkHeadline";
import { Order } from "../src/engine/types";

type Compact = { id: string; items: Array<[string, string, number, number, number, number]> };

function load(file: string): Order[] {
  const raw: Compact[] = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), "public/data", file), "utf8")
  );
  return raw.map((o) => ({
    orderId: o.id,
    items: o.items.map(([sku, category, lIn, wIn, hIn, weightLb]) => ({
      sku, category, lIn, wIn, hIn, weightLb,
    })),
  }));
}

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

function report(label: string, orders: Order[], k = 6) {
  const t0 = Date.now();
  const h = computeHeadline(orders, APP_DEFAULT_OPTIONS, k);
  const p = h.perThousand;
  console.log(`\n## ${label} — K = ${k} (${Date.now() - t0} ms)`);
  console.log(`Orders: ${h.ordersInput} · compared on ${h.coverage.packedByBoth} packable by both · unpackable: baseline ${h.coverage.unpackableByBaseline}, BoxSuite ${h.coverage.unpackableByOptimized}`);
  console.table({
    "Cardboard kg / 1,000 orders": { baseline: p.baselineBoardKg, boxsuite: p.optimizedBoardKg },
    "LDPE air pillow kg / 1,000 orders": { baseline: p.baselineLdpeKg, boxsuite: p.optimizedLdpeKg },
    "Total packaging kg / 1,000 orders": {
      baseline: Math.round((p.baselineBoardKg + p.baselineLdpeKg) * 10) / 10,
      boxsuite: Math.round((p.optimizedBoardKg + p.optimizedLdpeKg) * 10) / 10,
    },
    "Within PPWR 2030 50% cap": { baseline: pct(p.baselinePpwrRate), boxsuite: pct(p.optimizedPpwrRate) },
  });
  const a = h.annual;
  const materialCo2 = a.corrugatedCo2eSavedMT + a.ldpeCo2eSavedMT;
  console.log(`Total packaging mass: ${pct(p.totalReductionPct)} less · still over the 50% cap: ${pct(h.stillOverCapRate)}`);
  console.log(`Per 50,000 orders/yr: ${Math.round(a.totalPhysicalWasteSavedKg)} kg packaging · CO2e material ${materialCo2.toFixed(2)} t + freight (estimate) ${a.freightScope3Co2eSavedMT.toFixed(2)} t`);
  const usd = (x: number) => "$" + x.toFixed(2);
  console.log(
    `Avg empty space per order: ${pct(h.avgEmptySpace.baseline)} -> ${pct(h.avgEmptySpace.optimized)} · ` +
      `cost/order ${usd(h.costPerOrderUsd.baseline)} -> ${usd(h.costPerOrderUsd.optimized)}`
  );
  const sv = h.savingPerOrderUsd;
  console.log(
    `Saving per order: median ${usd(sv.median)} (IQR ${usd(sv.p25)}-${usd(sv.p75)}), ` +
      `${pct(sv.shareMoreExpensive)} of orders cost more`
  );
  console.log(`Geometry audit: ${h.geometry.cartonsChecked} cartons, ${h.geometry.cartonsInvalid} invalid · suite: ${h.suite.join(", ")}`);
  return h;
}

const multi = load("olist-3k-multi.json");
const mixed = load("olist-10k-mixed.json");
report("10,000 real mixed Olist orders (app default dataset)", mixed);
report("10,000 real mixed Olist orders, K-matched to the 4-box stock set", mixed, 4);
report("3,000 real multi-item Olist orders", multi);

// Path to the PPWR 2030 cap: what closes the remaining gap?
console.log("\n## Path to the 2030 cap (10,000 mixed orders)");
const scenarios: Array<[string, Partial<typeof APP_DEFAULT_OPTIONS>, number]> = [
  ["K = 6 (default)", {}, 6],
  ["K = 12", {}, 12],
  ["K = 12 + ship sturdy single items in own packaging (SIPP)", { enableSipp: true }, 12],
];
for (const [name, patch, k] of scenarios) {
  const h = computeHeadline(mixed, { ...APP_DEFAULT_OPTIONS, ...patch }, k);
  console.log(`${name}: within cap ${pct(h.perThousand.optimizedPpwrRate)}, packaging −${pct(h.perThousand.totalReductionPct)}`);
}
