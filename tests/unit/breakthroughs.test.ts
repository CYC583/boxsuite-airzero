import { describe, it, expect } from "vitest";
import {
  HERO_SHOWCASE_ORDER,
  getCandidateCatalog,
  getSmbBaselineSuite,
} from "../../src/engine/boxCatalog";
import { packOrderWithSuite } from "../../src/engine/packer3d";
import { DEFAULT_LDPE_GRAMS_PER_LITER, PackingOptions } from "../../src/engine/types";

const DEFAULT_PACKING_OPTIONS: PackingOptions = {
  carrier: "UPS",
  regime: "current-2026-12-21",
  boardGrade: "32-ECT-C",
  bufferPaddingCm: 0,
  enableDiagonalRotation: true,
  enableMultiDepth: true,
  enableMultiBoxSplit: true,
  enableDimSafe: true,
  enableSipp: false,
  mailerPolicy: "curbside-paper",
  includeBulgeTolerance: false,
  ldpeGramsPerLiter: DEFAULT_LDPE_GRAMS_PER_LITER,
  carrierRateDiscount: 0,
};
import {
  computeCenterOfGravity,
  simulateDropVisualization,
} from "../../src/engine/dropPhysics";
import {
  applyHomography,
  computeHomography,
  measureObjectOnA4Plane,
  Point2D,
} from "../../src/engine/homography";
import { runSolverArena } from "../../src/engine/solverArena";

describe("Drop visualization (46–122 cm, illustrative) & center of gravity", () => {
  it("shows more internal travel and higher simulated peak G in the high-air carton than in the right-sized one", () => {
    const baseline = packOrderWithSuite(
      HERO_SHOWCASE_ORDER,
      getSmbBaselineSuite("32-ECT-C"),
      DEFAULT_PACKING_OPTIONS
    );
    const optimized = packOrderWithSuite(
      HERO_SHOWCASE_ORDER,
      getCandidateCatalog({ grade: "32-ECT-C", dimSafe: true, multiDepth: true }),
      DEFAULT_PACKING_OPTIONS
    );

    const baseCarton = baseline.cartons[0];
    const optCarton = optimized.cartons[0];

    const baseDrop = simulateDropVisualization(baseCarton, { airPillowsActive: false });
    const optDrop = simulateDropVisualization(optCarton, { airPillowsActive: false });

    expect(baseDrop.frames.length).toBe(90);
    expect(baseDrop.peakGForce).toBeGreaterThan(optDrop.peakGForce);
    expect(baseDrop.maxInternalTravelIn).toBeGreaterThan(optDrop.maxInternalTravelIn);

    // STRICT INVARIANT: ZERO item-to-item 3D AABB overlap across ALL 90 drop frames in BOTH cartons!
    const assertZeroDynamicOverlap = (
      carton: typeof baseCarton,
      sim: typeof baseDrop
    ) => {
      for (const frame of sim.frames) {
        for (let i = 0; i < carton.placements.length; i++) {
          for (let j = i + 1; j < carton.placements.length; j++) {
            const a = carton.placements[i];
            const b = carton.placements[j];
            const ka = frame.items[i];
            const kb = frame.items[j];
            const ox =
              Math.min(a.x + ka.dx + a.dx, b.x + kb.dx + b.dx) -
              Math.max(a.x + ka.dx, b.x + kb.dx);
            const oy =
              Math.min(a.y + ka.dy + a.dy, b.y + kb.dy + b.dy) -
              Math.max(a.y + ka.dy, b.y + kb.dy);
            const oz =
              Math.min(a.z + ka.dz + a.dz, b.z + kb.dz + b.dz) -
              Math.max(a.z + ka.dz, b.z + kb.dz);
            const overlapVol = ox > 0.05 && oy > 0.05 && oz > 0.05 ? ox * oy * oz : 0;
            expect(overlapVol).toBe(0);
          }
        }
      }
    };
    assertZeroDynamicOverlap(baseCarton, baseDrop);
    assertZeroDynamicOverlap(optCarton, optDrop);

    const baseCog = computeCenterOfGravity(baseCarton);
    const optCog = computeCenterOfGravity(optCarton);
    expect(baseCog.bctSafetyRatio).toBeGreaterThan(0);
    expect(optCog.eccentricityPct).toBeLessThanOrEqual(baseCog.eccentricityPct + 5);
  });
});

