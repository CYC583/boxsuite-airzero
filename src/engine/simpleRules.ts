/**
 * Simple box-set rules a shop could use without BoxSuite's search. `npm run benchmark` and the
 * headline snapshot test compare the search against them, so the published results show how
 * much the search itself adds on top of "stock more sizes" and "use multi-depth boxes".
 */
import {
  buildSearchCostMatrix,
  candidatePoolFor,
  evaluateSuiteOnOrders,
  exactBoxSet,
  optimizeBoxSuite,
  SEARCH_INFEASIBLE_COST,
  searchBoxSet,
} from "./suiteOptimizer";
import { evaluateBoardMetrics } from "./corrugatedPhysics";
import { packOrderWithSuite } from "./packer3d";
import { BoxSpec, MM_PER_INCH, Order, PackingOptions } from "./types";

const innerVolume = (b: BoxSpec) => b.innerDims.l * b.innerDims.w * b.innerDims.h;

/** For each candidate size (by id): the orders whose smallest box, packed on their own, is that size */
export function smallestFitCounts(orders: Order[], options: PackingOptions): Map<string, number> {
  const { pool } = candidatePoolFor(options);
  const bySize = [...pool].sort((a, b) => innerVolume(a) - innerVolume(b));
  const single: PackingOptions = { ...options, enableMultiBoxSplit: false };
  const counts = new Map<string, number>();
  for (const order of orders) {
    const smallest = bySize.find((b) => packOrderWithSuite(order, [b], single).success);
    if (smallest) counts.set(smallest.id, (counts.get(smallest.id) ?? 0) + 1);
  }
  return counts;
}

/** What one order's vote counts for in the most-used-sizes rule */
export type VoteWeight = "orders" | "board-mass";

/**
 * "Stock the sizes your orders use most": every order votes for the smallest candidate box
 * (by inner volume) it fits in on its own; the K − 1 most-voted sizes plus the same fallback
 * box the search keeps make the set. Candidates and packing features are exactly the search's,
 * and, like the search, the rule sees every order.
 *
 * `weight`: "orders" counts each vote as 1. "board-mass" counts it as the board mass in kg of
 * one box of the size voted for (blank area × the grade's basis weight), so a size's score is
 * its number of votes × the mass of one such box: the cardboard that would ship in it. A large
 * box used by few orders can then outrank a small box used by many. Still one pass over the
 * orders and one sort; no search.
 */
export function mostUsedSizesSuite(
  orders: Order[],
  k: number,
  options: PackingOptions,
  weight: VoteWeight = "orders",
  /** Precomputed `smallestFitCounts(orders, options)`; the count does not depend on K or the weight */
  counts: Map<string, number> = smallestFitCounts(orders, options)
): BoxSpec[] {
  const { pool, fallbackBox } = candidatePoolFor(options);
  const bySize = [...pool].sort((a, b) => innerVolume(a) - innerVolume(b));
  const voteOf = (b: BoxSpec) =>
    weight === "board-mass" ? evaluateBoardMetrics(b.innerDims, b.boardGrade, 0).tareWeightKg : 1;
  const votes = new Map<string, number>();
  for (const b of bySize) votes.set(b.id, (counts.get(b.id) ?? 0) * voteOf(b));
  const ranked = [...bySize].sort(
    (a, b) => (votes.get(b.id) ?? 0) - (votes.get(a.id) ?? 0) || innerVolume(a) - innerVolume(b)
  );
  return [...ranked.slice(0, Math.max(1, k - 1)), fallbackBox].sort((a, b) => innerVolume(a) - innerVolume(b));
}

/**
 * "Size boxes to your order volumes": sum each order's item volume, take the K − 1 quantiles
 * at 1/K, 2/K, …, and for each pick the not-yet-chosen candidate whose inner volume is closest to
 * 1.45× that volume (headroom for 3D shape), plus the same fallback box the search keeps. Run on
 * every order and on the search's candidates. The in-app solver arena does not run this rule:
 * solverArena.ts compares the search with evenly spaced sizes and the most-used-sizes rule.
 */
