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

export { parseCsvRows } from "./csv";
import { parseCsvRows } from "./csv";

const norm = (h: string) => h.trim().toLowerCase();

export function isShopifyOrdersExport(headers: string[]): boolean {
  const h = headers.map(norm);
  return h.includes("name") && h.includes("lineitem sku") && h.includes("lineitem quantity");
}

export function isShopifyProductsExport(headers: string[]): boolean {
  const h = headers.map(norm);
  return h.includes("variant sku") && h.includes("variant grams");
}

/**
 * Shopify free-text product Type → closest Olist category the size model knows.
 * Whole-word matching (optional plural "s"/"es"), so "Office Chair" is not "hair",
 * "Carpet" is not "pet" and "Scarf" is not "car". Order matters: more specific
 * phrases ("phone case", "pencil case", "bookcase") come before generic words.
 */
const CATEGORY_KEYWORDS: Array<[string[], string]> = [
  // Specific phrases first, so a generic word inside them doesn't win
  [["sheet mask", "face mask"], "health_beauty"],
  [["ring light"], "electronics"],
  [["shoe rack", "coat rack"], "furniture_decor"],
  [["phone case", "phone cases", "phone", "smartphone"], "telephony"],
  [["pencil case", "pencil cases"], "stationery"],
  [["car", "auto", "automotive"], "auto"],
  [["bookcase", "bookshelf", "shelf", "chair", "table", "desk", "furniture", "lamp", "rug", "carpet", "mirror", "decor", "candle", "vase", "frame", "poster", "art print"], "furniture_decor"],
  [["bed", "bedding", "bath", "towel", "sheet", "pillow", "blanket", "linen", "duvet"], "bed_bath_table"],
  [["perfume", "fragrance", "cologne"], "perfumery"],
  [["beauty", "skin care", "skincare", "skin", "cosmetic", "makeup", "hair", "hair care", "soap", "lotion", "serum", "shampoo"], "health_beauty"],
  [["kitchen", "mug", "cup", "plate", "bowl", "cookware", "bottle", "tumbler"], "housewares"],
  [["sport", "sports", "fitness", "yoga", "gym", "outdoor", "camping", "bike"], "sports_leisure"],
  [["laptop", "keyboard", "mouse", "cable", "charger", "usb", "computer"], "computers_accessories"],
  [["watch", "jewelry", "jewellery", "necklace", "ring", "bracelet", "earring", "gift"], "watches_gifts"],
  [["toy", "puzzle", "plush", "board game", "game"], "toys"],
  [["baby", "infant", "toddler"], "baby"],
  [["stationery", "notebook", "journal", "pen", "pencil", "sticker", "greeting card", "card"], "stationery"],
  [["bag", "wallet", "backpack", "purse", "tote", "scarf", "hat", "accessory", "accessories"], "fashion_bags_accessories"],
  [["shoe", "sneaker", "boot", "sandal"], "fashion_shoes"],
  [["shirt", "tee", "t-shirt", "apparel", "clothing", "dress", "hoodie", "sock", "pants", "cardigan", "sweater", "jacket"], "fashion_male_clothing"],
  [["garden", "plant", "seed"], "garden_tools"],
  [["speaker", "headphone", "earbud", "audio", "electronics", "electronic"], "electronics"],
  [["pet", "dog", "cat"], "pet_shop"],
  [["book", "books"], "books_general_interest"],
  [["coffee", "tea", "snack", "food", "chocolate", "spice"], "food_drink"],
];

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const CATEGORY_MATCHERS: Array<[RegExp, string]> = CATEGORY_KEYWORDS.map(([words, cat]) => [
  new RegExp(`(^|[^a-z])(${words.map(escapeRe).join("|")})(s|es)?(?![a-z])`),
  cat,
]);

export function mapShopifyType(productType: string): string {
  // Shopify's standard taxonomy is a path ("Apparel & Accessories > Clothing > Shirts"):
  // match the most specific level first, then fall back to the broader ones.
  const levels = productType
    .split(">")
    .map((x) => x.trim())
    .filter(Boolean)
    .reverse();
  for (const level of levels.length > 1 ? levels : []) {
    const cat = mapShopifyType(level);
    if (cat !== "other") return cat;
  }
  const t = productType.trim().toLowerCase();
  for (const [re, cat] of CATEGORY_MATCHERS) if (re.test(t)) return cat;
  return "other";
}

