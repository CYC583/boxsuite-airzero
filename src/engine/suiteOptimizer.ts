import {
  BoxSpec,
  Order,
  OrderItem,
  OrderPackingResult,
  PackingOptions,
  ParetoPoint,
  SuiteMetrics,
  cmToIn,
  KG_PER_LB,
} from "./types";
import { getBaselineSuiteFor, getCandidateCatalog } from "./boxCatalog";
import { MATERIALS_BOARD_WEIGHT, MATERIALS_LDPE_WEIGHT, packOrderWithSuite } from "./packer3d";
import { detectDelimiter, hasUnclosedQuote, normalizeHeader, parseCsvRows, parseLooseNumber } from "./csv";
import {
  aggregateSuiteMetrics,
  co2eFactorSetFor,
  computeImpactDelta,
} from "./impactCalculator";

/**
 * Deterministic Mulberry32 PRNG so subsampling is 100% reproducible across every browser
 * and CI test run.
 */
export function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface SensitivityRow {
  paddingCm: number;
  label: "ideal" | "standard" | "fragile" | "heavy";
  ppwrCompliancePct: number;
  ppwrGainPp: number;
  wasteSavedKg: number;
  co2eSavedMT: number;
  costSavedUsd: number;
}

export interface SolverTelemetry {
  ordersEvaluated: number;
  /** Orders the box-set search designed on (all of them up to SEARCH_MAX_ORDERS) */
  searchOrders: number;
  seed: number;
  elapsedMs: number;
}

/**
 * How the merchant's current boxes are packed.
 * - "status-quo": what a typical shop does today — every order goes in a stock box with
 *   void fill (no mailers, no diagonal placement, no height cut-down). Shipping items in their
 *   own packaging (SIPP) follows the merchant's setting on both sides.
 * - "same-features": the baseline gets the same packing options as BoxSuite (mailers,
 *   diagonal placement). Its stock boxes have no pre-scored heights, so multi-depth cut-down
 *   still only applies to BoxSuite's boxes.
 */
export type BaselineMode = "status-quo" | "same-features";

export function baselinePackingOptions(
  options: PackingOptions,
  mode: BaselineMode = "status-quo"
): PackingOptions {
  if (mode === "same-features") return { ...options };
  return {
    ...options,
    // Shipping an item in its own packaging is a per-product decision, not a box-set one: when
    // the merchant turned it on, apply it to the baseline too so it is not counted as a BoxSuite gain
    enableSipp: options.enableSipp,
    mailerPolicy: "disabled",
    enableDiagonalRotation: false,
    enableMultiDepth: false,
  };
}

export interface ComparisonCoverage {
  ordersInput: number;
  /** Orders both suites can pack — the only orders the metrics are averaged over */
  packedByBoth: number;
  unpackableByBaseline: number;
  unpackableByOptimized: number;
}

/**
 * Aggregate baseline and optimized results over the SAME orders: those both suites can
 * pack. Averaging each side over its own packable subset would let a suite that drops
 * hard orders look better than it is.
 */
export function matchedComparison(
  baseResults: OrderPackingResult[],
  optResults: OrderPackingResult[]
): { baseline: SuiteMetrics; optimized: SuiteMetrics; coverage: ComparisonCoverage } {
  if (baseResults.length !== optResults.length) {
    throw new Error("matchedComparison: result arrays must cover the same orders");
  }
  const keep = baseResults.map((b, i) => b.success && optResults[i].success);
  return {
    baseline: aggregateSuiteMetrics(baseResults.filter((_, i) => keep[i])),
    optimized: aggregateSuiteMetrics(optResults.filter((_, i) => keep[i])),
    coverage: {
      ordersInput: baseResults.length,
      packedByBoth: keep.filter(Boolean).length,
      unpackableByBaseline: baseResults.filter((r) => !r.success).length,
      unpackableByOptimized: optResults.filter((r) => !r.success).length,
    },
  };
}

export interface SuiteOptimizationOutput {
  /** Metrics below are computed on orders both suites can pack (see coverage) */
  coverage: ComparisonCoverage;
  baselineSuite: BoxSpec[];
  baselineMetrics: SuiteMetrics;
  optimizedSuite: BoxSpec[];
  optimizedMetrics: SuiteMetrics;
  paretoFrontier: ParetoPoint[];
  sensitivityMatrix: SensitivityRow[];
  telemetry: SolverTelemetry;
  sampleResultsBaseline: OrderPackingResult[];
  sampleResultsOptimized: OrderPackingResult[];
  /** Per-order saving (baseline − BoxSuite cost) on matched orders; the mean is skewed by large parcels */
  savingPerOrderUsd: { p25: number; median: number; p75: number; shareMoreExpensive: number };
  /** Median shipping + packaging cost per order on matched orders */
  medianCostPerOrderUsd: { baseline: number; optimized: number };
}

