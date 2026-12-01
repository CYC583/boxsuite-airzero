import {
  ImpactDelta,
  IN3_PER_FT3,
  OrderPackingResult,
  SHORT_TON_PER_KG,
  SuiteMetrics,
} from "./types";

/**
 * Official US EPA WARM Version 16 (Dec 2023) & EPA GHG Emission Factors Hub (2025/2026)
 *
 * - Corrugated Containers (WARM v16 Exhibit 1-1, MTCO2e / short ton): source reduction −5.58
 *   (current input mix), recycling −3.14, landfilling +0.18. Avoiding a box saves the
 *   difference between what that box would have caused and source reduction:
 *     box would have been recycled  → −3.14 − (−5.58) = 2.44  (used: conservative)
 *     box would have been landfilled → 0.18 − (−5.58) = 5.76  (reported as the upper end)
 * - LDPE Void Fill Film: Source reduction (-1.80) vs Landfill (+0.02) -> 1.82 MTCO2e / short ton
 *   (WARM v16 marks LDPE film recycling as NA / not viable).
 * - Medium/Heavy-Duty Freight Truck: 1.309 kg CO2e / vehicle-mile; 53-ft trailer usable volume
 *   3,000 ft^3; average parcel linehaul distance 750 miles. Upper bound only: parcel networks
 *   do not remove trailer trips one-for-one, so this is kept out of the headline.
 */
/**
 * Saving haircut for the "conservative" money figure (keeps 65% of the computed saving).
 * Separate from the 0.75 rate factor applied to the Zone-5 list-rate approximation.
 */
export const CONSERVATIVE_SAVINGS_FACTOR = 0.65;

export const EPA_FACTORS = {
  corrugatedAvoidedMTPerShortTon: 2.44,
  corrugatedAvoidedUpperMTPerShortTon: 5.76,
  ldpeAvoidedMTPerShortTon: 1.82,
  truckKgCo2ePerVehicleMile: 1.309,
  trailerUsableVolumeFt3: 3000,
  avgLinehaulMiles: 750,
} as const;

export function aggregateSuiteMetrics(
  results: OrderPackingResult[]
): SuiteMetrics {
  const orderCount = results.length;
  let packedCount = 0;
  let ppwrCompliantCount = 0;
  let sumEmptySpace = 0;
  let totalBoardSqFt = 0;
  let totalBoardKg = 0;
  let totalLdpeLiters = 0;
  let totalLdpeKg = 0;
  let totalOuterVolumeIn3 = 0;
  let totalShippingUsd = 0;
  let totalPackagingUsd = 0;
  let ahsTriggeredCount = 0;
  let zeroBoxSippCount = 0;
  let zeroBoxMailerCount = 0;
  let splitShipmentCount = 0;
  let diagonalRotatedCount = 0;
  let multiDepthCutCount = 0;
  const boxUsage: Record<string, number> = {};

  for (const r of results) {
    if (!r.success) continue;
    packedCount++;
    if (r.ppwrCompliant) ppwrCompliantCount++;
    sumEmptySpace += r.maxEmptySpaceRatio;
    totalBoardKg += r.totalBoardKg;
    totalLdpeKg += r.totalLdpeKg;
    totalShippingUsd += r.totalShippingUsd;
    totalPackagingUsd += r.totalPackagingUsd;
    if (r.ahsTriggered) ahsTriggeredCount++;
    if (r.zeroBoxMode === "sipp") zeroBoxSippCount++;
    if (
      r.zeroBoxMode === "paper-mailer" ||
      r.zeroBoxMode === "poly-mailer"
    ) {
      zeroBoxMailerCount++;
    }
    if (r.isSplitShipment) splitShipmentCount++;
    if (r.usedDiagonalRotation) diagonalRotatedCount++;
    if (r.usedMultiDepthCut) multiDepthCutCount++;

    for (const c of r.cartons) {
      totalBoardSqFt += c.board.blankAreaSqFt;
      totalLdpeLiters += c.voidFill.voidVolumeLiters;
      totalOuterVolumeIn3 += c.carrier.rawOuterVolumeIn3;
      boxUsage[c.boxSpec.id] = (boxUsage[c.boxSpec.id] ?? 0) + 1;
    }
  }

  return {
    orderCount,
    packedCount,
    ppwrCompliantCount,
    ppwrComplianceRate: packedCount > 0 ? round4(ppwrCompliantCount / packedCount) : 0,
    avgEmptySpaceRatio: packedCount > 0 ? round4(sumEmptySpace / packedCount) : 0,
    totalBoardSqFt: round2(totalBoardSqFt),
    totalBoardKg: round2(totalBoardKg),
    totalLdpeLiters: round2(totalLdpeLiters),
    totalLdpeKg: round2(totalLdpeKg),
    totalOuterVolumeFt3: round2(totalOuterVolumeIn3 / IN3_PER_FT3),
    totalShippingUsd: round2(totalShippingUsd),
    totalPackagingUsd: round2(totalPackagingUsd),
    totalCostUsd: round2(totalShippingUsd + totalPackagingUsd),
    ahsTriggeredCount,
    zeroBoxSippCount,
    zeroBoxMailerCount,
    splitShipmentCount,
    diagonalRotatedCount,
    multiDepthCutCount,
    boxUsage,
  };
}

