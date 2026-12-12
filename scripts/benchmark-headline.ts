/**
 * Reproduce every published headline number:
 *
 *   npm run benchmark
 *
 * Headline (first two sections): like-for-like against 4 stock sizes — the stock boxes get the
 * same mailers and diagonal placement, only the sizes differ — in US mode (UPS, 0.5 cm padding,
 * K = 6) and EU mode (metric sizes, materials objective). Then the status-quo baseline (stock
 * boxes only), other stock sets, simple rules and a greedy-only ablation, the search checked
 * against every combination, stock ladders of 6 and 10 sizes, out-of-sample and sensitivity
 * checks; the geometry verifier runs on every carton.
 */
import fs from "fs";
import path from "path";
import {
  APP_DEFAULT_OPTIONS,
  EU_MODE_OPTIONS,
  compareWithStockSets,
  computeHeadline,
  savingAfterSwitchingCosts,
} from "../src/engine/benchmarkHeadline";
import { EPA_FACTORS, materialsCo2eMT } from "../src/engine/impactCalculator";
import {
  getEuStockSuite,
  getReviewerLadderSuite,
  getSmbBaselineSuite,
  getStockLadderSuite,
  getUsStockSuite,
} from "../src/engine/boxCatalog";
import { SearchVsRules, bestSimpleRule, searchOptimalityGap, searchVsSimpleRules } from "../src/engine/simpleRules";
import {
  SellerResult,
  Spread,
  benchmarkSellerVsStockSets,
  perSellerBenchmark,
  shopsFromJson,
  summarizeSellers,
} from "../src/engine/perSellerBenchmark";
import { BoxSpec, Order } from "../src/engine/types";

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
// Engine values are unrounded; round once here, the same way the app and docs do
const kg1 = (x: number) => x.toFixed(1);
// Signed mass change: a heavier BoxSuite set prints as +x% instead of being hidden as 0
const change = (x: number) => (x >= 0 ? `−${pct(x)}` : `+${pct(-x)} (heavier)`);

