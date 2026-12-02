import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { optimizeBoxSuite } from "@/engine/suiteOptimizer";
import { verifyCartonGeometry } from "@/engine/geometryVerifier";
import {
  computeImpactDelta,
  wastePerThousandOrders,
} from "@/engine/impactCalculator";
import { DEFAULT_LDPE_GRAMS_PER_LITER, Order, PackingOptions } from "@/engine/types";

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
      ldpeGramsPerLiter: DEFAULT_LDPE_GRAMS_PER_LITER,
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

    // Sensitivity row for the active padding must equal the headline run exactly
    const activeRow = output.sensitivityMatrix.find(
      (r) => r.paddingCm === opts.bufferPaddingCm
    );
    expect(activeRow?.wasteSavedKg).toBe(Math.round(impact.totalPhysicalWasteSavedKg));
    expect(activeRow?.ppwrCompliancePct).toBe(
      Math.round(output.optimizedMetrics.ppwrComplianceRate * 1000) / 10
    );

    // Headline rate is measured on the replayed orders, independent of annual volume
    const rate = wastePerThousandOrders(
      output.baselineMetrics,
      output.optimizedMetrics
    );
    expect(rate.measuredOrders).toBeGreaterThan(200);
    expect(rate.optimizedBoardKg).toBeLessThan(rate.baselineBoardKg);
    expect(rate.optimizedLdpeKg).toBeLessThan(rate.baselineLdpeKg);
    expect(rate.totalReductionPct).toBeGreaterThan(0.05);
    // Consistent with the annualized projection: saved kg per 1,000 x 50 == annual saving
    const savedPer1k =
      rate.baselineBoardKg - rate.optimizedBoardKg +
      (rate.baselineLdpeKg - rate.optimizedLdpeKg);
    expect(Math.abs(savedPer1k * 50 - impact.totalPhysicalWasteSavedKg)).toBeLessThan(
      impact.totalPhysicalWasteSavedKg * 0.02 + 1
    );
  }, 60000);
});
