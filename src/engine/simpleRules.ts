/**
 * Simple box-set rules a shop could use without BoxSuite's search. `npm run benchmark` and the
 * headline snapshot test compare the search against them, so the published results show how
 * much the search itself adds on top of "stock more sizes" and "use multi-depth boxes".
 */
import { candidatePoolFor, evaluateSuiteOnOrders, optimizeBoxSuite } from "./suiteOptimizer";
import { packOrderWithSuite } from "./packer3d";
import { BoxSpec, MM_PER_INCH, Order, PackingOptions } from "./types";

const innerVolume = (b: BoxSpec) => b.innerDims.l * b.innerDims.w * b.innerDims.h;

/**
 * "Stock the sizes your orders use most": every order votes for the smallest candidate box
 * (by inner volume) it fits in on its own; the K − 1 most-voted sizes plus the same fallback
 * box the search keeps make the set. Candidates and packing features are exactly the search's,
 * and the rule sees every order (the search designs on a 350-order sample).
 */
export function mostUsedSizesSuite(orders: Order[], k: number, options: PackingOptions): BoxSpec[] {
  const { pool, fallbackBox } = candidatePoolFor(options);
  const bySize = [...pool].sort((a, b) => innerVolume(a) - innerVolume(b));
  const single: PackingOptions = { ...options, enableMultiBoxSplit: false };
  const votes = new Map<string, number>();
  for (const order of orders) {
    const smallest = bySize.find((b) => packOrderWithSuite(order, [b], single).success);
    if (smallest) votes.set(smallest.id, (votes.get(smallest.id) ?? 0) + 1);
  }
  const ranked = [...bySize].sort(
    (a, b) => (votes.get(b.id) ?? 0) - (votes.get(a.id) ?? 0) || innerVolume(a) - innerVolume(b)
  );
  return [...ranked.slice(0, Math.max(1, k - 1)), fallbackBox].sort((a, b) => innerVolume(a) - innerVolume(b));
}

/**
 * "Size boxes to your order volumes": sum each order's item volume, take the K − 1 quantiles
 * at 1/K, 2/K, …, and for each pick the not-yet-chosen candidate whose inner volume is closest to
 * 1.45× that volume (headroom for 3D shape), plus the same fallback box the search keeps. The
 * same heuristic as the volume-quantile competitor in solverArena.ts, run on every order and on
 * the search's candidates.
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
}

/**
 * Packs the same orders with each box set under the same options and reports per-1,000-order
 * figures over the orders EVERY set can pack, so no set gains by dropping hard orders.
 */
export function compareOnCommonOrders(
  orders: Order[],
  sets: Array<{ name: string; suite: BoxSpec[] }>,
  options: PackingOptions
): { comparedOrders: number; rows: SuiteComparisonRow[] } {
  const evals = sets.map((s) => evaluateSuiteOnOrders(orders, s.suite, options).results);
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
    };
  });
  return { comparedOrders: keep.filter(Boolean).length, rows };
}

export const SEARCH_VS_RULES_K = [3, 4, 6, 8, 10, 12] as const;

export interface SearchVsRules {
  /**
   * K = 6 (the app default): 4 stock sizes, the same 4 as multi-depth boxes, the most-used rule,
   * BoxSuite, then the volume-quantile rule and the search's greedy warm start alone (last, so
   * the first four keep their positions)
   */
  atDefaultK: { comparedOrders: number; rows: SuiteComparisonRow[] };
  /** Every K: both rules vs. BoxSuite's search, same candidates and packing features */
  byK: Array<{
    k: number;
    comparedOrders: number;
    rule: SuiteComparisonRow;
    volumeRule: SuiteComparisonRow;
    /** The search without its simulated-annealing step: greedy forward selection only */
    greedyOnly: SuiteComparisonRow;
    search: SuiteComparisonRow;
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
  metric: boolean
): SearchVsRules {
  const out = optimizeBoxSuite({
    orders,
    targetK: 6,
    options,
    customBaselineSuite: stockSuite,
    baselineMode: "same-features",
    computeFullPareto: true,
  });
  // Ablation: the same search with the simulated-annealing step switched off
  const greedyOut = optimizeBoxSuite({
    orders,
    targetK: 6,
    options,
    customBaselineSuite: stockSuite,
    baselineMode: "same-features",
    computeFullPareto: true,
    saIterations: 0,
  });
  const suiteAt = (o: typeof out, k: number) => {
    const point = o.paretoFrontier.find((p) => p.k === k);
    if (!point) throw new Error(`searchVsSimpleRules: no K = ${k} in the Pareto sweep`);
    return point.suite;
  };
  const searchSuite = (k: number) => suiteAt(out, k);
  const greedySuite = (k: number) => suiteAt(greedyOut, k);
  const atDefaultK = compareOnCommonOrders(
    orders,
    [
      { name: "4 stock sizes", suite: stockSuite },
      { name: "4 stock sizes, multi-depth", suite: withStockMultiDepth(stockSuite, metric) },
      { name: "6 most-used sizes (rule)", suite: mostUsedSizesSuite(orders, 6, options) },
      { name: "BoxSuite 6 (search)", suite: searchSuite(6) },
      { name: "6 volume-quantile sizes (rule)", suite: volumeQuantileSuite(orders, 6, options) },
      { name: "BoxSuite 6, greedy only (no SA)", suite: greedySuite(6) },
    ],
    options
  );
  const byK = SEARCH_VS_RULES_K.map((k) => {
    const c = compareOnCommonOrders(
      orders,
      [
        { name: `${k} most-used sizes (rule)`, suite: mostUsedSizesSuite(orders, k, options) },
        { name: `BoxSuite ${k} (search)`, suite: searchSuite(k) },
        { name: `${k} volume-quantile sizes (rule)`, suite: volumeQuantileSuite(orders, k, options) },
        { name: `BoxSuite ${k}, greedy only (no SA)`, suite: greedySuite(k) },
      ],
      options
    );
    return {
      k,
      comparedOrders: c.comparedOrders,
      rule: c.rows[0],
      search: c.rows[1],
      volumeRule: c.rows[2],
      greedyOnly: c.rows[3],
    };
  });
  return { atDefaultK, byK };
}