describe("A4 homography scanner (footprint only)", () => {
  it("recovers exact real-world millimeter dimensions under perspective distortion with <0.01mm error", () => {
    // True world A4 landscape (297 x 210 mm) projected through a known perspective transform
    const project = (X: number, Y: number): Point2D => {
      // Simulated tilted camera projection
      const denom = 1 + 0.0008 * X + 0.0012 * Y;
      return {
        x: (120 + 1.45 * X - 0.18 * Y) / denom,
        y: (80 + 0.12 * X + 1.15 * Y) / denom,
      };
    };

    const a4Img: [Point2D, Point2D, Point2D, Point2D] = [
      project(0, 0),
      project(297, 0),
      project(297, 210),
      project(0, 210),
    ];

    // Known 150mm x 100mm product sitting at (50, 40) -> (200, 140) on the A4 sheet
    const objImg: [Point2D, Point2D, Point2D, Point2D] = [
      project(50, 40),
      project(200, 40),
      project(200, 140),
      project(50, 140),
    ];

    const H = computeHomography(a4Img, [
      { x: 0, y: 0 },
      { x: 297, y: 0 },
      { x: 297, y: 210 },
      { x: 0, y: 210 },
    ]);
    const checkCorner = applyHomography(H, a4Img[2]);
    expect(Math.abs(checkCorner.x - 297)).toBeLessThan(0.01);
    expect(Math.abs(checkCorner.y - 210)).toBeLessThan(0.01);

    const measured = measureObjectOnA4Plane(a4Img, objImg, true);
    expect(measured.calibrationErrorMm).toBeLessThan(0.01);
    expect(Math.abs(measured.lengthMm - 150)).toBeLessThan(0.1);
    expect(Math.abs(measured.widthMm - 100)).toBeLessThan(0.1);
  });
});

describe("Solver comparison: evenly spaced vs most-used sizes vs BoxSuite's search", () => {
  it("runs the optimizer's own search against two simple rules on the same objective", () => {
    const sampleOrders = Array.from({ length: 18 }, (_, i) => ({
      orderId: `ARENA-${i}`,
      items: HERO_SHOWCASE_ORDER.items.map((it, j) => ({
        ...it,
        lIn: Number((it.lIn * (0.85 + ((i + j) % 4) * 0.12)).toFixed(1)),
      })),
    }));

    const run = () => runSolverArena({ orders: sampleOrders, targetK: 6, options: DEFAULT_PACKING_OPTIONS });
    const arena = run();

    expect(arena.competitors.map((c) => c.id)).toEqual(["evenly_spaced", "most_used", "boxsuite_search"]);
    expect(arena.trace.length).toBeGreaterThanOrEqual(1);
    // The trace ends at the set the search returns
    const last = arena.trace[arena.trace.length - 1];
    expect(last.searchAvgCost).toBeCloseTo(arena.competitors[2].avgObjective, 2);
    expect(last.searchAvgCost).toBeLessThanOrEqual(last.evenlySpacedAvgCost);
    expect(last.searchAvgCost).toBeLessThanOrEqual(last.mostUsedAvgCost);
    // Deterministic: no random moves
    expect(run().trace).toEqual(arena.trace);
  });

  it("at K ≤ 4 (every combination checked) the trace still ends at the returned set, in the card's two step labels", () => {
    const sampleOrders = Array.from({ length: 24 }, (_, i) => ({
      orderId: `ARENA-S-${i}`,
      items: HERO_SHOWCASE_ORDER.items.slice(0, 1 + (i % 3)).map((it, j) => ({
        ...it,
        lIn: Number((it.lIn * (0.7 + ((i * 3 + j) % 7) * 0.25)).toFixed(1)),
        wIn: Number((it.wIn * (0.8 + ((i + 2 * j) % 5) * 0.3)).toFixed(1)),
      })),
    }));
    for (const targetK of [3, 4]) {
      const arena = runSolverArena({ orders: sampleOrders, targetK, options: DEFAULT_PACKING_OPTIONS });
      expect(arena.trace.every((p) => p.move === "add" || p.move === "swap")).toBe(true);
      expect(arena.trace.filter((p) => p.move === "add").length).toBe(targetK - 1);
      const last = arena.trace[arena.trace.length - 1];
      expect(last.searchAvgCost).toBeCloseTo(arena.competitors[2].avgObjective, 2);
      expect(last.searchAvgCost).toBeLessThanOrEqual(last.mostUsedAvgCost);
      expect(last.searchAvgCost).toBeLessThanOrEqual(last.evenlySpacedAvgCost);
    }
  });
});
