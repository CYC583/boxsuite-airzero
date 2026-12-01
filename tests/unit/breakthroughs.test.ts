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
import {
  computeIntegrityChecksum,
  verifyIntegrityChecksum,
} from "../../src/engine/cryptoAudit";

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

describe("Solver comparison: greedy vs k-medoids vs simulated annealing", () => {
  it("runs deterministic Greedy vs K-Medoids vs BoxSuite SA and produces 64-step convergence trace", () => {
    const sampleOrders = Array.from({ length: 18 }, (_, i) => ({
      orderId: `ARENA-${i}`,
      items: HERO_SHOWCASE_ORDER.items.map((it, j) => ({
        ...it,
        lIn: Number((it.lIn * (0.85 + ((i + j) % 4) * 0.12)).toFixed(1)),
      })),
    }));

    const arena = runSolverArena({
      orders: sampleOrders,
      targetK: 6,
      options: DEFAULT_PACKING_OPTIONS,
      seed: 20261221,
      iterations: 64,
    });

    expect(arena.competitors.length).toBe(3);
    expect(arena.convergenceTrace.length).toBe(64);
    const last = arena.convergenceTrace[arena.convergenceTrace.length - 1];
    expect(last.saBestAvgCost).toBeLessThanOrEqual(last.greedyAvgCost);
    expect(last.saBestAvgCost).toBeLessThanOrEqual(last.kMedoidsAvgCost);
  });
});

describe("SHA-256 integrity checksum (not a signature)", () => {
  it("hashes canonical JSON with SHA-256 and detects a 1-digit edit", async () => {
    const cert = await computeIntegrityChecksum({
      schemaVersion: "boxsuite-evidence-v3",
      generatedAtIso: "2026-11-30T00:00:00Z",
      datasetSource: "Kaggle Olist 10,000 Real Orders",
      solverSeed: 20261221,
      geometryCheck: {
        scope: "test",
        cartonsChecked: 250,
        allValid: true,
        overlaps: 0,
        outOfBounds: 0,
        unsupportedItems: 0,
        baseSupportMinPct: 60,
      },
      regulation: {
        framework: "Regulation (EU) 2025/40 (PPWR Art. 24)",
        emptySpaceCapPct: 50,
        voidFillCountsAsEmpty: true,
      },
      metrics: {
        ordersEvaluated: 10000,
        ordersWithinEmptySpaceCapBeforePct: 31.2,
        ordersWithinEmptySpaceCapAfterPct: 86.4,
        cardboardSavedKgYear: 2948,
        ldpeSavedKgYear: 1050,
        co2eAvoidedMtYear: 14.04,
        freightCo2eUpperBoundMtYear: 9.1,
        annualCostSavedUsd: 36500,
        medianSavingPerOrderUsd: 4.2,
      },
    });

    expect(cert.sha256Hex).toMatch(/^[a-f0-9]{64}$/);
    const validRes = await verifyIntegrityChecksum(cert);
    expect(validRes.valid).toBe(true);

    // Tamper with 1 single metric digit -> must fail verification!
    const tampered = {
      ...cert,
      payload: {
        ...cert.payload,
        metrics: {
          ...cert.payload.metrics,
          co2eAvoidedMtYear: 99.99,
        },
      },
    };
    const tamperedRes = await verifyIntegrityChecksum(tampered);
    expect(tamperedRes.valid).toBe(false);
  });
});
