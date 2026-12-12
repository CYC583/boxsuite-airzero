import { BoxSpec, Order, PackingOptions } from "./types";
import {
  SEARCH_INFEASIBLE_COST,
  buildSearchCostMatrix,
  candidatePoolFor,
  evaluateSuiteOnOrders,
  searchBoxSet,
} from "./suiteOptimizer";
import { mostUsedSizesSuite } from "./simpleRules";

export interface ArenaTracePoint {
  step: number;
  move: "add" | "swap";
  /** Mean search cost per order of BoxSuite's set after this step */
  searchAvgCost: number;
  evenlySpacedAvgCost: number;
  mostUsedAvgCost: number;
}

export interface SolverCompetitorResult {
  id: "evenly_spaced" | "most_used" | "boxsuite_search";
  name: string;
  reference: string;
  /** Mean search cost per order (the objective the search minimises) */
  avgObjective: number;
  avgCostUsd: number;
  ppwrCompliancePct: number;
  avgEmptySpacePct: number;
  totalBoardKg: number;
  totalLdpeKg: number;
  elapsedMs: number;
  selectedBoxes: BoxSpec[];
}

export interface SolverArenaResult {
  ordersEvaluated: number;
  targetK: number;
  competitors: [SolverCompetitorResult, SolverCompetitorResult, SolverCompetitorResult];
  /** One point per greedy addition, then one per improving swap (at K ≤ 4 a last one if checking every combination found a better set) */
  trace: ArenaTracePoint[];
  /** Search objective vs. each rule, % (negative = BoxSuite lower, i.e. better) */
  searchVsMostUsedPct: number;
  searchVsEvenlySpacedPct: number;
}

/**
 * Side-by-side on a slice of the current orders, all on the same candidate sizes and the same
 * objective the box-set search minimises:
 *  1. Evenly spaced sizes: every n-th candidate (naive)
 *  2. Most-used sizes: every order votes for the smallest box it fits; stock the top K − 1
 *     (the strongest simple rule in RESULTS_DETAIL.md)
 *  3. BoxSuite's search: exactly the optimizer's searchBoxSet (greedy forward selection plus
 *     swap local search; at K ≤ 4 every combination is checked), so the card shows the method
 *     the app actually uses.
 */
