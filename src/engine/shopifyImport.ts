/**
 * Shopify CSV import.
 *
 * Shopify's standard exports never contain product dimensions: the *orders* export has
 * the line items (Name, Lineitem sku, Lineitem quantity) and the *products* export has
 * each variant's weight (Variant Grams) and product Type. BoxSuite joins the two and
 * estimates L×W×H with the k-NN size model (category + weight). The merchant measures only the
 * best sellers (`measured`), which per shop keeps about 96% of the saving of measuring every
 * product (dimModelEval.ts); estimates alone keep far less.
 */
import { DimModel, SkuFeatures, predictDims } from "./dimensionPredictor";
import { DimensionsIn, Order, OrderItem } from "./types";

export { parseCsvRows } from "./csv";
import { parseCsvRows, parseLooseNumber } from "./csv";

const norm = (h: string) => h.trim().toLowerCase();

export function isShopifyOrdersExport(headers: string[]): boolean {
  const h = headers.map(norm);
  return h.includes("name") && h.includes("lineitem sku") && h.includes("lineitem quantity");
}

export function isShopifyProductsExport(headers: string[]): boolean {
  const h = headers.map(norm);
  return (
    h.includes("variant sku") &&
    (h.includes("variant grams") || (h.includes("variant weight") && h.includes("variant weight unit")))
  );
}

const GRAMS_PER_UNIT: Record<string, number> = { g: 1, kg: 1000, lb: 453.59237, oz: 28.349523125 };

/**
 * Shopify free-text product Type → closest Olist category the size model knows.
 * Whole-word matching (optional plural "s"/"es"), so "Office Chair" is not "hair",
 * "Carpet" is not "pet" and "Scarf" is not "car". Order matters: more specific
 * phrases ("phone case", "pencil case", "bookcase") come before generic words.
 */
const CATEGORY_KEYWORDS: Array<[string[], string]> = [
  // Specific phrases first, so a generic word inside them doesn't win
  [["dog bed", "cat bed", "pet bed", "pet bowl", "dog bowl", "cat bowl", "dog toy", "cat toy", "pet toy", "leash", "collar"], "pet_shop"],
  [["ring binder", "binder"], "stationery"],
  [["laptop bag", "laptop sleeve", "camera bag"], "fashion_bags_accessories"],
  [["car charger", "phone charger"], "electronics"],
  [["sheet mask", "face mask", "bath bomb", "bath salt"], "health_beauty"],
  [["mousepad", "mouse pad"], "computers_accessories"],
  [["wall art", "art print", "canvas print"], "furniture_decor"],
  [["cardholder", "card holder"], "fashion_bags_accessories"],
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
  /** Distinct SKUs whose dimensions the merchant entered (measured), used instead of an estimate */
  skusMeasured: number;
  /** Line items skipped: SKU not in the products export or weight missing */
  skippedLineItems: number;
  /** How each Shopify product Type was mapped (shown to the user so a wrong guess is visible) */
  typeMapping: Array<{ type: string; category: string }>;
  /**
   * SKUs to measure first: the best sellers by units shipped (the ranking validated per shop in
   * dimModelEval.ts: measure the top 5, the model estimates the rest). `reason` flags a weak
   * estimate (type not recognised, or too few same-category neighbours); `unitShare` is the share
   * of all units; `measured` is true when the merchant already entered this SKU's dims.
   */
  measureFirst: Array<{
    sku: string;
    units: number;
    unitShare: number;
    measured: boolean;
    reason: "unknown-type" | "few-neighbours" | "volume";
  }>;
  /** Line items whose quantity exceeded MAX_UNITS_PER_LINE and was capped */
  cappedLineItems: number;
  /** SKUs heavier than 70 lb: the size estimate extrapolates far beyond the training data */
  heavySkus: string[];
  /** Orders left out because they were cancelled, refunded or voided */
  excludedOrders: number;
  /** SKUs whose estimate also used listing features (title / description length, image count) */
  skusWithListingFeatures: number;
  /** SKUs tagged "ships-in-own-packaging" (can ship in their sales packaging, no shipper box) */
  sippTaggedSkus: number;
  /** SKUs tagged "fragile" (always boxed, with at least 2 cm padding) */
  fragileTaggedSkus: number;
  /** Product variants with a weight value that could not be read (e.g. "1.5kg" in the number cell) */
  unparsedWeightVariants: number;
  error?: string;
}

