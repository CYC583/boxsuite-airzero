import {
  BoxSpec,
  DimensionsIn,
  IN3_PER_LITER,
  Order,
  OrderItem,
  OrderPackingResult,
  PackedCarton,
  PackingOptions,
  PlacedItem,
  VoidFillMetrics,
  ZeroBoxMode,
  cmToIn,
} from "./types";
import { computeOuterDims, evaluateBoardMetrics } from "./corrugatedPhysics";
import { calculateCarrierCharge } from "./carrierRates";

const EPS = 1e-4;
const MIN_SUPPORT_RATIO = 0.6; // At least 60% of item footprint must rest on floor or lower items
const SOFT_GOODS_CATEGORIES = new Set([
  "fashion_bags_accessories",
  "fashion_male_clothing",
  "fashion_female_clothing",
  "fashion_underwear_beach",
  "fashion_sport",
  "fashion_childrens_clothes",
  "bed_bath_table",
  "apparel",
  "textiles",
]);

interface ExtremePoint {
  x: number;
  y: number;
  z: number;
}

interface Orientation {
  dx: number;
  dy: number;
  dz: number;
  origL: number;
  origW: number;
  origH: number;
  rotationDeg: number;
}

/** Merchant-flagged fragile items get at least 2 cm of cushioning per side */
export const FRAGILE_MIN_PADDING_IN = 2 / 2.54;
export function itemPaddingIn(item: { fragile?: boolean }, padIn: number): number {
  return item.fragile ? Math.max(padIn, FRAGILE_MIN_PADDING_IN) : padIn;
}

/**
 * Generate up to 6 orthogonal orientations (or 2 if uprightOnly) for an item,
 * including optional per-side fragile buffer padding.
 */
function getOrthogonalOrientations(
  item: OrderItem,
  padIn: number
): Orientation[] {
  const pad = itemPaddingIn(item, padIn);
  const l = item.lIn + 2 * pad;
  const w = item.wIn + 2 * pad;
  const h = item.hIn + 2 * pad;

  const raw: Array<[number, number, number]> = item.uprightOnly
    ? [
        [l, w, h],
        [w, l, h],
      ]
    : [
        [l, w, h],
        [w, l, h],
        [l, h, w],
        [h, l, w],
        [w, h, l],
        [h, w, l],
      ];

  const seen = new Set<string>();
  const result: Orientation[] = [];
  for (const [dx, dy, dz] of raw) {
    const key = `${dx.toFixed(3)}|${dy.toFixed(3)}|${dz.toFixed(3)}`;
    if (!seen.has(key)) {
      seen.add(key);
      result.push({
        dx,
        dy,
        dz,
        origL: dx,
        origW: dy,
        origH: dz,
        rotationDeg: 0,
      });
    }
  }
  return result;
}

/**
 * Test 2D horizontal XY diagonal rotation for elongated items (aspect ratio > 3)
 * when orthogonal placement cannot fit inside (boxL, boxW, boxH).
 * Constraint: boxL >= a*cos(theta) + b*sin(theta) AND boxW >= a*sin(theta) + b*cos(theta).
 */