/**
 * Evaluate a full order dataset against a given BoxSuite.
 */
export function evaluateSuiteOnOrders(
  orders: Order[],
  suite: BoxSpec[],
  options: PackingOptions
): { results: OrderPackingResult[]; metrics: SuiteMetrics } {
  const results = orders.map((o) => packOrderWithSuite(o, suite, options));
  const metrics = aggregateSuiteMetrics(results);
  return { results, metrics };
}

/**
 * The candidate sizes a box set is chosen from, plus the fallback box every set keeps.
 * Shared by the optimizer and the simple-rule baseline (simpleRules.ts) so both pick
 * from exactly the same sizes.
 */
export function candidatePoolFor(options: PackingOptions): { pool: BoxSpec[]; fallbackBox: BoxSpec } {
  const catalog = getCandidateCatalog({
    grade: options.boardGrade,
    dimSafe: options.enableDimSafe,
    multiDepth: options.enableMultiDepth,
    catalog: options.catalog,
  });
  // Always reserve the largest box as safety fallback. It keeps full nominal inner dims
  // (no DIM-Safe inset): oversize orders are billed as oversize anyway, and shrinking the
  // fallback would leave orders unpackable that the merchant's own XL box can ship.
  const fallbackBox = options.enableDimSafe
    ? getCandidateCatalog({
        grade: options.boardGrade,
        dimSafe: false,
        multiDepth: options.enableMultiDepth,
        catalog: options.catalog,
      }).slice(-1)[0]
    : catalog[catalog.length - 1];
  return { pool: catalog.slice(0, catalog.length - 1), fallbackBox };
}

/** The box-set search designs on every order up to this many; larger uploads are sampled. */
export const SEARCH_MAX_ORDERS = 10000;

/**
 * Search cost of packing each order alone in each candidate box: cost[order][box].
 * One weighted objective: board and plastic mass (shadow-priced), a penalty for orders over
 * the 50% empty-space cap, and in US mode the carrier cost. Infeasible pairs cost 1e6.
 * Single carton only (no split), so the matrix is exact for every order that fits one box.
 */
export function buildSearchCostMatrix(
  orders: Order[],
  boxes: BoxSpec[],
  options: PackingOptions
): Float64Array[] {
  const singleOpts: PackingOptions = { ...options, enableMultiBoxSplit: false };
  return orders.map((order) => {
    const row = new Float64Array(boxes.length);
    for (let b = 0; b < boxes.length; b++) {
      const res = packOrderWithSuite(order, [boxes[b]], singleOpts);
      if (!res.success) {
        row[b] = SEARCH_INFEASIBLE_COST;
      } else {
        const capPenalty = res.ppwrCompliant ? 0 : 2.5;
        const materialPen =
          res.totalBoardKg * MATERIALS_BOARD_WEIGHT + res.totalLdpeKg * MATERIALS_LDPE_WEIGHT;
        row[b] =
          options.objective === "materials" ? capPenalty + materialPen : res.totalCostUsd + capPenalty + materialPen;
      }
    }
    return row;
  });
}

export const SEARCH_INFEASIBLE_COST = 1e6;

export interface SearchTracePoint {
  step: number;
  /** "exact": the set was replaced by the optimum found by checking every combination */
  move: "add" | "swap" | "exact";
  /** Mean search cost per order after this step */
  avgCost: number;
}

/** Up to this many boxes besides the fallback (K ≤ 4), searchBoxSet checks every combination */
export const EXACT_SEARCH_MAX_PICK = 3;

/**
 * The lowest-cost set of `numToPick` columns from [0, poolLen), column `fallbackIdx` always
 * stocked, found by checking every combination. A depth-first walk over increasing column
 * indices keeps each order's best cost so far at every depth, so one combination costs one pass
 * over the orders: 4,495 combinations for 3 of 31 boxes, 169,911 for 5 of 31 (a few seconds on
 * 10,000 orders; used at that size only by the benchmark, to check the search).
 * Deterministic: of several sets with exactly the same total, the first in index order wins.
 */
