import { BoardGrade, BoxCatalogId, BoxSpec, DimensionsIn, MM_PER_INCH } from "./types";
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
 * EU equivalent of the assumed status quo, in metric stock sizes (mm, inner): the same four
 * sizes rounded to common FEFCO 0201 dimensions — 300×250×200, 400×300×250, 550×450×350 and an
 * 800×600×450 fallback.
 */
export function getEuBaselineSuite(grade: BoardGrade = "32-ECT-C"): BoxSpec[] {
  const mk = (l: number, w: number, h: number, name: string, maxWeightLb: number, g: BoardGrade) => ({
    id: `EU-BASE-${l}x${w}x${h}`,
    name: `${name} (${l}×${w}×${h} mm)`,
    innerDims: mmToInDims({ l, w, h }),
    boardGrade: g,
    maxWeightLb,
  });
  return [
    mk(300, 250, 200, "Standard Small", 45, grade),
    mk(400, 300, 250, "Standard Medium", 55, grade),
    mk(550, 450, 350, "Standard Large", 65, grade),
    mk(800, 600, 450, "Standard XL Fallback", 85, grade === "32-ECT-C" ? "44-ECT-C" : grade),
  ];
}

/**
 * Larger metric stock sets for EU like-for-like comparisons (mirrors the US 6- and 10-size
 * stock sets in `npm run benchmark`): the 4-box set plus smaller common FEFCO sizes.
 */
export function getEuStockSuite(sizes: 4 | 6 | 10, grade: BoardGrade = "32-ECT-C"): BoxSpec[] {
  const base = getEuBaselineSuite(grade);
  if (sizes === 4) return base;
  const extra: Array<[number, number, number, number]> =
    sizes === 6
      ? [[200, 150, 100, 30], [250, 200, 150, 40]]
      : [[150, 100, 80, 20], [200, 150, 100, 30], [250, 200, 100, 40], [250, 200, 150, 40], [300, 200, 150, 40], [350, 250, 150, 45]];
  const small = extra.map(([l, w, h, maxWeightLb]) => ({
    id: `EU-BASE-${l}x${w}x${h}`,
    name: `${l}×${w}×${h} mm`,
    innerDims: mmToInDims({ l, w, h }),
    boardGrade: grade,
    maxWeightLb,
  }));
  return [...small, ...base];
}

/**
 * US stock sets for baseline sensitivity: the assumed 4-box set, + 8×6×4 and 10×8×6 (6 sizes),
 * or 10 common catalog sizes from small to XL. The 6- and 10-size sets are 32 ECT, the 30×24×18
 * fallback 44 ECT, whatever `grade` is.
 */
export function getUsStockSuite(sizes: 4 | 6 | 10, grade: BoardGrade = "32-ECT-C"): BoxSpec[] {
  if (sizes === 4) return getSmbBaselineSuite(grade);
  if (sizes === 6) {
    return [
      { id: "BASE-8x6x4", name: "8×6×4", innerDims: { l: 8, w: 6, h: 4 }, boardGrade: "32-ECT-C", maxWeightLb: 30 },
      { id: "BASE-10x8x6", name: "10×8×6", innerDims: { l: 10, w: 8, h: 6 }, boardGrade: "32-ECT-C", maxWeightLb: 40 },
      ...getSmbBaselineSuite("32-ECT-C"),
    ];
  }
  const dims: Array<[number, number, number, number]> = [
    [6, 4, 3, 20], [8, 6, 4, 30], [9, 6, 4, 30], [10, 8, 6, 40], [12, 9, 6, 40],
    [12, 10, 8, 45], [14, 10, 8, 50], [16, 12, 10, 55], [22, 18, 14, 65], [30, 24, 18, 85],
  ];
  return dims.map(([l, w, h, maxWeightLb]) => ({
    id: `BASE-${l}x${w}x${h}`,
    name: `${l}×${w}×${h}`,
    innerDims: { l, w, h },
    boardGrade: l >= 30 ? "44-ECT-C" : "32-ECT-C",
    maxWeightLb,
  }));
}