function report(
  label: string,
  orders: Order[],
  k = 6,
  options = APP_DEFAULT_OPTIONS,
  baselineMode: "status-quo" | "same-features" = "status-quo",
  baselineSuite?: ReturnType<typeof getEuStockSuite>
) {
  const t0 = Date.now();
  const h = computeHeadline(orders, options, k, 50000, baselineMode, baselineSuite);
  const p = h.perThousand;
  console.log(`\n## ${label} — K = ${k} (${Date.now() - t0} ms)`);
  console.log(`Orders: ${h.ordersInput} · compared on ${h.coverage.packedByBoth} packable by both · unpackable: baseline ${h.coverage.unpackableByBaseline}, BoxSuite ${h.coverage.unpackableByOptimized}`);
  console.table({
    "Cardboard kg / 1,000 orders": { baseline: kg1(p.baselineBoardKg), boxsuite: kg1(p.optimizedBoardKg) },
    "LDPE air pillow kg / 1,000 orders": { baseline: kg1(p.baselineLdpeKg), boxsuite: kg1(p.optimizedLdpeKg) },
    "Total packaging kg / 1,000 orders": {
      baseline: kg1(p.baselineBoardKg + p.baselineLdpeKg),
      boxsuite: kg1(p.optimizedBoardKg + p.optimizedLdpeKg),
    },
    "Within PPWR 2030 50% cap": { baseline: pct(p.baselinePpwrRate), boxsuite: pct(p.optimizedPpwrRate) },
  });
  const a = h.annual;
  const materialCo2 = a.corrugatedCo2eSavedMT + a.ldpeCo2eSavedMT;
  console.log(`Void to fill: ${Math.round(p.baselineVoidLiters)} -> ${Math.round(p.optimizedVoidLiters)} L / 1,000 orders (−${pct(1 - p.optimizedVoidLiters / p.baselineVoidLiters)}, any fill material)`);
  console.log(`Total packaging mass: ${change(p.totalReductionPct)} · still over the 50% cap: ${pct(h.stillOverCapRate)}`);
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
  const cd = h.costDetail;
  console.log(
    `Cost model detail (Zone-5 approximation): median cost/order ${usd(cd.medianBaselineUsd)} -> ${usd(cd.medianOptimizedUsd)} · ` +
      `orders hitting the Additional Handling Surcharge ${pct(cd.baselineAhsShare)} -> ${pct(cd.optimizedAhsShare)}`
  );
  if (a.co2eFactorSet === "eu-lca") {
    // EU factor set (FEFCO board, Plastics Europe LDPE): no US recycled/landfilled range applies
    const warm = materialsCo2eMT(a.boardSavedKg, a.ldpeSavedKg, "us-epa-warm");
    console.log(
      `Materials CO2e, EU factors: board ${Math.round(a.boardSavedKg)} kg → ${a.corrugatedCo2eSavedMT.toFixed(2)} t + ` +
        `LDPE ${Math.round(a.ldpeSavedKg)} kg → ${a.ldpeCo2eSavedMT.toFixed(2)} t (US WARM on the same masses: ${(warm.corrugatedMT + warm.ldpeMT).toFixed(2)} t)`
    );
  } else {
  // CO2e range for board: avoided box would otherwise be recycled (2.44, used) or landfilled (5.76)
  const boardUpper = a.corrugatedCo2eSavedMT * (EPA_FACTORS.corrugatedAvoidedUpperMTPerShortTon / EPA_FACTORS.corrugatedAvoidedMTPerShortTon);
  console.log(
    `Materials CO2e range: ${materialCo2.toFixed(1)} t (avoided boxes would have been recycled, used) to ` +
      `${(boardUpper + a.ldpeCo2eSavedMT).toFixed(1)} t (would have been landfilled)`
  );
  // Weighted by the US corrugated-box recycling rate (US EPA Facts & Figures: 96.5% in 2018)
  const r = 0.965;
  const boardWeighted =
    a.corrugatedCo2eSavedMT *
    ((r * EPA_FACTORS.corrugatedAvoidedMTPerShortTon + (1 - r) * EPA_FACTORS.corrugatedAvoidedUpperMTPerShortTon) /
      EPA_FACTORS.corrugatedAvoidedMTPerShortTon);
  console.log(`Materials CO2e at the US 96.5% box recycling rate: ${(boardWeighted + a.ldpeCo2eSavedMT).toFixed(1)} t`);
  }
  const cuts = h.multiDepthCutsPerThousand;
  console.log(`Multi-depth cut-downs: ${cuts} per 1,000 orders → at 20 s each, ${(cuts * 20 / 3600).toFixed(1)} labour hours per 1,000 orders`);
  console.log(`Geometry audit: ${h.geometry.cartonsChecked} cartons, ${h.geometry.cartonsInvalid} invalid · ${h.geometry.ordersChecked} orders checked for item conservation + size, ${h.geometry.ordersInvalid} invalid · suite: ${h.suite.join(", ")}`);
  return h;
}

