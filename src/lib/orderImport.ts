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
  | { ok: true; orders: Order[]; summary: string; shopifyNotes: ShopifyNotes | null }
  | { ok: false; error: string };

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export async function importOrderFiles(
  files: ImportFile[],
  loadModel: () => Promise<DimModel>,
  isZh: boolean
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
    const res = importShopifyExports(files[ordersIdx].text, files[productsIdx].text, await loadModel());
    if (res.error) return { ok: false, error: res.error };
    const summary = isZh
      ? `Shopify · ${res.orders.length.toLocaleString()} 筆訂單 · ${res.skusEstimated} 個 SKU 尺寸為 ML 預估` +
        (res.skusWithListingFeatures ? `（其中 ${res.skusWithListingFeatures} 個也用了標題／描述／照片特徵）` : "") +
        (res.skippedLineItems ? ` · 略過 ${res.skippedLineItems} 筆無法對應或數量無效的明細` : "") +
        (res.excludedOrders ? ` · 排除 ${res.excludedOrders} 筆已取消／退款訂單` : "") +
        (res.sippTaggedSkus ? ` · ${res.sippTaggedSkus} 個 SKU 標記可原包裝出貨（到進階選項開啟）` : "")
      : `Shopify · ${res.orders.length.toLocaleString()} orders · ${res.skusEstimated} SKU sizes estimated by ML` +
        (res.skusWithListingFeatures ? ` (${res.skusWithListingFeatures} with title/description/photo features)` : "") +
        (res.skippedLineItems
          ? ` · ${plural(res.skippedLineItems, "line item")} skipped (no product match or invalid quantity)`
          : "") +
        (res.excludedOrders ? ` · ${plural(res.excludedOrders, "cancelled/refunded order")} excluded` : "") +
        (res.sippTaggedSkus
          ? ` · ${plural(res.sippTaggedSkus, "SKU")} tagged to ship in own packaging (turn on in Advanced options)`
          : "");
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
    };
  }

  const parsed = parseOrdersCsv(files[0].text);
  if (parsed.error) return { ok: false, error: parsed.error };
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
        ? `略過 ${parsed.oversizeRows} 列單邊 >48 in`
        : `${plural(parsed.oversizeRows, "row")} skipped (a side >48 in)`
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
        ? `${parsed.sippFlaggedRows} 列標記可原包裝出貨（到進階選項開啟）`
        : `${plural(parsed.sippFlaggedRows, "row")} marked to ship in own packaging (turn on in Advanced options)`
    );
  if (parsed.defaultWeightRows)
    notes.push(
      isZh
        ? `${parsed.defaultWeightRows} 列無重量，暫以 1 lb 計`
        : `${plural(parsed.defaultWeightRows, "row")} had no weight; 1 lb assumed`
    );
  return {
    ok: true,
    orders: parsed.orders,
    summary: `${files[0].name} (${parsed.orders.length.toLocaleString()})${notes.length ? " · " + notes.join(" · ") : ""}`,
    shopifyNotes: null,
  };
}
