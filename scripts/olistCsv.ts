/**
 * Shared Olist CSV loading and product cleaning, used by prepare-olist.ts (the app's
 * 10k / 3k samples) and prepare-olist-sellers.ts (the per-seller benchmark), so both
 * apply exactly the same cleaning rules.
 *
 * Set OLIST_CSV_DIR to a folder holding the three CSVs to read them locally instead of
 * downloading them from Olist's public GitHub repository.
 */
import fs from "fs";
import path from "path";

const BASE_RAW_URL =
  "https://raw.githubusercontent.com/olist/work-at-olist-data/master/datasets";

export type CompactItem = [string, string, number, number, number, number];

export interface CleanProduct {
  cat: string;
  lIn: number;
  wIn: number;
  hIn: number;
  weightLb: number;
}

export function parseCsvLine(line: string): string[] {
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

export async function fetchText(filename: string): Promise<string> {
  const localDir = process.env.OLIST_CSV_DIR;
  if (localDir) {
    const file = path.resolve(localDir, filename);
    console.log(`Reading ${file}...`);
    return fs.readFileSync(file, "utf8");
  }
  const url = `${BASE_RAW_URL}/${filename}`;
  console.log(`Downloading ${url}...`);
  const res = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: HTTP ${res.status}`);
  }
  return res.text();
}

/** Column index by name; throws instead of silently reading column -1 */
export function columnIndex(header: string[], name: string): number {
  const i = header.indexOf(name);
  if (i < 0) throw new Error(`Olist CSV: missing column "${name}"`);
  return i;
}

/**
 * Products with valid dimensions, in inches and pounds, English category names.
 * Drops rows with missing or zero sizes and freight-pallet outliers (> 30 in any side or
 * > 65 lb single SKU).
 */
export function loadCleanProducts(catCsv: string, prodCsv: string) {
  const catMap = new Map<string, string>();
  for (const line of catCsv.split(/\r?\n/).slice(1)) {
    if (!line.trim()) continue;
    const [pt, en] = parseCsvLine(line);
    if (pt && en) catMap.set(pt, en);
  }

  const prodLines = prodCsv.split(/\r?\n/);
  const prodHeader = parseCsvLine(prodLines[0]);
  const pIdIdx = columnIndex(prodHeader, "product_id");
  const pCatIdx = columnIndex(prodHeader, "product_category_name");
  const pWtIdx = columnIndex(prodHeader, "product_weight_g");
  const pLIdx = columnIndex(prodHeader, "product_length_cm");
  const pHIdx = columnIndex(prodHeader, "product_height_cm");
  const pWIdx = columnIndex(prodHeader, "product_width_cm");

  let rawProducts = 0;
  let droppedProductsMissing = 0;
  let droppedProductsOutlier = 0;
  const products = new Map<string, CleanProduct>();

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

  return { products, rawProducts, droppedProductsMissing, droppedProductsOutlier };
}

/** Compact item tuple: [skuShort, category, lIn, wIn, hIn, weightLb] */
export function compactItem(pid: string, prod: CleanProduct): CompactItem {
  return [pid.slice(0, 8), prod.cat, prod.lIn, prod.wIn, prod.hIn, prod.weightLb];
}

export function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