export function volumeQuantileSuite(orders: Order[], k: number, options: PackingOptions): BoxSpec[] {
  const { pool, fallbackBox } = candidatePoolFor(options);
  const vols = orders
    .map((o) => o.items.reduce((v, it) => v + it.lIn * it.wIn * it.hIn, 0))
    .sort((a, b) => a - b);
  if (!vols.length) return [fallbackBox];
  const chosen: BoxSpec[] = [];
  for (let q = 1; q < k; q++) {
    const target = vols[Math.min(vols.length - 1, Math.floor((q / k) * vols.length))] * 1.45;
    let best: BoxSpec | undefined;
    let bestDiff = Infinity;
    for (const b of pool) {
      if (chosen.includes(b)) continue;
      const diff = Math.abs(innerVolume(b) - target);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = b;
      }
    }
    if (best) chosen.push(best);
  }
  return [...chosen, fallbackBox].sort((a, b) => innerVolume(a) - innerVolume(b));
}

/** A single plain objective for the same search, instead of BoxSuite's weighted one */
export type PlainObjective = "box-volume" | "packaging-mass";

/**
 * Cost tables for the plain objectives, from packing each order alone in each candidate (pool
 * columns, then the fallback). "box-volume": inner volume of the box (a paper mailer costs 0), so
 * the 3D packer only decides whether the order fits. "packaging-mass": board + plastic kg. Neither
 * has the 50% cap penalty or shipping. Infeasible pairs cost SEARCH_INFEASIBLE_COST.
 */
export function plainObjectiveMatrices(
  orders: Order[],
  options: PackingOptions
): Record<PlainObjective, Float64Array[]> {
  const { pool, fallbackBox } = candidatePoolFor(options);
  const boxes = [...pool, fallbackBox];
  const single: PackingOptions = { ...options, enableMultiBoxSplit: false };
  const volume: Float64Array[] = [];
  const mass: Float64Array[] = [];
  for (const order of orders) {
    const v = new Float64Array(boxes.length);
    const m = new Float64Array(boxes.length);
    for (let b = 0; b < boxes.length; b++) {
      const r = packOrderWithSuite(order, [boxes[b]], single);
      if (!r.success) {
        v[b] = SEARCH_INFEASIBLE_COST;
        m[b] = SEARCH_INFEASIBLE_COST;
        continue;
      }
      v[b] = r.zeroBoxMode !== "none" ? 0 : innerVolume(boxes[b]);
      m[b] = r.totalBoardKg + r.totalLdpeKg;
    }
    volume.push(v);
    mass.push(m);
  }
  return { "box-volume": volume, "packaging-mass": mass };
}

/**
 * BoxSuite's search (greedy forward selection + swaps, every combination at K ≤ 4; same
 * candidates, same fallback box) run on a plain objective table from plainObjectiveMatrices. Shows how much of the result comes from
 * choosing sizes with a 3D fit check on the shop's own orders, whatever the objective.
 */
export function plainObjectiveSuite(matrix: Float64Array[], k: number, options: PackingOptions): BoxSpec[] {
  const { pool, fallbackBox } = candidatePoolFor(options);
  const { indices } = searchBoxSet(matrix, pool.length, pool.length, Math.max(0, k - 1));
  return [...indices.map((i) => pool[i]), fallbackBox].sort((a, b) => innerVolume(a) - innerVolume(b));
}

/** Pre-scored fold-down heights (in) for the assumed 4 US stock sizes, as in the candidate catalog */
const US_STOCK_SCORES_IN: Record<string, number[]> = {
  "12x10x8": [4, 6],
  "16x12x10": [6, 8],
  "22x18x14": [8, 10, 12], // not in the candidate catalog; same steps as its 24×18×14
  "30x24x18": [10, 14],
};

/**
 * The same stock box set bought as multi-depth (pre-scored) boxes, which suppliers also sell
 * off the shelf. Metric boxes 150 mm or taller get 50 mm steps (at least 40% of the height),
 * the rule the metric candidate catalog uses.
 */