const MAX_UNITS_PER_LINE = 20;

/** How many best sellers the app asks the merchant to measure (see dimModelEval.ts) */
export const MEASURE_FIRST_COUNT = 5;

/** Largest side accepted for a measured product, inches (the CSV import's limit) */
export const MAX_MEASURED_SIDE_IN = 48;

/**
 * Join a Shopify orders export with a products export. Dims come from the size model, except for
 * SKUs in `measured` (the merchant's own L×W×H in inches), which are used as entered.
 */
export function importShopifyExports(
  ordersCsv: string,
  productsCsv: string,
  model: DimModel,
  measured: Record<string, DimensionsIn> = {}
): ShopifyImportResult {
  const empty = (error: string): ShopifyImportResult => ({
    orders: [],
    skusEstimated: 0,
    skusMeasured: 0,
    skippedLineItems: 0,
    typeMapping: [],
    measureFirst: [],
    cappedLineItems: 0,
    heavySkus: [],
    excludedOrders: 0,
    skusWithListingFeatures: 0,
    sippTaggedSkus: 0,
    fragileTaggedSkus: 0,
    unparsedWeightVariants: 0,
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
  const pWeight = ph.indexOf("variant weight");
  const pWeightUnit = ph.indexOf("variant weight unit");
  const gramsOf = (r: string[]) => {
    const g = pGrams >= 0 ? parseLooseNumber(r[pGrams]) : NaN;
    if (Number.isFinite(g) && g > 0) return g;
    const w = pWeight >= 0 ? parseWeightValue(r[pWeight]) : NaN;
    const unit = pWeightUnit >= 0 ? (r[pWeightUnit] ?? "").trim().toLowerCase() : "";
    return Number.isFinite(w) && w > 0 && GRAMS_PER_UNIT[unit] ? w * GRAMS_PER_UNIT[unit] : NaN;
  };
  const pType = ph.includes("type") ? ph.indexOf("type") : ph.indexOf("product category");

  // Shopify lists extra variants as extra rows of the same Handle; Type and Title are only
  // on the product's first row, so remember them per Handle (never across products).
  const pHandle = ph.indexOf("handle");
  const pTitle = ph.indexOf("title");
  const pBody = ph.indexOf("body (html)");
  const pImage = ph.indexOf("image src");
  const products = new Map<string, { grams: number; category: string; handle: string }>();
  // Product Tags (first row of a Handle): "ships-in-own-packaging" and "fragile"
  const pTags = ph.indexOf("tags");
  const tagsByHandle = new Map<string, string[]>();
  /** Fallback for line items without a SKU: product title → first variant with a weight */
  const byTitle = new Map<
    string,
    { key: string; grams: number; category: string; handle: string }
  >();
  // Listing features for the size model: description text length and image count per Handle
  const bodyLenByHandle = new Map<string, number>();
  const imagesByHandle = new Map<string, Set<string>>();
  const typeMapping = new Map<string, string>();
  const typeByHandle = new Map<string, string>();
  const titleByHandle = new Map<string, string>();
  let prevHandle = "";
  let unparsedWeightVariants = 0;
  for (const [rowIdx, r] of pRows.slice(1).entries()) {
    const handle = (pHandle >= 0 ? r[pHandle]?.trim() : "") || prevHandle || `row-${rowIdx}`;
    prevHandle = handle;
    const ownType = pType >= 0 ? r[pType]?.trim() : "";
    if (ownType && !typeByHandle.has(handle)) typeByHandle.set(handle, ownType);
    const ownTitle = pTitle >= 0 ? r[pTitle]?.trim() : "";
    if (ownTitle && !titleByHandle.has(handle)) titleByHandle.set(handle, ownTitle);
    const body = pBody >= 0 ? r[pBody]?.trim() : "";
    if (body && !bodyLenByHandle.has(handle)) {
      const text = body.replace(/<[^>]*>/g, " ").replace(/&[a-z#0-9]+;/gi, " ").replace(/\s+/g, " ").trim();
      bodyLenByHandle.set(handle, text.length);
    }
    const img = pImage >= 0 ? r[pImage]?.trim() : "";
    if (img) {
      const set = imagesByHandle.get(handle) ?? new Set<string>();
      set.add(img);
      imagesByHandle.set(handle, set);
    }
    const ownTags = pTags >= 0 ? r[pTags]?.trim() : "";
    if (ownTags && !tagsByHandle.has(handle)) {
      tagsByHandle.set(handle, ownTags.split(",").map((t) => t.trim().toLowerCase()));
    }
    const type = typeByHandle.get(handle) ?? "";
    const grams = gramsOf(r);
    if (!Number.isFinite(grams) || grams <= 0) {
      // A weight was entered but could not be read: count it so the UI can say so
      const rawG = pGrams >= 0 ? (r[pGrams] ?? "").trim() : "";
      const rawW = pWeight >= 0 ? (r[pWeight] ?? "").trim() : "";
      if ((rawG && rawG !== "0") || (rawW && rawW !== "0")) unparsedWeightVariants++;
      continue;
    }
    const category = mapShopifyType(type);
    if (type) typeMapping.set(type, category);
    const sku = r[pSku]?.trim();
    if (sku) products.set(sku, { grams, category, handle });
    const title = titleByHandle.get(handle)?.toLowerCase();
    if (title && !byTitle.has(title)) byTitle.set(title, { key: sku || handle, grams, category, handle });
  }
  /**
   * [title length, description length, image count]. Missing, empty or zero values are null
   * ("unknown", left out of the neighbour distance): Olist always has a description and at
   * least one photo, so a 0 would be far outside the training data and dominate the distance.
   */
  const positiveOrNull = (v: number | undefined) => (v && v > 0 ? v : null);
  const featuresOf = (handle: string): SkuFeatures => [
    positiveOrNull(titleByHandle.get(handle)?.length),
    positiveOrNull(bodyLenByHandle.get(handle)),
    positiveOrNull(imagesByHandle.get(handle)?.size),
  ];
  const withFeatures = new Set<string>();
  const hasTag = (handle: string, ...names: string[]) =>
    (tagsByHandle.get(handle) ?? []).some((t) => names.includes(t));
  const anySippTag = [...tagsByHandle.values()].some((tags) =>
    tags.some((t) => t === "ships-in-own-packaging" || t === "sipp")
  );
  const sippTagged = new Set<string>();
  const fragileTagged = new Set<string>();
  const oItemName = oh.indexOf("lineitem name");
  // Order-level fields (Financial Status, Cancelled at) are only on an order's first row
  const oFin = oh.indexOf("financial status");
  const oCancelled = oh.indexOf("cancelled at");
  const excludedOrders = new Set<string>();
  for (const r of oRows.slice(1)) {
    const id = r[oName]?.trim();
    if (!id) continue;
    const fin = oFin >= 0 ? (r[oFin] ?? "").trim().toLowerCase() : "";
    const cancelled = oCancelled >= 0 ? (r[oCancelled] ?? "").trim() : "";
    if (cancelled || fin === "refunded" || fin === "voided") excludedOrders.add(id);
  }

  const byOrder = new Map<string, OrderItem[]>();
  const estimated = new Set<string>();
  const measuredUsed = new Set<string>();
  const measuredDims = (sku: string): DimensionsIn | null => {
    const m = Object.prototype.hasOwnProperty.call(measured, sku) ? measured[sku] : undefined;
    if (!m) return null;
    const ok = [m.l, m.w, m.h].every((v) => Number.isFinite(v) && v > 0 && v <= MAX_MEASURED_SIDE_IN);
    if (!ok) throw new Error(`Measured size for ${sku} must be three numbers above 0 and at most ${MAX_MEASURED_SIDE_IN} in.`);
    const [l, w, h] = [m.l, m.w, m.h].sort((a, b) => b - a);
    return { l, w, h };
  };
  const units = new Map<string, { units: number; fallback: boolean; category: string }>();
  let skipped = 0;
  let capped = 0;
  const heavy = new Set<string>();
  for (const r of oRows.slice(1)) {
    const orderId = r[oName]?.trim();
    if (!orderId || excludedOrders.has(orderId)) continue;
    const rawQty = Math.floor(parseFloat(r[oQty]));
    if (!Number.isFinite(rawQty) || rawQty <= 0) {
      skipped++; // zero, negative or missing quantity
      continue;
    }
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
    const own = measuredDims(sku);
    let d: DimensionsIn;
    let usedFallback = false;
    if (own) {
      d = own;
      measuredUsed.add(sku);
    } else {
      const f = featuresOf(p.handle);
      if (model.featureWeight && f.some((v) => v !== null)) withFeatures.add(sku);
      const pred = predictDims(model, p.category, weightLb, "median", f);
      d = pred.dims;
      usedFallback = pred.usedFallback;
      estimated.add(sku);
    }
    const u = units.get(sku) ?? { units: 0, fallback: usedFallback, category: p.category };
    u.units += qty;
    units.set(sku, u);
    const items = byOrder.get(orderId) ?? [];
    for (let u = 0; u < qty; u++) {
      const item: OrderItem = { sku, category: p.category, lIn: d.l, wIn: d.w, hIn: d.h, weightLb };
      if (anySippTag) {
        // Once a shop tags products, untagged ones are "no" instead of guessed from estimated sizes
        item.sippEligible = hasTag(p.handle, "ships-in-own-packaging", "sipp");
        if (item.sippEligible) sippTagged.add(sku);
      }
      if (hasTag(p.handle, "fragile")) {
        item.fragile = true;
        fragileTagged.add(sku);
      }
      items.push(item);
    }
    byOrder.set(orderId, items);
  }

  const orders = [...byOrder.entries()].map(([orderId, items]) => ({ orderId, items }));
  if (orders.length === 0) {
    return {
      ...empty("No order line could be matched to a product with a weight."),
      skippedLineItems: skipped,
      unparsedWeightVariants,
    };
  }
  const totalUnits = [...units.values()].reduce((a, x) => a + x.units, 0);
  const measureFirst = [...units.entries()]
    .sort(([sa, a], [sb, b]) => b.units - a.units || sa.localeCompare(sb))
    .slice(0, MEASURE_FIRST_COUNT)
    .map(([sku, x]) => ({
      sku,
      units: x.units,
      unitShare: totalUnits > 0 ? x.units / totalUnits : 0,
      measured: measuredUsed.has(sku),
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
    skusMeasured: measuredUsed.size,
    skippedLineItems: skipped,
    typeMapping: [...typeMapping.entries()].map(([type, category]) => ({ type, category })),
    measureFirst,
    cappedLineItems: capped,
    heavySkus: [...heavy],
    excludedOrders: excludedOrders.size,
    skusWithListingFeatures: withFeatures.size,
    sippTaggedSkus: sippTagged.size,
    fragileTaggedSkus: fragileTagged.size,
    unparsedWeightVariants,
  };
}

/**
 * Variant Weight as typed in a European locale: "1,5" (decimal comma) is 1.5. A comma followed by
 * exactly three digits ("1,500") stays a thousands separator, as in parseLooseNumber.
 */
export function parseWeightValue(raw: string | undefined): number {
  const v = parseLooseNumber(raw);
  if (Number.isFinite(v)) return v;
  const t = (raw ?? "").trim();
  if (/^\d+,\d{1,2}$|^\d+,\d{4,}$/.test(t)) return Number(t.replace(",", "."));
  return NaN;
}
