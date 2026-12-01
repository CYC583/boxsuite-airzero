"use client";

import type { ShopifyNotes } from "@/lib/orderImport";

/** After a Shopify import: how product types were mapped, which SKUs to measure first, warnings */
export function ShopifyImportNotes({ notes, isZh }: { notes: ShopifyNotes; isZh: boolean }) {
  return (
    <div
      data-testid="shopify-import-notes"
      className="space-y-1.5 rounded-xl border border-hairline bg-stone p-3 text-[11px] leading-relaxed text-slate"
    >
      <p>
        <span className="font-semibold text-ink">
          {isZh ? "類型對應（ML 用）：" : "Type → size category (used by ML): "}
        </span>
        {notes.typeMapping.map((m) => `${m.type} → ${m.category}`).join(" · ")}
      </p>
      <p>
        <span className="font-semibold text-ink">
          {isZh ? "建議先實測：" : "Measure these first: "}
        </span>
        {notes.measureFirst
          .slice(0, 5)
          .map((m) => {
            const unit = isZh ? "件" : m.units === 1 ? "unit" : "units";
            const why =
              m.reason === "unknown-type"
                ? isZh
                  ? "，類型未知"
                  : ", unknown type"
                : m.reason === "few-neighbours"
                  ? isZh
                    ? "，同類資料少"
                    : ", few similar products"
                  : "";
            return `${m.sku} (${m.units} ${unit}${why})`;
          })
          .join(" · ")}
      </p>
      {(notes.cappedLineItems > 0 || notes.heavySkus.length > 0) && (
        <p className="text-coral">
          {notes.cappedLineItems > 0 &&
            (isZh
              ? `${notes.cappedLineItems} 筆明細數量超過 20，已以 20 計。`
              : `${notes.cappedLineItems} line item(s) had quantity >20 and were capped at 20. `)}
          {notes.heavySkus.length > 0 &&
            (isZh
              ? `超過 70 lb 的商品（${notes.heavySkus.join("、")}）尺寸是外推值，請務必實測。`
              : `Items over 70 lb (${notes.heavySkus.join(", ")}) are far outside the training data; measure them.`)}
        </p>
      )}
    </div>
  );
}
