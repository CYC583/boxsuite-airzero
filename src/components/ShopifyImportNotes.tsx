"use client";

import { useEffect, useState } from "react";
import { Ruler } from "lucide-react";
import { MAX_MEASURED_SIDE_IN } from "@/engine/shopifyImport";
import type { DimensionsIn } from "@/engine/types";
import type { ShopifyNotes } from "@/lib/orderImport";

const CM_PER_IN = 2.54;
type Row = { l: string; w: string; h: string };
const AXES = ["l", "w", "h"] as const;

/**
 * After a Shopify import: how product types were mapped, the best sellers to measure (the
 * merchant enters their L×W×H here; the model keeps estimating the rest), and warnings.
 */
export function ShopifyImportNotes({
  notes,
  isZh,
  isEu,
  measured,
  applying,
  onApplyMeasured,
}: {
  notes: ShopifyNotes;
  isZh: boolean;
  isEu: boolean;
  /** Sizes already applied, inches by SKU */
  measured: Record<string, DimensionsIn>;
  applying: boolean;
  onApplyMeasured: (measured: Record<string, DimensionsIn>) => void;
}) {
  const unit = isEu ? "cm" : "in";
  const toField = (inches: number) =>
    String(isEu ? Math.round(inches * CM_PER_IN * 10) / 10 : Math.round(inches * 100) / 100);
  const initialRows = (): Record<string, Row> =>
    Object.fromEntries(
      notes.measureFirst.map((m) => {
        const d = measured[m.sku];
        return [m.sku, d ? { l: toField(d.l), w: toField(d.w), h: toField(d.h) } : { l: "", w: "", h: "" }];
      })
    );
  const [rows, setRows] = useState<Record<string, Row>>(initialRows);
  const [error, setError] = useState<string | null>(null);
  // A new import, a re-run or a unit switch resets the fields to what is applied
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setRows(initialRows()), [notes, isEu]);

  const maxSide = isEu ? Math.round(MAX_MEASURED_SIDE_IN * CM_PER_IN) : MAX_MEASURED_SIDE_IN;
  const topShare = notes.measureFirst.reduce((a, m) => a + m.unitShare, 0);
  const measuredCount = notes.measureFirst.filter((m) => m.measured).length;

  const apply = () => {
    const out: Record<string, DimensionsIn> = {};
    for (const m of notes.measureFirst) {
      const r = rows[m.sku];
      const raw = AXES.map((a) => r?.[a].trim() ?? "");
      if (raw.every((v) => v === "")) continue; // left empty: keep the estimate
      const vals = raw.map((v) => Number(v.replace(",", ".")));
      if (raw.some((v) => v === "") || vals.some((v) => !Number.isFinite(v) || v <= 0 || v > maxSide)) {
        setError(
          isZh
            ? `${m.sku}：請填三個大於 0、最多 ${maxSide} ${unit} 的數字，或三格都留空。`
            : `${m.sku}: enter three numbers above 0 and at most ${maxSide} ${unit}, or leave all three empty.`
        );
        return;
      }
      const [l, w, h] = vals.map((v) => (isEu ? v / CM_PER_IN : v));
      out[m.sku] = { l, w, h };
    }
    setError(null);
    onApplyMeasured(out);
  };

  return (
    <div
      data-testid="shopify-import-notes"
      className="space-y-2 rounded-xl border border-hairline bg-stone p-3 text-xs leading-relaxed text-slate"
    >
      <p>
        <span className="font-semibold text-ink">
          {isZh ? "類型對應（ML 用）：" : "Type → size category (used by ML): "}
        </span>
        {notes.typeMapping.map((m) => `${m.type} → ${m.category.replace(/_/g, " ")}`).join(" · ")}
      </p>

      {notes.measureFirst.length > 0 && (
        <div className="rounded-lg border border-hairline bg-sheet p-2.5" data-testid="measure-first-form">
          <p className="flex items-start gap-1.5 text-ink">
            <Ruler className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cobalt" />
            <span>
              <span className="font-semibold">
                {isZh
                  ? `先量這 ${notes.measureFirst.length} 個暢銷商品（佔 ${Math.round(topShare * 100)}% 件數）`
                  : `Measure these ${notes.measureFirst.length} best sellers (${Math.round(topShare * 100)}% of units)`}
              </span>
              {isZh
                ? "，其餘交給模型預估。在 25 家真實店家上，這樣能保留全部實測時約 96% 的節省；完全不量只保留約 59%。"
                : ", the model estimates the rest. Across 25 real shops this kept about 96% of the saving of measuring everything; measuring nothing kept about 59%."}
            </span>
          </p>
          <div className="mt-2 space-y-1.5">
            {notes.measureFirst.map((m) => {
              const why =
                m.reason === "unknown-type"
                  ? isZh
                    ? " · 類型未知"
                    : " · unknown type"
                  : m.reason === "few-neighbours"
                    ? isZh
                      ? " · 同類資料少"
                      : " · few similar products"
                    : "";
              return (
                <div key={m.sku} className="grid grid-cols-1 items-center gap-1 sm:grid-cols-[minmax(0,1fr)_auto]">
                  <div className="min-w-0 truncate text-ink" title={m.sku}>
                    <span className="font-mono">{m.sku}</span>
                    <span className="text-steel">
                      {" "}
                      {isZh ? `${m.units} 件` : `${m.units} ${m.units === 1 ? "unit" : "units"}`}
                      {why}
                      {m.measured ? (isZh ? " · 已用實測" : " · measured") : ""}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    {AXES.map((a) => (
                      <input
                        key={a}
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        placeholder={a.toUpperCase()}
                        aria-label={`${m.sku} ${a === "l" ? "length" : a === "w" ? "width" : "height"} (${unit})`}
                        value={rows[m.sku]?.[a] ?? ""}
                        maxLength={6}
                        onChange={(e) => {
                          const v = e.target.value;
                          setRows((prev) => ({
                            ...prev,
                            [m.sku]: { ...(prev[m.sku] ?? { l: "", w: "", h: "" }), [a]: v },
                          }));
                        }}
                        className="h-8 w-14 rounded-lg border border-hairline bg-stone px-1.5 text-center font-mono text-xs text-ink focus:border-cobalt focus:outline-none"
                      />
                    ))}
                    <span className="w-5 text-steel">{unit}</span>
                  </div>
                </div>
              );
            })}
          </div>
          {error && (
            <p className="mt-1.5 text-coral" role="alert">
              {error}
            </p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={apply}
              disabled={applying}
              data-testid="apply-measured"
              className="inline-flex min-h-[32px] items-center rounded-lg bg-ink px-3 text-xs font-medium text-sheet transition-opacity hover:opacity-90 disabled:cursor-wait disabled:opacity-60"
            >
              {applying
                ? isZh
                  ? "重新計算中…"
                  : "Re-running…"
                : isZh
                  ? "用實測尺寸重新計算"
                  : "Re-run with measured sizes"}
            </button>
            <span className="text-steel">
              {measuredCount > 0
                ? isZh
                  ? `目前 ${measuredCount} 個用實測尺寸。`
                  : `${measuredCount} measured now.`
                : isZh
                  ? "留空的商品繼續用預估。"
                  : "Empty rows keep the estimate."}
            </span>
          </div>
        </div>
      )}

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