/**
 * "Stock ladder": a 6- or 10-size stock set picked by a rule that looks at neither the orders
 * nor any result. The hand-picked 6- and 10-size sets above only add small boxes to the 4-size
 * set, so they leave the medium and large range as coarse as it was; the ladder covers it.
 *
 * Rule: take the catalog the search also chooses from, at nominal dimensions (whole inches or
 * metric sizes; no DIM-safe inset, no pre-scored heights). Keep the smallest box of the
 * hand-picked set with the same number of sizes and the fallback box as the two ends. Put N
 * target volumes evenly spaced in log volume from one end to the other; each target, smallest
 * first, takes the catalog size not yet taken whose inner volume is nearest in log (a tie goes
 * to the size listed first in the catalog). Board grade and weight limit are the catalog's.
 */
export function getStockLadderSuite(
  sizes: 6 | 10,
  catalog?: BoxCatalogId,
  grade: BoardGrade = "32-ECT-C"
): BoxSpec[] {
  const volume = (b: BoxSpec) => b.innerDims.l * b.innerDims.w * b.innerDims.h;
  const nominal = getCandidateCatalog({ grade, dimSafe: false, multiDepth: false, catalog });
  const handPicked = catalog === "eu-metric" ? getEuStockSuite(sizes, grade) : getUsStockSuite(sizes, grade);
  const vMin = Math.min(...handPicked.map(volume));
  const vMax = Math.max(...nominal.map(volume));
  const taken = new Set<number>();
  const ladder: BoxSpec[] = [];
  for (let i = 0; i < sizes; i++) {
    const target = vMin * Math.pow(vMax / vMin, i / (sizes - 1));
    let best = -1;
    let bestDist = Infinity;
    nominal.forEach((b, j) => {
      const dist = Math.abs(Math.log(volume(b) / target));
      if (!taken.has(j) && dist < bestDist - 1e-12) {
        bestDist = dist;
        best = j;
      }
    });
    if (best < 0) throw new Error(`getStockLadderSuite: the catalog has fewer than ${sizes} sizes`);
    taken.add(best);
    const b = nominal[best];
    ladder.push({
      id: `LADDER-${b.id}`,
      name: b.name,
      innerDims: b.innerDims,
      boardGrade: b.boardGrade,
      maxWeightLb: b.maxWeightLb,
    });
  }
  return ladder.sort((a, b) => volume(a) - volume(b));
}

/**
 * The 6- and 10-size stock ladders a reviewer of the benchmark proposed: plain stock sizes that
 * cover the medium and large range. They were picked by hand after the results were known, so
 * they are the strongest stock baseline we have rather than a neutral one. The benchmark prints
 * them next to the rule-based ladder to show how much the result depends on the sizes the stock
 * side is given. Board grade and weight limit follow the candidate catalog's rule.
 */
export function getReviewerLadderSuite(
  sizes: 6 | 10,
  catalog?: BoxCatalogId,
  grade: BoardGrade = "32-ECT-C"
): BoxSpec[] {
  const metric = catalog === "eu-metric";
  const dims: Array<[number, number, number]> = metric
    ? sizes === 6
      ? [[250, 200, 150], [300, 250, 200], [400, 300, 250], [500, 400, 300], [600, 400, 400], [800, 600, 450]]
      : [[200, 150, 100], [250, 200, 150], [300, 200, 150], [300, 250, 200], [350, 250, 250],
         [400, 300, 250], [450, 350, 250], [500, 400, 300], [600, 400, 400], [800, 600, 450]]
    : sizes === 6
      ? [[10, 8, 6], [12, 10, 8], [16, 12, 10], [20, 16, 12], [24, 18, 14], [30, 24, 18]]
      : [[8, 6, 4], [10, 8, 6], [12, 9, 6], [12, 10, 8], [14, 10, 8],
         [16, 12, 10], [18, 14, 10], [20, 16, 12], [24, 18, 14], [30, 24, 18]];
  return dims.map(([l, w, h]) => {
    const large = metric ? l >= 600 : l >= 24;
    return {
      id: `REVIEWER-${l}x${w}x${h}`,
      name: metric ? `${l}×${w}×${h} mm` : `${l}×${w}×${h}"`,
      innerDims: metric ? mmToInDims({ l, w, h }) : { l, w, h },
      boardGrade: large && grade === "32-ECT-C" ? "44-ECT-C" : grade,
      maxWeightLb: large ? 85 : 65,
    };
  });
}

