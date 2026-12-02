import { describe, it, expect } from "vitest";
import {
  computeOuterDims,
  computeDimSafeInnerDims,
  computeFefco0201BlankAreaIn2,
  computeMcKeeBctLbf,
  evaluateBoardMetrics,
} from "@/engine/corrugatedPhysics";
import { calculateCarrierCharge } from "@/engine/carrierRates";
import {
  packItemsIntoBox,
  packOrderWithSuite,
  findDiagonalOrientation,
} from "@/engine/packer3d";
import { verifyCartonGeometry } from "@/engine/geometryVerifier";
import {
  buildFefco0201Dieline,
  generateFefco0201Dxf,
} from "@/engine/dxfGenerator";
import {
  getSmbBaselineSuite,
  getCandidateCatalog,
  HERO_SHOWCASE_ORDER,
  DIAGONAL_SHOWCASE_ORDER,
} from "@/engine/boxCatalog";
import { optimizeBoxSuite, parseOrdersCsv } from "@/engine/suiteOptimizer";
import { verifyOrderPacking } from "@/engine/geometryVerifier";
import { APP_DEFAULT_OPTIONS } from "@/engine/benchmarkHeadline";
import { computeImpactDelta } from "@/engine/impactCalculator";
import { BoxSpec, DEFAULT_LDPE_GRAMS_PER_LITER, Order, PackingOptions } from "@/engine/types";

const DEFAULT_OPTS: PackingOptions = {
  carrier: "UPS",
  regime: "current-2026-12-21",
  boardGrade: "32-ECT-C",
  bufferPaddingCm: 0,
  enableDimSafe: false,
  enableDiagonalRotation: true,
  enableMultiBoxSplit: true,
  enableMultiDepth: true,
  enableSipp: false,
  mailerPolicy: "disabled",
  ldpeGramsPerLiter: DEFAULT_LDPE_GRAMS_PER_LITER,
  includeBulgeTolerance: false,
  carrierRateDiscount: 0.75,
};

describe("Corrugated Physics (ID vs OD, FEFCO 0201, McKee BCT)", () => {
  it("computes C-Flute outer dimensions revealing the 12x12x12 -> 13x13x13 rounding trap", () => {
    const od = computeOuterDims({ l: 12, w: 12, h: 12 }, "32-ECT-C", false);
    expect(od).toEqual({ l: 12.375, w: 12.375, h: 12.625 });

    const charge = calculateCarrierCharge({
      carrier: "USPS",
      regime: "current-2026-12-21",
      outerDims: od,
      actualWeightLb: 4,
    });
    expect(charge.billedOuterDims).toEqual({ l: 13, w: 13, h: 13 });
    expect(charge.billedVolumeIn3).toBe(2197);
    expect(charge.dimDivisor).toBe(139);
    expect(charge.dimWeightLb).toBe(16); // Exceeds 1,728 in^3 USPS DIM threshold!
  });

  it("computes DIM-Safe Golden Inner Dimensions keeping max OD <= integer ceiling", () => {
    const golden12x10x8 = computeDimSafeInnerDims({ l: 12, w: 10, h: 8 }, "32-ECT-C");
    expect(golden12x10x8).toEqual({ l: 11.5, w: 9.5, h: 7.25 });

    const maxOd = computeOuterDims(golden12x10x8, "32-ECT-C", true);
    expect(maxOd).toEqual({ l: 12, w: 10, h: 8 });

    const golden12Cube = computeDimSafeInnerDims({ l: 12, w: 12, h: 12 }, "32-ECT-C");
    expect(golden12Cube).toEqual({ l: 11.5, w: 11.5, h: 11.25 });
    const cubeOd = computeOuterDims(golden12Cube, "32-ECT-C", true);
    expect(cubeOd).toEqual({ l: 12, w: 12, h: 12 });

    // Stays <= 1,728 in^3 so USPS charges actual weight, NOT 16 lb DIM!
    const uspsSafe = calculateCarrierCharge({
      carrier: "USPS",
      regime: "current-2026-12-21",
      outerDims: cubeOd,
      actualWeightLb: 4,
    });
    expect(uspsSafe.billedVolumeIn3).toBe(1728);
    expect(uspsSafe.dimWeightLb).toBe(0);
    expect(uspsSafe.billableWeightLb).toBe(4);
  });

  it("verifies exact FEFCO 0201 blank area & 32-ECT tare weight for 12x10x6 box", () => {
    const area = computeFefco0201BlankAreaIn2({ l: 12, w: 10, h: 6 });
    expect(area).toBe(724); // (24 + 20 + 1.25) * (6 + 10) = 45.25 * 16 = 724.0
    const metrics = evaluateBoardMetrics({ l: 12, w: 10, h: 6 }, "32-ECT-C", 5);
    expect(metrics.blankAreaSqFt).toBeCloseTo(5.0278, 3);
    expect(metrics.tareWeightLb).toBeCloseTo(0.5606, 3);
    expect(metrics.bctCompliant).toBe(true);
  });

  it("verifies McKee BCT stacking load and auto-upgrade recommendation", () => {
    const bct = computeMcKeeBctLbf({ l: 12, w: 10, h: 8 }, "32-ECT-C");
    // 5.87 * 32 * sqrt(0.15625 * 44) = 492.5 lbf
    expect(bct).toBeCloseTo(492.5, 0);
    const heavyAudit = evaluateBoardMetrics({ l: 12, w: 10, h: 8 }, "32-ECT-C", 75);
    expect(heavyAudit.bctCompliant).toBe(false);
    expect(heavyAudit.recommendedUpgradeGrade).toBe("44-ECT-C");
  });
});