const multi = load("olist-3k-multi.json");
const mixed = load("olist-10k-mixed.json");
const singleShare = mixed.filter((o) => o.items.length === 1).length / mixed.length;
console.log(`10,000 mixed orders: ${pct(singleShare)} single-item, ${pct(1 - singleShare)} multi-item`);
// Headline numbers: like-for-like against 4 stock sizes (the stock boxes get the same mailers and
// diagonal placement; only the sizes and multi-depth differ). Every headline figure below — mass,
// plastic, empty space, the 50% cap, the yearly kg and CO2e — comes from this one comparison.
const usHeadline = report("HEADLINE US — like-for-like vs. 4 stock sizes", mixed, 6, APP_DEFAULT_OPTIONS, "same-features");
// Switching costs the rate model leaves out (US mode). Public prices, opened 8 Dec 2026:
// Uline multi-depth vs. plain box of the same size at 500 units, +$0.17 (12×10×8) to +$0.51
// (16×12×12); BLS OEWS May 2025 median wage, hand packers (53-7064), $17.44/h; the only public
// custom-size price found, Packwire printed white 12×10×8 at 500 units $4.28 vs. Uline stock $1.02.
console.log("\n## US switching costs (box premiums and cut-down labour, not in the rate model)");
const switchLine = (
  name: string,
  h: ReturnType<typeof computeHeadline>,
  mdPremium: number,
  customPremium: number,
  cutDownSeconds = 20
) => {
  const r = savingAfterSwitchingCosts(h, {
    multiDepthPremiumUsd: mdPremium,
    customPremiumUsd: customPremium,
    cutDownSeconds,
    wageUsdPerHour: 17.44,
  });
  console.log(
    `${name}: packaging ${change(h.perThousand.totalReductionPct)} · saving per order median $${r.medianUsd.toFixed(2)}, ` +
      `${pct(r.shareMoreExpensive)} of orders cost more (extra cost $${r.extraPerOrderUsd.toFixed(2)} per order)`
  );
};
const offShelf = computeHeadline(mixed, { ...APP_DEFAULT_OPTIONS, enableDimSafe: false, enableMultiDepth: false }, 6, 50000, "same-features");
const offShelfMd = computeHeadline(mixed, { ...APP_DEFAULT_OPTIONS, enableDimSafe: false }, 6, 50000, "same-features");
switchLine("Phase 1, off-the-shelf sizes only", offShelf, 0, 0);
switchLine("Phase 2, + pre-scored stock boxes (+$0.51 each, 20 s cut-down)", offShelfMd, 0.51, 0);
switchLine("Default set, rate model only", usHeadline, 0, 0, 0);
switchLine("Default set, + multi-depth premium $0.51 and cut-down labour", usHeadline, 0.51, 0);
switchLine("Default set, + custom-size premium $3.26 (printed white, Packwire)", usHeadline, 0.51, 3.26);
report("HEADLINE EU — like-for-like vs. 4 metric stock sizes", mixed, 6, EU_MODE_OPTIONS, "same-features", getEuStockSuite(4));
// Does the search add anything over simple rules? Same candidates and packing features for every
// set; compared on the orders every set can pack. The numbers also feed docs/charts/.
const ruleRow = (r: SearchVsRules["atDefaultK"]["rows"][number], usd: boolean) =>
  `${r.name.padEnd(38)} total ${kg1(r.totalKg).padStart(6)} kg (board ${kg1(r.boardKg)} + LDPE ${kg1(r.ldpeKg)}) · ` +
  `within cap ${pct(r.withinCapRate)} · cut-downs ${Math.round(r.cutDownsPerThousand)} / 1,000` +
  (usd ? ` · $${r.costUsdPerOrder.toFixed(2)} / order` : "");
