"use client";

import React from "react";
import {
  CheckCircle2,
  Plus,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from "lucide-react";
import { DimModel, predictDims } from "@/engine/dimensionPredictor";
import { Order, OrderItem, PackedCarton } from "@/engine/types";
import { verifyCartonGeometry } from "@/engine/geometryVerifier";
import { STUDIO_ITEM_PALETTE as ITEM_PALETTE } from "@/components/studioPalette";
import { Locale } from "@/i18n/translations";
import { formatDims, useMarket } from "@/lib/market";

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
  const market = useMarket();
  const isEu = market === "eu";
  const displayFactor = (field: "lIn" | "wIn" | "hIn" | "weightLb") =>
    isEu ? (field === "weightLb" ? 0.45359237 : 2.54) : 1;
  const [editorOpen, setEditorOpen] = React.useState(false);
  const isZh = locale === "zh-TW";

  const placements = optimizedCarton?.placements ?? [];
  const totalSteps = Math.max(1, placements.length);
  const geoCheck = React.useMemo(
    () => (optimizedCarton ? verifyCartonGeometry(optimizedCarton) : null),
    [optimizedCarton]
  );

  // ML dimension predictor: lazily loaded the first time the editor opens
  const [dimModel, setDimModel] = React.useState<DimModel | null>(null);
  const [modelState, setModelState] = React.useState<
    "idle" | "loading" | "ready" | "error"
  >("idle");
  // idx -> dims the model wrote; the badge shows only while the item still has those dims
  const [predicted, setPredicted] = React.useState<
    Map<number, { l: number; w: number; h: number }>
  >(() => new Map());
  // Explains any value the editor had to clamp, instead of changing it silently
  const [notice, setNotice] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!editorOpen || modelState !== "idle") return;
    setModelState("loading");
    fetch("/data/dim-model.json")
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<DimModel>;
      })
      .then((m) => {
        setDimModel(m);
        setModelState("ready");
      })
      .catch((err) => {
        console.warn("Dimension model failed to load:", err);
        setModelState("error");
      });
  }, [editorOpen, modelState]);

  const categories = React.useMemo(
    () => (dimModel ? Object.keys(dimModel.byCategory).sort() : []),
    [dimModel]
  );

  const clampDim = (v: number) => Math.max(0.5, Math.min(24, Math.round(v * 4) / 4));

  const handlePredictAll = () => {
    if (!dimModel) return;
    let clamped = false;
    const next = order.items.map((it) => {
      const p = predictDims(dimModel, it.category, it.weightLb, "median");
      const dims = [p.dims.l, p.dims.w, p.dims.h].map((v) => {
        const c = clampDim(v);
        if (Math.abs(c - v) > 0.13) clamped = true;
        return c;
      });
      return { ...it, lIn: dims[0], wIn: dims[1], hIn: dims[2] };
    });
    setNotice(
      clamped
        ? isZh
          ? isEu
            ? "部分預估值超出編輯器範圍（1.3–61 cm），已調整到最近的可用值。"
            : "部分預估值超出編輯器範圍（0.5–24 吋），已調整到最近的可用值。"
          : isEu
            ? "Some estimates fell outside the editor range (1.3–61 cm) and were adjusted to the nearest allowed value."
            : "Some estimates fell outside the editor range (0.5–24 in) and were adjusted to the nearest allowed value."
        : null
    );
    setPredicted(new Map(next.map((it, i) => [i, { l: it.lIn, w: it.wIn, h: it.hIn }])));
    onUpdateCustomOrder(next);
  };

  const handleCategoryChange = (idx: number, category: string) => {
    onUpdateCustomOrder(
      order.items.map((it, i) => (i === idx ? { ...it, category } : it))
    );
  };

  const handleFieldChange = (
    idx: number,
    field: "lIn" | "wIn" | "hIn" | "weightLb",
    raw: string
  ) => {
    // EU mode edits cm and kg; the engine works in inches and pounds
    const factor = displayFactor(field);
    const parsedDisplay = parseFloat(raw);
    const parsed = parsedDisplay / factor;
    const val = Math.max(0.5, Math.min(24, Number.isFinite(parsed) ? parsed : 1));
    const shown = (v: number) => Math.round(v * factor * 10) / 10;
    setNotice(
      Number.isFinite(parsed) && Math.abs(parsed - val) > 1e-9
        ? isZh
          ? `數值需介於 ${shown(0.5)} 與 ${shown(24)} 之間，已改為 ${shown(val)}。`
          : `Values must be between ${shown(0.5)} and ${shown(24)}; set to ${shown(val)}.`
        : null
    );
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
    setPredicted(new Map()); // indices shift after removal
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
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-xs font-medium ${
                geoCheck.valid
                  ? "border-sage-border bg-sage-soft text-sage"
                  : "border-coral-border bg-coral-soft text-coral"
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {geoCheck.valid
                ? isZh
                  ? "幾何驗證：0 穿模 · 0 越界 · 底面支撐皆 ≥60%"
                  : "Verified: 0 overlaps · 0 out of bounds · all items ≥60% supported"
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
          <span className="mr-1 text-xs font-medium text-steel">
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
                className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1 font-mono text-xs transition-all ${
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
                  {formatDims({ l: p.origLIn, w: p.origWIn, h: p.origHIn }, market)}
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
              {isEu
                ? isZh
                  ? "直接修改商品長寬高（cm）與重量（kg），3D 紙箱即時重算"
                  : "Edit item dimensions (cm) & weight (kg) to see live 3D re-packing"
                : isZh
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

          {/* ML: predict L×W×H from category + shipping weight */}
          <div
            className="mb-3 flex flex-col gap-2 rounded-xl border border-hairline bg-stone px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
            data-testid="dim-predictor"
          >
            <div className="text-xs leading-relaxed text-slate">
              <span className="font-semibold text-ink">
                {isZh ? "沒量過尺寸？" : "Never measured your products?"}
              </span>{" "}
              {isZh
                ? "選好類別、填入重量，用 8,500 筆真實 Olist 商品訓練的 kNN 模型預估長寬高。規劃箱組時，先量好最暢銷的幾件，其餘再用預估；實際打包前請實測。"
                : "Pick a category, enter the weight, and a kNN model trained on 8,500 real Olist products estimates L×W×H. To plan a box set, measure your best sellers and estimate the rest; measure before you pack."}
              {notice && (
                <span role="status" className="mt-1 block font-medium text-coral">
                  {notice}
                </span>
              )}
              {modelState === "error" && (
                <span className="ml-1 font-medium text-coral">
                  {isZh ? "模型載入失敗，請重新整理頁面。" : "Model failed to load — please reload the page."}
                </span>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                disabled={modelState !== "ready"}
                onClick={handlePredictAll}
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-cobalt-border bg-cobalt-soft px-3 text-xs font-medium text-cobalt hover:bg-cobalt hover:text-white disabled:opacity-40"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {modelState === "loading"
                  ? isZh
                    ? "載入模型中…"
                    : "Loading model…"
                  : isZh
                    ? "預估全部尺寸"
                    : "Predict all sizes"}
              </button>
            </div>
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
                    <span className="truncate font-mono text-xs font-semibold text-ink">
                      {it.sku}
                    </span>
                    {(() => {
                      const d = predicted.get(idx);
                      return d && d.l === it.lIn && d.w === it.wIn && d.h === it.hIn;
                    })() && (
                      <span className="shrink-0 rounded-full border border-cobalt-border bg-cobalt-soft px-1.5 py-px font-mono text-xs font-semibold text-cobalt">
                        {isZh ? "ML 預估" : "ML EST."}
                      </span>
                    )}
                  </div>
                  <select
                    aria-label={isZh ? "商品類別" : "Product category"}
                    value={it.category}
                    disabled={categories.length === 0}
                    onChange={(e) => handleCategoryChange(idx, e.target.value)}
                    className="w-full rounded-md border border-hairline bg-sheet px-1.5 py-1 font-mono text-xs text-ink focus:border-cobalt focus:outline-none disabled:opacity-60"
                  >
                    {(categories.includes(it.category)
                      ? categories
                      : [it.category, ...categories]
                    ).map((c) => (
                      <option key={c} value={c}>
                        {c.replace(/_/g, " ")}
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-4 gap-1.5 font-mono text-xs">
                    {(
                      [
                        { key: "lIn", label: "L" },
                        { key: "wIn", label: "W" },
                        { key: "hIn", label: "H" },
                        { key: "weightLb", label: isEu ? "kg" : "lb" },
                      ] as const
                    ).map((f) => (
                      <label key={f.key} className="block">
                        <span className="block text-xs text-steel">
                          {f.label}
                        </span>
                        <input
                          type="number"
                          min={isEu ? Math.round(0.5 * displayFactor(f.key) * 10) / 10 : 0.5}
                          max={isEu ? Math.round(24 * displayFactor(f.key) * 10) / 10 : 24}
                          step={isEu ? (f.key === "weightLb" ? 0.1 : 1) : 0.5}
                          value={isEu ? Math.round(it[f.key] * displayFactor(f.key) * 10) / 10 : it[f.key]}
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
