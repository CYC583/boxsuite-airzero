import {
  CarrierChargeBreakdown,
  CarrierName,
  CarrierRegime,
  DimensionsIn,
} from "./types";

/**
 * 2024 Legacy vs. 2026/12/21 Carrier Dimensional Weight & Surcharge Engine.
 *
 * Key 2025-2026 rule shifts encoded:
 * - 2025-08-18 (UPS/FedEx): Round EVERY dimension UP to next whole inch (Math.ceil).
 * - 2026-01-26 (UPS/FedEx): Cubic volume AHS cliff > 10,368 in^3; LPS > 17,280 in^3.
 * - 2026-04-26 (USPS): 8% fuel surcharge introduced.
 * - 2026-07-12 (USPS PB 22705): DIM divisor cut 166 -> 139 + ceiling-inch rounding for > 1,728 in^3.
 * - 2026-12-21 (UPS 2027 GRI): +5.9% base rate, AHS min billable weight 40 lb -> 50 lb,
 *   AHS fee +8.92%, Ground min $12.70, ~29.5% fuel surcharge.
 */
export function calculateCarrierCharge(params: {
  carrier: CarrierName;
  regime: CarrierRegime;
  outerDims: DimensionsIn;
  actualWeightLb: number;
  rateDiscount?: number; // 1.0 = list rate, 0.70 = conservative SMB negotiated rate
}): CarrierChargeBreakdown {
  const { carrier, regime, outerDims, actualWeightLb } = params;
  const discount = params.rateDiscount ?? 0.75;

  const is2026 = regime === "current-2026-12-21";

  // Dimension rounding: 2024 rounded to nearest inch; 2025/08+ & USPS 2026/07+ round UP every side
  const billedOuterDims: DimensionsIn = is2026
    ? {
        l: Math.ceil(outerDims.l),
        w: Math.ceil(outerDims.w),
        h: Math.ceil(outerDims.h),
      }
    : {
        l: Math.max(1, Math.round(outerDims.l)),
        w: Math.max(1, Math.round(outerDims.w)),
        h: Math.max(1, Math.round(outerDims.h)),
      };

  const rawOuterVolumeIn3 = round2(outerDims.l * outerDims.w * outerDims.h);
  const billedVolumeIn3 =
    billedOuterDims.l * billedOuterDims.w * billedOuterDims.h;

  // DIM divisor
  let dimDivisor = 139;
  if (carrier === "USPS" && !is2026) {
    dimDivisor = 166;
  }

  // USPS only applies DIM weight when volume > 1,728 in^3 (1 cubic foot)
  let dimWeightLb: number;
  if (carrier === "USPS" && billedVolumeIn3 <= 1728) {
    dimWeightLb = 0;
  } else {
    dimWeightLb = Math.ceil(billedVolumeIn3 / dimDivisor);
  }

  let billableWeightLb = Math.max(Math.ceil(actualWeightLb), dimWeightLb, 1);

  // Sort sides descending for length + girth & side-limit checks
  const sides = [billedOuterDims.l, billedOuterDims.w, billedOuterDims.h].sort(
    (a, b) => b - a
  );
  const longest = sides[0];
  const secondLongest = sides[1];
  const girth = 2 * (sides[1] + sides[2]);
  const lengthPlusGirth = longest + girth;

  // Surcharge cliffs (AHS & LPS/Oversize)
  let ahsTriggered = false;
  let ahsReason: string | undefined;
  let ahsFeeUsd = 0;
  let ahsMinWeightApplied = false;
  let lpsTriggered = false;
  let lpsFeeUsd = 0;

  if (carrier === "UPS" || carrier === "FedEx") {
    // Large Package / Oversize check first
    if (
      lengthPlusGirth > 130 ||
      longest > 96 ||
      (is2026 && billedVolumeIn3 > 17280) ||
      actualWeightLb > 110
    ) {
      lpsTriggered = true;
      lpsFeeUsd = is2026 ? 215.0 : 185.0;
      if (billableWeightLb < 90) {
        billableWeightLb = 90;
      }
    } else {
      // Additional Handling Surcharge (AHS)
      const reasons: string[] = [];
      if (longest > 48) reasons.push(`Longest side ${longest}" > 48"`);
      if (secondLongest > 30) reasons.push(`2nd side ${secondLongest}" > 30"`);
      if (lengthPlusGirth > 105)
        reasons.push(`L+G ${lengthPlusGirth}" > 105"`);
      if (is2026 && billedVolumeIn3 > 10368)
        reasons.push(`Volume ${billedVolumeIn3.toLocaleString()} in³ > 10,368 in³`);
      if (actualWeightLb > 50) reasons.push(`Actual weight > 50 lb`);

      if (reasons.length > 0) {
        ahsTriggered = true;
        ahsReason = reasons.join("; ");
        ahsFeeUsd = is2026 ? 26.5 : 22.0;
        const ahsMinWeight = is2026 && carrier === "UPS" ? 50 : 40;
        if (billableWeightLb < ahsMinWeight) {
          billableWeightLb = ahsMinWeight;
          ahsMinWeightApplied = true;
        }
      }
    }
  } else {
    // USPS Nonstandard Length / Volume
    if (longest > 30 || billedVolumeIn3 > 3456) {
      ahsTriggered = true;
      ahsReason =
        longest > 30
          ? `USPS length ${longest}" > 30"`
          : `USPS volume ${billedVolumeIn3.toLocaleString()} in³ > 2 ft³`;
      ahsFeeUsd = is2026 ? 18.0 : 15.0;
    }
  }

  // Commercial Zone 5 Ground rate curve (anchored to 2024 vs 2026/12/21 UPS $12.70 min + 5.9% GRI)
  const rawBaseRate = computeZone5GroundRate(carrier, regime, billableWeightLb);
  const baseRateUsd = round2(rawBaseRate * discount);
  const discountedAhs = round2(ahsFeeUsd * discount);
  const discountedLps = round2(lpsFeeUsd * discount);

  // Fuel surcharge
  const fuelPct =
    carrier === "USPS"
      ? is2026
        ? 0.08
        : 0.0
      : carrier === "DHL"
        ? is2026
          ? 0.285
          : 0.19
        : is2026
          ? 0.295
          : 0.165;

  const fuelSurchargeUsd = round2(
    (baseRateUsd + discountedAhs + discountedLps) * fuelPct
  );
  const totalShippingUsd = round2(
    baseRateUsd + discountedAhs + discountedLps + fuelSurchargeUsd
  );

  return {
    carrier,
    regime,
    actualWeightLb: round2(actualWeightLb),
    dimDivisor,
    rawOuterVolumeIn3,
    billedOuterDims,
    billedVolumeIn3,
    dimWeightLb,
    billableWeightLb,
    baseRateUsd,
    ahsTriggered,
    ahsReason,
    ahsFeeUsd: discountedAhs,
    ahsMinWeightApplied,
    lpsTriggered,
    lpsFeeUsd: discountedLps,
    fuelSurchargeUsd,
    totalShippingUsd,
  };
}