export function withStockMultiDepth(suite: BoxSpec[], metric: boolean): BoxSpec[] {
  return suite.map((b) => {
    let scores: number[];
    if (metric) {
      const hMm = Math.round(b.innerDims.h * MM_PER_INCH);
      scores =
        hMm < 150
          ? []
          : [100, 150, 200, 250, 300, 350]
              .filter((s) => s >= hMm * 0.4 && s < hMm)
              .map((s) => Math.round((s / MM_PER_INCH) * 10000) / 10000);
    } else {
      scores = US_STOCK_SCORES_IN[`${b.innerDims.l}x${b.innerDims.w}x${b.innerDims.h}`] ?? [];
    }
    return scores.length
      ? { ...b, id: `${b.id}-MD`, name: `${b.name} [MD]`, isMultiDepth: true, scoreHeightsIn: scores }
      : b;
  });
}

export interface SuiteComparisonRow {
  name: string;
  /** kg per 1,000 orders */
  boardKg: number;
  ldpeKg: number;
  totalKg: number;
  /** Share of orders at or below 50% empty space, 0..1 */
  withinCapRate: number;
  /** Orders packed in a box cut down to a pre-scored height, per 1,000 orders */
  cutDownsPerThousand: number;
  /** Mean shipping + packaging $ per order (modelled US rates; used for US mode only) */
  costUsdPerOrder: number;
}

/** What compareOnCommonOrders needs from one packed order */
export interface OrderOutcome {
  success: boolean;
  totalBoardKg: number;
  totalLdpeKg: number;
  ppwrCompliant: boolean;
  usedMultiDepthCut: boolean;
  totalCostUsd: number;
}

/**
 * Packs the same orders with each box set under the same options and reports per-1,000-order
 * figures over the orders EVERY set can pack, so no set gains by dropping hard orders.
 * `packed` (optional) keeps each distinct box set's outcomes between calls on the same orders
 * and options, so a set that appears in several comparisons is packed once.
 */
export function compareOnCommonOrders(
  orders: Order[],
  sets: Array<{ name: string; suite: BoxSpec[] }>,
  options: PackingOptions,
  packed?: Map<string, OrderOutcome[]>
): { comparedOrders: number; rows: SuiteComparisonRow[] } {
  const outcomes = (suite: BoxSpec[]): OrderOutcome[] => {
    const key = JSON.stringify(suite);
    let out = packed?.get(key);
    if (!out) {
      out = evaluateSuiteOnOrders(orders, suite, options).results.map((r) => ({
        success: r.success,
        totalBoardKg: r.totalBoardKg,
        totalLdpeKg: r.totalLdpeKg,
        ppwrCompliant: r.ppwrCompliant,
        usedMultiDepthCut: r.usedMultiDepthCut,
        totalCostUsd: r.totalCostUsd,
      }));
      packed?.set(key, out);
    }
    return out;
  };
  const evals = sets.map((s) => outcomes(s.suite));
  const keep = orders.map((_, i) => evals.every((r) => r[i].success));
  const n = Math.max(1, keep.filter(Boolean).length);
  const rows = sets.map((s, j) => {
    const rs = evals[j].filter((_, i) => keep[i]);
    const per = (x: number) => (x / n) * 1000;
    const boardKg = per(rs.reduce((a, r) => a + r.totalBoardKg, 0));
    const ldpeKg = per(rs.reduce((a, r) => a + r.totalLdpeKg, 0));
    return {
      name: s.name,
      boardKg,
      ldpeKg,
      totalKg: boardKg + ldpeKg,
      withinCapRate: rs.filter((r) => r.ppwrCompliant).length / n,
      cutDownsPerThousand: per(rs.filter((r) => r.usedMultiDepthCut).length),
      costUsdPerOrder: rs.reduce((a, r) => a + r.totalCostUsd, 0) / n,
    };
  });
  return { comparedOrders: keep.filter(Boolean).length, rows };
}

export const SEARCH_VS_RULES_K = [3, 4, 6, 8, 10, 12] as const;