export function exactBoxSet(
  costMatrix: Float64Array[],
  poolLen: number,
  fallbackIdx: number,
  numToPick: number
): { indices: number[]; totalCost: number; combinations: number } {
  const n = costMatrix.length;
  const pick = Math.max(0, Math.min(numToPick, poolLen));
  // Column-major copy: the inner loops read one box's costs for all orders in a row
  const column = (b: number) => {
    const col = new Float64Array(n);
    for (let i = 0; i < n; i++) col[i] = costMatrix[i][b];
    return col;
  };
  const cols: Float64Array[] = [];
  for (let b = 0; b < poolLen; b++) cols.push(column(b));
  // best[d][i]: order i's cheapest box among the fallback and the d boxes chosen so far
  const best: Float64Array[] = [column(fallbackIdx)];
  for (let d = 1; d < pick; d++) best.push(new Float64Array(n));

  let bestTotal = Infinity;
  let bestSet: number[] = [];
  let combinations = 0;
  const chosen: number[] = [];
  const walk = (from: number, depth: number) => {
    const prev = best[depth];
    if (depth === pick - 1) {
      // Last box: only the total is needed
      for (let b = from; b < poolLen; b++) {
        const col = cols[b];
        let total = 0;
        for (let i = 0; i < n; i++) total += col[i] < prev[i] ? col[i] : prev[i];
        combinations++;
        if (total < bestTotal) {
          bestTotal = total;
          bestSet = [...chosen, b];
        }
      }
      return;
    }
    const next = best[depth + 1];
    for (let b = from; b <= poolLen - (pick - depth); b++) {
      const col = cols[b];
      for (let i = 0; i < n; i++) next[i] = col[i] < prev[i] ? col[i] : prev[i];
      chosen.push(b);
      walk(b + 1, depth + 1);
      chosen.pop();
    }
  };
  if (pick === 0) {
    let total = 0;
    for (let i = 0; i < n; i++) total += best[0][i];
    return { indices: [], totalCost: total, combinations: 1 };
  }
  walk(0, 0);
  return { indices: bestSet, totalCost: bestTotal, combinations };
}

/**
 * Chooses `numToPick` boxes from columns [0, poolLen) of a search cost matrix; column
 * `fallbackIdx` is always stocked. Each order goes in its cheapest stocked box.
 * 1. Greedy forward selection: add the box that lowers the total cost most, numToPick times.
 * 2. Local search (optional): repeatedly make the single best swap of one chosen box for an
 *    unchosen one, until no swap lowers the cost. Deterministic; no random moves.
 * 3. Up to EXACT_SEARCH_MAX_PICK boxes (K ≤ 4): every combination is checked (exactBoxSet) and
 *    the optimum is returned if it is strictly cheaper than the set from steps 1–2; greedy +
 *    swaps was 1.9% above it on the 10,000-order sample in EU mode at K = 4. Larger sets have
 *    too many combinations for the browser and keep steps 1–2 (on that sample they reach the
 *    optimum at K = 6; `npm run benchmark` checks it).
 * `localSearch: false` stops after step 1 (ablation); `exact: false` stops after step 2.
 */
export function searchBoxSet(
  costMatrix: Float64Array[],
  poolLen: number,
  fallbackIdx: number,
  numToPick: number,
  opts: { localSearch?: boolean; exact?: boolean } = {}
): { indices: number[]; trace: SearchTracePoint[]; swaps: number; exact: boolean } {
  const n = costMatrix.length;
  const trace: SearchTracePoint[] = [];
  const mean = (total: number) => (n > 0 ? total / n : 0);

  // Greedy forward selection, keeping each order's best stocked cost so far
  const bestSoFar = new Float64Array(n);
  for (let i = 0; i < n; i++) bestSoFar[i] = costMatrix[i][fallbackIdx];
  const selected: number[] = [];
  const used = new Set<number>();
  for (let step = 0; step < Math.min(numToPick, poolLen); step++) {
    let bestIdx = -1;
    let bestCost = Infinity;
    for (let b = 0; b < poolLen; b++) {
      if (used.has(b)) continue;
      let cost = 0;
      for (let i = 0; i < n; i++) {
        const c = costMatrix[i][b];
        cost += c < bestSoFar[i] ? c : bestSoFar[i];
      }
      if (cost < bestCost) {
        bestCost = cost;
        bestIdx = b;
      }
    }
    if (bestIdx < 0) break;
    selected.push(bestIdx);
    used.add(bestIdx);
    for (let i = 0; i < n; i++) {
      const c = costMatrix[i][bestIdx];
      if (c < bestSoFar[i]) bestSoFar[i] = c;
    }
    trace.push({ step: trace.length + 1, move: "add", avgCost: mean(bestCost) });
  }

  let swaps = 0;
  let exact = false;
  if (opts.localSearch !== false && selected.length > 0) {
    let currentCost = 0;
    for (let i = 0; i < n; i++) currentCost += bestSoFar[i];
    const without = new Float64Array(n);
    for (;;) {
      let bestPos = -1;
      let bestBox = -1;
      let bestCost = currentCost - 1e-9;
      for (let p = 0; p < selected.length; p++) {
        // Each order's best cost with every chosen box except the one at position p
        for (let i = 0; i < n; i++) {
          const row = costMatrix[i];
          let m = row[fallbackIdx];
          for (let q = 0; q < selected.length; q++) {
            if (q !== p && row[selected[q]] < m) m = row[selected[q]];
          }
          without[i] = m;
        }
        for (let b = 0; b < poolLen; b++) {
          if (used.has(b)) continue;
          let cost = 0;
          for (let i = 0; i < n; i++) {
            const c = costMatrix[i][b];
            cost += c < without[i] ? c : without[i];
          }
          if (cost < bestCost) {
            bestCost = cost;
            bestPos = p;
            bestBox = b;
          }
        }
      }
      if (bestPos < 0) break;
      used.delete(selected[bestPos]);
      selected[bestPos] = bestBox;
      used.add(bestBox);
      currentCost = bestCost;
      swaps++;
      trace.push({ step: trace.length + 1, move: "swap", avgCost: mean(currentCost) });
    }
    // Small sets: check every combination. Totals are summed over the orders in the same
    // order as above, so the same set gives the same total and only a strictly cheaper set
    // replaces the one greedy + swaps found.
    if (opts.exact !== false && selected.length <= EXACT_SEARCH_MAX_PICK) {
      const optimum = exactBoxSet(costMatrix, poolLen, fallbackIdx, selected.length);
      exact = true;
      if (optimum.totalCost < currentCost) {
        selected.splice(0, selected.length, ...optimum.indices);
        trace.push({ step: trace.length + 1, move: "exact", avgCost: mean(optimum.totalCost) });
      }
    }
  }
  return { indices: selected, trace, swaps, exact };
}