describe("2026/12/21 UPS 50 lb AHS Cliff & Tariff Shock", () => {
  it("triggers 50 lb AHS minimum billable weight on 2026/12/21 vs 40 lb in 2024", () => {
    const od = computeOuterDims({ l: 21, w: 21, h: 23 }, "32-ECT-C", false);
    const charge2026 = calculateCarrierCharge({
      carrier: "UPS",
      regime: "current-2026-12-21",
      outerDims: od,
      actualWeightLb: 15,
    });
    expect(charge2026.billedVolumeIn3).toBe(11616); // > 10,368 in^3 cliff!
    expect(charge2026.ahsTriggered).toBe(true);

    // Light oversized box (49x10x8 -> longest > 48", DIM = 29 lb) hits 50 lb floor on 12/21 vs 40 lb in 2024
    const longBoxOd = { l: 49, w: 10, h: 8 };
    const long2024 = calculateCarrierCharge({
      carrier: "UPS",
      regime: "legacy-2024",
      outerDims: longBoxOd,
      actualWeightLb: 5,
    });
    const long2026 = calculateCarrierCharge({
      carrier: "UPS",
      regime: "current-2026-12-21",
      outerDims: longBoxOd,
      actualWeightLb: 5,
    });
    expect(long2024.ahsTriggered).toBe(true);
    expect(long2024.billableWeightLb).toBe(40);
    expect(long2026.ahsTriggered).toBe(true);
    expect(long2026.billableWeightLb).toBe(50);
    expect(long2026.totalShippingUsd).toBeGreaterThan(long2024.totalShippingUsd);
  });
});

