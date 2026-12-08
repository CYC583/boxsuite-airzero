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
 * Deterministic Mulberry32 PRNG so Simulated Annealing & subsampling are
 * 100% reproducible across every browser and CI test run.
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
  saIterations: number;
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

/**
 * Outer-layer Box-Suite Optimizer:
 * 1. Always anchors the largest fallback box so 100% of packable orders succeed.
 * 2. Uses fast deterministic Greedy Forward Selection + Simulated Annealing swap
 *    refinement on a stratified subsample to find, for every K in [3..maxK], the K-box suite with the
 *    lowest weighted composite cost (shipping + board + void + PPWR; one weighted
 *    objective, not a Pareto search).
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
  /** Simulated-annealing swap iterations after the greedy warm start (default 80; 0 = greedy only, for ablation) */
  saIterations?: number;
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

  // Stratified subsample (up to 350 orders) for fast inner SA evaluation
  const searchSample =
    orders.length <= 350 ? orders : sampleDeterministic(orders, 350, rng);

  // Precompute single-box objective cost matrix: costMatrix[orderIdx][boxIdx]
  // Using fast single-box pass makes SA 50x faster while remaining exact for single cartons
  const singleOpts: PackingOptions = {
    ...options,
    enableMultiBoxSplit: false,
  };
  const allBoxes = [...pool, fallbackBox];
  const fallbackIdx = allBoxes.length - 1;
  const INF_COST = 1e6;

  const costMatrix: Float64Array[] = searchSample.map((order) => {
    const row = new Float64Array(allBoxes.length);
    for (let b = 0; b < allBoxes.length; b++) {
      const res = packOrderWithSuite(order, [allBoxes[b]], singleOpts);
      if (!res.success) {
        row[b] = INF_COST;
      } else {
        const ppwrPen = res.ppwrCompliant ? 0 : 2.5;
        // Material shadow pricing so SA actively minimizes corrugated board & LDPE mass,
        // preferring true right-sized smaller boxes over oversized Multi-Depth boxes
        const materialPen =
          res.totalBoardKg * MATERIALS_BOARD_WEIGHT + res.totalLdpeKg * MATERIALS_LDPE_WEIGHT;
        row[b] =
          options.objective === "materials" ? ppwrPen + materialPen : res.totalCostUsd + ppwrPen + materialPen;
      }
    }
    return row;
  });

  const evalIndexSet = (indices: number[]): number => {
    let total = 0;
    for (let i = 0; i < costMatrix.length; i++) {
      const row = costMatrix[i];
      let best = row[fallbackIdx];
      for (let j = 0; j < indices.length; j++) {
        const c = row[indices[j]];
        if (c < best) best = c;
      }
      total += best;
    }
    return total;
  };

  // Greedy forward selection + Simulated Annealing swap refinement for a given K
  const solveForK = (k: number): BoxSpec[] => {
    const numToPick = Math.max(1, k - 1); // +1 is fallbackBox
    const selected: number[] = [];
    const used = new Set<number>();

    // Greedy warm start
    for (let step = 0; step < numToPick; step++) {
      let bestIdx = -1;
      let bestCost = Infinity;
      for (let b = 0; b < pool.length; b++) {
        if (used.has(b)) continue;
        const candidate = [...selected, b];
        const cost = evalIndexSet(candidate);
        if (cost < bestCost) {
          bestCost = cost;
          bestIdx = b;
        }
      }
      if (bestIdx >= 0) {
        selected.push(bestIdx);
        used.add(bestIdx);
      }
    }

    // Simulated Annealing swap refinement (80 iterations unless saIterations says otherwise)
    const saIterations = params.saIterations ?? 80;
    let current = [...selected];
    let currentCost = evalIndexSet(current);
    let best = [...current];
    let bestCost = currentCost;
    let temp = 15.0;

    for (let iter = 0; iter < saIterations; iter++) {
      const swapPos = Math.floor(rng() * current.length);
      const newBox = Math.floor(rng() * pool.length);
      if (current.includes(newBox)) {
        temp *= 0.96;
        continue;
      }
      const next = [...current];
      next[swapPos] = newBox;
      const nextCost = evalIndexSet(next);
      const delta = nextCost - currentCost;

      if (delta < 0 || rng() < Math.exp(-delta / Math.max(0.05, temp))) {
        current = next;
        currentCost = nextCost;
        if (currentCost < bestCost) {
          best = [...current];
          bestCost = currentCost;
        }
      }
      temp *= 0.96;
    }

    const suite = [...best.map((idx) => pool[idx]), fallbackBox];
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
      saIterations: 80,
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
} {
  const empty = (error: string) => ({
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
  });
  const delimiter = detectDelimiter(csvText);
  const decimalComma = delimiter === ";";
  const num = (raw: string | undefined) => parseLooseNumber(raw, decimalComma);
  if (hasUnclosedQuote(csvText, delimiter)) {
    return empty("The CSV has a quoted field that is never closed (an odd number of \" characters).");
  }
  const lines = parseCsvRows(csvText, delimiter);

  if (lines.length < 2) {
    return empty("CSV must include a header row and at least one order row.");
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
      "Missing required columns. Expected: order_id, length_cm/width_cm/height_cm (or _mm, or length_in/width_in/height_in), weight_g (or weight_kg / weight_lb)."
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
