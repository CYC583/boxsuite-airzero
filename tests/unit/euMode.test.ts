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
  SHORT_TON_PER_KG,
  SuiteMetrics,
} from "@/engine/types";
import {
  EPA_FACTORS,
  EU_LCA_FACTORS,
  co2eFactorSetFor,
  computeImpactDelta,
  materialsCo2eMT,
} from "@/engine/impactCalculator";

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
    // Every CO2e figure the optimizer reports in EU mode uses the EU factor set
    expect(ups.paretoFrontier.length).toBeGreaterThan(0);
    for (const p of ups.paretoFrontier) {
      expect(p.impactVsBaseline.co2eFactorSet).toBe("eu-lca");
      const { boardSavedKg, ldpeSavedKg, corrugatedCo2eSavedMT, ldpeCo2eSavedMT } = p.impactVsBaseline;
      expect(corrugatedCo2eSavedMT).toBeCloseTo((boardSavedKg * 0.491) / 1000, 3);
      expect(ldpeCo2eSavedMT).toBeCloseTo((ldpeSavedKg * 2.16) / 1000, 3);
    }
  }, 60000);
});

function metrics(boardKg: number, ldpeKg: number, outerFt3: number): SuiteMetrics {
  return {
    orderCount: 1000,
    packedCount: 1000,
    ppwrCompliantCount: 100,
    ppwrComplianceRate: 0.1,
    avgEmptySpaceRatio: 0.7,
    totalBoardSqFt: 0,
    totalBoardKg: boardKg,
    totalLdpeLiters: 0,
    totalLdpeKg: ldpeKg,
    totalOuterVolumeFt3: outerFt3,
    totalShippingUsd: 0,
    totalPackagingUsd: 0,
    totalCostUsd: 0,
    ahsTriggeredCount: 0,
    zeroBoxSippCount: 0,
    zeroBoxMailerCount: 0,
    splitShipmentCount: 0,
    diagonalRotatedCount: 0,
    multiDepthCutCount: 0,
    boxUsage: {},
  };
}

describe("EU CO2e factor set (FEFCO board, Plastics Europe LDPE)", () => {
  it("uses the cited per-kg factors", () => {
    expect(EU_LCA_FACTORS.corrugatedKgCo2ePerKg).toBe(0.491); // FEFCO 2021: 491 kg CO2e / t
    expect(EU_LCA_FACTORS.ldpeResinKgCo2ePerKg).toBe(2.16); // Plastics Europe Jan 2026, LDPE
    const eu = materialsCo2eMT(1000, 1000, "eu-lca");
    expect(eu.corrugatedMT).toBeCloseTo(0.491, 12);
    expect(eu.ldpeMT).toBeCloseTo(2.16, 12);
    expect(materialsCo2eMT(0, 0, "eu-lca")).toEqual({ corrugatedMT: 0, ldpeMT: 0 });
  });

  it("only the metric (EU) catalog switches to EU factors", () => {
    expect(co2eFactorSetFor("eu-metric")).toBe("eu-lca");
    expect(co2eFactorSetFor("us-inch")).toBe("us-epa-warm");
    expect(co2eFactorSetFor(undefined)).toBe("us-epa-warm");
  });

  it("US default is unchanged WARM v16; EU changes only the materials CO2e", () => {
    const base = metrics(660, 67, 400);
    const opt = metrics(585, 33, 300);
    const dflt = computeImpactDelta(base, opt, 50000);
    const us = computeImpactDelta(base, opt, 50000, "us-epa-warm");
    const eu = computeImpactDelta(base, opt, 50000, "eu-lca");
    expect(dflt).toEqual(us);
    expect(us.co2eFactorSet).toBe("us-epa-warm");
    expect(eu.co2eFactorSet).toBe("eu-lca");
    // WARM: 2.44 / 1.82 MTCO2e per short ton, as before this change
    expect(us.corrugatedCo2eSavedMT).toBeCloseTo(
      us.boardSavedKg * SHORT_TON_PER_KG * EPA_FACTORS.corrugatedAvoidedMTPerShortTon,
      4
    );
    expect(us.ldpeCo2eSavedMT).toBeCloseTo(
      us.ldpeSavedKg * SHORT_TON_PER_KG * EPA_FACTORS.ldpeAvoidedMTPerShortTon,
      4
    );
    // 75 kg/1,000 orders x 50 board -> 3,750 kg x 0.491 = 1.84125 t; 34 x 50 = 1,700 kg LDPE x 2.16 = 3.672 t
    expect(eu.boardSavedKg).toBe(3750);
    expect(eu.ldpeSavedKg).toBe(1700);
    expect(eu.corrugatedCo2eSavedMT).toBeCloseTo(1.8413, 4);
    expect(eu.ldpeCo2eSavedMT).toBeCloseTo(3.672, 4);
    expect(eu.totalCo2eSavedMT).toBeCloseTo(
      eu.corrugatedCo2eSavedMT + eu.ldpeCo2eSavedMT + eu.freightScope3Co2eSavedMT,
      3
    );
    // Physical savings and the freight side estimate do not depend on the factor set
    for (const k of ["boardSavedKg", "ldpeSavedKg", "totalPhysicalWasteSavedKg", "freightScope3Co2eSavedMT"] as const) {
      expect(eu[k]).toBe(us[k]);
    }
  });

  it("no saving gives zero EU CO2e (no negative credits)", () => {
    const m = metrics(500, 40, 300);
    const eu = computeImpactDelta(m, metrics(600, 50, 350), 10000, "eu-lca");
    expect(eu.corrugatedCo2eSavedMT).toBe(0);
    expect(eu.ldpeCo2eSavedMT).toBe(0);
  });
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