export interface SearchVsRules {
  /**
   * K = 6 (the app default): 4 stock sizes, the same 4 as multi-depth boxes, the most-used rule,
   * BoxSuite, then the volume-quantile rule, the search's greedy warm start alone, the same
   * search on the box-volume and on the packaging-mass objective, and the most-used rule with
   * votes weighted by board mass (appended, so earlier rows keep their positions)
   */
  atDefaultK: { comparedOrders: number; rows: SuiteComparisonRow[] };
  /** Every K: the three rules vs. BoxSuite's search, same candidates and packing features */
  byK: Array<{
    k: number;
    comparedOrders: number;
    rule: SuiteComparisonRow;
    volumeRule: SuiteComparisonRow;
    /** The most-used rule with each vote weighted by the board mass of the box voted for */
    boardMassRule: SuiteComparisonRow;
    /** The search without its swap local search: greedy forward selection only */
    greedyOnly: SuiteComparisonRow;
    search: SuiteComparisonRow;
    /** The same search on a plain objective: smallest boxes by inner volume */
    volumeObjective: SuiteComparisonRow;
    /** The same search on a plain objective: least board + plastic kg */
    massObjective: SuiteComparisonRow;
  }>;
}

/**
 * How much the box-set search adds on top of simple rules. The search runs exactly as the
 * headline does (same seed, full K sweep), and every set is packed with the same options.
 */
export function searchVsSimpleRules(
  orders: Order[],
  options: PackingOptions,
  stockSuite: BoxSpec[],
  metric: boolean,
  /** Precomputed `plainObjectiveMatrices(orders, options)`; lets a caller split the CPU work */
  plainMatrices?: Record<PlainObjective, Float64Array[]>
): SearchVsRules {
  const out = optimizeBoxSuite({
    orders,
    targetK: 6,
    options,
    customBaselineSuite: stockSuite,
    baselineMode: "same-features",
    computeFullPareto: true,
  });
  // Ablation: the same search with the swap local search switched off
  const greedyOut = optimizeBoxSuite({
    orders,
    targetK: 6,
    options,
    customBaselineSuite: stockSuite,
    baselineMode: "same-features",
    computeFullPareto: true,
    localSearch: false,
  });
  const suiteAt = (o: typeof out, k: number) => {
    const point = o.paretoFrontier.find((p) => p.k === k);
    if (!point) throw new Error(`searchVsSimpleRules: no K = ${k} in the Pareto sweep`);
    return point.suite;
  };
  const searchSuite = (k: number) => suiteAt(out, k);
  const greedySuite = (k: number) => suiteAt(greedyOut, k);
  const plain = plainMatrices ?? plainObjectiveMatrices(orders, options);
  const volumeSuite = (k: number) => plainObjectiveSuite(plain["box-volume"], k, options);
  const massSuite = (k: number) => plainObjectiveSuite(plain["packaging-mass"], k, options);
  // One pass over the orders serves both most-used rules at every K
  const fitCounts = smallestFitCounts(orders, options);
  const mostUsed = (k: number, weight: VoteWeight) => mostUsedSizesSuite(orders, k, options, weight, fitCounts);
  // Many of the sets below are the same boxes (the K = 6 rows appear in both tables; greedy alone
  // equals the search from K = 6 up), so each distinct set is packed once
  const packed = new Map<string, OrderOutcome[]>();
  const atDefaultK = compareOnCommonOrders(
    orders,
    [
      { name: "4 stock sizes", suite: stockSuite },
      { name: "4 stock sizes, multi-depth", suite: withStockMultiDepth(stockSuite, metric) },
      { name: "6 most-used sizes (rule)", suite: mostUsed(6, "orders") },
      { name: "BoxSuite 6 (search)", suite: searchSuite(6) },
      { name: "6 volume-quantile sizes (rule)", suite: volumeQuantileSuite(orders, 6, options) },
      { name: "BoxSuite 6, greedy only (no swaps)", suite: greedySuite(6) },
      { name: "Same search, box-volume objective", suite: volumeSuite(6) },
      { name: "Same search, packaging-mass objective", suite: massSuite(6) },
      { name: "6 most-used sizes by board mass (rule)", suite: mostUsed(6, "board-mass") },
    ],
    options,
    packed
  );
  const byK = SEARCH_VS_RULES_K.map((k) => {
    const c = compareOnCommonOrders(
      orders,
      [
        { name: `${k} most-used sizes (rule)`, suite: mostUsed(k, "orders") },
        { name: `BoxSuite ${k} (search)`, suite: searchSuite(k) },
        { name: `${k} volume-quantile sizes (rule)`, suite: volumeQuantileSuite(orders, k, options) },
        { name: `BoxSuite ${k}, greedy only (no swaps)`, suite: greedySuite(k) },
        { name: `${k} sizes, box-volume objective`, suite: volumeSuite(k) },
        { name: `${k} sizes, packaging-mass objective`, suite: massSuite(k) },
        { name: `${k} most-used sizes by board mass (rule)`, suite: mostUsed(k, "board-mass") },
      ],
      options,
      packed
    );
    return {
      k,
      comparedOrders: c.comparedOrders,
      rule: c.rows[0],
      search: c.rows[1],
      volumeRule: c.rows[2],
      greedyOnly: c.rows[3],
      volumeObjective: c.rows[4],
      massObjective: c.rows[5],
      boardMassRule: c.rows[6],
    };
  });
  return { atDefaultK, byK };
}

