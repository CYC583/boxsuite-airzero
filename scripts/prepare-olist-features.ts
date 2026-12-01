/**
 * Listing features for every SKU in the Olist benchmark datasets:
 *
 *   npm run prepare:features
 *
 * Downloads the public Olist products table (same source as prepare-olist.ts) and writes
 * public/data/olist-sku-features.json with, per SKU id (first 8 hex chars of product_id):
 *   [product name length, product description length, photo count]
 *
 * These are currency-free listing features that a Shopify products export also has
 * (Title, Body (HTML), image rows), so the size estimator can use them in both places.
 * Missing values are stored as null.
 */
import fs from "fs";
import path from "path";
import { parseCsvRows } from "../src/engine/csv";

const URL_PRODUCTS =
  "https://raw.githubusercontent.com/olist/work-at-olist-data/master/datasets/olist_products_dataset.csv";
const OUT = path.resolve(process.cwd(), "public/data/olist-sku-features.json");

type Compact = { items: Array<[string, string, number, number, number, number]> };

async function main() {
  const res = await fetch(URL_PRODUCTS);
  if (!res.ok) throw new Error(`Failed to fetch ${URL_PRODUCTS}: HTTP ${res.status}`);
  const rows = parseCsvRows(await res.text());
  const h = rows[0].map((c) => c.trim());
  const col = (name: string) => {
    const i = h.indexOf(name);
    if (i < 0) throw new Error(`Column ${name} missing in the Olist products table`);
    return i;
  };
  const idI = col("product_id");
  const nameI = col("product_name_lenght"); // (sic) Olist's column spelling
  const descI = col("product_description_lenght");
  const photoI = col("product_photos_qty");
  const num = (s: string | undefined) => {
    const v = parseFloat(s ?? "");
    return Number.isFinite(v) && v >= 0 ? v : null;
  };
  const bySkuRaw = new Map<string, Array<number | null>>();
  for (const r of rows.slice(1)) {
    const id = r[idI]?.trim();
    if (!id) continue;
    bySkuRaw.set(id.slice(0, 8), [num(r[nameI]), num(r[descI]), num(r[photoI])]);
  }

  const wanted = new Set<string>();
  for (const f of ["olist-10k-mixed.json", "olist-3k-multi.json"]) {
    const orders: Compact[] = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), "public/data", f), "utf8")
    );
    for (const o of orders) for (const it of o.items) wanted.add(it[0]);
  }
  const bySku: Record<string, Array<number | null>> = {};
  let missing = 0;
  for (const sku of [...wanted].sort()) {
    const f = bySkuRaw.get(sku);
    if (f) bySku[sku] = f;
    else missing++;
  }
  fs.writeFileSync(
    OUT,
    JSON.stringify({
      source: "Olist olist_products_dataset.csv (github.com/olist/work-at-olist-data)",
      features: ["nameLength", "descriptionLength", "photos"],
      bySku,
    })
  );
  console.log(
    `Wrote ${Object.keys(bySku).length} SKUs (${missing} without a products row) to ${OUT} ` +
      `(${(fs.statSync(OUT).size / 1024).toFixed(0)} KB)`
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