const searchVsRules: Record<string, SearchVsRules> = {};
for (const [mode, options, stock, metric] of [
  ["US", APP_DEFAULT_OPTIONS, getSmbBaselineSuite(APP_DEFAULT_OPTIONS.boardGrade), false],
  ["EU", EU_MODE_OPTIONS, getEuStockSuite(4), true],
] as const) {
  const r = searchVsSimpleRules(mixed, options, stock, metric);
  searchVsRules[mode] = r;
  console.log(`\n## ${mode}: search vs. simple rules, per 1,000 orders (${r.atDefaultK.comparedOrders} orders every set can pack)`);
  for (const row of r.atDefaultK.rows) console.log(ruleRow(row, mode === "US"));
  const [stock4, , rule6, search6, volume6, greedy6, volObj6, massObj6, boardMass6] = r.atDefaultK.rows;
  console.log(
    `Search vs. most-used rule at K = 6: packaging ${change(1 - search6.totalKg / rule6.totalKg)}; ` +
      `vs. most-used by board mass (the best simple rule at K = 6): ${change(1 - search6.totalKg / boardMass6.totalKg)}; ` +
      `vs. volume-quantile rule: ${change(1 - search6.totalKg / volume6.totalKg)}; ` +
      `vs. 4 stock sizes: ${change(1 - search6.totalKg / stock4.totalKg)}; ` +
      `vs. its own greedy step alone (no swaps): ${change(1 - search6.totalKg / greedy6.totalKg)}`
  );
  console.log(
    `Same search, plain objectives at K = 6: box-volume ${change(1 - search6.totalKg / volObj6.totalKg)} ` +
      `(cap ${pct(volObj6.withinCapRate)} vs. ${pct(search6.withinCapRate)}), packaging-mass ${change(1 - search6.totalKg / massObj6.totalKg)} ` +
      `(cap ${pct(massObj6.withinCapRate)}); BoxSuite's weighted objective vs. each`
  );
  for (const p of r.byK) {
    console.log(
      `K = ${String(p.k).padStart(2)}: most-used ${kg1(p.rule.totalKg).padStart(6)} kg, cap ${pct(p.rule.withinCapRate)} · ` +
        `volume-quantile ${kg1(p.volumeRule.totalKg).padStart(6)} kg · ` +
        `greedy only ${kg1(p.greedyOnly.totalKg).padStart(6)} kg, cap ${pct(p.greedyOnly.withinCapRate)} · ` +
        `search ${kg1(p.search.totalKg).padStart(6)} kg, cap ${pct(p.search.withinCapRate)} · ` +
        `search vs. most-used ${change(1 - p.search.totalKg / p.rule.totalKg)}, vs. greedy only ${change(1 - p.search.totalKg / p.greedyOnly.totalKg)}`
    );
    const obj = (name: string, x: typeof p.search) =>
      `${name} ${kg1(x.totalKg)} kg, LDPE ${kg1(x.ldpeKg)}, cap ${pct(x.withinCapRate)}` +
      (mode === "US" ? `, $${x.costUsdPerOrder.toFixed(2)}` : "");
    console.log(
      `        objectives: ${obj("weighted", p.search)} · ${obj("box-volume", p.volumeObjective)} · ${obj("packaging-mass", p.massObjective)}`
    );
    const best = bestSimpleRule(p);
    console.log(
      `        most-used by board mass ${kg1(p.boardMassRule.totalKg)} kg, cap ${pct(p.boardMassRule.withinCapRate)} · ` +
        `search vs. it ${change(1 - p.search.totalKg / p.boardMassRule.totalKg)} · ` +
        `search vs. the best simple rule (${best.name}) ${change(1 - p.search.totalKg / best.totalKg)}`
    );
  }
}
fs.mkdirSync(path.resolve(process.cwd(), "docs/charts"), { recursive: true });
fs.writeFileSync(
  path.resolve(process.cwd(), "docs/charts/search-vs-rules.json"),
  JSON.stringify(searchVsRules, null, 2) + "\n"
);

// Is the search optimal? Every set of K − 1 candidate sizes scored on the same cost matrix.
// At K ≤ 4 the app returns that optimum; from K = 5 it keeps greedy + swaps (too many sets for
// the browser), so K = 5 and 6 are checked here.
console.log("\n## Search vs. the optimum of its own objective (every combination checked)");
const optimality: Record<string, ReturnType<typeof searchOptimalityGap>> = {};
for (const [mode, options] of [["US", APP_DEFAULT_OPTIONS], ["EU", EU_MODE_OPTIONS]] as const) {
  const t0 = Date.now();
  optimality[mode] = searchOptimalityGap(mixed, options, [3, 4, 5, 6]);
  for (const o of optimality[mode]) {
    console.log(
      `${mode} K = ${o.k}: ${o.combinations} sets · greedy only +${(o.greedyCost / o.optimalCost * 100 - 100).toFixed(2)}% · ` +
        `greedy + swaps +${(o.gap * 100).toFixed(2)}% above the optimum (${o.sameSet ? "same set" : "a different set"}) · ` +
        `what the app returns: +${(o.searchGap * 100).toFixed(2)}%`
    );
  }
  console.log(`  (${mode}: ${Date.now() - t0} ms)`);
}
fs.writeFileSync(
  path.resolve(process.cwd(), "docs/charts/search-optimality.json"),
  JSON.stringify(optimality, null, 2) + "\n"
);