/**
 * Compute auditable physical waste, EPA WARM v16 GHG, and shipping/packaging cost
 * savings between a Baseline suite and an Optimized suite, scaled to an annualized
 * merchant order volume (e.g., 10,000 / 50,000 / 250,000 orders/yr).
 */
export function computeImpactDelta(
  baseline: SuiteMetrics,
  optimized: SuiteMetrics,
  annualizedOrders?: number
): ImpactDelta {
  const baseN = Math.max(1, baseline.packedCount);
  const optN = Math.max(1, optimized.packedCount);
  const targetOrders = annualizedOrders ?? baseN;
  const scale = targetOrders / baseN;

  // Normalize per-packed-order so suites that pack more orders are compared apples-to-apples
  const baseBoardPerOrder = baseline.totalBoardKg / baseN;
  const optBoardPerOrder = optimized.totalBoardKg / optN;
  const boardSavedKg = Math.max(
    0,
    (baseBoardPerOrder - optBoardPerOrder) * targetOrders
  );

  const baseLdpePerOrder = baseline.totalLdpeKg / baseN;
  const optLdpePerOrder = optimized.totalLdpeKg / optN;
  const ldpeSavedKg = Math.max(
    0,
    (baseLdpePerOrder - optLdpePerOrder) * targetOrders
  );
  const totalPhysicalWasteSavedKg = boardSavedKg + ldpeSavedKg;

  const corrugatedCo2eSavedMT =
    boardSavedKg * SHORT_TON_PER_KG * EPA_FACTORS.corrugatedAvoidedMTPerShortTon;
  const ldpeCo2eSavedMT =
    ldpeSavedKg * SHORT_TON_PER_KG * EPA_FACTORS.ldpeAvoidedMTPerShortTon;

  // Scope 3 Freight trailer trips avoided from cube volume reduction
  const baseFt3PerOrder = baseline.totalOuterVolumeFt3 / baseN;
  const optFt3PerOrder = optimized.totalOuterVolumeFt3 / optN;
  const savedFt3 = Math.max(
    0,
    (baseFt3PerOrder - optFt3PerOrder) * targetOrders
  );
  const trailersAvoided = savedFt3 / EPA_FACTORS.trailerUsableVolumeFt3;
  const freightScope3Co2eSavedMT =
    (trailersAvoided *
      EPA_FACTORS.avgLinehaulMiles *
      EPA_FACTORS.truckKgCo2ePerVehicleMile) /
    1000;

  const totalCo2eSavedMT =
    corrugatedCo2eSavedMT + ldpeCo2eSavedMT + freightScope3Co2eSavedMT;

  const shippingSavedUsd =
    (baseline.totalShippingUsd / baseN - optimized.totalShippingUsd / optN) *
    targetOrders;
  const packagingSavedUsd =
    (baseline.totalPackagingUsd / baseN - optimized.totalPackagingUsd / optN) *
    targetOrders;
  const totalSavedUsd = shippingSavedUsd + packagingSavedUsd;
  const conservativeSavedUsd = totalSavedUsd * CONSERVATIVE_SAVINGS_FACTOR;

  return {
    annualizedOrders: targetOrders,
    scaleFactor: round4(scale),
    ppwrComplianceGainPp: round2(
      (optimized.ppwrComplianceRate - baseline.ppwrComplianceRate) * 100
    ),
    avgEmptySpaceReductionPp: round2(
      (baseline.avgEmptySpaceRatio - optimized.avgEmptySpaceRatio) * 100
    ),
    boardSavedKg: round2(boardSavedKg),
    ldpeSavedKg: round2(ldpeSavedKg),
    totalPhysicalWasteSavedKg: round2(totalPhysicalWasteSavedKg),
    corrugatedCo2eSavedMT: round4(corrugatedCo2eSavedMT),
    ldpeCo2eSavedMT: round4(ldpeCo2eSavedMT),
    freightScope3Co2eSavedMT: round4(freightScope3Co2eSavedMT),
    totalCo2eSavedMT: round4(totalCo2eSavedMT),
    shippingSavedUsd: round2(shippingSavedUsd),
    packagingSavedUsd: round2(packagingSavedUsd),
    totalSavedUsd: round2(totalSavedUsd),
    conservativeSavedUsd: round2(conservativeSavedUsd),
    ahsAvoidedCount: Math.round(
      Math.max(
        0,
        (baseline.ahsTriggeredCount / baseN -
          optimized.ahsTriggeredCount / optN) *
          targetOrders
      )
    ),
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

export interface PerThousandWaste {
  /** Real orders the rate was measured on (packed by both suites) */
  measuredOrders: number;
  baselineBoardKg: number;
  optimizedBoardKg: number;
  baselineLdpeKg: number;
  optimizedLdpeKg: number;
  /** Void volume to fill (liters / 1,000 orders) — material-independent */
  baselineVoidLiters: number;
  optimizedVoidLiters: number;
  /** Combined cardboard + LDPE reduction, 0..1 */
  totalReductionPct: number;
  /** PPWR 2030 empty-space readiness (orders <= 50% empty space), 0..1 */
  baselinePpwrRate: number;
  optimizedPpwrRate: number;
}

/**
 * Normalizes measured suite metrics to a per-1,000-orders rate. This is the headline
 * metric: it is measured directly on the replayed real orders, so unlike the annualized
 * merchant projection it does not depend on an assumed yearly order volume.
 */
export function wastePerThousandOrders(
  baseline: SuiteMetrics,
  optimized: SuiteMetrics
): PerThousandWaste {
  const baseN = Math.max(1, baseline.packedCount);
  const optN = Math.max(1, optimized.packedCount);
  const per = (kg: number, n: number) => round2((kg / n) * 1000);
  const baselineBoardKg = per(baseline.totalBoardKg, baseN);
  const optimizedBoardKg = per(optimized.totalBoardKg, optN);
  const baselineLdpeKg = per(baseline.totalLdpeKg, baseN);
  const optimizedLdpeKg = per(optimized.totalLdpeKg, optN);
  const baseTotal = baselineBoardKg + baselineLdpeKg;
  const optTotal = optimizedBoardKg + optimizedLdpeKg;
  return {
    measuredOrders: Math.min(baseline.packedCount, optimized.packedCount),
    baselineBoardKg,
    optimizedBoardKg,
    baselineLdpeKg,
    optimizedLdpeKg,
    baselineVoidLiters: per(baseline.totalLdpeLiters, baseN),
    optimizedVoidLiters: per(optimized.totalLdpeLiters, optN),
    totalReductionPct: baseTotal > 0 ? round4(Math.max(0, 1 - optTotal / baseTotal)) : 0,
    baselinePpwrRate: baseline.ppwrComplianceRate,
    optimizedPpwrRate: optimized.ppwrComplianceRate,
  };
}
