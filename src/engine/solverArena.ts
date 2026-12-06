import { BoxSpec, Order, PackingOptions } from "./types";
import { getCandidateCatalog } from "./boxCatalog";
import { packOrderWithSuite } from "./packer3d";
import { createSeededRng, evaluateSuiteOnOrders } from "./suiteOptimizer";

export interface ArenaIterationPoint {
  iter: number;
  temperature: number;
  saBestAvgCost: number;
  saCurrentAvgCost: number;
  greedyAvgCost: number;
  volQuantileAvgCost: number;
  accepted: boolean;
}

export interface SolverCompetitorResult {
  id: "greedy" | "volume_quantile" | "boxsuite_sa";
  name: string;
  reference: string;
  avgCostUsd: number;
  ppwrCompliancePct: number;
  avgEmptySpacePct: number;
  totalBoardKg: number;
  totalLdpeKg: number;
  elapsedMs: number;
  ordersPerSec: number;
  selectedBoxes: BoxSpec[];
}

export interface SolverArenaResult {
  ordersEvaluated: number;
  targetK: number;
  seed: number;
  competitors: [
    SolverCompetitorResult,
    SolverCompetitorResult,
    SolverCompetitorResult
  ];
  convergenceTrace: ArenaIterationPoint[];
  saVsGreedySavingsPct: number;
  saVsVolQuantileSavingsPct: number;
}

/**
 * Runs a true 3-way head-to-head benchmark on real orders:
 *  1. Evenly spaced catalog sizes (every n-th candidate size; naive baseline)
 *  2. Volume-quantile sizing: for each order-volume quantile, the candidate box closest to
 *     1.45x that volume (a simple heuristic; not k-medoids/PAM clustering)
 *  3. BoxSuite Multi-Objective Simulated Annealing (Our champion solver)
 *
 * Returns full per-iteration convergence telemetry for live animation & auditing.
 */
