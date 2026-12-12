/**
 * Per-shop benchmark: the 10,000-order headline mixes orders from about 3,000 Olist sellers,
 * so it is not one shop. Here each of the 25 largest sellers (data/olist-top-sellers.json) is
 * treated as its own shop: BoxSuite designs a box set from that shop's orders and is compared
 * with the same stock box set as the headline, with the same mailers and diagonal placement.
 * `npm run benchmark` and the per-seller snapshot test report the spread across shops, not just
 * one pooled number.
 */
import { compareWithStockSets, computeHeadline } from "./benchmarkHeadline";
import { PerThousandWaste } from "./impactCalculator";
import { BoxSpec, Order, PackingOptions } from "./types";

export interface SellerShop {
  seller: string;
  /** Sorted by date, oldest first */
  orders: Order[];
}

export interface SellerResult {
  seller: string;
  orders: number;
  /** Orders both box sets can pack: the comparison set */
  packedByBoth: number;
  /** Packaging mass (board + plastic film) reduction, 0..1; negative = heavier */
  massReduction: number;
  plasticReduction: number;
  capBefore: number;
  capAfter: number;
  /** Designed on the shop's earlier half of orders, measured on its later half */
  laterHalfMassReduction: number;
}

export interface Spread {
  n: number;
  min: number;
  p25: number;
  median: number;
  p75: number;
  max: number;
  /** Shops where the value is above zero */
  positive: number;
}

type CompactItem = [string, string, number, number, number, number];
interface SellersFile {
  sellers: Array<{ seller: string; orders: Array<{ id: string; date: string; items: CompactItem[] }> }>;
}

/** Parse data/olist-top-sellers.json (written by scripts/prepare-olist-sellers.ts) */
export function shopsFromJson(raw: SellersFile): SellerShop[] {
  if (!Array.isArray(raw?.sellers) || raw.sellers.length === 0) {
    throw new Error("olist-top-sellers.json: no sellers");
  }
  return raw.sellers.map((s) => {
    const orders = [...s.orders].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    return {
      seller: s.seller,
      orders: orders.map((o) => ({
        orderId: o.id,
        items: o.items.map(([sku, category, lIn, wIn, hIn, weightLb]) => ({
          sku,
          category,
          lIn,
          wIn,
          hIn,
          weightLb,
        })),
      })),
    };
  });
}

/** Order statistics by rank (no interpolation): with 25 shops the median is the 13th value */
export function spread(values: number[]): Spread {
  if (!values.length) throw new Error("spread: no values");
  const v = [...values].sort((a, b) => a - b);
  const at = (p: number) => v[Math.floor((v.length - 1) * p)];
  return {
    n: v.length,
    min: v[0],
    p25: at(0.25),
    median: at(0.5),
    p75: at(0.75),
    max: v[v.length - 1],
    positive: v.filter((x) => x > 0).length,
  };
}

export function benchmarkSeller(
  shop: SellerShop,
  options: PackingOptions,
  stock: BoxSpec[],
  k = 6
): SellerResult {
  const h = computeHeadline(shop.orders, options, k, 50000, "same-features", stock);
  const half = Math.floor(shop.orders.length / 2);
  const earlier = shop.orders.slice(0, half);
  const later = shop.orders.slice(half);
  const oos = computeHeadline(later, options, k, 50000, "same-features", stock, earlier);
  return sellerResult(shop, h.coverage.packedByBoth, h.perThousand, oos.perThousand);
}

function sellerResult(shop: SellerShop, packedByBoth: number, p: PerThousandWaste, later: PerThousandWaste): SellerResult {
  return {
    seller: shop.seller,
    orders: shop.orders.length,
    packedByBoth,
    massReduction: p.totalReductionPct,
    plasticReduction: 1 - p.optimizedLdpeKg / p.baselineLdpeKg,
    capBefore: p.baselinePpwrRate,
    capAfter: p.optimizedPpwrRate,
    laterHalfMassReduction: later.totalReductionPct,
  };
}

/**
 * benchmarkSeller against several stock sets at once: one result per stock set, in order, each
 * equal to benchmarkSeller(shop, options, stock, k). The shop's box set does not depend on the
 * stock side, so each of the two designs (all orders; the earlier half) is done once instead of
 * once per stock set.
 */
export function benchmarkSellerVsStockSets(
  shop: SellerShop,
  options: PackingOptions,
  stocks: BoxSpec[][],
  k = 6
): SellerResult[] {
  const all = compareWithStockSets(shop.orders, options, k, stocks);
  const half = Math.floor(shop.orders.length / 2);
  const later = compareWithStockSets(shop.orders.slice(half), options, k, stocks, shop.orders.slice(0, half));
  return stocks.map((_, j) => sellerResult(shop, all[j].packedByBoth, all[j].perThousand, later[j].perThousand));
}

export function perSellerBenchmark(
  shops: SellerShop[],
  options: PackingOptions,
  stock: BoxSpec[],
  k = 6
) {
  return summarizeSellers(shops.map((s) => benchmarkSeller(s, options, stock, k)));
}

/** Spread across shops of each published figure */
export function summarizeSellers(results: SellerResult[]) {
  return {
    results,
    mass: spread(results.map((r) => r.massReduction)),
    plastic: spread(results.map((r) => r.plasticReduction)),
    capAfter: spread(results.map((r) => r.capAfter)),
    laterHalfMass: spread(results.map((r) => r.laterHalfMassReduction)),
  };
}
