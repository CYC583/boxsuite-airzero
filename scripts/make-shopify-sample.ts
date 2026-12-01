/**
 * Writes a synthetic, deterministic Shopify store export pair for demos:
 *
 *   npm run sample:shopify
 *
 *   public/data/sample-shopify-store-products.csv  (20 products, real Shopify column names)
 *   public/data/sample-shopify-store-orders.csv    (200 orders, incl. a few cancelled/refunded
 *                                                   orders and SKU-less line items)
 *
 * The data is made up (seeded RNG) — it exists to show the import end to end on a realistic
 * volume. It is not used for any published number.
 */
import fs from "fs";
import path from "path";
import { createSeededRng } from "../src/engine/suiteOptimizer";

type Product = { handle: string; title: string; type: string; sku: string; grams: number; price: number };

const PRODUCTS: Product[] = [
  { handle: "ceramic-mug", title: "Ceramic Mug, Speckled", type: "Kitchen", sku: "MUG-SPK", grams: 420, price: 18 },
  { handle: "travel-tumbler", title: "Travel Tumbler 16oz", type: "Kitchen", sku: "TUM-16", grams: 380, price: 26 },
  { handle: "coffee-beans", title: "Pour-Over Coffee Beans", type: "Coffee", sku: "COF-250", grams: 260, price: 14 },
  { handle: "loose-leaf-tea", title: "Loose Leaf Tea Tin", type: "Tea", sku: "TEA-TIN", grams: 150, price: 12 },
  { handle: "linen-pillow", title: "Linen Pillow Cover", type: "Bedding & Pillow", sku: "PIL-LIN-18", grams: 180, price: 29 },
  { handle: "bath-towel", title: "Organic Bath Towel", type: "Bath", sku: "TWL-BATH", grams: 650, price: 34 },
  { handle: "yoga-strap", title: "Yoga Mat Strap", type: "Fitness", sku: "YOG-STR", grams: 140, price: 12 },
  { handle: "resistance-bands", title: "Resistance Band Set", type: "Fitness", sku: "BAND-SET", grams: 320, price: 22 },
  { handle: "lavender-soap", title: "Soap Bar, Lavender", type: "Skin Care", sku: "SOAP-LAV", grams: 110, price: 6 },
  { handle: "face-serum", title: "Vitamin C Face Serum", type: "Skin Care", sku: "SER-VC", grams: 90, price: 28 },
  { handle: "card-wallet", title: "Leather Card Wallet", type: "Bags & Wallets", sku: "WAL-CARD", grams: 60, price: 35 },
  { handle: "canvas-tote", title: "Canvas Tote Bag", type: "Bags & Wallets", sku: "TOTE-CNV", grams: 240, price: 24 },
  { handle: "scented-candle", title: "Soy Candle, Cedar", type: "Home Decor", sku: "CAN-CED", grams: 480, price: 22 },
  { handle: "photo-frame", title: "Oak Photo Frame 5x7", type: "Home Decor", sku: "FRM-57", grams: 520, price: 19 },
  { handle: "notebook-a5", title: "A5 Dotted Notebook", type: "Stationery", sku: "NB-A5", grams: 300, price: 16 },
  { handle: "phone-case", title: "Recycled Phone Case", type: "Phone Case", sku: "CASE-REC", grams: 45, price: 25 },
  { handle: "usb-cable", title: "Braided USB-C Cable", type: "Cable", sku: "USB-C-2M", grams: 70, price: 15 },
  { handle: "plush-bear", title: "Plush Bear", type: "Toy", sku: "TOY-BEAR", grams: 210, price: 20 },
  { handle: "dog-bowl", title: "Ceramic Dog Bowl", type: "Pet Bowl", sku: "PET-BOWL", grams: 900, price: 27 },
  { handle: "garden-seeds", title: "Herb Garden Seed Kit", type: "Garden", sku: "SEED-KIT", grams: 200, price: 18 },
];

const csvCell = (v: string | number) => {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const line = (cells: Array<string | number>) => cells.map(csvCell).join(",");

const rnd = createSeededRng(20261201);
const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];

const PHRASES = [
  "Made in small batches.",
  "Ships plastic-free.",
  "Care: wipe clean with a soft cloth.",
  "Each piece is slightly unique.",
  "Designed to last for years of daily use.",
  "Gift-ready and recyclable packaging.",
];
const productRows: string[] = [
  line(["Handle", "Title", "Body (HTML)", "Type", "Variant SKU", "Variant Grams", "Variant Price", "Image Src"]),
];
for (const p of PRODUCTS) {
  const sentences = 1 + Math.floor(rnd() * 6);
  const body = `<p>${p.title}. ${Array.from({ length: sentences }, () => pick(PHRASES)).join(" ")}</p>`;
  const images = 1 + Math.floor(rnd() * 4);
  const img = (n: number) => `https://example.com/images/${p.handle}-${n}.jpg`;
  productRows.push(line([p.handle, p.title, body, p.type, p.sku, p.grams, p.price.toFixed(2), img(1)]));
  // Shopify lists additional product images as extra rows with only Handle + Image Src
  for (let n = 2; n <= images; n++) productRows.push(line([p.handle, "", "", "", "", "", "", img(n)]));
}
const productsCsv = productRows.join("\n");

const orderRows: string[] = [
  line(["Name", "Email", "Financial Status", "Cancelled at", "Lineitem quantity", "Lineitem name", "Lineitem price", "Lineitem sku"]),
];
for (let n = 0; n < 200; n++) {
  const name = `#${2001 + n}`;
  // Mostly single-item orders, like real small shops
  const lines = rnd() < 0.72 ? 1 : rnd() < 0.75 ? 2 : 3;
  const status = n % 41 === 7 ? "refunded" : "paid";
  const cancelled = n % 53 === 11 ? "2026-11-02 10:14:00 +0000" : "";
  const used = new Set<string>();
  for (let l = 0; l < lines; l++) {
    let p = pick(PRODUCTS);
    while (used.has(p.sku)) p = pick(PRODUCTS);
    used.add(p.sku);
    const qty = rnd() < 0.85 ? 1 : 2;
    // A few line items without a SKU (common in small shops): matched by product title
    const sku = n % 29 === 3 && l === 0 ? "" : p.sku;
    orderRows.push(
      line([
        name,
        "",
        l === 0 ? status : "",
        l === 0 ? cancelled : "",
        qty,
        p.title,
        p.price.toFixed(2),
        sku,
      ])
    );
  }
}

const out = path.resolve(process.cwd(), "public/data");
fs.writeFileSync(path.join(out, "sample-shopify-store-products.csv"), productsCsv + "\n");
fs.writeFileSync(path.join(out, "sample-shopify-store-orders.csv"), orderRows.join("\n") + "\n");
console.log(`Wrote ${PRODUCTS.length} products and 200 orders (${orderRows.length - 1} line items).`);