/**
 * Zone 5 Ground published rate approximation (USD) calibrated to:
 * - UPS 2027 (2026/12/21) min charge $12.70, +5.9% over 2026 (+11.8% vs 2024)
 * - Progressive per-lb step matching UPS/FedEx Zone 5 commercial tariffs
 * - USPS Ground Advantage slightly lower on lightweight < 5 lb parcels
 */
function computeZone5GroundRate(
  carrier: CarrierName,
  regime: CarrierRegime,
  billableLb: number
): number {
  const is2026 = regime === "current-2026-12-21";
  if (carrier === "USPS") {
    const base1Lb = is2026 ? 7.65 : 6.75;
    const step = is2026 ? 0.88 : 0.78;
    return base1Lb + Math.max(0, billableLb - 1) * step;
  }

  if (carrier === "DHL") {
    // DHL Express Worldwide / eCommerce Cross-Border (2026 +5.9% GRI, 139 DIM / 5000 cm³/kg)
    const minDhl = is2026 ? 14.9 : 13.1;
    if (billableLb <= 1) return minDhl;
    return minDhl + (billableLb - 1) * (is2026 ? 1.08 : 0.94);
  }

  // UPS / FedEx Zone 5 Ground
  const minCharge = is2026 ? 12.7 : 10.95;
  if (billableLb <= 1) return minCharge;
  if (billableLb <= 10) {
    return minCharge + (billableLb - 1) * (is2026 ? 0.92 : 0.81);
  }
  if (billableLb <= 30) {
    return (
      minCharge +
      9 * (is2026 ? 0.92 : 0.81) +
      (billableLb - 10) * (is2026 ? 0.78 : 0.69)
    );
  }
  return (
    minCharge +
    9 * (is2026 ? 0.92 : 0.81) +
    20 * (is2026 ? 0.78 : 0.69) +
    (billableLb - 30) * (is2026 ? 0.72 : 0.64)
  );
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
