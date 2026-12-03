export type BoardGrade = "32-ECT-E" | "32-ECT-C" | "44-ECT-C" | "48-ECT-BC";

export type CarrierRegime = "legacy-2024" | "current-2026-12-21";

export type CarrierName = "UPS" | "FedEx" | "USPS" | "DHL";

export type MailerPolicy = "disabled" | "lightweight-poly" | "curbside-paper";

export interface DimensionsIn {
  l: number;
  w: number;
  h: number;
}

export interface BoardGradeSpec {
  grade: BoardGrade;
  label: string;
  ectLbPerIn: number;
  caliperIn: number; // h in McKee formula
  wallAddLIn: number; // OD - ID length
  wallAddWIn: number; // OD - ID width
  wallAddHIn: number; // OD - ID height (double flaps)
  mfgToleranceIn: number; // +/- tolerance
  basisWeightLbPerSqFt: number;
  maxGrossWeightLb: number;
  costPerSqFtUsd: number;
}

export interface BoxSpec {
  id: string;
  name: string;
  innerDims: DimensionsIn;
  boardGrade: BoardGrade;
  maxWeightLb: number;
  unitCostUsd?: number;
  isDimSafe?: boolean;
  isMultiDepth?: boolean;
  /** Optional pre-scored heights (in inches, ascending, <= innerDims.h) */
  scoreHeightsIn?: number[];
}

export interface OrderItem {
  sku: string;
  category: string;
  lIn: number;
  wIn: number;
  hIn: number;
  weightLb: number;
  fragile?: boolean;
  uprightOnly?: boolean;
  sippEligible?: boolean;
  softGoods?: boolean;
}

export interface Order {
  orderId: string;
  items: OrderItem[];
}

export interface PlacedItem {
  sku: string;
  category: string;
  /** Bottom-front-left coordinate inside box innerDims (inches) */
  x: number;
  y: number;
  z: number;
  /** Axis-aligned bounding extents in box coordinates (inches) */
  dx: number;
  dy: number;
  dz: number;
  /** Original item dimensions before diagonal rotation (for 3D angled rendering) */
  origLIn: number;
  origWIn: number;
  origHIn: number;
  /** Horizontal XY diagonal rotation in degrees (0 for orthogonal placements) */
  rotationDeg: number;
  weightLb: number;
  /** -1 = resting on box floor; >= 0 = index in placements[] providing primary base support */
  stackedOnIndex: number;
  stepOrder: number;
}

export interface CarrierChargeBreakdown {
  carrier: CarrierName;
  regime: CarrierRegime;
  actualWeightLb: number;
  dimDivisor: number;
  rawOuterVolumeIn3: number;
  billedOuterDims: DimensionsIn;
  billedVolumeIn3: number;
  dimWeightLb: number;
  billableWeightLb: number;
  baseRateUsd: number;
  ahsTriggered: boolean;
  ahsReason?: string;
  ahsFeeUsd: number;
  ahsMinWeightApplied: boolean;
  lpsTriggered: boolean;
  lpsFeeUsd: number;
  fuelSurchargeUsd: number;
  totalShippingUsd: number;
}

export interface BoardMetrics {
  blankAreaIn2: number;
  blankAreaSqFt: number;
  tareWeightLb: number;
  tareWeightKg: number;
  boxCostUsd: number;
  bctLbf: number;
  safeStackLoadLb: number;
  bctCompliant: boolean;
  recommendedUpgradeGrade?: BoardGrade;
}

export interface VoidFillMetrics {
  innerBoxVolumeIn3: number;
  itemsVolumeIn3: number;
  voidVolumeIn3: number;
  voidVolumeLiters: number;
  /** Empty Space Ratio = (V_outer_inner - sum(V_items)) / V_outer_inner (0..1) */
  emptySpaceRatio: number;
  ldpeMassKg: number;
  voidFillCostUsd: number;
  ppwrCompliant: boolean;
  ppwrExempt: boolean;
  ppwrExemptReason?: "SIPP_ART_24_5" | "REUSABLE_SYSTEM";
}

export interface PackedCarton {
  boxSpec: BoxSpec;
  effectiveInnerDims: DimensionsIn;
  wasCutDown: boolean;
  outerDims: DimensionsIn;
  placements: PlacedItem[];
  grossWeightLb: number;
  board: BoardMetrics;
  voidFill: VoidFillMetrics;
  carrier: CarrierChargeBreakdown;
  usedDiagonalRotation: boolean;
}

export type ZeroBoxMode = "none" | "sipp" | "paper-mailer" | "poly-mailer";

export interface OrderPackingResult {
  orderId: string;
  success: boolean;
  zeroBoxMode: ZeroBoxMode;
  cartons: PackedCarton[];
  isSplitShipment: boolean;
  totalShippingUsd: number;
  totalPackagingUsd: number;
  totalCostUsd: number;
  totalBoardKg: number;
  totalLdpeKg: number;
  maxEmptySpaceRatio: number;
  ppwrCompliant: boolean;
  ahsTriggered: boolean;
  usedDiagonalRotation: boolean;
  usedMultiDepthCut: boolean;
}