describe("3D Extreme-Point Packer & Geometric Invariants", () => {
  it("packs Hero 3-item order with 0 overlap, 0 OOB, full support, and turns PPWR FAIL -> PASS", () => {
    const baseline = getSmbBaselineSuite("32-ECT-C");
    const optBox: BoxSpec = {
      id: "OPT-10x7x5",
      name: 'Optimized 10×7×5"',
      innerDims: { l: 10, w: 7, h: 5 },
      boardGrade: "32-ECT-C",
      maxWeightLb: 45,
    };

    const baseRes = packOrderWithSuite(HERO_SHOWCASE_ORDER, baseline, DEFAULT_OPTS);
    const optRes = packOrderWithSuite(HERO_SHOWCASE_ORDER, [optBox], DEFAULT_OPTS);

    expect(baseRes.success).toBe(true);
    expect(optRes.success).toBe(true);

    // Baseline 12x10x8 (960 in^3) with 220 in^3 items -> 77.1% empty -> PPWR FAIL
    expect(baseRes.ppwrCompliant).toBe(false);
    expect(baseRes.maxEmptySpaceRatio).toBeGreaterThan(0.75);

    // Optimized 10x7x5 (350 in^3) with 220 in^3 items -> 37.1% empty -> PPWR PASS
    expect(optRes.ppwrCompliant).toBe(true);
    expect(optRes.maxEmptySpaceRatio).toBeLessThan(0.4);

    // Independent mathematical geometry verification
    const verifyBase = verifyCartonGeometry(baseRes.cartons[0]);
    const verifyOpt = verifyCartonGeometry(optRes.cartons[0]);
    expect(verifyBase.valid).toBe(true);
    expect(verifyOpt.valid).toBe(true);
  });

  it("fits 15x2x1.5 elongated tripod diagonally into 14x10x4 box (51.4% volume cut)", () => {
    const smallBox: BoxSpec = {
      id: "STD-14x10x4",
      name: '14×10×4"',
      innerDims: { l: 14, w: 10, h: 4 },
      boardGrade: "32-ECT-C",
      maxWeightLb: 40,
    };

    const diagOri = findDiagonalOrientation(
      DIAGONAL_SHOWCASE_ORDER.items[0],
      smallBox.innerDims,
      0
    );
    expect(diagOri).not.toBeNull();
    expect(diagOri!.rotationDeg).toBeGreaterThan(0);

    // Without diagonal rotation -> fails to fit 14x10x4
    const noDiag = packItemsIntoBox(DIAGONAL_SHOWCASE_ORDER.items, smallBox, {
      ...DEFAULT_OPTS,
      enableDiagonalRotation: false,
    });
    expect(noDiag).toBeNull();

    // With diagonal rotation -> succeeds and passes geometry verifier!
    const withDiag = packItemsIntoBox(DIAGONAL_SHOWCASE_ORDER.items, smallBox, {
      ...DEFAULT_OPTS,
      enableDiagonalRotation: true,
    });
    expect(withDiag).not.toBeNull();
    expect(withDiag!.usedDiagonalRotation).toBe(true);
    expect(verifyCartonGeometry(withDiag!).valid).toBe(true);
  });

  it("cuts down Multi-Depth scored box height to eliminate empty headspace", () => {
    const mdBox: BoxSpec = {
      id: "MD-12x10x8",
      name: '12×10×8" Multi-Depth',
      innerDims: { l: 12, w: 10, h: 8 },
      boardGrade: "32-ECT-C",
      maxWeightLb: 45,
      isMultiDepth: true,
      scoreHeightsIn: [4, 6],
    };

    const flatOrder: Order = {
      orderId: "MD-TEST",
      items: [
        { sku: "BOOK-1", category: "books", lIn: 10, wIn: 8, hIn: 2.5, weightLb: 1.5 },
      ],
    };

    const packed = packItemsIntoBox(flatOrder.items, mdBox, {
      ...DEFAULT_OPTS,
      enableMultiDepth: true,
    });
    expect(packed).not.toBeNull();
    expect(packed!.wasCutDown).toBe(true);
    expect(packed!.effectiveInnerDims.h).toBe(4);
    expect(verifyCartonGeometry(packed!).valid).toBe(true);
  });
});

