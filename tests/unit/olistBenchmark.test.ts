import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { optimizeBoxSuite } from "@/engine/suiteOptimizer";
import { verifyCartonGeometry } from "@/engine/geometryVerifier";
import { computeImpactDelta } from "@/engine/impactCalculator";
import { Order, PackingOptions } from "@/engine/types";

interface CompactOrder {
  id: string;
  items: Array<[string, string, number, number, number, number]>;
}

function loadCompactOrders(filename: string, limit: number): Order[] {
  const fullPath = path.resolve(process.cwd(), "public/data", filename);
  const raw: CompactOrder[] = JSON.parse(fs.readFileSync(fullPath, "utf8"));
  return raw.slice(0, limit).map((o) => ({
    orderId: o.id,
    items: o.items.map(([sku, category, lIn, wIn, hIn, weightLb]) => ({
      sku,
      category,
      lIn,
      wIn,
      hIn,
      weightLb,
    })),
  }));
}

describe("Real Kaggle Olist Multi-Item Regression & Geometric Invariant Audit", () => {
  it("optimizes 250 real Olist multi-item orders with 100% geometric validity and measurable waste reduction", () => {
    const orders = loadCompactOrders("olist-3k-multi.json", 250);
    expect(orders.length).toBe(250);

    const opts: PackingOptions = {
      carrier: "UPS",
      regime: "current-2026-12-21",
      boardGrade: "32-ECT-C",
      bufferPaddingCm: 0.5,
      enableDimSafe: true,
      enableDiagonalRotation: true,
      enableMultiBoxSplit: true,
      enableMultiDepth: true,
      enableSipp: false,
      mailerPolicy: "curbside-paper",
      ldpeGramsPerLiter: 6,
      includeBulgeTolerance: false,
      carrierRateDiscount: 0.75,
    };

    const output = optimizeBoxSuite({
      orders,
      targetK: 6,
      options: opts,
      annualizedOrders: 50000,
      computeFullPareto: false,
      seed: 20261221,
    });

    // Verify 100% geometric validity on every single sample carton
    let verifiedCartons = 0;
    for (const res of output.sampleResultsOptimized) {
      for (const carton of res.cartons) {
        const check = verifyCartonGeometry(carton);
        expect(check.valid, JSON.stringify(check)).toBe(true);
        verifiedCartons++;
      }
    }
    expect(verifiedCartons).toBeGreaterThan(20);

    // Must materially beat SMB baseline on PPWR compliance, corrugated mass, LDPE mass, and cost
    const impact = computeImpactDelta(
      output.baselineMetrics,
      output.optimizedMetrics,
      50000
    );
    expect(impact.ppwrComplianceGainPp).toBeGreaterThan(5);
    expect(impact.boardSavedKg).toBeGreaterThan(500);
    expect(impact.ldpeSavedKg).toBeGreaterThan(200);
    expect(impact.totalCo2eSavedMT).toBeGreaterThan(2);
    expect(impact.totalSavedUsd).toBeGreaterThan(5000);
  });
});