/**
 * Outer-layer Box-Suite Optimizer:
 * 1. Always anchors the largest fallback box so 100% of packable orders succeed.
 * 2. For every K in the sweep, picks the K-box set with the lowest search cost
 *    (buildSearchCostMatrix: board + plastic + cap penalty, plus shipping in US mode; one
 *    weighted objective, not a Pareto search), by greedy forward selection plus swap local
 *    search, and at K ≤ 4 by checking every combination (searchBoxSet), designed on every
 *    order up to SEARCH_MAX_ORDERS.
 * 3. Replays the FULL order dataset on the selected suite for exact, auditable metrics.
 */
export function optimizeBoxSuite(params: {
  orders: Order[];
  targetK: number;
  options: PackingOptions;
  customBaselineSuite?: BoxSpec[];
  annualizedOrders?: number;
  computeFullPareto?: boolean;
  seed?: number;
  baselineMode?: BaselineMode;
  /**
   * Swap local search after greedy selection, and the check of every combination at K ≤ 4
   * (default true; false = greedy only, for ablation)
   */
  localSearch?: boolean;
}): SuiteOptimizationOutput {
  const { orders, options } = params;
  const tStart = typeof performance !== "undefined" ? performance.now() : Date.now();
  const targetK = Math.max(3, Math.min(12, params.targetK));
  const seed = params.seed ?? 20261221;
  const rng = createSeededRng(seed);

  const baselineSuite =
    params.customBaselineSuite && params.customBaselineSuite.length > 0
      ? params.customBaselineSuite
      : getBaselineSuiteFor(options.catalog, options.boardGrade);
  const { pool, fallbackBox } = candidatePoolFor(options);

  // Design on every order (up to SEARCH_MAX_ORDERS; larger uploads use an evenly spread,
  // jittered systematic sample). Designing on a 350-order sample overfitted the sample.
  const searchSample =
    orders.length <= SEARCH_MAX_ORDERS ? orders : sampleDeterministic(orders, SEARCH_MAX_ORDERS, rng);

  const allBoxes = [...pool, fallbackBox];
  const fallbackIdx = allBoxes.length - 1;
  const costMatrix = buildSearchCostMatrix(searchSample, allBoxes, options);

  const solveForK = (k: number): BoxSpec[] => {
    const numToPick = Math.max(1, k - 1); // +1 is fallbackBox
    const { indices } = searchBoxSet(costMatrix, pool.length, fallbackIdx, numToPick, {
      localSearch: params.localSearch ?? true,
    });
    const suite = [...indices.map((idx) => pool[idx]), fallbackBox];
    return suite.sort(
      (a, b) =>
        a.innerDims.l * a.innerDims.w * a.innerDims.h -
        b.innerDims.l * b.innerDims.w * b.innerDims.h
    );
  };

  // Full evaluation on Baseline (symmetric multi-box split so both suites fulfill the exact same orders)
  const baselineMode = params.baselineMode ?? "status-quo";
  const baselineEval = evaluateSuiteOnOrders(
    orders,
    baselineSuite,
    baselinePackingOptions(options, baselineMode)
  );

  // Pareto sweep across K = 3, 4, 5, 6, 8, 10, 12 (plus targetK if not in list)
  const kValues = params.computeFullPareto
    ? Array.from(new Set([3, 4, 5, 6, 8, 10, 12, targetK])).sort((a, b) => a - b)
    : [targetK];

  const paretoFrontier: ParetoPoint[] = [];
  let chosenSuite: BoxSpec[] = [];
  let chosenEval: { results: OrderPackingResult[]; metrics: SuiteMetrics } | null =
    null;

  for (const k of kValues) {
    const suiteK = solveForK(k);
    // For non-target Pareto points on huge datasets (>2000), evaluate on 1000-order subsample for snappy speed;
    // ALWAYS evaluate the chosen targetK on 100% of orders!
    const evalOrders =
      k === targetK || orders.length <= 1500
        ? orders
        : sampleDeterministic(orders, 1000, createSeededRng(1000 + k));

    const resK = evaluateSuiteOnOrders(evalOrders, suiteK, options);
    const baseResultsK =
      evalOrders.length === orders.length
        ? baselineEval.results
        : evaluateSuiteOnOrders(
            evalOrders,
            baselineSuite,
            baselinePackingOptions(options, baselineMode)
          ).results;
    const matchedK = matchedComparison(baseResultsK, resK.results);

    const impactK = computeImpactDelta(
      matchedK.baseline,
      matchedK.optimized,
      params.annualizedOrders ?? orders.length,
      co2eFactorSetFor(options.catalog)
    );

    paretoFrontier.push({
      k,
      suite: suiteK,
      metrics: matchedK.optimized,
      impactVsBaseline: impactK,
    });

    if (k === targetK) {
      chosenSuite = suiteK;
      chosenEval = resK;
    }
  }

  // 4-Tier Fragile Buffer Sensitivity Matrix (0 / 0.5 / 1.0 / 2.0 cm): the chosen box set,
  // re-packed on the FULL dataset at each padding, so the current-padding row is exactly
  // the headline run and every row uses the same units (median-based money, materials CO2e).
  const sensSample = orders;
  const sensTiers: Array<{
    paddingCm: number;
    label: "ideal" | "standard" | "fragile" | "heavy";
  }> = [
    { paddingCm: 0, label: "ideal" },
    { paddingCm: 0.5, label: "standard" },
    { paddingCm: 1.0, label: "fragile" },
    { paddingCm: 2.0, label: "heavy" },
  ];

  const sensitivityMatrix: SensitivityRow[] = sensTiers.map((tier) => {
    const tierOpt = { ...options, bufferPaddingCm: tier.paddingCm };
    // Current padding on the full dataset is exactly the headline run: reuse it
    const reuseHeadline =
      sensSample === orders && tier.paddingCm === options.bufferPaddingCm;
    const baseEvalS = reuseHeadline
      ? baselineEval
      : evaluateSuiteOnOrders(
          sensSample,
          baselineSuite,
          baselinePackingOptions(tierOpt, baselineMode)
        );
    const optEvalS = reuseHeadline
      ? chosenEval!
      : evaluateSuiteOnOrders(sensSample, chosenSuite, tierOpt);
    const matchedS = matchedComparison(baseEvalS.results, optEvalS.results);
    const tierSavings: number[] = [];
    baseEvalS.results.forEach((b, i) => {
      const o = optEvalS.results[i];
      if (b.success && o.success) tierSavings.push(b.totalCostUsd - o.totalCostUsd);
    });
    tierSavings.sort((x, y) => x - y);
    const tierMedian = tierSavings.length
      ? tierSavings[Math.floor((tierSavings.length - 1) / 2)]
      : 0;
    const deltaS = computeImpactDelta(
      matchedS.baseline,
      matchedS.optimized,
      params.annualizedOrders ?? orders.length,
      co2eFactorSetFor(options.catalog)
    );
    return {
      paddingCm: tier.paddingCm,
      label: tier.label,
      ppwrCompliancePct:
        Math.round(matchedS.optimized.ppwrComplianceRate * 1000) / 10,
      ppwrGainPp: deltaS.ppwrComplianceGainPp,
      wasteSavedKg: Math.round(deltaS.totalPhysicalWasteSavedKg),
      // Materials only, like the dashboard headline (freight is an upper-bound side estimate)
      co2eSavedMT:
        Math.round((deltaS.corrugatedCo2eSavedMT + deltaS.ldpeCo2eSavedMT) * 100) / 100,
      // Median per-order saving (a typical order; the mean is pulled up by large parcels)
      costSavedUsd: Math.round(tierMedian * 100) / 100,
    };
  });

  const elapsedMs = Math.max(
    1,
    Math.round(
      (typeof performance !== "undefined" ? performance.now() : Date.now()) -
        tStart
    )
  );

  const matched = matchedComparison(baselineEval.results, chosenEval!.results);
  const perOrderSavings: number[] = [];
  const baseCosts: number[] = [];
  const optCosts: number[] = [];
  baselineEval.results.forEach((b, i) => {
    const o = chosenEval!.results[i];
    if (b.success && o.success) {
      perOrderSavings.push(b.totalCostUsd - o.totalCostUsd);
      baseCosts.push(b.totalCostUsd);
      optCosts.push(o.totalCostUsd);
    }
  });
  const median = (xs: number[]) => {
    if (!xs.length) return 0;
    const v = [...xs].sort((x, y) => x - y);
    return Math.round(v[Math.floor((v.length - 1) / 2)] * 100) / 100;
  };
  perOrderSavings.sort((x, y) => x - y);
  const qs = (p: number) =>
    perOrderSavings.length
      ? Math.round(perOrderSavings[Math.floor((perOrderSavings.length - 1) * p)] * 100) / 100
      : 0;
  return {
    savingPerOrderUsd: {
      p25: qs(0.25),
      median: qs(0.5),
      p75: qs(0.75),
      // Same definition as benchmarkHeadline.ts, so the app and `npm run benchmark` agree
      shareMoreExpensive:
        Math.round((perOrderSavings.filter((x) => x < 0).length / Math.max(1, perOrderSavings.length)) * 1000) / 1000,
    },
    medianCostPerOrderUsd: { baseline: median(baseCosts), optimized: median(optCosts) },
    coverage: matched.coverage,
    baselineSuite,
    baselineMetrics: matched.baseline,
    optimizedSuite: chosenSuite,
    optimizedMetrics: matched.optimized,
    paretoFrontier,
    sensitivityMatrix,
    telemetry: {
      ordersEvaluated: orders.length,
      searchOrders: searchSample.length,
      seed,
      elapsedMs,
    },
    sampleResultsBaseline: baselineEval.results.slice(0, 25),
    sampleResultsOptimized: chosenEval!.results.slice(0, 25),
  };
}