describe("1:1 FEFCO 0201 DXF Dieline Generator", () => {
  it("matches exact benchmark coordinates for 11.5 x 9.5 x 7.25 DIM-Safe box", () => {
    const dieline = buildFefco0201Dieline({ l: 11.5, w: 9.5, h: 7.25 }, 1.25);
    expect(dieline.totalWidthIn).toBe(43.25);
    expect(dieline.totalHeightIn).toBe(16.75);
    expect(dieline.blankAreaIn2).toBeCloseTo(724.4375, 3);
    expect(dieline.verticalCreasesX).toEqual([1.25, 12.75, 22.25, 33.75]);
    expect(dieline.horizontalCreasesY).toEqual([4.75, 12.0]);

    const dxf = generateFefco0201Dxf({ l: 11.5, w: 9.5, h: 7.25 }, 1.25);
    expect(dxf).toContain("AC1009");
    expect(dxf).toContain("\nCUT\n");
    expect(dxf).toContain("\nCREASE\n");
    expect(dxf).toContain("43.2500");
    expect(dxf).toContain("16.7500");
    expect(dxf.trim().endsWith("EOF")).toBe(true);
    expect(dxf).not.toContain("\nSCORE\nCONTINUOUS");

    // Multi-depth: one score line per height, across the body panels, at y = flap + s
    const md = buildFefco0201Dieline({ l: 11.5, w: 9.5, h: 7.25 }, 1.25, [4, 6]);
    const scores = md.segments.filter((s) => s.layer === "SCORE");
    expect(scores).toHaveLength(2);
    expect(scores[0].y1).toBeCloseTo(4.75 + 4, 4);
    expect(scores[0].x1).toBeCloseTo(1.25, 4);
    expect(scores[0].x2).toBeCloseTo(43.25, 4);
    expect(generateFefco0201Dxf({ l: 11.5, w: 9.5, h: 7.25 }, 1.25, [4])).toContain("\nSCORE\n");
  });
});

