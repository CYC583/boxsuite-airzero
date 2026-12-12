/**
 * Order import: decides what the selected files are and turns them into orders plus a
 * one-line summary for the UI. Kept out of the page so the external-input path is in one
 * place and unit-testable.
 *
 *  - Shopify: an orders export + a products export selected together (sizes come from the
 *    ML size model, loaded lazily via `loadModel`).
 *  - Otherwise: one BoxSuite / Olist-style CSV with dimensions.
 */
import type { DimModel } from "@/engine/dimensionPredictor";
import type { DimensionsIn } from "@/engine/types";
import { parseCsvRows } from "@/engine/csv";
import {
  importShopifyExports,
  isShopifyOrdersExport,
  isShopifyProductsExport,
  type ShopifyImportResult,
} from "@/engine/shopifyImport";
import { parseOrdersCsv } from "@/engine/suiteOptimizer";
import type { Order } from "@/engine/types";

export interface ImportFile {
  name: string;
  text: string;
}

export type ShopifyNotes = Pick<
  ShopifyImportResult,
  "typeMapping" | "measureFirst" | "cappedLineItems" | "heavySkus"
>;

export type OrderImportResult =
  | {
      ok: true;
      orders: Order[];
      summary: string;
      shopifyNotes: ShopifyNotes | null;
      /** The import marked items to ship in their own packaging: the page turns that option on */
      hasSippFlags: boolean;
      /** Warnings the user should see next to the summary (e.g. weights that could not be read) */
      warnings: string[];
    }
  | { ok: false; error: string };

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export async function importOrderFiles(
  files: ImportFile[],
  loadModel: () => Promise<DimModel>,
  isZh: boolean,
  /** Shopify only: the merchant's measured L×W×H (inches) by SKU, used instead of estimates */
  measured: Record<string, DimensionsIn> = {}
): Promise<OrderImportResult> {
  if (files.length === 0) return { ok: false, error: isZh ? "沒有選取檔案。" : "No file selected." };

  const headersOf = (text: string) => parseCsvRows(text.slice(0, 4000))[0] ?? [];
  const ordersIdx = files.findIndex((f) => isShopifyOrdersExport(headersOf(f.text)));
  const productsIdx = files.findIndex((f) => isShopifyProductsExport(headersOf(f.text)));

  if (ordersIdx >= 0 || productsIdx >= 0) {
    if (ordersIdx < 0 || productsIdx < 0) {
      return {
        ok: false,
        error: isZh
          ? "Shopify 匯入需要同時選取「訂單匯出」與「商品匯出」兩個 CSV。"
          : "For Shopify, select both the orders export and the products export together.",
      };
    }
    let res;
    try {
      res = importShopifyExports(files[ordersIdx].text, files[productsIdx].text, await loadModel(), measured);
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
    if (res.error) return { ok: false, error: res.error };
    const summary = isZh
      ? `Shopify · ${res.orders.length.toLocaleString()} 筆訂單 · ` +
        (res.skusMeasured ? `${res.skusMeasured} 個 SKU 用實測尺寸、` : "") +
        `${res.skusEstimated} 個 SKU 尺寸為 ML 預估` +
        (res.skusWithListingFeatures ? `（其中 ${res.skusWithListingFeatures} 個也用了標題／描述／照片特徵）` : "") +
        (res.skippedLineItems ? ` · 略過 ${res.skippedLineItems} 筆無法對應或數量無效的明細` : "") +
        (res.excludedOrders ? ` · 排除 ${res.excludedOrders} 筆已取消／退款訂單` : "") +
        (res.sippTaggedSkus ? ` · ${res.sippTaggedSkus} 個 SKU 標記可原包裝出貨（已自動開啟）` : "") +
        (res.fragileTaggedSkus ? ` · ${res.fragileTaggedSkus} 個 SKU 標記易碎（一律裝箱、至少 2 cm 緩衝）` : "")
      : `Shopify · ${res.orders.length.toLocaleString()} orders · ` +
        (res.skusMeasured ? `${plural(res.skusMeasured, "SKU")} measured, ` : "") +
        `${res.skusEstimated} SKU sizes estimated by ML` +
        (res.skusWithListingFeatures ? ` (${res.skusWithListingFeatures} with title/description/photo features)` : "") +
        (res.skippedLineItems
          ? ` · ${plural(res.skippedLineItems, "line item")} skipped (no product match or invalid quantity)`
          : "") +
        (res.excludedOrders ? ` · ${plural(res.excludedOrders, "cancelled/refunded order")} excluded` : "") +
        (res.sippTaggedSkus
          ? ` · ${plural(res.sippTaggedSkus, "SKU")} tagged to ship in own packaging (option turned on)`
          : "") +
        (res.fragileTaggedSkus
          ? ` · ${plural(res.fragileTaggedSkus, "SKU")} tagged fragile (always boxed, ≥2 cm padding)`
          : "");
    const warnings: string[] = [];
    if (res.unparsedWeightVariants)
      warnings.push(
        isZh
          ? `${res.unparsedWeightVariants} 個商品款式的重量無法讀取（例如格子裡寫了「1.5kg」），這些商品的訂單明細已略過。請在 Variant Grams 填純數字。`
          : `${plural(res.unparsedWeightVariants, "product variant")} had a weight that could not be read (e.g. "1.5kg" in the number cell); their order lines were skipped. Put a plain number in Variant Grams.`
      );
    return {
      ok: true,
      orders: res.orders,
      summary,
      shopifyNotes: {
        typeMapping: res.typeMapping,
        measureFirst: res.measureFirst,
        cappedLineItems: res.cappedLineItems,
        heavySkus: res.heavySkus,
      },
      hasSippFlags: res.sippTaggedSkus > 0,
      warnings,
    };
  }

  const parsed = parseOrdersCsv(files[0].text);
  if (parsed.error) return { ok: false, error: describeCsvError(parsed, isZh) };
  const notes: string[] = [];
  const missingSize =
    parsed.droppedRows - parsed.oversizeRows - parsed.invalidQuantityRows - parsed.malformedRows;
  if (missingSize > 0)
    notes.push(
      isZh
        ? `略過 ${missingSize} 列缺訂單編號或尺寸`
        : `${plural(missingSize, "row")} skipped (missing order id or size)`
    );
  if (parsed.oversizeRows)
    notes.push(
      isZh
        ? `略過 ${parsed.oversizeRows} 列單邊 >122 cm（48 in）`
        : `${plural(parsed.oversizeRows, "row")} skipped (a side >122 cm / 48 in)`
    );
  if (parsed.invalidQuantityRows)
    notes.push(
      isZh
        ? `${parsed.invalidQuantityRows} 列數量無效（0、負數或非數字），已略過`
        : `${plural(parsed.invalidQuantityRows, "row")} with an invalid quantity (0, negative or not a number) skipped`
    );
  if (parsed.cappedQuantityRows)
    notes.push(
      isZh
        ? `${parsed.cappedQuantityRows} 列數量超過 50，已以 50 計`
        : `${plural(parsed.cappedQuantityRows, "row")} had quantity >50 and were capped at 50`
    );
  if (parsed.malformedRows)
    notes.push(
      isZh
        ? `${parsed.malformedRows} 列欄位數比表頭多（可能有未加引號的分隔符），已略過`
        : `${plural(parsed.malformedRows, "row")} with more fields than the header (unquoted delimiter?) skipped`
    );
  if (parsed.sippFlaggedRows)
    notes.push(
      isZh
        ? `${parsed.sippFlaggedRows} 列標記可原包裝出貨（已自動開啟）`
        : `${plural(parsed.sippFlaggedRows, "row")} marked to ship in own packaging (option turned on)`
    );
  if (parsed.fragileFlaggedRows)
    notes.push(
      isZh
        ? `${parsed.fragileFlaggedRows} 列標記易碎（一律裝箱、至少 2 cm 緩衝）`
        : `${plural(parsed.fragileFlaggedRows, "row")} marked fragile (always boxed, ≥2 cm padding)`
    );
  const warnings: string[] = [];
  if (parsed.sippFlagIgnoredRows)
    warnings.push(
      isZh
        ? `${parsed.sippFlagIgnoredRows} 列原包裝出貨標記在多件訂單上，不會生效：只有單件訂單能用原包裝寄出。`
        : `${plural(parsed.sippFlagIgnoredRows, "own-packaging flag")} ${parsed.sippFlagIgnoredRows === 1 ? "is" : "are"} on multi-item orders and ${parsed.sippFlagIgnoredRows === 1 ? "has" : "have"} no effect: only single-item orders can ship in their own packaging.`
    );
  if (parsed.defaultWeightRows)
    notes.push(
      isZh
        ? `${parsed.defaultWeightRows} 列無重量，暫以 0.45 kg（1 lb）計`
        : `${plural(parsed.defaultWeightRows, "row")} had no weight; 0.45 kg (1 lb) assumed`
    );
  return {
    ok: true,
    orders: parsed.orders,
    summary: `${files[0].name} (${parsed.orders.length.toLocaleString()})${notes.length ? " · " + notes.join(" · ") : ""}`,
    shopifyNotes: null,
    hasSippFlags: parsed.sippFlaggedRows > 0,
    warnings,
  };
}

/**
 * A CSV failure in plain words: what the file has, what BoxSuite needs, and why rows were dropped.
 * Column names come from the visitor's file, so they are clipped (24 characters, 8 names) before
 * they are shown; React renders them as text.
 */
function describeCsvError(parsed: ReturnType<typeof parseOrdersCsv>, isZh: boolean): string {
  switch (parsed.errorCode) {
    case "empty":
      return isZh
        ? "這個檔案沒有訂單資料：第一列要是欄位名稱，下面至少要有一筆訂單。"
        : "This file has no orders: it needs a header row and at least one order row under it.";
    case "unclosed-quote":
      return isZh
        ? "CSV 裡有一個引號沒有關閉（\" 的數量是奇數）。請檢查含有逗號或引號的儲存格。"
        : "The CSV has a quote that is never closed (an odd number of \" characters). Check the cells that contain commas or quotes.";
    case "missing-columns": {
      const all = parsed.foundHeaders ?? [];
      const shown = all.slice(0, 8).map((h) => (h.length > 24 ? `${h.slice(0, 24)}…` : h));
      const more = all.length - shown.length;
      const list = shown.length
        ? shown.join(", ") + (more > 0 ? (isZh ? `…（另有 ${more} 欄）` : `… (+${more} more)`) : "")
        : isZh
          ? "（讀不到欄位名稱）"
          : "(no column names found)";
      return isZh
        ? `找不到需要的欄位。你的檔案有這些欄：${list}。BoxSuite 需要訂單編號（order_id），加上長、寬、高三欄（length_cm、width_cm、height_cm，也可用 _mm 或 _in）；重量（weight_g、weight_kg 或 weight_lb）可以不填。`
        : `Some required columns are missing. Your file has these columns: ${list}. BoxSuite needs an order id (order_id) plus three size columns (length_cm, width_cm, height_cm; _mm or _in also work). Weight (weight_g, weight_kg or weight_lb) is optional.`;
    }
    case "no-valid-rows": {
      const missingSize =
        parsed.droppedRows - parsed.oversizeRows - parsed.invalidQuantityRows - parsed.malformedRows;
      const reasons: string[] = [];
      if (missingSize > 0)
        reasons.push(
          isZh
            ? `${missingSize} 列缺訂單編號，或尺寸是 0、負數、空白`
            : `${plural(missingSize, "row")} with no order id, or a size that is 0, negative or blank`
        );
      if (parsed.oversizeRows)
        reasons.push(
          isZh
            ? `${parsed.oversizeRows} 列單邊超過 122 cm（48 in）`
            : `${plural(parsed.oversizeRows, "row")} with a side over 122 cm (48 in)`
        );
      if (parsed.invalidQuantityRows)
        reasons.push(
          isZh
            ? `${parsed.invalidQuantityRows} 列數量無效`
            : `${plural(parsed.invalidQuantityRows, "row")} with an invalid quantity`
        );
      if (parsed.malformedRows)
        reasons.push(
          isZh
            ? `${parsed.malformedRows} 列欄位數比表頭多`
            : `${plural(parsed.malformedRows, "row")} with more fields than the header`
        );
      const total = parsed.totalRows ?? parsed.droppedRows;
      return isZh
        ? `讀到 ${total} 列，但沒有一列可用${reasons.length ? "：" + reasons.join("；") : ""}。`
        : `${plural(total, "row")} read, none usable${reasons.length ? ": " + reasons.join("; ") : ""}.`;
    }
    default:
      return parsed.error ?? "";
  }
}