export interface PackingOptions {
  carrier: CarrierName;
  regime: CarrierRegime;
  boardGrade: BoardGrade;
  bufferPaddingCm: number; // 0 to 2 cm per side for fragile sensitivity
  enableDimSafe: boolean;
  enableDiagonalRotation: boolean;
  enableMultiBoxSplit: boolean;
  enableMultiDepth: boolean;
  enableSipp: boolean;
  mailerPolicy: MailerPolicy;
  /** LDPE void-fill film mass in grams per liter of empty space (default DEFAULT_LDPE_GRAMS_PER_LITER) */
  ldpeGramsPerLiter: number;
  /** Include realistic box bulge tolerance (0.125" mfg tolerance) */
  includeBulgeTolerance: boolean;
  /** Discount multiplier on carrier list rates (e.g., 0.70 for conservative SMB contract, 1.00 for retail list) */
  carrierRateDiscount: number;
  /**
   * What the box-set search minimises. "cost" (default): shipping + packaging cost plus material
   * and >50%-empty penalties. "materials": only board + LDPE mass and the >50%-empty penalty, so
   * the chosen sizes do not depend on any carrier's rates (used for EU mode).
   */
  objective?: "cost" | "materials";
  /**
   * Which stock-size catalog the box-set search draws from. "us-inch" (default): whole-inch US
   * stock sizes. "eu-metric": common metric FEFCO 0201 sizes in mm (used for EU mode).
   */
  catalog?: BoxCatalogId;
}

export type BoxCatalogId = "us-inch" | "eu-metric";

export interface SuiteMetrics {
  orderCount: number;
  packedCount: number;
  ppwrCompliantCount: number;
  ppwrComplianceRate: number; // 0..1
  avgEmptySpaceRatio: number; // 0..1
  totalBoardSqFt: number;
  totalBoardKg: number;
  totalLdpeLiters: number;
  totalLdpeKg: number;
  totalOuterVolumeFt3: number;
  totalShippingUsd: number;
  totalPackagingUsd: number;
  totalCostUsd: number;
  ahsTriggeredCount: number;
  zeroBoxSippCount: number;
  zeroBoxMailerCount: number;
  splitShipmentCount: number;
  diagonalRotatedCount: number;
  multiDepthCutCount: number;
  /** Box usage histogram by box id */
  boxUsage: Record<string, number>;
}

/**
 * Which per-kg factors turn saved cardboard and LDPE into CO2e.
 * "us-epa-warm": US EPA WARM v16 (US end-of-life). "eu-lca": FEFCO (board, cradle-to-grave)
 * + Plastics Europe (LDPE resin, cradle-to-gate). See impactCalculator.ts.
 */
export type Co2eFactorSet = "us-epa-warm" | "eu-lca";

export interface ImpactDelta {
  /** Factor set used for corrugatedCo2eSavedMT / ldpeCo2eSavedMT */
  co2eFactorSet: Co2eFactorSet;
  annualizedOrders: number;
  scaleFactor: number;
  ppwrComplianceGainPp: number; // percentage points
  avgEmptySpaceReductionPp: number;
  boardSavedKg: number;
  ldpeSavedKg: number;
  totalPhysicalWasteSavedKg: number;
  corrugatedCo2eSavedMT: number;
  ldpeCo2eSavedMT: number;
  freightScope3Co2eSavedMT: number;
  totalCo2eSavedMT: number;
  shippingSavedUsd: number;
  packagingSavedUsd: number;
  totalSavedUsd: number;
  conservativeSavedUsd: number;
  ahsAvoidedCount: number;
}

export interface ParetoPoint {
  k: number;
  suite: BoxSpec[];
  metrics: SuiteMetrics;
  impactVsBaseline: ImpactDelta;
}

export const CM_PER_INCH = 2.54;
export const MM_PER_INCH = 25.4;
export const IN3_PER_LITER = 61.0237441;

/**
 * LDPE air-pillow film mass per liter of void, assuming the whole void is filled.
 * Pregis PRO PAK'R 200x130 mm, 19 µm LDPE film: 515 m roll ≈ 3.7 kg net → ≈ 0.93 g per
 * 130 mm pillow; one inflated pillow holds ≈ 0.6–0.8 L → ≈ 1.2–1.6 g/L. We use the upper
 * end (1.5 g/L). Thicker 23–33 µm films or bubble wrap would raise it; partial fill lowers it.
 */
export const DEFAULT_LDPE_GRAMS_PER_LITER = 1.5;
export const IN3_PER_FT3 = 1728;
export const KG_PER_LB = 0.45359237;
export const SHORT_TON_PER_KG = 0.00110231131;

export function cmToIn(cm: number): number {
  return cm / CM_PER_INCH;
}

export function inToCm(inches: number): number {
  return inches * CM_PER_INCH;
}