/** The assumed status-quo box set for a catalog: inch sizes (US) or metric sizes (EU) */
export function getBaselineSuiteFor(
  catalog: BoxCatalogId | undefined,
  grade: BoardGrade = "32-ECT-C"
): BoxSpec[] {
  return catalog === "eu-metric" ? getEuBaselineSuite(grade) : getSmbBaselineSuite(grade);
}

function mmToInDims(d: { l: number; w: number; h: number }): DimensionsIn {
  const r = (mm: number) => Math.round((mm / MM_PER_INCH) * 10000) / 10000;
  return { l: r(d.l), w: r(d.w), h: r(d.h) };
}

/**
 * Common metric FEFCO 0201 stock sizes (inner, mm) as sold by European packaging suppliers,
 * from small parcels to an 800×600×450 fallback. Boxes 150 mm or taller carry pre-scored
 * fold-down heights in 50 mm steps (at least 40% of the full height).
 */
const RAW_METRIC_CATALOG_MM: Array<{ l: number; w: number; h: number }> = [
  { l: 150, w: 100, h: 80 },
  { l: 180, w: 130, h: 100 },
  { l: 200, w: 150, h: 100 },
  { l: 200, w: 150, h: 150 },
  { l: 220, w: 160, h: 100 },
  { l: 250, w: 150, h: 100 },
  { l: 250, w: 200, h: 100 },
  { l: 250, w: 200, h: 150 },
  { l: 250, w: 250, h: 250 },
  { l: 300, w: 200, h: 100 },
  { l: 300, w: 200, h: 150 },
  { l: 300, w: 200, h: 200 },
  { l: 300, w: 250, h: 200 },
  { l: 300, w: 300, h: 300 },
  { l: 350, w: 250, h: 100 },
  { l: 350, w: 250, h: 150 },
  { l: 350, w: 250, h: 250 },
  { l: 400, w: 300, h: 150 },
  { l: 400, w: 300, h: 200 },
  { l: 400, w: 300, h: 300 },
  { l: 400, w: 400, h: 300 },
  { l: 450, w: 300, h: 200 },
  { l: 450, w: 350, h: 250 },
  { l: 500, w: 350, h: 250 },
  { l: 500, w: 400, h: 300 },
  { l: 550, w: 400, h: 300 },
  { l: 600, w: 400, h: 300 },
  { l: 600, w: 400, h: 400 },
  { l: 800, w: 600, h: 450 },
];

function metricScoreHeightsMm(h: number): number[] {
  if (h < 150) return [];
  return [100, 150, 200, 250, 300, 350].filter((s) => s >= h * 0.4 && s < h);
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
  /** "eu-metric": metric FEFCO sizes in mm; DIM-safe insets never apply to them */
  catalog?: BoxCatalogId;
}): BoxSpec[] {
  const grade = params.grade ?? "32-ECT-C";
  if (params.catalog === "eu-metric") {
    const multiDepth = params.multiDepth ?? false;
    return RAW_METRIC_CATALOG_MM.map((d) => {
      const scoresMm = multiDepth ? metricScoreHeightsMm(d.h) : [];
      const scoreHeights = scoresMm.map((s) => Math.round((s / MM_PER_INCH) * 10000) / 10000);
      return {
        id: `EU-${d.l}x${d.w}x${d.h}`,
        name: `${d.l}×${d.w}×${d.h} mm${scoreHeights.length ? " [MD]" : ""}`,
        innerDims: mmToInDims(d),
        boardGrade: d.l >= 600 && grade === "32-ECT-C" ? "44-ECT-C" : grade,
        maxWeightLb: d.l >= 600 ? 85 : 65,
        isDimSafe: false,
        isMultiDepth: scoreHeights.length > 0,
        scoreHeightsIn: scoreHeights.length ? scoreHeights : undefined,
      };
    });
  }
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
 * Built-in hero showcase multi-item order (3 real-scale items, total 220 in^3 / 3.6 L, 2.5 lb).
 * In the app's Step 1 (US mode, default 0.5 cm padding) it is 77% empty in the 12×10×8 stock box
 * and 53% empty in the best-fitting catalog box (DS-11x9x6): better, but still over the 50% cap.
 * The 37.1% in tests/unit/engine.test.ts is for a hand-made 10×7×5 box, not a catalog size.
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
