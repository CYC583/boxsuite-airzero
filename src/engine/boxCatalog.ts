import { BoardGrade, BoxSpec, DimensionsIn } from "./types";
import { computeDimSafeInnerDims } from "./corrugatedPhysics";

/**
 * Assumed small-shop status quo: 4 stock sizes (no published source; see the 6- and 10-size
 * baseline sensitivity in `npm run benchmark`): Small 12×10×8", Medium 16×12×10",
 * Large 22×18×14" and an XL fallback 30×24×18".
 */
export function getSmbBaselineSuite(grade: BoardGrade = "32-ECT-C"): BoxSpec[] {
  return [
    {
      id: "BASE-12x10x8",
      name: 'Standard Small (12×10×8")',
      innerDims: { l: 12, w: 10, h: 8 },
      boardGrade: grade,
      maxWeightLb: 45,
    },
    {
      id: "BASE-16x12x10",
      name: 'Standard Medium (16×12×10")',
      innerDims: { l: 16, w: 12, h: 10 },
      boardGrade: grade,
      maxWeightLb: 55,
    },
    {
      id: "BASE-22x18x14",
      name: 'Standard Large (22×18×14")',
      innerDims: { l: 22, w: 18, h: 14 },
      boardGrade: grade,
      maxWeightLb: 65,
    },
    {
      id: "BASE-30x24x18",
      name: 'Standard XL Fallback (30×24×18")',
      innerDims: { l: 30, w: 24, h: 18 },
      boardGrade: grade === "32-ECT-C" ? "44-ECT-C" : grade,
      maxWeightLb: 85,
    },
  ];
}

/**
 * Raw 32-SKU standard commercial RSC catalog (inspired by Uline stock sizes)
 * covering flat mailers, small parcels, medium multi-item cartons, elongated
 * boxes, and large multi-depth boxes.
 */
const RAW_CATALOG_DIMS: Array<{
  l: number;
  w: number;
  h: number;
  scores?: number[];
}> = [
  { l: 6, w: 4, h: 3 },
  { l: 7, w: 5, h: 4 },
  { l: 8, w: 6, h: 4 },
  { l: 8, w: 6, h: 6 },
  { l: 9, w: 6, h: 4 },
  { l: 9, w: 7, h: 5 },
  { l: 10, w: 7, h: 4 },
  { l: 10, w: 7, h: 5 },
  { l: 10, w: 8, h: 6, scores: [4, 5] },
  { l: 11, w: 8, h: 5 },
  { l: 11, w: 9, h: 6, scores: [4] },
  { l: 12, w: 9, h: 4 },
  { l: 12, w: 9, h: 6, scores: [4] },
  { l: 12, w: 10, h: 6, scores: [4] },
  { l: 12, w: 10, h: 8, scores: [4, 6] },
  { l: 12, w: 12, h: 8, scores: [4, 6] },
  { l: 12, w: 12, h: 12, scores: [6, 8, 10] },
  { l: 14, w: 10, h: 4 },
  { l: 14, w: 10, h: 6, scores: [4] },
  { l: 14, w: 10, h: 8, scores: [4, 6] },
  { l: 14, w: 12, h: 10, scores: [6, 8] },
  { l: 16, w: 10, h: 6, scores: [4] },
  { l: 16, w: 12, h: 8, scores: [4, 6] },
  { l: 16, w: 12, h: 10, scores: [6, 8] },
  { l: 16, w: 16, h: 12, scores: [6, 8, 10] },
  { l: 18, w: 12, h: 8, scores: [4, 6] },
  { l: 18, w: 14, h: 10, scores: [6, 8] },
  { l: 20, w: 14, h: 10, scores: [6, 8] },
  { l: 20, w: 16, h: 12, scores: [6, 8, 10] },
  { l: 22, w: 16, h: 12, scores: [8, 10] },
  { l: 24, w: 18, h: 14, scores: [8, 10, 12] },
  { l: 30, w: 24, h: 18, scores: [10, 14] },
];

/**
 * Build the candidate box catalog, optionally applying DIM-Safe inner inset
 * (so laser-scanned OD stays <= integer inch ceiling) and Multi-Depth pre-scored heights.
 */
export function getCandidateCatalog(params: {
  grade?: BoardGrade;
  dimSafe?: boolean;
  multiDepth?: boolean;
}): BoxSpec[] {
  const grade = params.grade ?? "32-ECT-C";
  const dimSafe = params.dimSafe ?? false;
  const multiDepth = params.multiDepth ?? false;

  return RAW_CATALOG_DIMS.map((d) => {
    const innerDims: DimensionsIn = dimSafe
      ? computeDimSafeInnerDims({ l: d.l, w: d.w, h: d.h }, grade)
      : { l: d.l, w: d.w, h: d.h };

    const dimTag = `${innerDims.l}×${innerDims.w}×${innerDims.h}"`;
    const prefix = dimSafe ? "DS" : "STD";
    const id = `${prefix}-${d.l}x${d.w}x${d.h}`;

    const scoreHeights =
      multiDepth && d.scores
        ? d.scores
            .map((s) => (dimSafe ? Math.max(1.5, s - 0.75) : s))
            .filter((s) => s < innerDims.h - 0.5)
        : undefined;

    return {
      id,
      name: `${dimSafe ? "DIM-Safe " : ""}${dimTag}${scoreHeights?.length ? " [MD]" : ""}`,
      innerDims,
      boardGrade: d.l >= 24 && grade === "32-ECT-C" ? "44-ECT-C" : grade,
      maxWeightLb: d.l >= 24 ? 85 : 65,
      isDimSafe: dimSafe,
      isMultiDepth: Boolean(scoreHeights && scoreHeights.length > 0),
      scoreHeightsIn: scoreHeights,
    };
  });
}

/**
 * Built-in hero showcase multi-item order (3 real-scale items, total 220 in^3 / 3.6 L, 2.5 lb)
 * demonstrating the classic 77.1% empty space FAIL -> 37.1% PASS contrast.
 */
export const HERO_SHOWCASE_ORDER = {
  orderId: "OLIST-HERO-001",
  items: [
    {
      sku: "SKU-CERAMIC-MUG-SET",
      category: "housewares",
      lIn: 6.5,
      wIn: 4.0,
      hIn: 4.5,
      weightLb: 1.1,
    },
    {
      sku: "SKU-COFFEE-GRINDER",
      category: "small_appliances",
      lIn: 5.5,
      wIn: 3.0,
      hIn: 4.2,
      weightLb: 0.9,
    },
    {
      sku: "SKU-BAMBOO-SPOON-KIT",
      category: "housewares",
      lIn: 6.0,
      wIn: 2.5,
      hIn: 2.25,
      weightLb: 0.5,
    },
  ],
};

/**
 * Elongated SKU showcase order (15 x 2 x 1.5" tripod/umbrella) demonstrating
 * 30-degree 2D diagonal rotation shrinking required box volume by 51.4%.
 */
export const DIAGONAL_SHOWCASE_ORDER = {
  orderId: "OLIST-DIAG-002",
  items: [
    {
      sku: "SKU-CARBON-TRIPOD-15",
      category: "electronics",
      lIn: 15.0,
      wIn: 2.0,
      hIn: 1.5,
      weightLb: 1.4,
    },
  ],
};
