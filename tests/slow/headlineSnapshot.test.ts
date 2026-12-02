import { beforeEach, describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { APP_DEFAULT_OPTIONS, computeHeadline } from "@/engine/benchmarkHeadline";
import { Order } from "@/engine/types";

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
});
