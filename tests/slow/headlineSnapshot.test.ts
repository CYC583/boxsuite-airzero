import { beforeEach, describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { APP_DEFAULT_OPTIONS, EU_MODE_OPTIONS, computeHeadline } from "@/engine/benchmarkHeadline";
import { getEuStockSuite, getSmbBaselineSuite } from "@/engine/boxCatalog";
import { BoxSpec, Order } from "@/engine/types";

// These tests are CPU-bound for long stretches. Yield one I/O turn before each test so the
// Vitest worker can answer its RPC heartbeat (otherwise "Timeout calling onTaskUpdate").
beforeEach(() => new Promise<void>((resolve) => setImmediate(resolve)));

type Compact = { id: string; items: Array<[string, string, number, number, number, number]> };

function load(file: string): Order[] {
  const raw: Compact[] = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), "public/data", file), "utf8")
  );
  return raw.map((o) => ({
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

/**
 * Locks the numbers published in README.md / docs/DEVPOST_SUBMISSION.md and shown by the
 * app on first load. If an engine change moves them, this fails and the docs must be
 * updated in the same commit (`npm run benchmark` prints the new values).
 */
describe("Published headline (10,000 real mixed Olist orders, app defaults)", () => {
  const h = computeHeadline(load("olist-10k-mixed.json"));
  const p = h.perThousand;

  it("compares both suites on the same packable orders", () => {
    expect(h.ordersInput).toBe(10000);
    expect(h.coverage.packedByBoth).toBe(9887);
    expect(h.coverage.unpackableByOptimized).toBeLessThanOrEqual(
      h.coverage.unpackableByBaseline
    );
  });

  it("matches the published per-1,000-orders table", () => {
    expect(p.baselineBoardKg).toBeCloseTo(660.43, 1);
    expect(p.optimizedBoardKg).toBeCloseTo(584.79, 1);
    expect(p.baselineLdpeKg).toBeCloseTo(66.88, 1);
    expect(p.optimizedLdpeKg).toBeCloseTo(32.64, 1);
    expect(p.totalReductionPct).toBeCloseTo(0.151, 2);
    expect(p.baselinePpwrRate).toBeCloseTo(0.053, 2);
    expect(p.optimizedPpwrRate).toBeCloseTo(0.254, 2);
  });

  it("passes the geometry verifier on every carton and conserves every ordered unit", () => {
    expect(h.geometry.cartonsChecked).toBeGreaterThan(9900);
    expect(h.geometry.cartonsInvalid).toBe(0);
    expect(h.geometry.ordersChecked).toBeGreaterThan(9800);
    expect(h.geometry.ordersInvalid).toBe(0);
  });

  it("keeps most of the saving like-for-like and out of sample", () => {
    const orders = load("olist-10k-mixed.json");
    // Baseline gets the same mailers + diagonal placement: only box sizes differ
    const lfl = computeHeadline(orders, APP_DEFAULT_OPTIONS, 6, 50000, "same-features");
    expect(lfl.perThousand.totalReductionPct).toBeCloseTo(0.135, 2);
    // Design on even orders, evaluate on odd orders never seen by the optimizer
    const even = orders.filter((_, i) => i % 2 === 0);
    const odd = orders.filter((_, i) => i % 2 === 1);
    const inSample = computeHeadline(even);
    const outSample = computeHeadline(odd, APP_DEFAULT_OPTIONS, 6, 50000, "status-quo", undefined, even);
    expect(outSample.perThousand.totalReductionPct).toBeCloseTo(0.152, 2);
    expect(
      Math.abs(inSample.perThousand.totalReductionPct - outSample.perThousand.totalReductionPct)
    ).toBeLessThan(0.02);
  }, 60000);

  // One computation per test: beforeEach yields between them (Vitest worker heartbeat)
  describe("US like-for-like range: −13.5% (4 stock sizes) to −6.6% (10), 4 vs 4 −3.1%", () => {
    const orders = load("olist-10k-mixed.json");
    const stock6: BoxSpec[] = [
      { id: "BASE-8x6x4", name: "8×6×4", innerDims: { l: 8, w: 6, h: 4 }, boardGrade: "32-ECT-C", maxWeightLb: 30 },
      { id: "BASE-10x8x6", name: "10×8×6", innerDims: { l: 10, w: 8, h: 6 }, boardGrade: "32-ECT-C", maxWeightLb: 40 },
      ...getSmbBaselineSuite("32-ECT-C"),
    ];
    const s10: Array<[number, number, number, number]> = [
      [6, 4, 3, 20], [8, 6, 4, 30], [9, 6, 4, 30], [10, 8, 6, 40], [12, 9, 6, 40],
      [12, 10, 8, 45], [14, 10, 8, 50], [16, 12, 10, 55], [22, 18, 14, 65], [30, 24, 18, 85],
    ];
    const stock10: BoxSpec[] = s10.map(([l, w, hh, maxWeightLb]) => ({
      id: `BASE-${l}x${w}x${hh}`,
      name: `${l}×${w}×${hh}`,
      innerDims: { l, w, h: hh },
      boardGrade: l >= 30 ? "44-ECT-C" : "32-ECT-C",
      maxWeightLb,
    }));
    const lfl = (k: number, suite?: BoxSpec[]) =>
      computeHeadline(orders, APP_DEFAULT_OPTIONS, k, 50000, "same-features", suite).perThousand.totalReductionPct;
    it("vs. 6 stock sizes: −8.2%", () => expect(lfl(6, stock6)).toBeCloseTo(0.082, 2), 120000);
    it("vs. 10 stock sizes: −6.6%", () => expect(lfl(6, stock10)).toBeCloseTo(0.066, 2), 120000);
    it("4 sizes vs. 4: −3.1%", () => expect(lfl(4)).toBeCloseTo(0.031, 2), 120000);
  });
});

/**
 * EU mode (metric FEFCO sizes, materials + 50% cap objective, no carrier): locks the EU
 * numbers in README.md / docs. Mass saving is small like-for-like; the gain is plastic and
 * the share of orders within the cap.
 */
describe("Published EU-mode numbers (10,000 real mixed Olist orders)", () => {
  const orders = load("olist-10k-mixed.json");
  const statusQuo = (carrier: "UPS" | "DHL") =>
    computeHeadline(orders, { ...EU_MODE_OPTIONS, carrier }, 6, 50000, "status-quo", getEuStockSuite(4)).perThousand;
  const lfl = (n: 4 | 6 | 10) =>
    computeHeadline(orders, EU_MODE_OPTIONS, 6, 50000, "same-features", getEuStockSuite(n)).perThousand;
  let ups: ReturnType<typeof statusQuo>;

  it("vs. the assumed 4-box metric set: −8.9% packaging, within cap 5.3% → 30.3%", () => {
    ups = statusQuo("UPS");
    expect(ups.totalReductionPct).toBeCloseTo(0.089, 2);
    expect(ups.baselinePpwrRate).toBeCloseTo(0.053, 2);
    expect(ups.optimizedPpwrRate).toBeCloseTo(0.303, 2);
    expect(ups.optimizedLdpeKg).toBeCloseTo(36.5, 0);
  }, 120000);

  it("gives identical numbers with DHL selected", () => {
    const dhl = statusQuo("DHL");
    expect(dhl.totalReductionPct).toBe(ups.totalReductionPct);
    expect(dhl.optimizedPpwrRate).toBe(ups.optimizedPpwrRate);
  }, 120000);

  it("like-for-like vs. 4 metric stock sizes: −7.2%, plastic 65.1 → 36.5 kg", () => {
    const v4 = lfl(4);
    expect(v4.totalReductionPct).toBeCloseTo(0.072, 2);
    expect(v4.baselineLdpeKg).toBeCloseTo(65.1, 0);
  }, 120000);

  it("like-for-like vs. 6 metric stock sizes: −1.8%", () => {
    expect(lfl(6).totalReductionPct).toBeCloseTo(0.018, 2);
  }, 120000);

  it("like-for-like vs. 10 metric stock sizes: −0.1%, within cap 16.5% → 30.3%", () => {
    const v10 = lfl(10);
    expect(v10.totalReductionPct).toBeCloseTo(0.001, 2);
    expect(v10.baselinePpwrRate).toBeCloseTo(0.165, 2);
    expect(v10.optimizedPpwrRate).toBeCloseTo(0.303, 2);
  }, 120000);
});
