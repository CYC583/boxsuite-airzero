/**
 * Per-seller benchmark data: the 25 Olist sellers with the most orders, each as its own shop.
 *
 *   npm run prepare:sellers          (downloads the public CSVs)
 *   OLIST_CSV_DIR=/path npm run prepare:sellers   (reads them locally)
 *
 * Same product cleaning and 10-item cap as the app's 10k sample (see olistCsv.ts). An order
 * belongs to a seller when every item row in it is from that seller; the ~1.3% of Olist
 * orders split across sellers are left out. Each order keeps its shipping-limit date
 * (YYYY-MM-DD) so the benchmark can design on a shop's earlier orders and test on later ones.
 *
 * Output: data/olist-top-sellers.json
 *   { source, sellersRanked, orderRule, sellers: [{ seller, orders: [{ id, date, items }] }] }
 *   seller = first 8 characters of Olist's anonymized seller_id; items = compact tuples
 *   [skuShort, category, lIn, wIn, hIn, weightLb], as in public/data/olist-10k-mixed.json.
 */
import fs from "fs";
import path from "path";
import {
  CompactItem,
  columnIndex,
  compactItem,
  fetchText,
  loadCleanProducts,
  parseCsvLine,
} from "./olistCsv";

const TOP_SELLERS = 25;
const OUT_FILE = path.resolve(process.cwd(), "data/olist-top-sellers.json");

interface SellerOrder {
  id: string;
  date: string;
  items: CompactItem[];
}

async function main() {
  const [catCsv, prodCsv, itemsCsv] = await Promise.all([
    fetchText("product_category_name_translation.csv"),
    fetchText("olist_products_dataset.csv"),
    fetchText("olist_order_items_dataset.csv"),
  ]);
  const { products } = loadCleanProducts(catCsv, prodCsv);

  const lines = itemsCsv.split(/\r?\n/);
  const header = parseCsvLine(lines[0]);
  const iOrder = columnIndex(header, "order_id");
  const iProd = columnIndex(header, "product_id");
  const iSeller = columnIndex(header, "seller_id");
  const iDate = columnIndex(header, "shipping_limit_date");

  // Every item row counts towards an order's seller set (valid product or not), so an order
  // is attributed to one seller only when the whole order really came from that seller
  const sellersOf = new Map<string, Set<string>>();
  const orders = new Map<string, SellerOrder>();
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const cols = parseCsvLine(line);
    const oid = cols[iOrder];
    const seller = cols[iSeller];
    if (!oid || !seller) continue;
    const set = sellersOf.get(oid) ?? new Set<string>();
    set.add(seller);
    sellersOf.set(oid, set);

    const prod = products.get(cols[iProd]);
    if (!prod) continue; // same rule as the app sample: drop the item row, keep the order
    const date = (cols[iDate] ?? "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`Bad shipping_limit_date in row ${i + 1}`);
    const o = orders.get(oid) ?? { id: oid.slice(0, 10), date, items: [] };
    if (date < o.date) o.date = date;
    if (o.items.length < 10) o.items.push(compactItem(cols[iProd], prod));
    orders.set(oid, o);
  }

  const bySeller = new Map<string, SellerOrder[]>();
  for (const [oid, o] of orders) {
    const set = sellersOf.get(oid)!;
    if (set.size !== 1) continue;
    const seller = [...set][0];
    const list = bySeller.get(seller) ?? [];
    list.push(o);
    bySeller.set(seller, list);
  }

  const ranked = [...bySeller.entries()]
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
    .slice(0, TOP_SELLERS);
  const shortIds = new Set(ranked.map(([s]) => s.slice(0, 8)));
  if (shortIds.size !== ranked.length) throw new Error("Seller id prefixes collide; use more characters");

  const out = {
    source: "Olist Brazilian E-Commerce Public Dataset (github.com/olist/work-at-olist-data)",
    sellersRanked: `top ${TOP_SELLERS} of ${bySeller.size} sellers by single-seller orders with valid product sizes`,
    orderRule: "orders whose items all come from one seller; product cleaning and 10-item cap as in olist-10k-mixed.json",
    sellers: ranked.map(([seller, list]) => ({
      seller: seller.slice(0, 8),
      orders: list.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)),
    })),
  };

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(out));
  console.log(`Wrote ${path.relative(process.cwd(), OUT_FILE)}: ${out.sellersRanked}`);
  for (const s of out.sellers) {
    console.log(`  ${s.seller}  ${String(s.orders.length).padStart(5)} orders  ${s.orders[0].date} … ${s.orders[s.orders.length - 1].date}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