// Per shop: the 10,000 orders mix about 3,000 sellers. Treat each of the 25 largest Olist sellers
// as its own shop (it designs its own K = 6 set) against 4 and 10 stock sizes, like-for-like.
// "Later half": designed on the shop's earlier orders by date, measured on its later orders.
console.log("\n## Per shop: 25 largest Olist sellers, each its own shop (K = 6, like-for-like)");
const shops = shopsFromJson(
  JSON.parse(fs.readFileSync(path.resolve(process.cwd(), "data/olist-top-sellers.json"), "utf8"))
);
const spreadLine = (s: Spread) =>
  `median ${change(s.median)}, middle half ${change(s.p25)} to ${change(s.p75)}, range ${change(s.min)} to ${change(s.max)}, lighter in ${s.positive}/${s.n}`;
const perSeller: Record<string, ReturnType<typeof perSellerBenchmark>> = {};
for (const [key, options, stock] of [
  ["US vs 4 stock", APP_DEFAULT_OPTIONS, getUsStockSuite(4)],
  ["US vs 10 stock", APP_DEFAULT_OPTIONS, getUsStockSuite(10)],
  ["EU vs 4 metric stock", EU_MODE_OPTIONS, getEuStockSuite(4)],
  ["EU vs 10 metric stock", EU_MODE_OPTIONS, getEuStockSuite(10)],
] as const) {
  const r = perSellerBenchmark(shops, options, stock);
  perSeller[key] = r;
  console.log(`${key}: packaging mass ${spreadLine(r.mass)}`);
  console.log(`  later half of each shop's orders: ${spreadLine(r.laterHalfMass)}`);
  console.log(`  plastic film median ${change(r.plastic.median)} · within the 50% cap after, median ${pct(r.capAfter.median)}`);
}
fs.writeFileSync(
  path.resolve(process.cwd(), "docs/charts/per-seller.json"),
  JSON.stringify(
    Object.fromEntries(
      Object.entries(perSeller).map(([k, r]) => [k, { results: r.results, mass: r.mass, laterHalfMass: r.laterHalfMass }])
    ),
    null,
    2
  ) + "\n"
);

