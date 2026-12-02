import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { packOrderWithSuite } from "@/engine/packer3d";
import { optimizeBoxSuite } from "@/engine/suiteOptimizer";
import {
  getCandidateCatalog,
  getEuBaselineSuite,
  getBaselineSuiteFor,
  getSmbBaselineSuite,
} from "@/engine/boxCatalog";
import {
  CarrierName,
  DEFAULT_LDPE_GRAMS_PER_LITER,
  MM_PER_INCH,
  Order,
  PackingOptions,
} from "@/engine/types";

const EU_OPTS: PackingOptions = {
  carrier: "UPS",
  regime: "current-2026-12-21",
  boardGrade: "32-ECT-C",
  bufferPaddingCm: 0.5,
  enableDimSafe: false,
  enableDiagonalRotation: true,
  enableMultiBoxSplit: true,
  enableMultiDepth: true,
  enableSipp: false,
  mailerPolicy: "curbside-paper",
  ldpeGramsPerLiter: DEFAULT_LDPE_GRAMS_PER_LITER,
  includeBulgeTolerance: false,
  carrierRateDiscount: 0.75,
  objective: "materials",
  catalog: "eu-metric",
};

function loadOrders(limit: number): Order[] {
  const raw: Array<{ id: string; items: Array<[string, string, number, number, number, number]> }> =
    JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), "public/data/olist-10k-mixed.json"), "utf8")
    );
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

describe("EU mode: metric catalog and carrier-independent box choice", () => {
  it("metric catalog and EU baseline are whole-cm FEFCO sizes with no DIM-safe insets", () => {
    const cat = getCandidateCatalog({ grade: "32-ECT-C", dimSafe: true, multiDepth: true, catalog: "eu-metric" });
    expect(cat.length).toBeGreaterThan(20);
    for (const box of [...cat, ...getEuBaselineSuite()]) {
      expect(box.id.startsWith("EU-")).toBe(true);
      expect(box.isDimSafe ?? false).toBe(false);
      for (const v of [box.innerDims.l, box.innerDims.w, box.innerDims.h]) {
        const mm = v * MM_PER_INCH;
        expect(Math.abs(mm - Math.round(mm / 10) * 10)).toBeLessThan(0.01);
      }
    }
    expect(getBaselineSuiteFor("eu-metric")[0].id).toBe("EU-BASE-300x250x200");
    expect(getBaselineSuiteFor(undefined)).toEqual(getSmbBaselineSuite());
  });

  it("per-order box choice is identical for every carrier in materials mode", () => {
    const orders = loadOrders(300);
    const suite = getCandidateCatalog({ multiDepth: true, catalog: "eu-metric" });
    const pick = (carrier: CarrierName) =>
      orders.map((o) => {
        const r = packOrderWithSuite(o, suite, { ...EU_OPTS, carrier });
        return [
          r.success,
          r.cartons.map((c) => `${c.boxSpec.id}@${c.effectiveInnerDims.h}`).join("+"),
          r.totalBoardKg,
          r.totalLdpeKg,
        ];
      });
    const ups = pick("UPS");
    expect(pick("DHL")).toEqual(ups);
    expect(pick("USPS")).toEqual(ups);
    expect(pick("FedEx")).toEqual(ups);
  }, 60000);

  it("the optimized EU box set and its waste metrics do not change with the carrier", () => {
    const orders = loadOrders(400);
    const run = (carrier: CarrierName, regime: PackingOptions["regime"]) =>
      optimizeBoxSuite({ orders, targetK: 6, options: { ...EU_OPTS, carrier, regime } });
    const ups = run("UPS", "current-2026-12-21");
    const dhl = run("DHL", "legacy-2024");
    expect(dhl.optimizedSuite.map((b) => b.id)).toEqual(ups.optimizedSuite.map((b) => b.id));
    expect(ups.optimizedSuite.every((b) => b.id.startsWith("EU-"))).toBe(true);
    expect(ups.baselineSuite.every((b) => b.id.startsWith("EU-BASE-"))).toBe(true);
    for (const k of ["totalBoardKg", "totalLdpeKg", "ppwrComplianceRate"] as const) {
      expect(dhl.optimizedMetrics[k]).toBeCloseTo(ups.optimizedMetrics[k], 9);
      expect(dhl.baselineMetrics[k]).toBeCloseTo(ups.baselineMetrics[k], 9);
    }
    // EU mode still reduces packaging mass against the metric status quo
    const mass = (m: typeof ups.optimizedMetrics) => m.totalBoardKg + m.totalLdpeKg;
    expect(mass(ups.optimizedMetrics)).toBeLessThan(mass(ups.baselineMetrics));
  }, 60000);
});

describe("Fragile beats a ships-in-own-packaging flag", () => {
  const item = {
    sku: "VASE",
    category: "housewares",
    lIn: 8,
    wIn: 6,
    hIn: 6,
    weightLb: 2,
  };
  const opts: PackingOptions = { ...EU_OPTS, objective: "cost", catalog: undefined, enableSipp: true };

  it("a fragile item flagged for own packaging still gets a box", () => {
    const r = packOrderWithSuite(
      { orderId: "F1", items: [{ ...item, sippEligible: true, fragile: true }] },
      getSmbBaselineSuite(),
      opts
    );
    expect(r.zeroBoxMode).toBe("none");
    expect(r.cartons[0].boxSpec.id).not.toBe("ZERO-SIPP");
  });

  it("a non-fragile flagged item ships in its own packaging", () => {
    const r = packOrderWithSuite(
      { orderId: "F2", items: [{ ...item, sippEligible: true }] },
      getSmbBaselineSuite(),
      opts
    );
    expect(r.zeroBoxMode).toBe("sipp");
  });
});
