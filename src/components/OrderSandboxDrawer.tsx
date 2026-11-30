"use client";

import React from "react";
import {
  CheckCircle2,
  Plus,
  Shuffle,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { Order, OrderItem, PackedCarton } from "@/engine/types";
import { verifyCartonGeometry } from "@/engine/geometryVerifier";
import { STUDIO_ITEM_PALETTE as ITEM_PALETTE } from "@/components/studioPalette";
import { Locale } from "@/i18n/translations";

interface OrderSandboxDrawerProps {
  order: Order;
  optimizedCarton: PackedCarton | undefined;
  visibleStep: number;
  onChangeVisibleStep: (step: number) => void;
  highlightedIndex: number | null;
  onHoverItem: (idx: number | null) => void;
  onUpdateCustomOrder: (items: OrderItem[]) => void;
  onDrawRealOlistOrder: () => void;
  hasRealOlistOrders: boolean;
  locale: Locale;
}

export function OrderSandboxDrawer({
  order,
  optimizedCarton,
  visibleStep,
  onChangeVisibleStep,
  highlightedIndex,
  onHoverItem,
  onUpdateCustomOrder,
  onDrawRealOlistOrder,
  hasRealOlistOrders,
  locale,
}: OrderSandboxDrawerProps) {
  const [editorOpen, setEditorOpen] = React.useState(false);
  const isZh = locale === "zh-TW";

  const placements = optimizedCarton?.placements ?? [];
  const totalSteps = Math.max(1, placements.length);
  const geoCheck = React.useMemo(
    () => (optimizedCarton ? verifyCartonGeometry(optimizedCarton) : null),
    [optimizedCarton]
  );

  const handleFieldChange = (
    idx: number,
    field: "lIn" | "wIn" | "hIn" | "weightLb",
    raw: string
  ) => {
    const val = Math.max(0.5, Math.min(24, parseFloat(raw) || 1));
    const next = order.items.map((it, i) =>
      i === idx ? { ...it, [field]: val } : it
    );
    onUpdateCustomOrder(next);
  };

  const handleAddItem = () => {
    if (order.items.length >= 6) return;
    const next: OrderItem[] = [
      ...order.items,
      {
        sku: `CUSTOM-ITEM-${order.items.length + 1}`,
        category: "housewares",
        lIn: 5,
        wIn: 4,
        hIn: 3,
        weightLb: 0.8,
      },
    ];
    onUpdateCustomOrder(next);
  };

  const handleRemoveItem = (idx: number) => {
    if (order.items.length <= 1) return;
    onUpdateCustomOrder(order.items.filter((_, i) => i !== idx));
  };

  return (
    <div className="studio-card overflow-hidden no-print">
      {/* Top Row: Step-by-Step Scrubber + Geometry Badge + Sandbox Actions */}
      <div className="flex flex-col justify-between gap-4 px-5 py-4 lg:flex-row lg:items-center">
        {/* Packing Step Scrubber */}
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold text-ink">
              {isZh ? "逐件裝箱步驟" : "Packing Step"}
            </span>
            <input
              type="range"
              min={1}
              max={totalSteps}
              step={1}
              value={Math.min(visibleStep, totalSteps)}
              onChange={(e) => onChangeVisibleStep(Number(e.target.value))}
              className="studio-range w-28 sm:w-36"
            />
            <span className="font-mono text-xs font-semibold text-cobalt tabular-nums">
              {Math.min(visibleStep, totalSteps)} / {totalSteps}
            </span>
          </div>

          {geoCheck && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] font-medium ${
                geoCheck.valid
                  ? "border-sage-border bg-sage-soft text-sage"
                  : "border-coral-border bg-coral-soft text-coral"
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {geoCheck.valid
                ? isZh
                  ? "幾何驗證：0 穿模 · 0 越界 · 100% 支撐"
                  : "Verified: 0 overlaps · 0 OOB · 100% supported"
                : "Geometry check warning"}
            </span>
          )}
        </div>

        {/* Interactive Actions: Random Real Olist Order + Edit Custom Items */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!hasRealOlistOrders}
            onClick={onDrawRealOlistOrder}
            className="flex min-h-[36px] items-center gap-1.5 rounded-xl border border-hairline bg-sheet px-3.5 text-xs font-medium text-ink shadow-xs transition-all hover:border-cobalt-border hover:bg-cobalt-soft hover:text-cobalt disabled:opacity-40"
          >
            <Shuffle className="h-3.5 w-3.5 text-cobalt" />
            <span>
              {isZh ? "隨機抽一筆真實 Olist 訂單" : "Try Random Real Olist Order"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setEditorOpen((v) => !v)}
            className={`flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-medium transition-all ${
              editorOpen
                ? "border-cobalt-border bg-cobalt-soft text-cobalt"
                : "border-hairline bg-stone text-slate hover:text-ink"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>
              {isZh ? "自訂商品尺寸" : "Edit / Build Custom Order"}
            </span>
          </button>
        </div>
      </div>

      {/* Interactive Item Legend (hover any item to highlight it in BOTH 3D boxes!) */}
      {placements.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-t border-hairline bg-stone/70 px-5 py-3">
          <span className="mr-1 text-[11px] font-medium text-steel">
            {isZh
              ? `目前訂單 ${order.orderId}（移到商品上可高亮 3D 位置）：`
              : `Order ${order.orderId} (hover item to highlight in 3D):`}
          </span>
          {placements.map((p, idx) => {
            const color = ITEM_PALETTE[idx % ITEM_PALETTE.length];
            const active = highlightedIndex === idx;
            return (
              <button
                key={`${p.sku}-${idx}`}
                type="button"
                onMouseEnter={() => onHoverItem(idx)}
                onMouseLeave={() => onHoverItem(null)}
                onClick={() => onHoverItem(active ? null : idx)}
                className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1 font-mono text-[11px] transition-all ${
                  active
                    ? "border-ink bg-sheet text-ink shadow-xs"
                    : "border-hairline bg-sheet/80 text-slate hover:border-hairline-strong hover:text-ink"
                }`}
              >
                <span
                  className="h-2.5 w-2.5 rounded-xs"
                  style={{ backgroundColor: color }}
                />
                <span className="font-semibold text-ink">#{p.stepOrder}</span>
                <span>
                  {p.origLIn}×{p.origWIn}×{p.origHIn}&quot;
                </span>
                <span className="text-steel">
                  ({p.stackedOnIndex === -1
                    ? isZh
                      ? "置底"
                      : "Floor"
                    : isZh
                      ? `疊於 #${p.stackedOnIndex + 1}`
                      : `On #${p.stackedOnIndex + 1}`}
                  )
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Collapsible Custom Order Sandbox Editor */}
      {editorOpen && (
        <div className="border-t border-hairline bg-sheet px-5 py-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-semibold text-ink">
              {isZh
                ? "直接修改商品長寬高（吋）與重量（磅），3D 紙箱即時重算"
                : "Edit item dimensions (in) & weight (lb) to see live 3D re-packing"}
            </span>
            <button
              type="button"
              disabled={order.items.length >= 6}
              onClick={handleAddItem}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-cobalt-border bg-cobalt-soft px-3 text-xs font-medium text-cobalt hover:bg-cobalt hover:text-white disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{isZh ? "新增商品" : "Add Item"}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {order.items.map((it, idx) => (
              <div
                key={`${it.sku}-${idx}`}
                className="flex items-center justify-between gap-2 rounded-xl border border-hairline bg-stone p-3"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-xs"
                      style={{
                        backgroundColor:
                          ITEM_PALETTE[idx % ITEM_PALETTE.length],
                      }}
                    />
                    <span className="truncate font-mono text-[11px] font-semibold text-ink">
                      {it.sku}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 font-mono text-[11px]">
                    {(
                      [
                        { key: "lIn", label: "L" },
                        { key: "wIn", label: "W" },
                        { key: "hIn", label: "H" },
                        { key: "weightLb", label: "lb" },
                      ] as const
                    ).map((f) => (
                      <label key={f.key} className="block">
                        <span className="block text-[10px] text-steel">
                          {f.label}
                        </span>
                        <input
                          type="number"
                          min={0.5}
                          max={24}
                          step={0.5}
                          value={it[f.key]}
                          onChange={(e) =>
                            handleFieldChange(idx, f.key, e.target.value)
                          }
                          className="mt-0.5 w-full rounded-md border border-hairline bg-sheet px-1.5 py-1 text-xs text-ink focus:border-cobalt focus:outline-none"
                        />
                      </label>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={order.items.length <= 1}
                  onClick={() => handleRemoveItem(idx)}
                  aria-label="Remove item"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-steel hover:bg-coral-soft hover:text-coral disabled:opacity-30"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
