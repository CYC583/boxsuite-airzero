/**
 * Reproducible Kaggle Olist Brazilian E-Commerce Dataset ETL Script
 *
 * Downloads the official public CSVs from Olist's GitHub repository
 * (https://github.com/olist/work-at-olist-data), aggregates order items by order_id,
 * joins product physical dimensions (cm, g) + English category translations,
 * cleans invalid/outlier rows with full audit counts, and outputs:
 *   1. public/data/olist-10k-mixed.json   (10,000 real mixed orders)
 *   2. public/data/olist-3k-multi.json    (3,000 real multi-item 2+ SKU orders)
 *   3. public/data/olist-cleaning-report.json (transparent audit log)
 */
import fs from "fs";
import path from "path";
import {
  CompactItem,
  columnIndex,
  compactItem,
  createSeededRng,
  fetchText,
  loadCleanProducts,
  parseCsvLine,
} from "./olistCsv";

const OUT_DIR = path.resolve(process.cwd(), "public/data");

interface CompactOrder {
  id: string;
  /** Compact item tuples: [skuShort, category, lIn, wIn, hIn, weightLb] */
  items: CompactItem[];
}

function shuffleDeterministic<T>(arr: T[], seed: number): T[] {
  const copy = [...arr];
  const rng = createSeededRng(seed);
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const [catCsv, prodCsv, itemsCsv] = await Promise.all([
    fetchText("product_category_name_translation.csv"),
    fetchText("olist_products_dataset.csv"),
    fetchText("olist_order_items_dataset.csv"),
  ]);

  // 1–2. Products with valid sizes (shared cleaning, see olistCsv.ts)
  const { products, rawProducts, droppedProductsMissing, droppedProductsOutlier } =
    loadCleanProducts(catCsv, prodCsv);

  // 3. Aggregate order_items by order_id
  const itemLines = itemsCsv.split(/\r?\n/);
  const itemHeader = parseCsvLine(itemLines[0]);
  const iOrderIdx = columnIndex(itemHeader, "order_id");
  const iProdIdx = columnIndex(itemHeader, "product_id");

  let rawOrderItemRows = 0;
  let droppedItemRows = 0;
  const orderMap = new Map<string, CompactItem[]>();

  for (let i = 1; i < itemLines.length; i++) {
    const line = itemLines[i].trim();
    if (!line) continue;
    rawOrderItemRows++;
    const cols = parseCsvLine(line);
    const oid = cols[iOrderIdx];
    const pid = cols[iProdIdx];
    const prod = products.get(pid);
    if (!oid || !prod) {
      droppedItemRows++;
      continue;
    }
    const list = orderMap.get(oid) ?? [];
    // Cap extreme wholesale orders (> 10 items) to keep parcel benchmark realistic
    if (list.length < 10) {
      list.push(compactItem(pid, prod));
      orderMap.set(oid, list);
    }
  }

  const allOrders: CompactOrder[] = Array.from(orderMap.entries()).map(
    ([id, items]) => ({
      id: id.slice(0, 10),
      items,
    })
  );

  const multiOrders = allOrders.filter((o) => o.items.length >= 2);

  // Deterministic samples
  const sample10k = shuffleDeterministic(allOrders, 20261221).slice(0, 10000);
  const sample3kMulti = shuffleDeterministic(multiOrders, 20260812).slice(
    0,
    3000
  );

  // Category distribution in 10k sample
  const catCounts: Record<string, number> = {};
  for (const o of sample10k) {
    for (const it of o.items) {
      catCounts[it[1]] = (catCounts[it[1]] ?? 0) + 1;
    }
  }
  const topCategories = Object.entries(catCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([category, count]) => ({ category, count }));

  const cleaningReport = {
    source:
      "Olist Brazilian E-Commerce Public Dataset (github.com/olist/work-at-olist-data)",
    generatedAt: new Date().toISOString(),
    seedMixed10k: 20261221,
    seedMulti3k: 20260812,
    rawProducts,
    droppedProductsMissingOrZero: droppedProductsMissing,
    droppedProductsOutlierOver30InOr65Lb: droppedProductsOutlier,
    validProducts: products.size,
    rawOrderItemRows,
    droppedOrderItemRows: droppedItemRows,
    totalValidUniqueOrders: allOrders.length,
    totalValidMultiItemOrders: multiOrders.length,
    multiItemSharePct:
      Math.round((multiOrders.length / allOrders.length) * 10000) / 100,
    exportedMixed10kOrders: sample10k.length,
    exportedMulti3kOrders: sample3kMulti.length,
    topCategoriesInMixed10k: topCategories,
  };

  fs.writeFileSync(
    path.join(OUT_DIR, "olist-10k-mixed.json"),
    JSON.stringify(sample10k)
  );
  fs.writeFileSync(
    path.join(OUT_DIR, "olist-3k-multi.json"),
    JSON.stringify(sample3kMulti)
  );
  fs.writeFileSync(
    path.join(OUT_DIR, "olist-cleaning-report.json"),
    JSON.stringify(cleaningReport, null, 2)
  );

  console.log("Olist benchmark datasets generated successfully:");
  console.log(JSON.stringify(cleaningReport, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