export function findDiagonalOrientation(
  item: OrderItem,
  boxInner: DimensionsIn,
  padIn: number
): Orientation | null {
  const pad = itemPaddingIn(item, padIn);
  const dims = [item.lIn + 2 * pad, item.wIn + 2 * pad, item.hIn + 2 * pad].sort(
    (a, b) => b - a
  );
  const longest = dims[0];
  const mid = dims[1];
  const shortest = dims[2];

  // Trigger only for elongated items (aspect ratio > 3) that cannot fit orthogonally along L or W
  if (longest / Math.max(mid, 0.1) <= 3.0) return null;
  if (shortest > boxInner.h + EPS) return null;

  // Try placing (longest, mid) in XY plane with height = shortest (or if uprightOnly, keep h)
  const a = longest;
  const b = mid;
  const h = shortest;

  // Sweep 5 deg to 85 deg in 2.5 deg increments for deterministic tightest angle
  let best: Orientation | null = null;
  let bestArea = Infinity;

  for (let deg = 5; deg <= 85; deg += 2.5) {
    const rad = (deg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const projL = a * cos + b * sin;
    const projW = a * sin + b * cos;

    if (projL <= boxInner.l + EPS && projW <= boxInner.w + EPS) {
      const area = projL * projW;
      if (area < bestArea) {
        bestArea = area;
        best = {
          dx: round4(projL),
          dy: round4(projW),
          dz: round4(h),
          origL: round4(a),
          origW: round4(b),
          origH: round4(h),
          rotationDeg: deg,
        };
      }
    }
  }
  return best;
}

/**
 * Check if candidate AABB overlaps any already-placed item.
 */
function overlapsAny(
  x: number,
  y: number,
  z: number,
  dx: number,
  dy: number,
  dz: number,
  placed: PlacedItem[]
): boolean {
  for (let i = 0; i < placed.length; i++) {
    const p = placed[i];
    const sepX = x + dx <= p.x + EPS || p.x + p.dx <= x + EPS;
    const sepY = y + dy <= p.y + EPS || p.y + p.dy <= y + EPS;
    const sepZ = z + dz <= p.z + EPS || p.z + p.dz <= z + EPS;
    if (!sepX && !sepY && !sepZ) {
      return true;
    }
  }
  return false;
}

/**
 * Verify base support: either resting on box floor (z <= EPS) or >= 60% of
 * its footprint area is supported by items whose top face equals z.
 * Returns { supported, primarySupporterIndex }.
 */
function checkBaseSupport(
  x: number,
  y: number,
  z: number,
  dx: number,
  dy: number,
  placed: PlacedItem[]
): { supported: boolean; supporterIndex: number } {
  if (z <= EPS) {
    return { supported: true, supporterIndex: -1 };
  }
  const footprint = dx * dy;
  if (footprint <= EPS) return { supported: false, supporterIndex: -1 };

  let supportedArea = 0;
  let maxOverlap = 0;
  let primaryIdx = -1;

  for (let i = 0; i < placed.length; i++) {
    const p = placed[i];
    if (Math.abs(p.z + p.dz - z) <= EPS * 5) {
      const ox = Math.max(0, Math.min(x + dx, p.x + p.dx) - Math.max(x, p.x));
      const oy = Math.max(0, Math.min(y + dy, p.y + p.dy) - Math.max(y, p.y));
      const area = ox * oy;
      if (area > 0) {
        supportedArea += area;
        if (area > maxOverlap) {
          maxOverlap = area;
          primaryIdx = i;
        }
      }
    }
  }

  return {
    supported: supportedArea / footprint >= MIN_SUPPORT_RATIO - EPS,
    supporterIndex: primaryIdx,
  };
}

/**
 * Deterministic 3D Extreme-Point Bin Packing of items into a single BoxSpec.
 * Supports 6-way orthogonal rotation, optional 2D diagonal rotation for elongated items,
 * full base support, fragile buffer padding, and Multi-Depth height cut-down.
 */
export function packItemsIntoBox(
  items: OrderItem[],
  boxSpec: BoxSpec,
  options: PackingOptions
): PackedCarton | null {
  if (items.length === 0) return null;

  const totalItemsWeightLb = items.reduce((sum, it) => sum + it.weightLb, 0);
  if (totalItemsWeightLb > boxSpec.maxWeightLb) return null;

  const padIn = cmToIn(Math.max(0, options.bufferPaddingCm));
  const box = boxSpec.innerDims;

  // Quick volume & max-dimension feasibility pre-check
  const boxVol = box.l * box.w * box.h;
  let paddedItemsVol = 0;
  const maxBoxDiagXY = Math.hypot(box.l, box.w);
  const maxBoxDim = Math.max(box.l, box.w, box.h);

  for (const it of items) {
    const itPad = itemPaddingIn(it, padIn);
    const l = it.lIn + 2 * itPad;
    const w = it.wIn + 2 * itPad;
    const h = it.hIn + 2 * itPad;
    paddedItemsVol += l * w * h;
    const itemMax = Math.max(l, w, h);
    if (itemMax > (options.enableDiagonalRotation ? Math.max(maxBoxDim, maxBoxDiagXY) : maxBoxDim) + EPS) {
      return null;
    }
  }
  if (paddedItemsVol > boxVol + EPS) return null;

  // Sort items: largest footprint/volume & heaviest first for lower center of gravity
  const sorted = [...items].sort((a, b) => {
    const volDiff = b.lIn * b.wIn * b.hIn - a.lIn * a.wIn * a.hIn;
    if (Math.abs(volDiff) > 0.5) return volDiff;
    return b.weightLb - a.weightLb;
  });

  const placements: PlacedItem[] = [];
  let extremePoints: ExtremePoint[] = [{ x: 0, y: 0, z: 0 }];
  let usedDiagonal = false;

  for (let step = 0; step < sorted.length; step++) {
    const item = sorted[step];
    const orientations = getOrthogonalOrientations(item, padIn);

    let bestPlacement: {
      ep: ExtremePoint;
      ori: Orientation;
      supporterIndex: number;
      score: number;
    } | null = null;

    // Sort extreme points bottom-up (lowest z, then x, then y)
    extremePoints.sort((a, b) => a.z - b.z || a.x - b.x || a.y - b.y);

    const evaluateCandidates = (oriList: Orientation[]) => {
      for (const ep of extremePoints) {
        for (const ori of oriList) {
          if (
            ep.x + ori.dx > box.l + EPS ||
            ep.y + ori.dy > box.w + EPS ||
            ep.z + ori.dz > box.h + EPS
          ) {
            continue;
          }
          if (overlapsAny(ep.x, ep.y, ep.z, ori.dx, ori.dy, ori.dz, placements)) {
            continue;
          }
          const support = checkBaseSupport(
            ep.x,
            ep.y,
            ep.z,
            ori.dx,
            ori.dy,
            placements
          );
          if (!support.supported) continue;

          // Score prefers lowest z (stability & multi-depth cut-down potential), tight residual gap
          const maxZ = ep.z + ori.dz;
          const score =
            maxZ * 1000 +
            ep.z * 500 +
            (ep.x + ori.dx) * 10 +
            (ep.y + ori.dy) * 10 +
            ori.dz * 5;

          if (!bestPlacement || score < bestPlacement.score) {
            bestPlacement = {
              ep,
              ori,
              supporterIndex: support.supporterIndex,
              score,
            };
          }
        }
      }
    };

    evaluateCandidates(orientations);

    // Fallback to 2D horizontal diagonal rotation for elongated items if enabled
    if (!bestPlacement && options.enableDiagonalRotation) {
      const diagOri = findDiagonalOrientation(item, box, padIn);
      if (diagOri) {
        evaluateCandidates([diagOri]);
      }
    }

    if (!bestPlacement) {
      return null;
    }

    const chosen = bestPlacement as {
      ep: ExtremePoint;
      ori: Orientation;
      supporterIndex: number;
      score: number;
    };

    if (chosen.ori.rotationDeg > 0) {
      usedDiagonal = true;
    }

    placements.push({
      sku: item.sku,
      category: item.category,
      x: round4(chosen.ep.x),
      y: round4(chosen.ep.y),
      z: round4(chosen.ep.z),
      dx: round4(chosen.ori.dx),
      dy: round4(chosen.ori.dy),
      dz: round4(chosen.ori.dz),
      origLIn: round4(chosen.ori.origL),
      origWIn: round4(chosen.ori.origW),
      origHIn: round4(chosen.ori.origH),
      rotationDeg: chosen.ori.rotationDeg,
      weightLb: item.weightLb,
      stackedOnIndex: chosen.supporterIndex,
      stepOrder: step + 1,
    });

    // Generate 3 new extreme points + projections
    const nx = chosen.ep.x + chosen.ori.dx;
    const ny = chosen.ep.y + chosen.ori.dy;
    const nz = chosen.ep.z + chosen.ori.dz;

    const candidates: ExtremePoint[] = [
      { x: nx, y: chosen.ep.y, z: chosen.ep.z },
      { x: chosen.ep.x, y: ny, z: chosen.ep.z },
      { x: chosen.ep.x, y: chosen.ep.y, z: nz },
      { x: nx, y: 0, z: chosen.ep.z },
      { x: 0, y: ny, z: chosen.ep.z },
    ];

    // Deduplicate extreme points
    const epMap = new Map<string, ExtremePoint>();
    for (const p of [...extremePoints, ...candidates]) {
      if (p.x >= box.l - EPS || p.y >= box.w - EPS || p.z >= box.h - EPS) {
        continue;
      }
      const key = `${p.x.toFixed(2)}|${p.y.toFixed(2)}|${p.z.toFixed(2)}`;
      if (!epMap.has(key)) {
        epMap.set(key, { x: round4(p.x), y: round4(p.y), z: round4(p.z) });
      }
    }
    extremePoints = Array.from(epMap.values());
  }

  // Multi-Depth Scored Box height cut-down optimization
  let effectiveInnerDims: DimensionsIn = { ...box };
  let wasCutDown = false;
  if (
    options.enableMultiDepth &&
    boxSpec.isMultiDepth &&
    boxSpec.scoreHeightsIn &&
    boxSpec.scoreHeightsIn.length > 0
  ) {
    const maxUsedZ = placements.reduce((m, p) => Math.max(m, p.z + p.dz), 0);
    const sortedScores = [...boxSpec.scoreHeightsIn].sort((a, b) => a - b);
    for (const sh of sortedScores) {
      if (sh >= maxUsedZ - EPS && sh < box.h - EPS) {
        effectiveInnerDims = { l: box.l, w: box.w, h: sh };
        wasCutDown = true;
        break;
      }
    }
  }

  const grade = boxSpec.boardGrade ?? options.boardGrade;
  const outerDims = computeOuterDims(
    effectiveInnerDims,
    grade,
    options.includeBulgeTolerance
  );
  // Note: Multi-Depth box still uses the full blank sheet of the unscored SKU!
  const board = evaluateBoardMetrics(
    box,
    grade,
    totalItemsWeightLb,
    options.includeBulgeTolerance,
    boxSpec.unitCostUsd
  );

  // EU PPWR Art. 24 Empty Space Ratio:
  // Uses actual sales packaging volume (unpadded item volume) vs effective inner box volume;
  // ALL void fill (air pillows, bubble wrap, kraft paper) counts as empty space.
  const innerBoxVolumeIn3 = round4(
    effectiveInnerDims.l * effectiveInnerDims.w * effectiveInnerDims.h
  );
  const itemsVolumeIn3 = round4(
    items.reduce((sum, it) => sum + it.lIn * it.wIn * it.hIn, 0)
  );
  const voidVolumeIn3 = Math.max(0, round4(innerBoxVolumeIn3 - itemsVolumeIn3));
  const emptySpaceRatio =
    innerBoxVolumeIn3 > 0
      ? Math.min(1, Math.max(0, round4(voidVolumeIn3 / innerBoxVolumeIn3)))
      : 0;
  const voidVolumeLiters = round4(voidVolumeIn3 / IN3_PER_LITER);
  const ldpeMassKg = round4((voidVolumeLiters * options.ldpeGramsPerLiter) / 1000);
  const voidFillCostUsd = round4(voidVolumeLiters * 0.012); // ~$0.012/L air-pillow cost

  const voidFill: VoidFillMetrics = {
    innerBoxVolumeIn3,
    itemsVolumeIn3,
    voidVolumeIn3,
    voidVolumeLiters,
    emptySpaceRatio,
    ldpeMassKg,
    voidFillCostUsd,
    ppwrCompliant: emptySpaceRatio <= 0.5 + EPS,
    ppwrExempt: false,
  };

  const grossWeightLb = round4(totalItemsWeightLb + board.tareWeightLb);
  const carrier = calculateCarrierCharge({
    carrier: options.carrier,
    regime: options.regime,
    outerDims,
    actualWeightLb: grossWeightLb,
    rateDiscount: options.carrierRateDiscount,
  });

  return {
    boxSpec,
    effectiveInnerDims,
    wasCutDown,
    outerDims,
    placements,
    grossWeightLb,
    board,
    voidFill,
    carrier,
    usedDiagonalRotation: usedDiagonal,
  };
}

/**
 * Evaluate Zero-Box routing before 3D cartonization:
 * 1) SIPP (Ships in Product Packaging) — single durable item with own sales box -> exempt from the PPWR Art. 24 50% cap (sales packaging used as e-commerce packaging).
 * 2) Envelope / Mailer routing — lightweight soft goods -> avoids rigid box DIM weight & LDPE void fill.
 */
function tryZeroBoxRouting(
  order: Order,
  options: PackingOptions
): OrderPackingResult | null {
  // 1. SIPP Check (single item, sturdy non-fragile sales packaging >= 6"x4"x2", <= 50 lb)
  if (options.enableSipp && order.items.length === 1) {
    const it = order.items[0];
    const dims = [it.lIn, it.wIn, it.hIn].sort((a, b) => b - a);
    // Fragile wins over a "ships in own packaging" flag: a fragile item always gets a box
    const isEligible =
      !it.fragile &&
      (it.sippEligible ??
        (!SOFT_GOODS_CATEGORIES.has(it.category) &&
          dims[0] >= 6 &&
          dims[1] >= 4 &&
          dims[2] >= 2 &&
          it.weightLb >= 0.8 &&
          it.weightLb <= 50));

    if (isEligible) {
      const outerDims: DimensionsIn = { l: it.lIn, w: it.wIn, h: it.hIn };
      const carrier = calculateCarrierCharge({
        carrier: options.carrier,
        regime: options.regime,
        outerDims,
        actualWeightLb: it.weightLb,
        rateDiscount: options.carrierRateDiscount,
      });

      const sippBox: BoxSpec = {
        id: "ZERO-SIPP",
        name: "SIPP (Ships in Product Packaging)",
        innerDims: outerDims,
        boardGrade: options.boardGrade,
        maxWeightLb: 50,
        unitCostUsd: 0,
      };

      const itemVol = round4(it.lIn * it.wIn * it.hIn);
      const carton: PackedCarton = {
        boxSpec: sippBox,
        effectiveInnerDims: outerDims,
        wasCutDown: false,
        outerDims,
        placements: [
          {
            sku: it.sku,
            category: it.category,
            x: 0,
            y: 0,
            z: 0,
            dx: it.lIn,
            dy: it.wIn,
            dz: it.hIn,
            origLIn: it.lIn,
            origWIn: it.wIn,
            origHIn: it.hIn,
            rotationDeg: 0,
            weightLb: it.weightLb,
            stackedOnIndex: -1,
            stepOrder: 1,
          },
        ],
        grossWeightLb: it.weightLb,
        board: {
          blankAreaIn2: 0,
          blankAreaSqFt: 0,
          tareWeightLb: 0,
          tareWeightKg: 0,
          boxCostUsd: 0,
          bctLbf: 0,
          safeStackLoadLb: 50,
          bctCompliant: true,
        },
        voidFill: {
          innerBoxVolumeIn3: itemVol,
          itemsVolumeIn3: itemVol,
          voidVolumeIn3: 0,
          voidVolumeLiters: 0,
          emptySpaceRatio: 0,
          ldpeMassKg: 0,
          voidFillCostUsd: 0,
          ppwrCompliant: true,
          ppwrExempt: true,
          ppwrExemptReason: "SIPP_ART_24_5",
        },
        carrier,
        usedDiagonalRotation: false,
      };

      return {
        orderId: order.orderId,
        success: true,
        zeroBoxMode: "sipp",
        cartons: [carton],
        isSplitShipment: false,
        totalShippingUsd: carrier.totalShippingUsd,
        totalPackagingUsd: 0,
        totalCostUsd: carrier.totalShippingUsd,
        totalBoardKg: 0,
        totalLdpeKg: 0,
        maxEmptySpaceRatio: 0,
        ppwrCompliant: true,
        ahsTriggered: carrier.ahsTriggered,
        usedDiagonalRotation: false,
        usedMultiDepthCut: false,
      };
    }
  }

  // 2. Soft-Goods Mailer Routing (poly-mailer vs 100% curbside-recyclable paper mailer)
  if (options.mailerPolicy !== "disabled") {
    const allSoft = order.items.every(
      (it) =>
        (it.softGoods ?? SOFT_GOODS_CATEGORIES.has(it.category)) && !it.fragile
    );
    const totalWeightLb = order.items.reduce((s, it) => s + it.weightLb, 0);
    const totalVol = order.items.reduce(
      (s, it) => s + it.lIn * it.wIn * it.hIn,
      0
    );
    const maxDim = Math.max(
      ...order.items.map((it) => Math.max(it.lIn, it.wIn, it.hIn))
    );

    if (allSoft && totalWeightLb <= 4.0 && totalVol <= 320 && maxDim <= 16) {
      const isPaper = options.mailerPolicy === "curbside-paper";
      const mode: ZeroBoxMode = isPaper ? "paper-mailer" : "poly-mailer";
      const mailerDims: DimensionsIn = {
        l: Math.min(18, Math.max(10, Math.ceil(maxDim + 1))),
        w: 12,
        h: Math.max(1.5, Math.min(4, Math.ceil(totalVol / 110))),
      };
      // Empty space measured on the mailer's nominal flat-filled volume (soft goods may
      // compress below their listed dims, so the ratio is floored at 0).
      const mailerVol = mailerDims.l * mailerDims.w * mailerDims.h;
      const mailerVoidIn3 = Math.max(0, mailerVol - totalVol);
      const mailerEmptyRatio = round4(mailerVol > 0 ? mailerVoidIn3 / mailerVol : 0);
      const mailerTareKg = isPaper ? 0.048 : 0.018;
      const mailerBoardKg = isPaper ? mailerTareKg : 0;
      const mailerLdpeKg = isPaper ? 0 : mailerTareKg; // Poly mailer is non-recyclable LDPE film
      const mailerCostUsd = isPaper ? 0.24 : 0.14;
      const grossLb = round4(totalWeightLb + mailerTareKg / 0.45359237);

      const carrier = calculateCarrierCharge({
        carrier: options.carrier,
        regime: options.regime,
        outerDims: mailerDims,
        actualWeightLb: grossLb,
        rateDiscount: options.carrierRateDiscount,
      });

      const mailerSpec: BoxSpec = {
        id: isPaper ? "ZERO-PAPER-MAILER" : "ZERO-POLY-MAILER",
        name: isPaper
          ? "100% Curbside-Recyclable Paper Mailer"
          : "Lightweight LDPE Poly Mailer",
        innerDims: mailerDims,
        boardGrade: options.boardGrade,
        maxWeightLb: 5,
        unitCostUsd: mailerCostUsd,
      };

      const carton: PackedCarton = {
        boxSpec: mailerSpec,
        effectiveInnerDims: mailerDims,
        wasCutDown: false,
        outerDims: mailerDims,
        // Soft goods lie flat in even layers: each item gets an equal slice of the mailer
        // height (compressed if thicker), so layers never overlap and stay in bounds.
        placements: order.items.map((it, idx) => {
          const layer = mailerDims.h / order.items.length;
          return {
          sku: it.sku,
          category: it.category,
          x: 0.5,
          y: 0.5,
          z: round4(idx * layer),
          dx: Math.min(it.lIn, mailerDims.l - 1),
          dy: Math.min(it.wIn, mailerDims.w - 1),
          dz: round4(Math.min(it.hIn, layer)),
          origLIn: it.lIn,
          origWIn: it.wIn,
          origHIn: it.hIn,
          rotationDeg: 0,
          weightLb: it.weightLb,
          stackedOnIndex: idx === 0 ? -1 : idx - 1,
          stepOrder: idx + 1,
          };
        }),
        grossWeightLb: grossLb,
        board: {
          blankAreaIn2: 0,
          blankAreaSqFt: 0,
          tareWeightLb: round4(mailerBoardKg / 0.45359237),
          tareWeightKg: mailerBoardKg,
          boxCostUsd: mailerCostUsd,
          bctLbf: 0,
          safeStackLoadLb: 5,
          bctCompliant: true,
        },
        voidFill: {
          innerBoxVolumeIn3: round4(mailerVol),
          itemsVolumeIn3: round4(totalVol),
          voidVolumeIn3: round4(mailerVoidIn3),
          voidVolumeLiters: round4(mailerVoidIn3 / IN3_PER_LITER),
          emptySpaceRatio: mailerEmptyRatio,
          // A flexible mailer closes around soft goods: no void fill is added
          ldpeMassKg: mailerLdpeKg,
          voidFillCostUsd: 0,
          ppwrCompliant: mailerEmptyRatio <= 0.5 + EPS,
          ppwrExempt: false,
        },
        carrier,
        usedDiagonalRotation: false,
      };

      return {
        orderId: order.orderId,
        success: true,
        zeroBoxMode: mode,
        cartons: [carton],
        isSplitShipment: false,
        totalShippingUsd: carrier.totalShippingUsd,
        totalPackagingUsd: mailerCostUsd,
        totalCostUsd: round2(carrier.totalShippingUsd + mailerCostUsd),
        totalBoardKg: mailerBoardKg,
        totalLdpeKg: mailerLdpeKg,
        maxEmptySpaceRatio: mailerEmptyRatio,
        ppwrCompliant: mailerEmptyRatio <= 0.5 + EPS,
        ahsTriggered: carrier.ahsTriggered,
        usedDiagonalRotation: false,
        usedMultiDepthCut: false,
      };
    }
  }

  return null;
}

/**
 * Pack a single Order against a candidate Box Suite, minimizing total
 * composite cost (shipping + board + void fill + PPWR penalty), with optional
 * cost-aware 2-box splitting when a single carton triggers PPWR > 50% or AHS.
 */
export function packOrderWithSuite(
  order: Order,
  suite: BoxSpec[],
  options: PackingOptions,
  ppwrPenaltyUsd = 2.5
): OrderPackingResult {
  // 1. Check Zero-Box routing first
  const zeroBox = tryZeroBoxRouting(order, options);
  if (zeroBox) return zeroBox;

  // Sort suite by inner volume ascending for fast candidate pruning
  const sortedSuite = [...suite].sort(
    (a, b) =>
      a.innerDims.l * a.innerDims.w * a.innerDims.h -
      b.innerDims.l * b.innerDims.w * b.innerDims.h
  );

  let bestSingle: { carton: PackedCarton; objective: number } | null = null;

  for (const box of sortedSuite) {
    const packed = packItemsIntoBox(order.items, box, options);
    if (!packed) continue;

    const obj = cartonObjective(packed, options, ppwrPenaltyUsd);

    if (!bestSingle || obj < bestSingle.objective) {
      bestSingle = { carton: packed, objective: obj };
    }
  }

  // 2. Cost-aware Multi-Box Splitting (when order has >= 2 items and either
  //    no single box fits, or single box fails PPWR / triggers AHS)
  let bestSplit: { cartons: [PackedCarton, PackedCarton]; objective: number } | null =
    null;

  // In materials mode the carrier is irrelevant: a carrier surcharge never triggers a split
  const surchargeMatters = options.objective !== "materials";
  if (
    options.enableMultiBoxSplit &&
    order.items.length >= 2 &&
    (!bestSingle ||
      !bestSingle.carton.voidFill.ppwrCompliant ||
      (surchargeMatters && bestSingle.carton.carrier.ahsTriggered))
  ) {
    const byVol = [...order.items].sort(
      (a, b) => b.lIn * b.wIn * b.hIn - a.lIn * a.wIn * a.hIn
    );
    const groupA: OrderItem[] = [];
    const groupB: OrderItem[] = [];
    let volA = 0;
    let volB = 0;
    for (const it of byVol) {
      const v = it.lIn * it.wIn * it.hIn;
      if (volA <= volB) {
        groupA.push(it);
        volA += v;
      } else {
        groupB.push(it);
        volB += v;
      }
    }

    if (groupA.length > 0 && groupB.length > 0) {
      const bestA = findCheapestSingleCarton(
        groupA,
        sortedSuite,
        options,
        ppwrPenaltyUsd
      );
      const bestB = findCheapestSingleCarton(
        groupB,
        sortedSuite,
        options,
        ppwrPenaltyUsd
      );
      if (bestA && bestB) {
        const splitObj = bestA.objective + bestB.objective;
        const splitBoard =
          bestA.carton.board.tareWeightKg + bestB.carton.board.tareWeightKg;
        const boardAcceptable =
          !bestSingle ||
          (surchargeMatters && bestSingle.carton.carrier.ahsTriggered) ||
          splitBoard <= bestSingle.carton.board.tareWeightKg * 1.1;
        if ((!bestSingle || splitObj < bestSingle.objective) && boardAcceptable) {
          bestSplit = {
            cartons: [bestA.carton, bestB.carton],
            objective: splitObj,
          };
        }
      }
    }
  }

  if (bestSplit) {
    const [c1, c2] = bestSplit.cartons;
    const cartons = [c1, c2];
    return buildOrderResult(order.orderId, cartons, true);
  }

  if (bestSingle) {
    return buildOrderResult(order.orderId, [bestSingle.carton], false);
  }

  // Unpackable fallback (order exceeds largest box in suite)
  return {
    orderId: order.orderId,
    success: false,
    zeroBoxMode: "none",
    cartons: [],
    isSplitShipment: false,
    totalShippingUsd: 0,
    totalPackagingUsd: 0,
    totalCostUsd: 0,
    totalBoardKg: 0,
    totalLdpeKg: 0,
    maxEmptySpaceRatio: 1,
    ppwrCompliant: false,
    ahsTriggered: false,
    usedDiagonalRotation: false,
    usedMultiDepthCut: false,
  };
}

/**
 * Score one packed carton; lower is better.
 * - "cost" (default): shipping + box + void fill (USD) + a $2.50 penalty over the 50% cap + a
 *   small material shadow price.
 * - "materials" (EU mode): cardboard and LDPE mass only (kg, weighted like the box-set search)
 *   + a penalty over the 50% cap. No carrier rate enters, so the pick is the same for any carrier.
 */
export function cartonObjective(
  packed: PackedCarton,
  options: PackingOptions,
  ppwrPenaltyUsd = 2.5
): number {
  const penalty = packed.voidFill.ppwrCompliant ? 0 : ppwrPenaltyUsd;
  if (options.objective === "materials") {
    return (
      packed.board.tareWeightKg * MATERIALS_BOARD_WEIGHT +
      packed.voidFill.ldpeMassKg * MATERIALS_LDPE_WEIGHT +
      penalty
    );
  }
  const materialShadow =
    packed.board.tareWeightKg * 3.0 + packed.voidFill.ldpeMassKg * 5.0;
  return (
    packed.carrier.totalShippingUsd +
    packed.board.boxCostUsd +
    packed.voidFill.voidFillCostUsd +
    penalty +
    materialShadow
  );
}

/** Materials-mode weights per kg (same as the box-set search in suiteOptimizer) */
export const MATERIALS_BOARD_WEIGHT = 5.0;
export const MATERIALS_LDPE_WEIGHT = 8.0;

function findCheapestSingleCarton(
  items: OrderItem[],
  sortedSuite: BoxSpec[],
  options: PackingOptions,
  ppwrPenaltyUsd: number
): { carton: PackedCarton; objective: number } | null {
  let best: { carton: PackedCarton; objective: number } | null = null;
  for (const box of sortedSuite) {
    const packed = packItemsIntoBox(items, box, options);
    if (!packed) continue;
    const obj = cartonObjective(packed, options, ppwrPenaltyUsd);
    if (!best || obj < best.objective) {
      best = { carton: packed, objective: obj };
    }
  }
  return best;
}

function buildOrderResult(
  orderId: string,
  cartons: PackedCarton[],
  isSplit: boolean
): OrderPackingResult {
  const totalShippingUsd = round2(
    cartons.reduce((s, c) => s + c.carrier.totalShippingUsd, 0)
  );
  const totalPackagingUsd = round2(
    cartons.reduce(
      (s, c) => s + c.board.boxCostUsd + c.voidFill.voidFillCostUsd,
      0
    )
  );
  const totalBoardKg = round4(
    cartons.reduce((s, c) => s + c.board.tareWeightKg, 0)
  );
  const totalLdpeKg = round4(
    cartons.reduce((s, c) => s + c.voidFill.ldpeMassKg, 0)
  );
  const maxEmptySpaceRatio = Math.max(
    ...cartons.map((c) => c.voidFill.emptySpaceRatio)
  );
  const ppwrCompliant = cartons.every((c) => c.voidFill.ppwrCompliant);
  const ahsTriggered = cartons.some((c) => c.carrier.ahsTriggered);
  const usedDiagonalRotation = cartons.some((c) => c.usedDiagonalRotation);
  const usedMultiDepthCut = cartons.some((c) => c.wasCutDown);

  return {
    orderId,
    success: true,
    zeroBoxMode: "none",
    cartons,
    isSplitShipment: isSplit,
    totalShippingUsd,
    totalPackagingUsd,
    totalCostUsd: round2(totalShippingUsd + totalPackagingUsd),
    totalBoardKg,
    totalLdpeKg,
    maxEmptySpaceRatio,
    ppwrCompliant,
    ahsTriggered,
    usedDiagonalRotation,
    usedMultiDepthCut,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}