export function runSolverArena(params: {
  orders: Order[];
  targetK: number;
  options: PackingOptions;
  seed?: number;
  iterations?: number;
}): SolverArenaResult {
  const { orders, options } = params;
  const targetK = Math.max(3, Math.min(12, params.targetK));
  const seed = params.seed ?? 20261221;
  const iterations = params.iterations ?? 64;
  const rng = createSeededRng(seed);

  // Deterministic evaluation slice (up to 300 orders for sub-second interactive arena)
  const evalOrders =
    orders.length <= 300
      ? orders
      : Array.from({ length: 300 }, (_, i) => {
          const step = orders.length / 300;
          return orders[Math.min(orders.length - 1, Math.floor(i * step))];
        });

  const catalog = getCandidateCatalog({
    grade: options.boardGrade,
    dimSafe: options.enableDimSafe,
    multiDepth: options.enableMultiDepth,
    catalog: options.catalog,
  });
  const fallbackIdx = catalog.length - 1;
  const poolLen = catalog.length - 1;

  const singleOpts: PackingOptions = { ...options, enableMultiBoxSplit: false };
  const INF = 1e6;

  // Precompute exact objective matrix for all candidate boxes
  const costMatrix: Float64Array[] = evalOrders.map((order) => {
    const row = new Float64Array(catalog.length);
    for (let b = 0; b < catalog.length; b++) {
      const res = packOrderWithSuite(order, [catalog[b]], singleOpts);
      if (!res.success) {
        row[b] = INF;
      } else {
        const ppwrPen = res.ppwrCompliant ? 0 : 2.5;
        const matPen = res.totalBoardKg * 5.0 + res.totalLdpeKg * 8.0;
        // EU (materials) mode: no carrier cost in the objective
        row[b] = (options.objective === "materials" ? 0 : res.totalCostUsd) + ppwrPen + matPen;
      }
    }
    return row;
  });

  const evalSetObj = (indices: number[]): number => {
    let total = 0;
    let finiteCount = 0;
    for (let i = 0; i < costMatrix.length; i++) {
      const row = costMatrix[i];
      let best = INF;
      for (let j = 0; j < indices.length; j++) {
        const v = row[indices[j]];
        if (v < best) best = v;
      }
      if (best < INF) {
        total += best;
        finiteCount++;
      }
    }
    return finiteCount > 0 ? total / finiteCount : 0;
  };

  // --- COMPETITOR 1: evenly spaced catalog sizes (every n-th candidate) ---
  const t1 = performance.now();
  const greedySet: number[] = [fallbackIdx];
  const stride = Math.max(1, Math.floor(poolLen / Math.max(1, targetK - 1)));
  for (let k = 0; k < targetK - 1; k++) {
    const idx = Math.min(poolLen - 1, Math.floor((k + 0.5) * stride));
    if (!greedySet.includes(idx)) greedySet.push(idx);
  }
  while (greedySet.length < targetK) {
    for (let b = 0; b < poolLen && greedySet.length < targetK; b++) {
      if (!greedySet.includes(b)) greedySet.push(b);
    }
  }
  const greedyObj = evalSetObj(greedySet);
  const greedyBoxes = greedySet.map((i) => catalog[i]);
  const greedyEval = evaluateSuiteOnOrders(evalOrders, greedyBoxes, options);
  const greedyMs = Math.max(1, performance.now() - t1);

  // --- COMPETITOR 2: volume-quantile sizing ---
  const t2 = performance.now();
  // Sum each order's item volume, take K-1 volume quantiles, and pick the candidate box closest
  // to 1.45x each quantile (headroom for 3D shape). A simple heuristic, not k-medoids/PAM.
  const orderBestVols = evalOrders.map((o) => {
    let vol = 0;
    for (const it of o.items) vol += it.lIn * it.wIn * it.hIn;
    return vol;
  });
  const sortedVols = [...orderBestVols].sort((a, b) => a - b);
  const volQuantileSet: number[] = [fallbackIdx];
  for (let q = 1; q < targetK; q++) {
    const quantileVol =
      sortedVols[Math.min(sortedVols.length - 1, Math.floor((q / targetK) * sortedVols.length))];
    // Find catalog box closest to 1.45x quantile volume (to fit 3D aspect ratios)
    let bestBox = 0;
    let bestDiff = Infinity;
    for (let b = 0; b < poolLen; b++) {
      if (volQuantileSet.includes(b)) continue;
      const boxVol =
        catalog[b].innerDims.l * catalog[b].innerDims.w * catalog[b].innerDims.h;
      const diff = Math.abs(boxVol - quantileVol * 1.45);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestBox = b;
      }
    }
    if (!volQuantileSet.includes(bestBox)) volQuantileSet.push(bestBox);
  }
  const volQuantileObj = evalSetObj(volQuantileSet);
  const volQuantileBoxes = volQuantileSet.map((i) => catalog[i]);
  const volQuantileEval = evaluateSuiteOnOrders(evalOrders, volQuantileBoxes, options);
  const volQuantileMs = Math.max(1, performance.now() - t2);

  // --- COMPETITOR 3: BoxSuite Multi-Objective Simulated Annealing ---
  const t3 = performance.now();
  // Initialize from the better of the two baselines, then run SA with adaptive swap & double-swap
  let currentSet = [...greedySet];
  let currentObj = evalSetObj(currentSet);
  let bestSet = [...currentSet];
  let bestObj = currentObj;

  // Also check if the volume-quantile set is a better starting seed
  if (volQuantileObj < bestObj) {
    currentSet = [...volQuantileSet];
    currentObj = volQuantileObj;
    bestSet = [...volQuantileSet];
    bestObj = volQuantileObj;
  }

  const convergenceTrace: ArenaIterationPoint[] = [];
  let temp = 1.6;
  const cooling = 0.935;

  for (let iter = 1; iter <= iterations; iter++) {
    const candidate = [...currentSet];
    // Adaptive perturbation: 25% double-swap early, 100% precision single-swap late
    const swaps = iter < iterations * 0.35 && rng() < 0.28 ? 2 : 1;
    for (let s = 0; s < swaps; s++) {
      const slot = 1 + Math.floor(rng() * (candidate.length - 1));
      let nextBox = Math.floor(rng() * poolLen);
      let guard = 0;
      while (candidate.includes(nextBox) && guard < 20) {
        nextBox = (nextBox + 1) % poolLen;
        guard++;
      }
      if (!candidate.includes(nextBox)) {
        candidate[slot] = nextBox;
      }
    }

    const candObj = evalSetObj(candidate);
    const delta = candObj - currentObj;
    const accepted = delta < 0 || rng() < Math.exp(-delta / Math.max(0.01, temp));

    if (accepted) {
      currentSet = candidate;
      currentObj = candObj;
      if (candObj < bestObj) {
        bestSet = [...candidate];
        bestObj = candObj;
      }
    }

    convergenceTrace.push({
      iter,
      temperature: Number(temp.toFixed(3)),
      saBestAvgCost: Number(bestObj.toFixed(3)),
      saCurrentAvgCost: Number(currentObj.toFixed(3)),
      greedyAvgCost: Number(greedyObj.toFixed(3)),
      volQuantileAvgCost: Number(volQuantileObj.toFixed(3)),
      accepted,
    });

    temp *= cooling;
  }

  const saBoxes = bestSet.map((i) => catalog[i]);
  const saEval = evaluateSuiteOnOrders(evalOrders, saBoxes, options);
  const saMs = Math.max(1, performance.now() - t3);

  const toComp = (
    id: SolverCompetitorResult["id"],
    name: string,
    reference: string,
    ev: ReturnType<typeof evaluateSuiteOnOrders>,
    ms: number,
    boxes: BoxSpec[]
  ): SolverCompetitorResult => {
    const packed = Math.max(1, ev.metrics.packedCount);
    return {
      id,
      name,
      reference,
      avgCostUsd: Number((ev.metrics.totalCostUsd / packed).toFixed(2)),
      ppwrCompliancePct: Number((ev.metrics.ppwrComplianceRate * 100).toFixed(1)),
      avgEmptySpacePct: Number((ev.metrics.avgEmptySpaceRatio * 100).toFixed(1)),
      totalBoardKg: Number(ev.metrics.totalBoardKg.toFixed(1)),
      totalLdpeKg: Number(ev.metrics.totalLdpeKg.toFixed(2)),
      elapsedMs: Number(ms.toFixed(1)),
      ordersPerSec: Math.round((evalOrders.length / ms) * 1000),
      selectedBoxes: boxes,
    };
  };

  const cGreedy = toComp(
    "greedy",
    "Evenly Spaced Sizes",
    "Every n-th candidate size (naive)",
    greedyEval,
    greedyMs,
    greedyBoxes
  );
  const cVolQuantile = toComp(
    "volume_quantile",
    "Volume-Quantile Sizing",
    "Box nearest each order-volume quantile (heuristic)",
    volQuantileEval,
    volQuantileMs,
    volQuantileBoxes
  );
  const cSa = toComp(
    "boxsuite_sa",
    "BoxSuite Multi-Objective SA",
    "Adaptive Swap + Material/PPWR Penalty",
    saEval,
    saMs,
    saBoxes
  );

  const saVsGreedySavingsPct =
    cGreedy.avgCostUsd > 0
      ? Number(
          (((cGreedy.avgCostUsd - cSa.avgCostUsd) / cGreedy.avgCostUsd) * 100).toFixed(1)
        )
      : 0;
  const saVsVolQuantileSavingsPct =
    cVolQuantile.avgCostUsd > 0
      ? Number(
          (
            ((cVolQuantile.avgCostUsd - cSa.avgCostUsd) / cVolQuantile.avgCostUsd) *
            100
          ).toFixed(1)
        )
      : 0;

  return {
    ordersEvaluated: evalOrders.length,
    targetK,
    seed,
    competitors: [cGreedy, cVolQuantile, cSa],
    convergenceTrace,
    saVsGreedySavingsPct,
    saVsVolQuantileSavingsPct,
  };
}
