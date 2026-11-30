import {
  BoardGrade,
  BoardGradeSpec,
  BoardMetrics,
  DimensionsIn,
  KG_PER_LB,
} from "./types";

/**
 * Industrial corrugated board specifications grounded in FEFCO 0201 RSC
 * manufacturing standards and McKee (1963) Box Compression Test parameters.
 */
export const BOARD_GRADES: Record<BoardGrade, BoardGradeSpec> = {
  "32-ECT-E": {
    grade: "32-ECT-E",
    label: "32-ECT Micro-Flute Mailer (E-Flute)",
    ectLbPerIn: 32,
    caliperIn: 1 / 16, // 0.0625 in (~1.59 mm, FBA E-Flute standard)
    wallAddLIn: 3 / 16, // +0.1875 in
    wallAddWIn: 3 / 16, // +0.1875 in
    wallAddHIn: 5 / 16, // +0.3125 in
    mfgToleranceIn: 1 / 16, // +/- 0.0625 in
    basisWeightLbPerSqFt: 0.088, // ~430 g/m^2 DTC mailer board
    maxGrossWeightLb: 30,
    costPerSqFtUsd: 0.12,
  },
  "32-ECT-C": {
    grade: "32-ECT-C",
    label: "32-ECT Single-Wall (C-Flute)",
    ectLbPerIn: 32,
    caliperIn: 5 / 32, // 0.15625 in (~3.97 mm)
    wallAddLIn: 3 / 8, // +0.375 in
    wallAddWIn: 3 / 8, // +0.375 in
    wallAddHIn: 5 / 8, // +0.625 in (double flaps top & bottom)
    mfgToleranceIn: 1 / 8, // +/- 0.125 in
    // Standard 161-146C-161 liner/medium + starch adhesive = 544.32 g/m^2 = 0.1115 lb/ft^2
    basisWeightLbPerSqFt: 0.1115,
    maxGrossWeightLb: 65,
    costPerSqFtUsd: 0.14,
  },
  "44-ECT-C": {
    grade: "44-ECT-C",
    label: "44-ECT Heavy-Duty Single-Wall (C-Flute)",
    ectLbPerIn: 44,
    caliperIn: 5 / 32,
    wallAddLIn: 3 / 8,
    wallAddWIn: 3 / 8,
    wallAddHIn: 5 / 8,
    mfgToleranceIn: 1 / 8,
    basisWeightLbPerSqFt: 0.135,
    maxGrossWeightLb: 95,
    costPerSqFtUsd: 0.18,
  },
  "48-ECT-BC": {
    grade: "48-ECT-BC",
    label: "48-ECT Double-Wall (BC-Flute)",
    ectLbPerIn: 48,
    caliperIn: 9 / 32, // 0.28125 in (~7.14 mm)
    wallAddLIn: 5 / 8, // +0.625 in
    wallAddWIn: 5 / 8, // +0.625 in
    wallAddHIn: 7 / 8, // +0.875 in
    mfgToleranceIn: 1 / 8,
    basisWeightLbPerSqFt: 0.205,
    maxGrossWeightLb: 180,
    costPerSqFtUsd: 0.27,
  },
};

export const GLUE_TAB_IN = 1.25;
export const BCT_SAFETY_FACTOR = 5.0; // Standard warehouse stacking safety factor

/**
 * Compute real Outside Dimensions (OD) from supplier-listed Inside Dimensions (ID),
 * accounting for C-Flute / BC-Flute corrugated wall thickness and optional
 * +/- 0.125" manufacturing / box-bulge tolerance.
 */
export function computeOuterDims(
  inner: DimensionsIn,
  grade: BoardGrade,
  includeTolerance = false
): DimensionsIn {
  const spec = BOARD_GRADES[grade];
  const tol = includeTolerance ? spec.mfgToleranceIn : 0;
  return {
    l: round4(inner.l + spec.wallAddLIn + tol),
    w: round4(inner.w + spec.wallAddWIn + tol),
    h: round4(inner.h + spec.wallAddHIn + tol),
  };
}