export function runSolverArena(params: {
  orders: Order[];
  targetK: number;
  options: PackingOptions;
}): SolverArenaResult {
  const { orders, options } = params;
  const targetK = Math.max(3, Math.min(12, params.targetK));
  const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

  // Deterministic evaluation slice (up to 300 orders) so the card stays interactive
  const evalOrders =
    orders.length <= 300
      ? orders
      : Array.from({ length: 300 }, (_, i) => {
          const step = orders.length / 300;
          return orders[Math.min(orders.length - 1, Math.floor(i * step))];
        });

  const { pool, fallbackBox } = candidatePoolFor(options);
  const allBoxes = [...pool, fallbackBox];
  const fallbackIdx = allBoxes.length - 1;
  const costMatrix = buildSearchCostMatrix(evalOrders, allBoxes, options);

  // Mean cost over the orders some box can pack (the same rows for every set: all keep the fallback)
  const feasible = costMatrix.filter((row) => row[fallbackIdx] < SEARCH_INFEASIBLE_COST);
  const avgObjective = (indices: number[]): number => {
    let total = 0;
    for (const row of feasible) {
      let best = row[fallbackIdx];
      for (const j of indices) if (row[j] < best) best = row[j];
      total += best;
    }
    return feasible.length > 0 ? total / feasible.length : 0;
  };

  // 1. Evenly spaced candidate sizes
  let t = now();
  const evenly: number[] = [];
  const stride = Math.max(1, Math.floor(pool.length / Math.max(1, targetK - 1)));
  for (let k = 0; k < targetK - 1; k++) {
    const idx = Math.min(pool.length - 1, Math.floor((k + 0.5) * stride));
    if (!evenly.includes(idx)) evenly.push(idx);
  }
  for (let b = 0; b < pool.length && evenly.length < targetK - 1; b++) {
    if (!evenly.includes(b)) evenly.push(b);
  }
  const evenlyBoxes = [...evenly.map((i) => pool[i]), fallbackBox];
  const evenlyEval = evaluateSuiteOnOrders(evalOrders, evenlyBoxes, options);
  const evenlyMs = Math.max(1, now() - t);

  // 2. Most-used sizes rule
  t = now();
  const mostUsedBoxes = mostUsedSizesSuite(evalOrders, targetK, options);
  const mostUsedIdx = mostUsedBoxes
    .map((b) => pool.findIndex((p) => p.id === b.id))
    .filter((i) => i >= 0);
  const mostUsedEval = evaluateSuiteOnOrders(evalOrders, mostUsedBoxes, options);
  const mostUsedMs = Math.max(1, now() - t);

  // 3. BoxSuite's search: the optimizer's own function, on the feasible rows
  t = now();
  const search = searchBoxSet(feasible, pool.length, fallbackIdx, targetK - 1);
  const searchBoxes = [...search.indices.map((i) => pool[i]), fallbackBox];
  const searchEval = evaluateSuiteOnOrders(evalOrders, searchBoxes, options);
  const searchMs = Math.max(1, now() - t);

  const evenlyObj = avgObjective(evenly);
  const mostUsedObj = avgObjective(mostUsedIdx);
  const searchObj = avgObjective(search.indices);
  const round = (x: number) => Number(x.toFixed(3));
  // At K ≤ 4 the search may end with one step that replaces the set by the optimum of all
  // combinations; the card has two step labels, and that step exchanges sizes, so it is a swap
  const trace: ArenaTracePoint[] = search.trace.map((p) => ({
    step: p.step,
    move: p.move === "add" ? "add" : "swap",
    searchAvgCost: round(p.avgCost),
    evenlySpacedAvgCost: round(evenlyObj),
    mostUsedAvgCost: round(mostUsedObj),
  }));

  const toComp = (
    id: SolverCompetitorResult["id"],
    name: string,
    reference: string,
    objective: number,
    ev: ReturnType<typeof evaluateSuiteOnOrders>,
    ms: number,
    boxes: BoxSpec[]
  ): SolverCompetitorResult => {
    const packed = Math.max(1, ev.metrics.packedCount);
    return {
      id,
      name,
      reference,
      avgObjective: round(objective),
      avgCostUsd: Number((ev.metrics.totalCostUsd / packed).toFixed(2)),
      ppwrCompliancePct: Number((ev.metrics.ppwrComplianceRate * 100).toFixed(1)),
      avgEmptySpacePct: Number((ev.metrics.avgEmptySpaceRatio * 100).toFixed(1)),
      totalBoardKg: Number(ev.metrics.totalBoardKg.toFixed(1)),
      totalLdpeKg: Number(ev.metrics.totalLdpeKg.toFixed(2)),
      elapsedMs: Number(ms.toFixed(1)),
      selectedBoxes: boxes,
    };
  };
  const pct = (a: number, b: number) => (b > 0 ? Number((((a - b) / b) * 100).toFixed(1)) : 0);

  return {
    ordersEvaluated: evalOrders.length,
    targetK,
    competitors: [
      toComp("evenly_spaced", "Evenly spaced sizes", "Every n-th candidate size (naive)", evenlyObj, evenlyEval, evenlyMs, evenlyBoxes),
      toComp("most_used", "Most-used sizes", "The sizes most orders fit best (simple rule)", mostUsedObj, mostUsedEval, mostUsedMs, mostUsedBoxes),
      toComp("boxsuite_search", "BoxSuite search", "Greedy + swaps on 3D-packed cost", searchObj, searchEval, searchMs, searchBoxes),
    ],
    trace,
    searchVsMostUsedPct: pct(searchObj, mostUsedObj),
    searchVsEvenlySpacedPct: pct(searchObj, evenlyObj),
  };
}