// Stock ladders. The hand-picked 6- and 10-size stock sets only add small boxes to the 4-size
// set. Two ladders that also cover the medium and large range: one from a rule that looks at
// neither the orders nor the results (getStockLadderSuite), and the one a reviewer picked by hand
// after seeing the results (getReviewerLadderSuite). Like-for-like, each a matched pair.
console.log("\n## Stock ladders of 6 and 10 sizes (like-for-like; the stock side is not pre-scored)");
const names = (suite: BoxSpec[]) => suite.map((b) => b.name.replace(/"/g, "").replace(/ mm/g, "")).join(", ");
const stockLadder: {
  sizes: Record<string, string[]>;
  pooled: Record<string, Array<Record<string, string | number>>>;
  perShop: Record<string, { results: SellerResult[]; mass: Spread; laterHalfMass: Spread }>;
} = { sizes: {}, pooled: {}, perShop: {} };
for (const [mode, options, catalog] of [
  ["US", APP_DEFAULT_OPTIONS, undefined],
  ["EU", EU_MODE_OPTIONS, "eu-metric"],
] as const) {
  const handPicked = (n: 6 | 10) => (mode === "US" ? getUsStockSuite(n) : getEuStockSuite(n));
  const sets = ([6, 10] as const).flatMap((n) => [
    { n, kind: "hand-picked", suite: handPicked(n) },
    { n, kind: "rule ladder", suite: getStockLadderSuite(n, catalog) },
    { n, kind: "reviewer's ladder", suite: getReviewerLadderSuite(n, catalog) },
  ]);
  for (const s of sets.filter((x) => x.kind !== "hand-picked")) {
    stockLadder.sizes[`${mode} ${s.n}, ${s.kind}`] = s.suite.map((b) => b.name);
    console.log(`${mode} ${s.n}-size ${s.kind}: ${names(s.suite)}`);
  }
  stockLadder.pooled[mode] = [];
  // Same number of sizes on both sides, then the default 6 sizes against 10 stock sizes
  for (const [k, n] of [[6, 6], [10, 10], [6, 10]] as const) {
    const these = sets.filter((x) => x.n === n);
    compareWithStockSets(mixed, options, k, these.map((x) => x.suite)).forEach((c, j) => {
      const p = c.perThousand;
      const row = {
        boxsuiteSizes: k,
        stockSizes: n,
        stock: these[j].kind,
        comparedOrders: c.packedByBoth,
        stockKg: p.baselineBoardKg + p.baselineLdpeKg,
        boxsuiteKg: p.optimizedBoardKg + p.optimizedLdpeKg,
        massReduction: p.totalReductionPct,
        stockLdpeKg: p.baselineLdpeKg,
        boxsuiteLdpeKg: p.optimizedLdpeKg,
        stockWithinCap: p.baselinePpwrRate,
        boxsuiteWithinCap: p.optimizedPpwrRate,
      };
      stockLadder.pooled[mode].push(row);
      console.log(
        `${mode} ${k} BoxSuite sizes vs. ${n} stock, ${these[j].kind}: ${kg1(row.stockKg)} -> ${kg1(row.boxsuiteKg)} kg ` +
          `(${change(row.massReduction)}), LDPE ${kg1(row.stockLdpeKg)} -> ${kg1(row.boxsuiteLdpeKg)} kg, ` +
          `within cap ${pct(row.stockWithinCap)} -> ${pct(row.boxsuiteWithinCap)}`
      );
    });
  }
  // Per shop: each of the 25 sellers designs its own 6 sizes, as in the per-shop section above
  const ladders = sets.filter((x) => x.kind !== "hand-picked");
  const perLadder: SellerResult[][] = ladders.map(() => []);
  for (const shop of shops) {
    benchmarkSellerVsStockSets(shop, options, ladders.map((x) => x.suite)).forEach((res, j) => perLadder[j].push(res));
  }
  ladders.forEach((x, j) => {
    const r = summarizeSellers(perLadder[j]);
    const key = `${mode} vs ${x.n} stock, ${x.kind}`;
    stockLadder.perShop[key] = { results: r.results, mass: r.mass, laterHalfMass: r.laterHalfMass };
    console.log(`Per shop, ${key}: later half of each shop's orders: ${spreadLine(r.laterHalfMass)}`);
    console.log(`  all orders: ${spreadLine(r.mass)}`);
  });
}
fs.writeFileSync(
  path.resolve(process.cwd(), "docs/charts/stock-ladder.json"),
  JSON.stringify(stockLadder, null, 2) + "\n"
);

report("10,000 real mixed Olist orders (app default dataset)", mixed);
report("10,000 real mixed Olist orders, K-matched to the 4-box stock set", mixed, 4);
report("3,000 real multi-item Olist orders", multi);

// Path to the PPWR 2030 cap: what closes the remaining gap?
console.log("\n## Path to the 2030 cap (10,000 mixed orders)");
const scenarios: Array<[string, Partial<typeof APP_DEFAULT_OPTIONS>, number]> = [
  ["K = 6 (default)", {}, 6],
  ["K = 12", {}, 12],
  ["K = 12 + ship sturdy single items in own packaging (SIPP; packaging % counts no shipper box for those items — upper bound)", { enableSipp: true }, 12],
];
for (const [name, patch, k] of scenarios) {
  const h = computeHeadline(mixed, { ...APP_DEFAULT_OPTIONS, ...patch }, k);
  console.log(`${name}: within cap ${pct(h.perThousand.optimizedPpwrRate)}, packaging ${change(h.perThousand.totalReductionPct)}`);
}

const line = (name: string, h: ReturnType<typeof computeHeadline>) =>
  console.log(
    `${name}: packaging ${change(h.perThousand.totalReductionPct)}, ` +
      `LDPE ${kg1(h.perThousand.baselineLdpeKg)} -> ${kg1(h.perThousand.optimizedLdpeKg)} kg, ` +
      `within cap ${pct(h.perThousand.baselinePpwrRate)} -> ${pct(h.perThousand.optimizedPpwrRate)}`
  );

// Where does the saving come from? Baseline = status quo (stock boxes + void fill).
console.log("\n## Attribution (10,000 mixed orders, K = 6, cumulative features)");
const off = { enableMultiDepth: false, mailerPolicy: "disabled" as const, enableDiagonalRotation: false };
line("1. Box sizes only", computeHeadline(mixed, { ...APP_DEFAULT_OPTIONS, ...off }));
line("2. + height cut-down (multi-depth)", computeHeadline(mixed, { ...APP_DEFAULT_OPTIONS, ...off, enableMultiDepth: true }));
line("3. + paper mailers for soft goods", computeHeadline(mixed, { ...APP_DEFAULT_OPTIONS, enableDiagonalRotation: false }));
line("4. + diagonal placement (= default)", computeHeadline(mixed));

// Like-for-like: the baseline gets mailers + diagonal placement too; only sizes differ.
console.log("\n## Like-for-like (baseline gets the same packing features)");
line("K = 6 vs 4 stock", computeHeadline(mixed, APP_DEFAULT_OPTIONS, 6, 50000, "same-features"));
line("K = 4 vs 4 stock", computeHeadline(mixed, APP_DEFAULT_OPTIONS, 4, 50000, "same-features"));

// Out of sample: design on even-indexed orders, evaluate on odd-indexed ones.
console.log("\n## Out of sample (design on even orders, evaluate on odd orders)");
const even = mixed.filter((_, i) => i % 2 === 0);
const odd = mixed.filter((_, i) => i % 2 === 1);
line("In sample (design + evaluate on even)", computeHeadline(even));
line("Out of sample (design on even, evaluate on odd)", computeHeadline(odd, APP_DEFAULT_OPTIONS, 6, 50000, "status-quo", undefined, even));
// The same split against the headline (like-for-like) baseline, in both modes
line("Headline US, in sample (even)", computeHeadline(even, APP_DEFAULT_OPTIONS, 6, 50000, "same-features"));
line("Headline US, out of sample (design on even, evaluate on odd)", computeHeadline(odd, APP_DEFAULT_OPTIONS, 6, 50000, "same-features", undefined, even));
line("Headline EU, in sample (even)", computeHeadline(even, EU_MODE_OPTIONS, 6, 50000, "same-features", getEuStockSuite(4)));
line("Headline EU, out of sample (design on even, evaluate on odd)", computeHeadline(odd, EU_MODE_OPTIONS, 6, 50000, "same-features", getEuStockSuite(4), even));

// Baseline sensitivity: a 6-size stock set with two small boxes added.
console.log("\n## Baseline sensitivity (6 stock sizes incl. 8×6×4 and 10×8×6)");
const stock6 = getUsStockSuite(6);
line("K = 6 vs 6 stock", computeHeadline(mixed, APP_DEFAULT_OPTIONS, 6, 50000, "status-quo", stock6));

// A stronger stock baseline: 10 common catalog sizes, small to XL
console.log("\n## Stronger baseline (10 common stock sizes)");
const stock10 = getUsStockSuite(10);
line("K = 6 vs 10 stock", computeHeadline(mixed, APP_DEFAULT_OPTIONS, 6, 50000, "status-quo", stock10));
line("K = 10 vs 10 stock", computeHeadline(mixed, APP_DEFAULT_OPTIONS, 10, 50000, "status-quo", stock10));
line("K = 6 vs 10 stock, same features (like-for-like)", computeHeadline(mixed, APP_DEFAULT_OPTIONS, 6, 50000, "same-features", stock10));
line("K = 6 vs 6 stock, same features (like-for-like)", computeHeadline(mixed, APP_DEFAULT_OPTIONS, 6, 50000, "same-features", stock6));
// Equal K: as many BoxSuite sizes as stock sizes, so shelf space is the same on both sides
line("K = 10 vs 10 stock, same features (like-for-like, equal K)", computeHeadline(mixed, APP_DEFAULT_OPTIONS, 10, 50000, "same-features", stock10));

// Cushioning sensitivity: thicker padding for fragile goods
console.log("\n## Padding sensitivity (10,000 mixed orders, K = 6)");
for (const cm of [1, 2]) {
  line(`${cm} cm padding per side`, computeHeadline(mixed, { ...APP_DEFAULT_OPTIONS, bufferPaddingCm: cm }));
}

// Standard stock sizes only (no DIM-safe custom insets): what a shop can buy off the shelf
console.log("\n## Standard stock sizes only (DIM-safe custom sizes off)");
line("K = 6 stock sizes", computeHeadline(mixed, { ...APP_DEFAULT_OPTIONS, enableDimSafe: false }));
line("K = 6 stock sizes, no multi-depth", computeHeadline(mixed, { ...APP_DEFAULT_OPTIONS, enableDimSafe: false, enableMultiDepth: false }));
// Same, against the headline (like-for-like) baseline, so it can sit next to the headline figure
line(
  "K = 6 stock sizes, no multi-depth, same features (like-for-like)",
  computeHeadline(mixed, { ...APP_DEFAULT_OPTIONS, enableDimSafe: false, enableMultiDepth: false }, 6, 50000, "same-features")
);

// EU mode: metric FEFCO stock sizes (mm) vs. a metric 4-box status quo, sizes and every
// per-order box picked on materials + the 50% cap only (no carrier rates, no US DIM-safe sizes).
// No carrier enters, so UPS and DHL must give identical numbers.
console.log("\n## EU mode (metric sizes, materials objective)");
for (const carrier of ["UPS", "DHL"] as const) {
  const eu = computeHeadline(mixed, { ...EU_MODE_OPTIONS, carrier }, 6, 50000, "status-quo", getEuStockSuite(4));
  line(`EU mode, ${carrier} selected, K = 6 vs 4 metric stock`, eu);
  if (carrier === "UPS") {
    // EU factor set: FEFCO 2021 board 0.491 kg/kg (cradle-to-grave), Plastics Europe 2026 LDPE resin
    // 2.16 kg/kg (cradle-to-gate). WARM on the same masses is printed only for comparison.
    const a = eu.annual;
    const warm = materialsCo2eMT(a.boardSavedKg, a.ldpeSavedKg, "us-epa-warm");
    console.log(
      `  EU mode, per 50,000 orders/yr: ${Math.round(a.boardSavedKg)} kg board + ${Math.round(a.ldpeSavedKg)} kg LDPE · ` +
        `CO2e materials (${a.co2eFactorSet}) ${(a.corrugatedCo2eSavedMT + a.ldpeCo2eSavedMT).toFixed(2)} t ` +
        `(board ${a.corrugatedCo2eSavedMT.toFixed(2)} + LDPE ${a.ldpeCo2eSavedMT.toFixed(2)}); ` +
        `US WARM on the same masses would be ${(warm.corrugatedMT + warm.ldpeMT).toFixed(2)} t · ` +
        `average empty space ${pct(eu.avgEmptySpace.baseline)} → ${pct(eu.avgEmptySpace.optimized)}`
    );
  }
}
console.log("\n## EU mode like-for-like (metric stock sets get the same packing features)");
for (const n of [4, 6, 10] as const) {
  line(`EU K = 6 vs ${n} metric stock`, computeHeadline(mixed, EU_MODE_OPTIONS, 6, 50000, "same-features", getEuStockSuite(n)));
}
line("EU K = 4 vs 4 metric stock", computeHeadline(mixed, EU_MODE_OPTIONS, 4, 50000, "same-features", getEuStockSuite(4)));
line("EU K = 10 vs 10 metric stock (equal K)", computeHeadline(mixed, EU_MODE_OPTIONS, 10, 50000, "same-features", getEuStockSuite(10)));

// Void-fill assumption: pillows fill only 60% of the void (0.9 g/L instead of 1.5 g/L).
console.log("\n## Void-fill sensitivity (60% fill → 0.9 g LDPE per liter of void)");
line("Default K = 6", computeHeadline(mixed, { ...APP_DEFAULT_OPTIONS, ldpeGramsPerLiter: 0.9 }));
