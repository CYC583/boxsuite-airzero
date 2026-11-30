/**
 * Shopify CSV import.
 *
 * Shopify's standard exports never contain product dimensions: the *orders* export has
 * the line items (Name, Lineitem sku, Lineitem quantity) and the *products* export has
 * each variant's weight (Variant Grams) and product Type. BoxSuite joins the two and
 * estimates L×W×H with the k-NN size model (category + weight), so a shop can plan a box
 * set from its real order history without measuring anything first.
 */
import { DimModel, predictDims } from "./dimensionPredictor";
import { Order, OrderItem } from "./types";

/** RFC 4180 CSV parser: quoted fields, escaped quotes ("") and commas/newlines inside quotes */
export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  row.push(field);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

const norm = (h: string) => h.trim().toLowerCase();

export function isShopifyOrdersExport(headers: string[]): boolean {
  const h = headers.map(norm);
  return h.includes("name") && h.includes("lineitem sku") && h.includes("lineitem quantity");
}

export function isShopifyProductsExport(headers: string[]): boolean {
  const h = headers.map(norm);
  return h.includes("variant sku") && h.includes("variant grams");
}

/** Shopify free-text product Type → closest Olist category the size model knows */
const CATEGORY_KEYWORDS: Array<[RegExp, string]> = [
  [/bed|bath|towel|sheet|pillow|blanket|linen/, "bed_bath_table"],
  [/perfume|fragrance|cologne/, "perfumery"],
  [/beauty|skin|cosmetic|makeup|hair|soap|lotion|serum/, "health_beauty"],
  [/kitchen|mug|cup|plate|bowl|cook|bottle|tumbler/, "housewares"],
  [/decor|candle|vase|frame|poster|art print/, "furniture_decor"],
  [/sport|fitness|yoga|gym|outdoor|camping|bike/, "sports_leisure"],
  [/laptop|keyboard|mouse|cable|charger|usb|computer/, "computers_accessories"],
  [/phone|case/, "telephony"],
  [/watch|jewel|necklace|ring|bracelet|earring|gift/, "watches_gifts"],
  [/toy|puzzle|plush|game/, "toys"],
  [/baby|infant|toddler/, "baby"],
  [/stationery|notebook|journal|pen|sticker|card/, "stationery"],
  [/bag|wallet|backpack|purse|tote/, "fashion_bags_accessories"],
  [/shoe|sneaker|boot|sandal/, "fashion_shoes"],
  [/shirt|tee|t-shirt|apparel|clothing|dress|hoodie|sock|pants/, "fashion_male_clothing"],
  [/garden|plant|seed/, "garden_tools"],
  [/speaker|headphone|earbud|audio|electronic/, "electronics"],
  [/pet|dog|cat/, "pet_shop"],
  [/book/, "books_general_interest"],
  [/coffee|tea|snack|food|chocolate|spice/, "food_drink"],
  [/car|auto/, "auto"],
];

export function mapShopifyType(productType: string): string {
  const t = productType.trim().toLowerCase();
  for (const [re, cat] of CATEGORY_KEYWORDS) if (re.test(t)) return cat;
  return "other";
}

export interface ShopifyImportResult {
  orders: Order[];
  /** Distinct SKUs whose dimensions were estimated by the size model */
  skusEstimated: number;
  /** Line items skipped: SKU not in the products export or weight missing */
  skippedLineItems: number;
  error?: string;
}

const MAX_UNITS_PER_LINE = 20;

/** Join a Shopify orders export with a products export; dims come from the size model. */
export function importShopifyExports(
  ordersCsv: string,
  productsCsv: string,
  model: DimModel
): ShopifyImportResult {
  const empty = (error: string): ShopifyImportResult => ({
    orders: [],
    skusEstimated: 0,
    skippedLineItems: 0,
    error,
  });
  const oRows = parseCsvRows(ordersCsv);
  const pRows = parseCsvRows(productsCsv);
  if (oRows.length < 2 || !isShopifyOrdersExport(oRows[0])) {
    return empty("The orders file is not a Shopify orders export (needs Name, Lineitem sku, Lineitem quantity).");
  }
  if (pRows.length < 2 || !isShopifyProductsExport(pRows[0])) {
    return empty("The products file is not a Shopify products export (needs Variant SKU, Variant Grams).");
  }

  const oh = oRows[0].map(norm);
  const ph = pRows[0].map(norm);
  const oName = oh.indexOf("name");
  const oSku = oh.indexOf("lineitem sku");
  const oQty = oh.indexOf("lineitem quantity");
  const pSku = ph.indexOf("variant sku");
  const pGrams = ph.indexOf("variant grams");
  const pType = ph.includes("type") ? ph.indexOf("type") : ph.indexOf("product category");

  // Shopify lists extra variants as extra rows; Type is only on the product's first row
  const products = new Map<string, { grams: number; category: string }>();
  let lastType = "";
  for (const r of pRows.slice(1)) {
    if (pType >= 0 && r[pType]?.trim()) lastType = r[pType];
    const sku = r[pSku]?.trim();
    const grams = parseFloat(r[pGrams]);
    if (!sku || !Number.isFinite(grams) || grams <= 0) continue;
    products.set(sku, { grams, category: mapShopifyType(lastType) });
  }

  const byOrder = new Map<string, OrderItem[]>();
  const estimated = new Set<string>();
  let skipped = 0;
  for (const r of oRows.slice(1)) {
    const orderId = r[oName]?.trim();
    const sku = r[oSku]?.trim();
    const qty = Math.min(MAX_UNITS_PER_LINE, Math.max(0, Math.floor(parseFloat(r[oQty]))));
    if (!orderId || !sku || !qty) continue;
    const p = products.get(sku);
    if (!p) {
      skipped++;
      continue;
    }
    const weightLb = p.grams / 453.59237;
    const d = predictDims(model, p.category, weightLb, "median").dims;
    estimated.add(sku);
    const items = byOrder.get(orderId) ?? [];
    for (let u = 0; u < qty; u++) {
      items.push({ sku, category: p.category, lIn: d.l, wIn: d.w, hIn: d.h, weightLb });
    }
    byOrder.set(orderId, items);
  }

  const orders = [...byOrder.entries()].map(([orderId, items]) => ({ orderId, items }));
  if (orders.length === 0) {
    return { ...empty("No order line could be matched to a product with a weight."), skippedLineItems: skipped };
  }
  return { orders, skusEstimated: estimated.size, skippedLineItems: skipped };
}
