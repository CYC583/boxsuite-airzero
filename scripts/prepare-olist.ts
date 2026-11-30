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

const BASE_RAW_URL =
  "https://raw.githubusercontent.com/olist/work-at-olist-data/master/datasets";

const OUT_DIR = path.resolve(process.cwd(), "public/data");

interface CompactOrder {
  id: string;
  /** Compact item tuples: [skuShort, category, lIn, wIn, hIn, weightLb] */
  items: Array<[string, string, number, number, number, number]>;
}

function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      result.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

async function fetchText(filename: string): Promise<string> {
  const url = `${BASE_RAW_URL}/${filename}`;
  console.log(`Downloading ${url}...`);
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: HTTP ${res.status}`);
  }
  return res.text();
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

  // 1. Category Portuguese -> English map
  const catMap = new Map<string, string>();
  for (const line of catCsv.split(/\r?\n/).slice(1)) {
    if (!line.trim()) continue;
    const [pt, en] = parseCsvLine(line);
    if (pt && en) catMap.set(pt, en);
  }

  // 2. Products map: product_id -> { category, lIn, wIn, hIn, weightLb }
  const prodLines = prodCsv.split(/\r?\n/);
  const prodHeader = parseCsvLine(prodLines[0]);
  const pIdIdx = prodHeader.indexOf("product_id");
  const pCatIdx = prodHeader.indexOf("product_category_name");
  const pWtIdx = prodHeader.indexOf("product_weight_g");
  const pLIdx = prodHeader.indexOf("product_length_cm");
  const pHIdx = prodHeader.indexOf("product_height_cm");
  const pWIdx = prodHeader.indexOf("product_width_cm");

  let rawProducts = 0;
  let droppedProductsMissing = 0;
  let droppedProductsOutlier = 0;

  const products = new Map<
    string,
    { cat: string; lIn: number; wIn: number; hIn: number; weightLb: number }
  >();

  for (let i = 1; i < prodLines.length; i++) {
    const line = prodLines[i].trim();
    if (!line) continue;
    rawProducts++;
    const cols = parseCsvLine(line);
    const pid = cols[pIdIdx];
    const wtG = parseFloat(cols[pWtIdx]);
    const lCm = parseFloat(cols[pLIdx]);
    const hCm = parseFloat(cols[pHIdx]);
    const wCm = parseFloat(cols[pWIdx]);

    if (
      !pid ||
      !Number.isFinite(wtG) ||
      !Number.isFinite(lCm) ||
      !Number.isFinite(hCm) ||
      !Number.isFinite(wCm) ||
      wtG <= 0 ||
      lCm <= 0 ||
      hCm <= 0 ||
      wCm <= 0
    ) {
      droppedProductsMissing++;
      continue;
    }

    // Convert cm -> in, g -> lb
    const lIn = Math.round((lCm / 2.54) * 100) / 100;
    const wIn = Math.round((wCm / 2.54) * 100) / 100;
    const hIn = Math.round((hCm / 2.54) * 100) / 100;
    const weightLb = Math.round((wtG / 453.59237) * 100) / 100;

    // Exclude freight-pallet outliers (> 30" any side or > 65 lb single SKU)
    if (lIn > 30 || wIn > 30 || hIn > 30 || weightLb > 65) {
      droppedProductsOutlier++;
      continue;
    }

    const ptCat = cols[pCatIdx] || "other";
    const enCat = catMap.get(ptCat) || ptCat || "other";

    products.set(pid, {
      cat: enCat,
      lIn,
      wIn,
      hIn,
      weightLb: Math.max(0.05, weightLb),
    });
  }

  // 3. Aggregate order_items by order_id
  const itemLines = itemsCsv.split(/\r?\n/);
  const itemHeader = parseCsvLine(itemLines[0]);
  const iOrderIdx = itemHeader.indexOf("order_id");
  const iProdIdx = itemHeader.indexOf("product_id");

  let rawOrderItemRows = 0;
  let droppedItemRows = 0;
  const orderMap = new Map<
    string,
    Array<[string, string, number, number, number, number]>
  >();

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
      list.push([
        pid.slice(0, 8),
        prod.cat,
        prod.lIn,
        prod.wIn,
        prod.hIn,
        prod.weightLb,
      ]);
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