function sampleDeterministic<T>(arr: T[], count: number, rng: () => number): T[] {
  if (arr.length <= count) return arr;
  const step = arr.length / count;
  const out: T[] = [];
  for (let i = 0; i < count; i++) {
    const idx = Math.min(arr.length - 1, Math.floor(i * step + rng() * step));
    out.push(arr[idx]);
  }
  return out;
}

/**
 * Parse merchant CSV (supports both cm/g Olist format and in/lb Shopify format).
 * Required columns (case-insensitive):
 * order_id, sku (optional), category (optional),
 * length_cm / length_in, width_cm / width_in, height_cm / height_in,
 * weight_g / weight_lb (optional: 1 lb assumed and reported), quantity (optional).
 * Quoted fields (e.g. "Home, Garden") are parsed per RFC 4180.
 */
export function parseOrdersCsv(csvText: string): {
  orders: Order[];
  droppedRows: number;
  /** Rows dropped because a single side exceeds 48 in (not a parcel) */
  oversizeRows: number;
  /** Item rows with no usable weight; 1 lb was assumed */
  defaultWeightRows: number;
  /** Rows dropped because quantity was zero, negative or not a number */
  invalidQuantityRows: number;
  /** Rows whose quantity was above 50 and was capped at 50 */
  cappedQuantityRows: number;
  /** Rows with more fields than the header (misaligned), dropped */
  malformedRows: number;
  /** Rows the merchant marked as able to ship in their own packaging (SIPP) */
  sippFlaggedRows: number;
  /** Rows the merchant marked as fragile */
  fragileFlaggedRows: number;
  /** SIPP-flagged rows in multi-item orders (the flag only applies to single-item orders) */
  sippFlagIgnoredRows: number;
  error?: string;
  /** Which kind of failure `error` is, so the UI can explain it in the visitor's language */
  errorCode?: "empty" | "unclosed-quote" | "missing-columns" | "no-valid-rows";
  /** Column names found in the file (for "missing-columns") */
  foundHeaders?: string[];
  /** Data rows read (for "no-valid-rows") */
  totalRows?: number;
} {
  const empty = (
    error: string,
    errorCode: "empty" | "unclosed-quote" | "missing-columns",
    foundHeaders?: string[]
  ) => ({
    orders: [],
    droppedRows: 0,
    oversizeRows: 0,
    defaultWeightRows: 0,
    invalidQuantityRows: 0,
    cappedQuantityRows: 0,
    malformedRows: 0,
    sippFlaggedRows: 0,
    fragileFlaggedRows: 0,
    sippFlagIgnoredRows: 0,
    error,
    errorCode,
    foundHeaders,
  });
  const delimiter = detectDelimiter(csvText);
  const decimalComma = delimiter === ";";
  const num = (raw: string | undefined) => parseLooseNumber(raw, decimalComma);
  if (hasUnclosedQuote(csvText, delimiter)) {
    return empty("The CSV has a quoted field that is never closed (an odd number of \" characters).", "unclosed-quote");
  }
  const lines = parseCsvRows(csvText, delimiter);

  if (lines.length < 2) {
    return empty("CSV must include a header row and at least one order row.", "empty");
  }

  const headers = lines[0].map(normalizeHeader);

  // First alias in priority order that exists in the header (so "order_id" beats "id")
  const findCol = (names: string[]) =>
    names.map((n) => headers.indexOf(n)).find((i) => i >= 0) ?? -1;

  const orderCol = findCol(["order_id", "orderid", "order", "id"]);
  const skuCol = findCol(["sku", "product_id", "item_id", "item"]);
  const catCol = findCol(["category", "product_category", "type"]);

  const lCmCol = findCol(["length_cm", "product_length_cm", "l_cm"]);
  const wCmCol = findCol(["width_cm", "product_width_cm", "w_cm"]);
  const hCmCol = findCol(["height_cm", "product_height_cm", "h_cm"]);
  const lMmCol = findCol(["length_mm", "l_mm"]);
  const wMmCol = findCol(["width_mm", "w_mm"]);
  const hMmCol = findCol(["height_mm", "h_mm"]);
  const wtGCol = findCol(["weight_g", "product_weight_g", "grams"]);
  const wtKgCol = findCol(["weight_kg", "kg"]);

  const lInCol = findCol(["length_in", "length", "l_in", "l"]);
  const wInCol = findCol(["width_in", "width", "w_in", "w"]);
  const hInCol = findCol(["height_in", "height", "h_in", "h"]);
  const wtLbCol = findCol(["weight_lb", "weight_lbs", "lb", "lbs"]);
  // A unit-less "weight" column follows the size units: grams with cm, pounds with inches
  const wtPlainCol = findCol(["weight"]);
  const qtyCol = findCol(["quantity", "qty", "units"]);
  // Optional merchant flags: which items can ship in their own (sales) packaging, which are fragile
  const sippCol = findCol(["ships_in_own_packaging", "ships_in_own_box", "sipp"]);
  const fragileCol = findCol(["fragile"]);
  const flag = (raw: string | undefined): boolean | undefined => {
    const t = (raw ?? "").trim().toLowerCase();
    if (["1", "y", "yes", "true", "x"].includes(t)) return true;
    if (["0", "n", "no", "false"].includes(t)) return false;
    return undefined;
  };

  const useCm = lCmCol >= 0 && wCmCol >= 0 && hCmCol >= 0;
  const useMm = !useCm && lMmCol >= 0 && wMmCol >= 0 && hMmCol >= 0;
  const useMetric = useCm || useMm;
  const useImperial = lInCol >= 0 && wInCol >= 0 && hInCol >= 0;
  // Metric sizes are read in cm (mm columns are divided by 10)
  const metricCols = useMm ? [lMmCol, wMmCol, hMmCol] : [lCmCol, wCmCol, hCmCol];
  const metricScale = useMm ? 0.1 : 1;

  if (orderCol < 0 || (!useMetric && !useImperial)) {
    return empty(
      "Missing required columns. Expected: order_id, length_cm/width_cm/height_cm (or _mm, or length_in/width_in/height_in), weight_g (or weight_kg / weight_lb).",
      "missing-columns",
      lines[0].map((h) => h.trim()).filter(Boolean)
    );
  }

  const orderMap = new Map<string, OrderItem[]>();
  let droppedRows = 0;
  let oversizeRows = 0;
  let defaultWeightRows = 0;
  let invalidQuantityRows = 0;
  let cappedQuantityRows = 0;
  let malformedRows = 0;
  let sippFlaggedRows = 0;
  let fragileFlaggedRows = 0;
  const sippRowsByOrder = new Map<string, number>();

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].map((c) => c.trim());
    // More fields than the header means the row is misaligned (e.g. an unquoted delimiter)
    if (cols.length > headers.length) {
      droppedRows++;
      malformedRows++;
      continue;
    }
    const orderId = cols[orderCol];
    if (!orderId) {
      droppedRows++;
      continue;
    }

    const rawL = useMetric ? num(cols[metricCols[0]]) * metricScale : num(cols[lInCol]);
    const rawW = useMetric ? num(cols[metricCols[1]]) * metricScale : num(cols[wInCol]);
    const rawH = useMetric ? num(cols[metricCols[2]]) * metricScale : num(cols[hInCol]);
    // Grams (or kg) first, then pounds, then a unit-less weight in the sizes' unit system
    const kgVal = wtKgCol >= 0 ? num(cols[wtKgCol]) : NaN;
    const grams = wtGCol >= 0 ? num(cols[wtGCol]) : Number.isFinite(kgVal) ? kgVal * 1000 : NaN;
    const pounds = wtLbCol >= 0 ? num(cols[wtLbCol]) : NaN;
    const plain = wtPlainCol >= 0 ? num(cols[wtPlainCol]) : NaN;
    const ok = (x: number) => Number.isFinite(x) && x > 0;
    const weightFromRow = ok(grams)
      ? grams / 1000 / KG_PER_LB
      : ok(pounds)
        ? pounds
        : ok(plain)
          ? useMetric
            ? plain / 1000 / KG_PER_LB
            : plain
          : NaN;

    if (
      !Number.isFinite(rawL) ||
      !Number.isFinite(rawW) ||
      !Number.isFinite(rawH) ||
      rawL <= 0 ||
      rawW <= 0 ||
      rawH <= 0
    ) {
      droppedRows++;
      continue;
    }

    const lIn = useMetric ? cmToIn(rawL) : rawL;
    const wIn = useMetric ? cmToIn(rawW) : rawW;
    const hIn = useMetric ? cmToIn(rawH) : rawH;
    const hasWeight = Number.isFinite(weightFromRow) && weightFromRow > 0;
    const weightLb = hasWeight ? Math.max(0.1, weightFromRow) : 1.0;

    // Reject physically implausible outliers (> 48" single dimension)
    if (lIn > 48 || wIn > 48 || hIn > 48) {
      droppedRows++;
      oversizeRows++;
      continue;
    }
    // Blank quantity means 1; zero, negative or non-numeric quantities are dropped and counted
    const qtyText = qtyCol >= 0 ? (cols[qtyCol] ?? "").trim() : "";
    const rawQty = qtyText === "" ? 1 : Math.floor(num(qtyText));
    if (!Number.isFinite(rawQty) || rawQty <= 0) {
      droppedRows++;
      invalidQuantityRows++;
      continue;
    }
    if (rawQty > 50) cappedQuantityRows++;
    const qty = Math.min(rawQty, 50);
    if (!hasWeight) defaultWeightRows++;

    const item: OrderItem = {
      sku: skuCol >= 0 && cols[skuCol] ? cols[skuCol] : `SKU-${i}`,
      category: catCol >= 0 && cols[catCol] ? cols[catCol] : "general",
      lIn: Math.round(lIn * 100) / 100,
      wIn: Math.round(wIn * 100) / 100,
      hIn: Math.round(hIn * 100) / 100,
      weightLb: Math.round(weightLb * 100) / 100,
    };
    if (sippCol >= 0) {
      // With a flag column, unflagged items are "no" rather than guessed by the size rule
      item.sippEligible = flag(cols[sippCol]) ?? false;
      if (item.sippEligible) {
        sippFlaggedRows++;
        sippRowsByOrder.set(orderId, (sippRowsByOrder.get(orderId) ?? 0) + 1);
      }
    }
    if (fragileCol >= 0) {
      const f = flag(cols[fragileCol]);
      if (f !== undefined) item.fragile = f;
      if (f) fragileFlaggedRows++;
    }

    const list = orderMap.get(orderId) ?? [];
    for (let u = 0; u < qty; u++) list.push({ ...item });
    orderMap.set(orderId, list);
  }

  const orders: Order[] = Array.from(orderMap.entries()).map(
    ([orderId, items]) => ({ orderId, items })
  );
  let sippFlagIgnoredRows = 0;
  for (const o of orders) {
    if (o.items.length > 1) sippFlagIgnoredRows += sippRowsByOrder.get(o.orderId) ?? 0;
  }

  if (orders.length === 0) {
    return {
      orders: [],
      droppedRows,
      oversizeRows,
      defaultWeightRows,
      invalidQuantityRows,
      cappedQuantityRows,
      malformedRows,
      sippFlaggedRows,
      fragileFlaggedRows,
      sippFlagIgnoredRows,
      error: "No valid order rows remained after dimension validation.",
      errorCode: "no-valid-rows",
      totalRows: lines.length - 1,
    };
  }

  return {
    orders,
    droppedRows,
    oversizeRows,
    defaultWeightRows,
    invalidQuantityRows,
    cappedQuantityRows,
    malformedRows,
    sippFlaggedRows,
    fragileFlaggedRows,
    sippFlagIgnoredRows,
  };
}