describe("Box-Suite Optimizer, EPA Impact & CSV Parser", () => {
  it("optimizes a multi-order batch and beats SMB baseline on PPWR & waste", () => {
    const orders: Order[] = [
      HERO_SHOWCASE_ORDER,
      DIAGONAL_SHOWCASE_ORDER,
      {
        orderId: "ORD-3",
        items: [{ sku: "S1", category: "health_beauty", lIn: 5, wIn: 3.5, hIn: 2.5, weightLb: 0.6 }],
      },
      {
        orderId: "ORD-4",
        items: [
          { sku: "S2", category: "housewares", lIn: 7, wIn: 5, hIn: 3, weightLb: 1.2 },
          { sku: "S3", category: "housewares", lIn: 6, wIn: 4, hIn: 3, weightLb: 0.8 },
        ],
      },
      {
        orderId: "ORD-5",
        items: [{ sku: "S4", category: "fashion_bags_accessories", lIn: 11, wIn: 8, hIn: 1.5, weightLb: 0.5 }],
      },
    ];

    const out = optimizeBoxSuite({
      orders,
      targetK: 6,
      options: {
        ...DEFAULT_OPTS,
        enableDimSafe: true,
        mailerPolicy: "curbside-paper",
      },
      annualizedOrders: 50000,
      computeFullPareto: true,
    });

    expect(out.optimizedSuite.length).toBe(6);
    expect(out.paretoFrontier.length).toBeGreaterThanOrEqual(5);
    expect(out.sensitivityMatrix.length).toBe(4);
    expect(out.sensitivityMatrix.map((r) => r.paddingCm)).toEqual([
      0, 0.5, 1, 2,
    ]);
    expect(out.telemetry.ordersEvaluated).toBe(5);
    expect(out.telemetry.saIterations).toBe(80);
    expect(out.optimizedMetrics.ppwrComplianceRate).toBeGreaterThanOrEqual(
      out.baselineMetrics.ppwrComplianceRate
    );
    expect(out.optimizedMetrics.totalBoardKg).toBeLessThan(
      out.baselineMetrics.totalBoardKg
    );

    const delta = computeImpactDelta(out.baselineMetrics, out.optimizedMetrics, 50000);
    expect(delta.totalPhysicalWasteSavedKg).toBeGreaterThan(0);
    expect(delta.totalCo2eSavedMT).toBeGreaterThan(0);

    // Every single packed carton in optimized sample must pass geometry verifier
    for (const res of out.sampleResultsOptimized) {
      for (const carton of res.cartons) {
        expect(verifyCartonGeometry(carton).valid).toBe(true);
      }
    }
  });

  it("parses both metric (cm/g) and imperial (in/lb) merchant CSVs cleanly", () => {
    const csv = [
      "order_id,sku,category,length_cm,width_cm,height_cm,weight_g",
      "O-100,MUG-A,housewares,16.5,10.2,11.4,500",
      "O-100,SPOON-B,housewares,15.2,6.4,5.7,220",
      "O-BAD,ERR,other,-5,10,10,100",
    ].join("\n");

    const parsed = parseOrdersCsv(csv);
    expect(parsed.error).toBeUndefined();
    expect(parsed.orders.length).toBe(1);
    expect(parsed.orders[0].items.length).toBe(2);
    expect(parsed.droppedRows).toBe(1);
  });

  it("order-level verifier catches a dropped unit and a resized item", () => {
    const order = {
      orderId: "V-1",
      items: [
        { sku: "A", category: "housewares", lIn: 6, wIn: 4, hIn: 3, weightLb: 1 },
        { sku: "B", category: "housewares", lIn: 5, wIn: 5, hIn: 2, weightLb: 1 },
      ],
    };
    const res = packOrderWithSuite(order, getSmbBaselineSuite("32-ECT-C"), {
      ...APP_DEFAULT_OPTIONS,
      mailerPolicy: "disabled",
      enableDiagonalRotation: false,
    });
    const padIn = APP_DEFAULT_OPTIONS.bufferPaddingCm / 2.54;
    expect(res.success).toBe(true);
    expect(verifyOrderPacking(order, res, padIn).valid).toBe(true);
    // Drop a unit → conservation error
    const dropped = structuredClone(res);
    dropped.cartons[0].placements.pop();
    expect(verifyOrderPacking(order, dropped, padIn).conservationErrors.length).toBe(1);
    // Shrink an item → size error
    const shrunk = structuredClone(res);
    shrunk.cartons[0].placements[0].dx -= 1;
    expect(verifyOrderPacking(order, shrunk, padIn).sizeErrors.length).toBe(1);
  });

  it("rejects bad quantities, reads thousands separators and semicolons, and flags unclosed quotes", () => {
    const csv = [
      "order_id;sku;length_cm;width_cm;height_cm;weight_g;quantity",
      'A;X;20;15;10;"1.200";2', // European thousands separator in a ;-file
      "B;Y;20;15;10;300;0",
      "C;Z;20;15;10;300;abc",
      "D;W;20;15;10;300;500",
    ].join("\n");
    const parsed = parseOrdersCsv(csv);
    expect(parsed.error).toBeUndefined();
    expect(parsed.orders.map((o) => o.orderId)).toEqual(["A", "D"]);
    expect(parsed.orders[0].items[0].weightLb).toBeCloseTo(1.2 / 0.45359237, 1);
    expect(parsed.invalidQuantityRows).toBe(2);
    expect(parsed.cappedQuantityRows).toBe(1);
    expect(parsed.orders[1].items).toHaveLength(50);
    const broken = parseOrdersCsv('order_id,length_cm,width_cm,height_cm\n"A,20,15,10\n');
    expect(broken.error).toMatch(/never closed/);
  });

  it("reads merchant 'ships in own packaging' and 'fragile' flags and routes only flagged items", () => {
    const csv = [
      "order_id,sku,length_in,width_in,height_in,weight_lb,ships_in_own_packaging,fragile",
      "A,KETTLE,10,8,8,3,yes,",
      "B,LAMP,10,8,8,3,,yes",
      "C,BOOK,10,8,8,3,no,",
    ].join("\n");
    const parsed = parseOrdersCsv(csv);
    expect(parsed.error).toBeUndefined();
    expect(parsed.sippFlaggedRows).toBe(1);
    const [a, b, c] = parsed.orders.map((o) => o.items[0]);
    expect(a.sippEligible).toBe(true);
    expect(b.sippEligible).toBe(false); // flag column present: blank means "no", not "guess"
    expect(b.fragile).toBe(true);
    expect(c.sippEligible).toBe(false);
    const out = optimizeBoxSuite({
      orders: parsed.orders,
      targetK: 2,
      options: { ...APP_DEFAULT_OPTIONS, enableSipp: true },
      computeFullPareto: false,
    });
    const modes = out.sampleResultsOptimized.map((r) => r.zeroBoxMode);
    expect(modes.filter((m) => m === "sipp")).toHaveLength(1);
  });

  it("prefers the most specific column alias, reads decimal commas and unit-less weights", () => {
    // "order_id" must win over "id" wherever it appears; "weight" with cm means grams
    const csv = [
      "id;order_id;length_cm;width_cm;height_cm;weight",
      "1;A;12,5;10;8;500",
      "2;A;20;15;10;300",
    ].join("\n");
    const parsed = parseOrdersCsv(csv);
    expect(parsed.error).toBeUndefined();
    expect(parsed.orders).toHaveLength(1);
    expect(parsed.orders[0].items).toHaveLength(2);
    expect(parsed.orders[0].items[0].lIn).toBeCloseTo(12.5 / 2.54, 1);
    expect(parsed.orders[0].items[0].weightLb).toBeCloseTo(0.5 / 0.45359237, 1);
    // An empty weight_g falls back to weight_lb
    const both = parseOrdersCsv("order_id,length_in,width_in,height_in,weight_g,weight_lb\nB,6,4,3,,5\n");
    expect(both.orders[0].items[0].weightLb).toBe(5);
  });

  it("keeps a bare inch mark literal and drops misaligned rows instead of shifting data", () => {
    const csv = [
      "order_id,sku,length_in,width_in,height_in,weight_lb",
      'A,Frame 8x10",10,8,1,1',
      'B,Frame 5x7",7,5,1,1',
      "C,Odd,6,4,3,1,EXTRA",
    ].join("\n");
    const parsed = parseOrdersCsv(csv);
    expect(parsed.error).toBeUndefined();
    expect(parsed.orders.map((o) => o.orderId)).toEqual(["A", "B"]);
    expect(parsed.orders[0].items[0].sku).toBe('Frame 8x10"');
    expect(parsed.orders[1].items[0].lIn).toBe(7);
    expect(parsed.malformedRows).toBe(1);
  });

  it("handles quoted commas, missing weights and quantities in merchant CSVs", () => {
    const csv = [
      "order_id,sku,category,length_cm,width_cm,height_cm,quantity",
      'O-1,POT,"Home, Garden",20,15,10,2',
      "O-2,MUG,housewares,12,9,9,",
      "O-3,RUG,decor,200,30,30,1",
    ].join("\n");
    const parsed = parseOrdersCsv(csv);
    expect(parsed.error).toBeUndefined();
    expect(parsed.orders.map((o) => o.orderId)).toEqual(["O-1", "O-2"]);
    expect(parsed.orders[0].items).toHaveLength(2); // quantity expanded
    expect(parsed.orders[0].items[0].category).toBe("Home, Garden");
    expect(parsed.orders[0].items[0].weightLb).toBe(1); // no weight column → 1 lb, reported
    expect(parsed.defaultWeightRows).toBe(2);
    expect(parsed.oversizeRows).toBe(1);
    const out = optimizeBoxSuite({
      orders: parsed.orders,
      targetK: 2,
      options: APP_DEFAULT_OPTIONS,
      computeFullPareto: false,
    });
    expect(out.coverage.packedByBoth).toBe(2); // previously 450 lb per item → unpackable
  });

  it("generates full 32-SKU catalog with DIM-Safe and Multi-Depth flags", () => {
    const cat = getCandidateCatalog({ grade: "32-ECT-C", dimSafe: true, multiDepth: true });
    expect(cat.length).toBe(32);
    expect(cat.every((b) => b.isDimSafe)).toBe(true);
    expect(cat.some((b) => b.isMultiDepth)).toBe(true);
  });
});