/**
 * Compute DIM-Safe Golden Inside Dimensions (ID) that guarantee laser-scanned
 * Outside Dimensions (including wall thickness + 0.125" tolerance) stay at or
 * below the target integer inch ceiling (e.g., 12x10x8" -> 11.5x9.5x7.25").
 */
export function computeDimSafeInnerDims(
  targetMaxOuter: DimensionsIn,
  grade: BoardGrade = "32-ECT-C"
): DimensionsIn {
  const spec = BOARD_GRADES[grade];
  const deductL = spec.wallAddLIn + spec.mfgToleranceIn; // 0.50" for C-Flute
  const deductW = spec.wallAddWIn + spec.mfgToleranceIn; // 0.50" for C-Flute
  const deductH = spec.wallAddHIn + spec.mfgToleranceIn; // 0.75" for C-Flute
  return {
    l: Math.max(1, round4(Math.floor(targetMaxOuter.l) - deductL)),
    w: Math.max(1, round4(Math.floor(targetMaxOuter.w) - deductW)),
    h: Math.max(1, round4(Math.floor(targetMaxOuter.h) - deductH)),
  };
}

/**
 * FEFCO 0201 (Regular Slotted Container, RSC) exact blank sheet area:
 * A_blank = (2L + 2W + 1.25) * (H + W) in square inches.
 */
export function computeFefco0201BlankAreaIn2(inner: DimensionsIn): number {
  return round4((2 * inner.l + 2 * inner.w + GLUE_TAB_IN) * (inner.h + inner.w));
}

/**
 * Simplified McKee Box Compression Test (BCT) formula (McKee, Gander & Wachuta, 1963):
 * BCT (lbf) = 5.87 * ECT * sqrt(h * Z)
 * where h = board caliper (in), Z = 2 * (L_OD + W_OD) perimeter (in).
 */
export function computeMcKeeBctLbf(
  outerDims: DimensionsIn,
  grade: BoardGrade
): number {
  const spec = BOARD_GRADES[grade];
  const perimeterZ = 2 * (outerDims.l + outerDims.w);
  return round4(5.87 * spec.ectLbPerIn * Math.sqrt(spec.caliperIn * perimeterZ));
}

/**
 * Full corrugated physics & structural audit for a single carton.
 */
export function evaluateBoardMetrics(
  inner: DimensionsIn,
  grade: BoardGrade,
  contentsWeightLb: number,
  includeTolerance = false,
  overrideUnitCostUsd?: number
): BoardMetrics {
  const spec = BOARD_GRADES[grade];
  const outer = computeOuterDims(inner, grade, includeTolerance);
  const blankAreaIn2 = computeFefco0201BlankAreaIn2(inner);
  const blankAreaSqFt = round4(blankAreaIn2 / 144);
  const tareWeightLb = round4(blankAreaSqFt * spec.basisWeightLbPerSqFt);
  const tareWeightKg = round4(tareWeightLb * KG_PER_LB);
  const boxCostUsd =
    overrideUnitCostUsd !== undefined
      ? round4(overrideUnitCostUsd)
      : round4(Math.max(0.28, blankAreaSqFt * spec.costPerSqFtUsd + 0.14));

  const bctLbf = computeMcKeeBctLbf(outer, grade);
  const safeStackLoadLb = round4(bctLbf / BCT_SAFETY_FACTOR);
  const grossWeightLb = contentsWeightLb + tareWeightLb;

  const bctCompliant =
    grossWeightLb <= spec.maxGrossWeightLb && grossWeightLb <= safeStackLoadLb;

  let recommendedUpgradeGrade: BoardGrade | undefined;
  if (!bctCompliant) {
    if (grade === "32-ECT-C") {
      recommendedUpgradeGrade = grossWeightLb <= 95 ? "44-ECT-C" : "48-ECT-BC";
    } else if (grade === "44-ECT-C") {
      recommendedUpgradeGrade = "48-ECT-BC";
    }
  }

  return {
    blankAreaIn2,
    blankAreaSqFt,
    tareWeightLb,
    tareWeightKg,
    boxCostUsd,
    bctLbf,
    safeStackLoadLb,
    bctCompliant,
    recommendedUpgradeGrade,
  };
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}
