import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { computeHeadline } from "@/engine/benchmarkHeadline";
import { Order } from "@/engine/types";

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
    expect(p.optimizedPpwrRate).toBeCloseTo(0.271, 2);
  });

  it("passes the independent geometry verifier on every carton", () => {
    expect(h.geometry.cartonsChecked).toBeGreaterThan(9900);
    expect(h.geometry.cartonsInvalid).toBe(0);
  });
});