export interface ShopifyImportResult {
  orders: Order[];
  /** Distinct SKUs whose dimensions were estimated by the size model */
  skusEstimated: number;
  /** Line items skipped: SKU not in the products export or weight missing */
  skippedLineItems: number;
  /** How each Shopify product Type was mapped (shown to the user so a wrong guess is visible) */
  typeMapping: Array<{ type: string; category: string }>;
  /**
   * SKUs to measure first: the most-shipped units whose size estimate is weakest
   * (type not recognised, or too few same-category neighbours), then by units shipped.
   */
  measureFirst: Array<{ sku: string; units: number; reason: "unknown-type" | "few-neighbours" | "volume" }>;
  /** Line items whose quantity exceeded MAX_UNITS_PER_LINE and was capped */
  cappedLineItems: number;
  /** SKUs heavier than 70 lb: the size estimate extrapolates far beyond the training data */
  heavySkus: string[];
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
    typeMapping: [],
    measureFirst: [],
    cappedLineItems: 0,
    heavySkus: [],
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

  // Shopify lists extra variants as extra rows of the same Handle; Type and Title are only
  // on the product's first row, so remember them per Handle (never across products).
  const pHandle = ph.indexOf("handle");
  const pTitle = ph.indexOf("title");
  const products = new Map<string, { grams: number; category: string }>();
  /** Fallback for line items without a SKU: product title → first variant with a weight */
  const byTitle = new Map<string, { key: string; grams: number; category: string }>();
  const typeMapping = new Map<string, string>();
  const typeByHandle = new Map<string, string>();
  const titleByHandle = new Map<string, string>();
  let prevHandle = "";
  for (const [rowIdx, r] of pRows.slice(1).entries()) {
    const handle = (pHandle >= 0 ? r[pHandle]?.trim() : "") || prevHandle || `row-${rowIdx}`;
    prevHandle = handle;
    const ownType = pType >= 0 ? r[pType]?.trim() : "";
    if (ownType && !typeByHandle.has(handle)) typeByHandle.set(handle, ownType);
    const ownTitle = pTitle >= 0 ? r[pTitle]?.trim() : "";
    if (ownTitle && !titleByHandle.has(handle)) titleByHandle.set(handle, ownTitle);
    const type = typeByHandle.get(handle) ?? "";
    const grams = parseFloat(r[pGrams]);
    if (!Number.isFinite(grams) || grams <= 0) continue;
    const category = mapShopifyType(type);
    if (type) typeMapping.set(type, category);
    const sku = r[pSku]?.trim();
    if (sku) products.set(sku, { grams, category });
    const title = titleByHandle.get(handle)?.toLowerCase();
    if (title && !byTitle.has(title)) byTitle.set(title, { key: sku || handle, grams, category });
  }
  const oItemName = oh.indexOf("lineitem name");

  const byOrder = new Map<string, OrderItem[]>();
  const estimated = new Set<string>();
  const units = new Map<string, { units: number; fallback: boolean; category: string }>();
  let skipped = 0;
  let capped = 0;
  const heavy = new Set<string>();
  for (const r of oRows.slice(1)) {
    const orderId = r[oName]?.trim();
    const rawQty = Math.max(0, Math.floor(parseFloat(r[oQty])));
    if (!orderId || !rawQty) continue;
    if (rawQty > MAX_UNITS_PER_LINE) capped++;
    const qty = Math.min(MAX_UNITS_PER_LINE, rawQty);
    let sku = r[oSku]?.trim() ?? "";
    let p = sku ? products.get(sku) : undefined;
    if (!sku) {
      // Many small shops never set SKUs: match the line item name to a product title
      // ("Title - Variant" → "Title").
      const name = (oItemName >= 0 ? r[oItemName] : "")?.trim().toLowerCase() ?? "";
      const hit = byTitle.get(name) ?? byTitle.get(name.split(" - ")[0].trim());
      if (hit) {
        sku = hit.key;
        p = hit;
      }
    }
    if (!p || !sku) {
      skipped++;
      continue;
    }
    const weightLb = p.grams / 453.59237;
    if (weightLb > 70) heavy.add(sku);
    const pred = predictDims(model, p.category, weightLb, "median");
    const d = pred.dims;
    estimated.add(sku);
    const u = units.get(sku) ?? { units: 0, fallback: pred.usedFallback, category: p.category };
    u.units += qty;
    units.set(sku, u);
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
  const rank = (x: { fallback: boolean; category: string }) =>
    x.category === "other" ? 0 : x.fallback ? 1 : 2;
  const measureFirst = [...units.entries()]
    .sort(([, a], [, b]) => rank(a) - rank(b) || b.units - a.units)
    .slice(0, 10)
    .map(([sku, x]) => ({
      sku,
      units: x.units,
      reason:
        x.category === "other"
          ? ("unknown-type" as const)
          : x.fallback
            ? ("few-neighbours" as const)
            : ("volume" as const),
    }));
  return {
    orders,
    skusEstimated: estimated.size,
    skippedLineItems: skipped,
    typeMapping: [...typeMapping.entries()].map(([type, category]) => ({ type, category })),
    measureFirst,
    cappedLineItems: capped,
    heavySkus: [...heavy],
  };
}