/** The lightest of the three simple rules at one K (most-used, by board mass, volume quantiles) */
export function bestSimpleRule(p: SearchVsRules["byK"][number]): SuiteComparisonRow {
  return [p.rule, p.boardMassRule, p.volumeRule].reduce((a, b) => (b.totalKg < a.totalKg ? b : a));
}

export interface SearchOptimality {
  k: number;
  /** Sets of K − 1 candidate sizes (the fallback is always kept) */
  combinations: number;
  /** Mean search cost per order, over the orders some box can pack on its own */
  greedyCost: number;
  greedySwapsCost: number;
  optimalCost: number;
  /** How far greedy + swaps is above the optimum, 0..1 (0 = it found an optimal set) */
  gap: number;
  /** Greedy + swaps and the enumeration return the same set */
  sameSet: boolean;
  /** What searchBoxSet returns by default at this K: the optimum itself up to K = 4 */
  searchGap: number;
  optimalSuite: string[];
}

/**
 * Checks the search against the true optimum of its own objective: for each K, every set of
 * K − 1 candidate sizes is scored on the same cost matrix (exactBoxSet) and compared with what
 * greedy selection and greedy + swaps find. Orders no single box can pack cost the same in
 * every set, so they are left out of the mean; otherwise their 1e6 would hide the gap.
 * Benchmark and test helper only: at K = 6 this is 169,911 (US) / 98,280 (EU) sets.
 */
export function searchOptimalityGap(orders: Order[], options: PackingOptions, ks: number[] = [6]): SearchOptimality[] {
  const { pool, fallbackBox } = candidatePoolFor(options);
  const fallbackIdx = pool.length;
  // The searches run on the full matrix, exactly as optimizeBoxSuite runs them
  const matrix = buildSearchCostMatrix(orders, [...pool, fallbackBox], options);
  const packable = matrix.filter((row) => row[fallbackIdx] < SEARCH_INFEASIBLE_COST);
  const meanCost = (indices: number[]) => {
    let total = 0;
    for (const row of packable) {
      let best = row[fallbackIdx];
      for (const j of indices) if (row[j] < best) best = row[j];
      total += best;
    }
    return packable.length ? total / packable.length : 0;
  };
  const sorted = (xs: number[]) => [...xs].sort((a, b) => a - b);
  return ks.map((k) => {
    const pick = Math.max(1, k - 1);
    const greedy = searchBoxSet(matrix, pool.length, fallbackIdx, pick, { localSearch: false });
    const greedySwaps = searchBoxSet(matrix, pool.length, fallbackIdx, pick, { exact: false });
    const search = searchBoxSet(matrix, pool.length, fallbackIdx, pick);
    const optimum = exactBoxSet(matrix, pool.length, fallbackIdx, pick);
    const optimalCost = meanCost(optimum.indices);
    return {
      k,
      combinations: optimum.combinations,
      greedyCost: meanCost(greedy.indices),
      greedySwapsCost: meanCost(greedySwaps.indices),
      optimalCost,
      gap: meanCost(greedySwaps.indices) / optimalCost - 1,
      sameSet: sorted(greedySwaps.indices).join() === sorted(optimum.indices).join(),
      searchGap: meanCost(search.indices) / optimalCost - 1,
      optimalSuite: sorted(optimum.indices).map((i) => pool[i].id),
    };
  });
}
