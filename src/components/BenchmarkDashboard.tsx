"use client";

import { formatDims, useMarket, useShowMoney } from "@/lib/market";

import React from "react";
import dynamic from "next/dynamic";
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { ArrowRight, Box, Cpu, Download, FileSpreadsheet, Recycle } from "lucide-react";
import { ImpactDelta, PackingOptions, ParetoPoint } from "@/engine/types";
import { SuiteOptimizationOutput } from "@/engine/suiteOptimizer";
import {
  CONSERVATIVE_SAVINGS_FACTOR,
  wastePerThousandOrders,
} from "@/engine/impactCalculator";
import {
  computeOuterDims,
  evaluateBoardMetrics,
} from "@/engine/corrugatedPhysics";
import { generateFefco0201Dxf } from "@/engine/dxfGenerator";
import { Dictionary, Locale } from "@/i18n/translations";
import { SensitivityMatrixCard } from "@/components/SensitivityMatrixCard";

const SQM_PER_SQFT = 0.09290304;

/** Signed one-decimal change: −49.9% / +0.3%, rounded once (same as README and the benchmark) */
const formatChangePct = (fraction: number) =>
  `${fraction <= 0 ? "−" : "+"}${Math.abs(fraction * 100).toFixed(1)}%`;

const PalletCanvas3D = dynamic(
  () =>
    import("@/components/PalletCanvas3D").then((mod) => mod.PalletCanvas3D),
  {
    ssr: false,
    loading: () => (
      <div className="h-[290px] w-full animate-pulse rounded-2xl bg-stage" />
    ),
  }
);

interface BenchmarkDashboardProps {
  output: SuiteOptimizationOutput | null;
  impact: ImpactDelta | null;
  options: PackingOptions;
  annualVolume: number;
  datasetLabel: string;
  isLoading: boolean;
  onSelectPadding: (cm: number) => void;
  onInspectOrderIn3D: (orderId: string) => void;
  onGoStep3: () => void;
  locale: Locale;
  t: Dictionary;
}

export function BenchmarkDashboard({
  output,
  impact,
  options,
  annualVolume,
  datasetLabel,
  isLoading,
  onSelectPadding,
  onInspectOrderIn3D,
  onGoStep3,
  locale,
  t,
}: BenchmarkDashboardProps) {
  const showMoney = useShowMoney();
  const market = useMarket();
  const isEu = market === "eu";
  const isZh = locale === "zh-TW";
  const paretoData = React.useMemo(() => {
    if (!output) return [];
    return output.paretoFrontier.map((pt: ParetoPoint) => ({
      k: `${pt.k}`,
      wasteSavedKg: Math.round(pt.impactVsBaseline.totalPhysicalWasteSavedKg),
      ppwrPct: Number((pt.metrics.ppwrComplianceRate * 100).toFixed(1)),
    }));
  }, [output]);

  const handleDownloadBoxDxf = (
    boxId: string,
    inner: { l: number; w: number; h: number },
    scoreHeightsIn: number[] = []
  ) => {
    const dxf = generateFefco0201Dxf(inner, undefined, scoreHeightsIn, isEu ? "mm" : "in");
    const blob = new Blob([dxf], { type: "application/dxf" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const mm = (v: number) => Math.round(v * 25.4);
    a.download = isEu
      ? `boxsuite-${boxId}-${mm(inner.l)}x${mm(inner.w)}x${mm(inner.h)}mm.dxf`
      : `boxsuite-${boxId}-${inner.l}x${inner.w}x${inner.h}.dxf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadProcurementCsv = () => {
    if (!output) return;
    const packed = Math.max(1, output.optimizedMetrics.packedCount);
    // Cartons per 1,000 orders (split shipments can use >1 carton per order)
    const perThousand = (count: number) => Math.round((count / packed) * 1000);
    // EU: metric sizes and board area, no carrier-billed (US inch round-up) columns
    const header = isEu
      ? "box_id,inner_l_mm,inner_w_mm,inner_h_mm,board_grade,is_multi_depth,order_count,order_share_pct,blank_area_m2,tare_weight_kg,boxes_per_1000_orders,annual_qty_at_volume,size_type"
      : "box_id,inner_l_in,inner_w_in,inner_h_in,billed_l_in,billed_w_in,billed_h_in,board_grade,is_multi_depth,order_count,order_share_pct,blank_area_sqft,tare_weight_kg,boxes_per_1000_orders,annual_qty_at_volume,size_type";
    const lines = output.optimizedSuite.map((box) => {
      const count = output.optimizedMetrics.boxUsage[box.id] ?? 0;
      const share =
        output.optimizedMetrics.packedCount > 0
          ? ((count / output.optimizedMetrics.packedCount) * 100).toFixed(2)
          : "0.00";
      const od = computeOuterDims(
        box.innerDims,
        box.boardGrade,
        options.includeBulgeTolerance
      );
      const bm = evaluateBoardMetrics(
        box.innerDims,
        box.boardGrade,
        5,
        options.includeBulgeTolerance
      );
      const mm = (v: number) => Math.round(v * 25.4);
      if (isEu) {
        return [
          box.id,
          mm(box.innerDims.l),
          mm(box.innerDims.w),
          mm(box.innerDims.h),
          box.boardGrade,
          box.isMultiDepth ? "yes" : "no",
          count,
          share,
          (bm.blankAreaSqFt * SQM_PER_SQFT).toFixed(4),
          bm.tareWeightKg.toFixed(3),
          perThousand(count),
          Math.ceil((perThousand(count) / 1000) * annualVolume),
          "standard_stock",
        ].join(",");
      }
      return [
        box.id,
        box.innerDims.l,
        box.innerDims.w,
        box.innerDims.h,
        Math.ceil(od.l),
        Math.ceil(od.w),
        Math.ceil(od.h),
        box.boardGrade,
        box.isMultiDepth ? "yes" : "no",
        count,
        share,
        bm.blankAreaSqFt.toFixed(3),
        bm.tareWeightKg.toFixed(3),
        perThousand(count),
        Math.ceil((perThousand(count) / 1000) * annualVolume),
        // DIM-safe insets are non-stock sizes: quote MOQ and unit price before ordering
        box.isDimSafe ? "custom_dim_safe_quote_moq" : "standard_stock",
      ].join(",");
    });
    const blob = new Blob([[header, ...lines].join("\n")], {
      type: "text/csv",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `boxsuite-procurement-plan-K${output.optimizedSuite.length}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Top real audited orders where BoxSuite achieved biggest empty-space & cost wins
  const auditedWins = React.useMemo(() => {
    if (!output) return [];
    const baseById = new Map(
      output.sampleResultsBaseline.map((r) => [r.orderId, r])
    );
    return output.sampleResultsOptimized
      .map((opt) => {
        const base = baseById.get(opt.orderId);
        if (!base || !base.success || !opt.success) return null;
        return {
          orderId: opt.orderId,
          baseEmptyPct: base.maxEmptySpaceRatio * 100,
          optEmptyPct: opt.maxEmptySpaceRatio * 100,
          optBoxId: opt.cartons[0]?.boxSpec.id ?? "-",
          ppwrPass: opt.ppwrCompliant,
          savedUsd: base.totalCostUsd - opt.totalCostUsd,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      // EU: rank by the empty-space drop (no money); US: by the saving
      .sort((a, b) =>
        isEu
          ? b.baseEmptyPct - b.optEmptyPct - (a.baseEmptyPct - a.optEmptyPct)
          : b.savedUsd - a.savedUsd
      )
      .slice(0, 6);
  }, [output, isEu]);

  const perThousand = React.useMemo(
    () =>
      output
        ? wastePerThousandOrders(output.baselineMetrics, output.optimizedMetrics)
        : null,
    [output]
  );

  return (
    <div className="space-y-6">
      {/* Headline: waste per 1,000 orders, measured directly on the replayed real orders */}
      {perThousand && !isLoading && (
        <div
          className="studio-card px-5 py-4"
          data-testid="per-thousand-receipt"
        >
          <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] font-semibold tracking-wider text-sage uppercase">
            <Recycle className="h-3.5 w-3.5" />
            {isZh
              ? `每出貨 1,000 單 · 實測 ${perThousand.measuredOrders.toLocaleString()} 筆訂單（${datasetLabel}）`
              : datasetLabel.startsWith("Shopify")
                ? `Per 1,000 orders shipped · ML-estimated sizes on ${perThousand.measuredOrders.toLocaleString()} orders (${datasetLabel})`
                : `Per 1,000 orders shipped · measured on ${perThousand.measuredOrders.toLocaleString()} orders (${datasetLabel})`}
          </div>
          <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              {
                label: isZh ? "瓦楞紙板" : "Cardboard",
                before: perThousand.baselineBoardKg,
                after: perThousand.optimizedBoardKg,
                unit: "kg",
              },
              {
                label: isZh ? "塑膠氣泡袋 (LDPE，若以氣泡袋填滿)" : "Plastic air pillows (LDPE, if void is filled with pillows)",
                before: perThousand.baselineLdpeKg,
                after: perThousand.optimizedLdpeKg,
                unit: "kg",
              },
              {
                label: isZh ? "空箱率 ≤50% 的訂單" : "Orders ≤50% empty space",
                before: perThousand.baselinePpwrRate * 100,
                after: perThousand.optimizedPpwrRate * 100,
                unit: "%",
              },
            ].map((m) => (
              <div key={m.label}>
                <div className="text-xs text-slate">{m.label}</div>
                <div className="mt-0.5 flex items-baseline gap-1.5 font-mono tabular-nums">
                  <span className="text-sm text-steel line-through decoration-coral/60">
                    {m.before.toFixed(1)}
                  </span>
                  <ArrowRight className="h-3 w-3 self-center text-steel" />
                  <span className="text-xl font-bold text-ink">
                    {m.after.toFixed(1)}
                  </span>
                  <span className="text-xs text-steel">{m.unit}</span>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-2 text-[11px] text-steel">
            {isZh
              ? `對比 ${output!.baselineSuite.length} 款假設的現貨箱（同樣可用紙袋與斜放，只差尺寸與多段高度），包材總重${perThousand.totalReductionPct >= 0 ? "減少" : "增加"} ${Math.abs(perThousand.totalReductionPct * 100).toFixed(1)}%；仍有 ${(100 - perThousand.optimizedPpwrRate * 100).toFixed(1)}% 訂單超過 2030 上限（增加箱型、讓堅固單品原包裝出貨可再改善）。只比較兩邊都裝得下的訂單；年度數字依年出貨量 ${annualVolume.toLocaleString()} 單推算。`
              : `vs. ${output!.baselineSuite.length} assumed stock boxes packed with the same mailers and diagonal placement (only the sizes and multi-depth differ): ${Math.abs(perThousand.totalReductionPct * 100).toFixed(1)}% ${perThousand.totalReductionPct >= 0 ? "less" : "more"} packaging by mass, yet ${(100 - perThousand.optimizedPpwrRate * 100).toFixed(1)}% of orders are still over the 2030 cap (more box sizes and shipping sturdy single items in their own packaging close more of the gap). Only orders both sets can pack are compared; yearly figures are projected to ${annualVolume.toLocaleString()} orders/yr.`}
          </div>
          {perThousand.measuredOrders < 200 && (
            <div
              role="note"
              data-testid="small-sample-warning"
              className="mt-2 rounded-lg border border-coral-border bg-coral-soft px-3 py-1.5 text-[11px] text-coral"
            >
              {isZh
                ? `只有 ${perThousand.measuredOrders} 筆訂單：樣本太小，以下年度推算僅供示意，請匯入至少數百筆訂單。`
                : `Only ${perThousand.measuredOrders} orders: too few for reliable figures. The yearly projections below are illustrative; import at least a few hundred orders.`}
            </div>
          )}
        </div>
      )}

      {/* Unified 4-Metric Savings Strip; dimmed when the sample is too small to project a year */}
      <div
        className={`studio-card grid grid-cols-1 divide-y divide-hairline sm:divide-x sm:divide-y-0 ${
          showMoney ? "sm:grid-cols-2 xl:grid-cols-4" : "sm:grid-cols-3"
        } ${
          perThousand && perThousand.measuredOrders < 200 ? "opacity-45" : ""
        }`}
        aria-label={perThousand && perThousand.measuredOrders < 200 ? "Illustrative only: sample too small" : undefined}
      >
        <div className="p-5">
          <div className="text-xs font-medium text-slate">
            {t.step2.kpiWaste}
          </div>
          {isLoading || !impact ? (
            <div className="mt-2 h-7 w-28 animate-pulse rounded-lg bg-mist" />
          ) : (
            <>
              <div className="mt-1.5 font-mono text-2xl font-bold text-ink tabular-nums">
                {Math.round(impact.totalPhysicalWasteSavedKg).toLocaleString()}{" "}
                <span className="text-xs font-medium text-steel">kg</span>
              </div>
              <div className="mt-1 font-mono text-[11px] text-steel tabular-nums">
                {Math.round(impact.boardSavedKg).toLocaleString()} kg{" "}
                {t.step2.boardWord} +{" "}
                {Math.round(impact.ldpeSavedKg).toLocaleString()} kg LDPE
              </div>
              {perThousand && perThousand.baselineLdpeKg > 0 && (
                <div className="mt-1.5 inline-flex rounded-md border border-sage-border bg-sage-soft px-2 py-0.5 font-mono text-[11px] font-semibold text-sage tabular-nums">
                  {isZh ? "塑膠氣泡袋 " : "Plastic air pillows "}
                  {formatChangePct(perThousand.optimizedLdpeKg / perThousand.baselineLdpeKg - 1)}
                </div>
              )}
            </>
          )}
        </div>

        {/* Waste first, then the EU cap; money comes last and smallest (it is the adoption incentive, not the goal) */}
        <div className="p-5">
          <div className="text-xs font-medium text-slate">
            {t.step2.kpiEuRule}
          </div>
          {isLoading || !output || !impact ? (
            <div className="mt-2 h-7 w-28 animate-pulse rounded-lg bg-mist" />
          ) : (
            <>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="font-mono text-2xl font-bold text-sage tabular-nums">
                  {(
                    output.optimizedMetrics.ppwrComplianceRate * 100
                  ).toFixed(1)}
                  %
                </span>
                <span className="font-mono text-xs font-semibold text-sage tabular-nums">
                  +{impact.ppwrComplianceGainPp.toFixed(1)} pp
                </span>
              </div>
              <div className="mt-1 font-mono text-[11px] text-steel tabular-nums">
                {t.step2.kpiBaseline}:{" "}
                {(output.baselineMetrics.ppwrComplianceRate * 100).toFixed(1)}% →{" "}
                {(output.optimizedMetrics.ppwrComplianceRate * 100).toFixed(1)}%
              </div>
            </>
          )}
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate">{t.step2.kpiCo2}</div>
          {isLoading || !impact ? (
            <div className="mt-2 h-7 w-28 animate-pulse rounded-lg bg-mist" />
          ) : (
            <>
              {/* Headline: materials only (least uncertain); freight is a separate estimate */}
              <div className="mt-1.5 font-mono text-2xl font-bold text-sage tabular-nums">
                {(impact.corrugatedCo2eSavedMT + impact.ldpeCo2eSavedMT).toFixed(1)}{" "}
                <span className="text-xs font-medium text-steel">
                  {isZh ? "噸 CO₂e（材料）" : "t CO₂e (materials)"}
                  <span className="block text-[10px] font-normal text-steel">
                    {isEu ? t.step2.kpiCo2SubEu : t.step2.kpiCo2Sub}
                  </span>
                </span>
              </div>
              <div className="mt-1 font-mono text-[11px] text-steel tabular-nums">
                {isZh ? "另貨運上限估計 ≤" : "+ freight upper bound ≤"}
                {impact.freightScope3Co2eSavedMT.toFixed(1)}&nbsp;t
              </div>
            </>
          )}
        </div>

        {/* EU mode: no money card at all (the US rate model does not apply) */}
        {showMoney && (
        <div className="p-5">
          <div className="text-xs font-medium text-slate">
            {t.step2.kpiMoney}
          </div>
          {isLoading || !impact ? (
            <div className="mt-2 h-7 w-28 animate-pulse rounded-lg bg-mist" />
          ) : (
            <>
              <>
              <div className="mt-1.5 font-mono text-lg font-semibold text-slate tabular-nums">
                ${(output?.savingPerOrderUsd.median ?? 0).toFixed(2)}
                <span className="ml-1 text-xs font-normal text-steel">{isZh ? "／典型單筆" : "/ typical order"}</span>
              </div>
              <div className="mt-1 font-mono text-[11px] leading-relaxed text-steel tabular-nums">
                {isZh
                  ? `${((output?.savingPerOrderUsd.shareMoreExpensive ?? 0) * 100).toFixed(1)}% 的訂單會變貴；明細見下方`
                  : `${((output?.savingPerOrderUsd.shareMoreExpensive ?? 0) * 100).toFixed(1)}% of orders cost more; details below`}
              </div>
              </>
            </>
          )}
        </div>
        )}

      </div>

      {/* Unit economics per order (no tooling: RSC stock/custom sizes need no cutting die) */}
      {showMoney && output && impact && (() => {
        const perOrder = (m: typeof output.baselineMetrics) =>
          m.totalCostUsd / Math.max(1, m.packedCount);
        const baseCost = perOrder(output.baselineMetrics);
        const optCost = perOrder(output.optimizedMetrics);
        const saved = baseCost - optCost;
        const med = output.medianCostPerOrderUsd;
        const medSaved = output.savingPerOrderUsd.median;
        const extraSizes = Math.max(
          0,
          output.optimizedSuite.length - output.baselineSuite.length
        );
        return (
          <div className="studio-card flex flex-wrap items-center justify-between gap-4 px-5 py-3.5">
            <div className="max-w-xl">
              <div className="font-mono text-[10px] font-semibold tracking-wider text-cobalt uppercase">
                {isZh ? "每單成本中位數（運費＋包材）" : "Median cost per order (shipping + packaging)"}
              </div>
              <div className="mt-0.5 text-xs text-slate">
                {isZh
                  ? `以 Zone 5 地面運費近似（校準至 UPS 2027 最低收費 $12.70）× ${options.carrierRateDiscount} 計算；大客戶合約價會讓差額縮小，所以另列 ${Math.round(CONSERVATIVE_SAVINGS_FACTOR * 100)}% 保守值。多備 ${extraSizes} 種箱型。平均值（大件拉高）：$${baseCost.toFixed(2)} → $${optCost.toFixed(2)}，省 $${saved.toFixed(2)}。`
                  : `Zone-5 ground rate approximation (calibrated to the UPS 2027 $12.70 minimum) × ${options.carrierRateDiscount}; deeper negotiated contracts shrink the gap, so a ${Math.round(CONSERVATIVE_SAVINGS_FACTOR * 100)}% conservative value is shown too. Stocks ${extraSizes} more box size${extraSizes === 1 ? "" : "s"}. Mean (pulled up by large parcels): $${baseCost.toFixed(2)} → $${optCost.toFixed(2)}, saves $${saved.toFixed(2)}.`}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
              <span className="rounded-lg border border-hairline bg-stone px-2.5 py-1 text-ink">
                ${med.baseline.toFixed(2)} → <strong>${med.optimized.toFixed(2)}</strong>
              </span>
              <span className="rounded-lg border border-sage-border bg-sage-soft px-2.5 py-1 font-semibold text-sage">
                {isZh ? "每單省（中位數）" : "Median saves"} ${medSaved.toFixed(2)}
              </span>
              <span className="rounded-lg border border-hairline bg-stone px-2.5 py-1 text-slate">
                {isZh ? "保守" : "Conservative"} $
                {(medSaved * CONSERVATIVE_SAVINGS_FACTOR).toFixed(2)}
              </span>
            </div>
          </div>
        );
      })()}

      {/* Recommended Box Sizes Table */}
      <div className="studio-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-6 py-4">
          <div>
            <h2 className="text-sm font-semibold text-ink">
              {t.step2.boxesTableTitle}
            </h2>
            <p className="mt-0.5 text-xs text-slate">
              {t.step2.boxesTableSub}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {output?.telemetry && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-stone px-3 py-1 font-mono text-[11px] text-slate">
                <Cpu className="h-3 w-3 text-cobalt" />
                {output.telemetry.ordersEvaluated.toLocaleString()}{" "}
                {isZh ? "單" : "orders"} · {output.telemetry.elapsedMs}ms · SA{" "}
                {output.telemetry.saIterations}
              </span>
            )}
            <button
              type="button"
              disabled={!output}
              onClick={handleDownloadProcurementCsv}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-xl border border-hairline bg-sheet px-3 py-1 text-xs font-medium text-ink shadow-xs hover:border-cobalt-border hover:bg-cobalt-soft hover:text-cobalt disabled:opacity-40 no-print"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-cobalt" />
              <span>{isZh ? "匯出採購清單 .CSV" : "Export Spec .CSV"}</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-hairline bg-stone font-mono text-[11px] text-steel uppercase">
                <th className="px-6 py-3">{t.step2.colSku}</th>
                <th className="px-4 py-3">{isEu ? t.step2.colInnerEu : t.step2.colInner}</th>
                {!isEu && <th className="px-4 py-3">{t.step2.colBilled}</th>}
                <th className="px-4 py-3">{t.step2.colUsage}</th>
                <th className="px-4 py-3">{t.step2.colBoard}</th>
                <th className="px-6 py-3 text-right no-print">
                  {t.step2.colCutFile}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {output?.optimizedSuite.map((box) => {
                const count = output.optimizedMetrics.boxUsage[box.id] ?? 0;
                const sharePct =
                  output.optimizedMetrics.packedCount > 0
                    ? (count / output.optimizedMetrics.packedCount) * 100
                    : 0;
                const od = computeOuterDims(
                  box.innerDims,
                  box.boardGrade,
                  options.includeBulgeTolerance
                );
                const billed = {
                  l: Math.ceil(od.l),
                  w: Math.ceil(od.w),
                  h: Math.ceil(od.h),
                };
                const bm = evaluateBoardMetrics(
                  box.innerDims,
                  box.boardGrade,
                  5,
                  options.includeBulgeTolerance
                );
                return (
                  <tr
                    key={box.id}
                    className="transition-colors hover:bg-stone/80"
                  >
                    <td className="px-6 py-3 font-mono font-semibold text-ink">
                      {box.id}
                      {box.isMultiDepth && (
                        <span className="ml-1.5 rounded-full bg-cobalt-soft px-2 py-0.5 text-[10px] font-semibold text-cobalt">
                          MD
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-ink tabular-nums">
                      {formatDims(box.innerDims, market)}
                    </td>
                    {!isEu && (
                      <td className="px-4 py-3 font-mono text-slate tabular-nums">
                        {billed.l}×{billed.w}×{billed.h}&quot;
                      </td>
                    )}
                    <td className="px-4 py-3 font-mono tabular-nums">
                      <div className="flex items-center gap-2.5">
                        <div className="h-1.5 w-16 overflow-hidden rounded-full bg-mist">
                          <div
                            className="h-full rounded-full bg-cobalt"
                            style={{ width: `${Math.min(100, sharePct)}%` }}
                          />
                        </div>
                        <span className="text-ink">
                          {sharePct.toFixed(1)}%
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate tabular-nums">
                      {isEu
                        ? `${(bm.blankAreaSqFt * SQM_PER_SQFT).toFixed(3)} m²`
                        : `${bm.blankAreaSqFt.toFixed(2)} ft²`}
                    </td>
                    <td className="px-6 py-3 text-right no-print">
                      <button
                        type="button"
                        onClick={() =>
                          handleDownloadBoxDxf(box.id, box.innerDims, box.scoreHeightsIn)
                        }
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-hairline bg-sheet px-2.5 py-1 font-mono text-[11px] font-medium text-ink shadow-xs transition-all hover:border-cobalt-border hover:bg-cobalt-soft hover:text-cobalt"
                      >
                        <Download className="h-3 w-3" />
                        <span>{t.step2.dxfBtn}</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="border-t border-hairline bg-stone px-6 py-2.5 font-mono text-[11px] text-steel">
          {t.step2.splitNote}
        </div>
      </div>

      {/* Pareto Chart + CO2 Source Breakdown */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="studio-card p-6 xl:col-span-7">
          <h3 className="text-sm font-semibold text-ink">
            {t.step2.chartTitle}
          </h3>
          <p className="mt-0.5 text-xs text-slate">{t.step2.chartSub}</p>
          {isLoading || !output ? (
            <div className="mt-4 h-[250px] w-full animate-pulse rounded-xl bg-mist" />
          ) : (
            <div className="mt-3 h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={paretoData}
                  margin={{ top: 6, right: 12, left: 0, bottom: 6 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis
                    dataKey="k"
                    tick={{ fontSize: 11, fill: "#64748B" }}
                  />
                  <YAxis
                    yAxisId="left"
                    tick={{ fontSize: 11, fill: "#64748B" }}
                    tickFormatter={(v) => `${(v / 1000).toFixed(1)}t`}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    domain={[0, 100]}
                    tick={{ fontSize: 11, fill: "#059669" }}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#FFFFFF",
                      borderColor: "#E2E8F0",
                      borderRadius: "10px",
                      fontSize: "12px",
                      boxShadow: "0 4px 12px rgba(15,23,42,0.08)",
                    }}
                  />
                  <Legend
                    verticalAlign="top"
                    height={30}
                    wrapperStyle={{ fontSize: "11px" }}
                  />
                  <Bar
                    yAxisId="left"
                    dataKey="wasteSavedKg"
                    name={t.step2.chartWaste}
                    fill="#2563EB"
                    fillOpacity={0.88}
                    radius={[5, 5, 0, 0]}
                    maxBarSize={32}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="ppwrPct"
                    name={t.step2.chartEu}
                    stroke="#059669"
                    strokeWidth={2.4}
                    dot={{ r: 3.5, fill: "#059669" }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="studio-card flex flex-col justify-between p-6 xl:col-span-5">
          <div>
            <h3 className="text-sm font-semibold text-ink">
              {t.step2.ghgTitle}
            </h3>
            {isLoading || !impact ? (
              <div className="mt-4 space-y-3">
                <div className="h-8 animate-pulse rounded-lg bg-mist" />
                <div className="h-8 animate-pulse rounded-lg bg-mist" />
                <div className="h-8 animate-pulse rounded-lg bg-mist" />
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                {[
                  {
                    label: t.step2.ghgBoard,
                    val: impact.corrugatedCo2eSavedMT,
                    sub: `${Math.round(impact.boardSavedKg).toLocaleString()} kg`,
                    bar: "bg-kraft",
                  },
                  {
                    label: t.step2.ghgPlastic,
                    val: impact.ldpeCo2eSavedMT,
                    sub: `${Math.round(impact.ldpeSavedKg).toLocaleString()} kg`,
                    bar: "bg-cobalt",
                  },
                  {
                    label: t.step2.ghgTrucks,
                    val: impact.freightScope3Co2eSavedMT,
                    sub: isEu ? t.step2.ghgTruckSubEu : t.step2.ghgTruckSub,
                    bar: "bg-hairline-strong",
                    upperBound: true,
                  },
                ].map((r: { label: string; val: number; sub: string; bar: string; upperBound?: boolean }) => {
                  // Bars are relative to the materials total (the headline); the freight row
                  // is an upper-bound estimate shown on the same scale but not added to it.
                  const materialsTotal = impact.corrugatedCo2eSavedMT + impact.ldpeCo2eSavedMT;
                  const pct =
                    materialsTotal > 0 ? Math.min(100, (r.val / materialsTotal) * 100) : 0;
                  return (
                    <div key={r.label}>
                      <div className="mb-1.5 flex justify-between text-xs">
                        <span className="text-slate">{r.label}</span>
                        <span className="font-mono font-semibold text-ink tabular-nums">
                          {r.upperBound
                            ? `≤ ${r.val.toFixed(2)} t`
                            : `${r.val.toFixed(2)} t (${pct.toFixed(0)}%)`}
                        </span>
                      </div>
                      {r.upperBound ? (
                        <div className="h-2 w-full rounded-full border border-dashed border-hairline-strong" />
                      ) : (
                        <div className="h-2 w-full overflow-hidden rounded-full bg-mist">
                          <div
                            className={`h-full rounded-full ${r.bar}`}
                            style={{ width: `${Math.max(3, pct)}%` }}
                          />
                        </div>
                      )}
                      <div className="mt-1 text-right font-mono text-[10px] text-steel">
                        {r.sub}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onGoStep3}
            className="mt-6 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-ink px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-ink/90 active:translate-y-[1px] no-print"
          >
            <span>{t.step2.nextCta}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* 3D 48x40 Warehouse Pallet Load Comparison (actual most-used baseline vs most-used optimized carton) */}
      {output && output.optimizedSuite.length > 0 && (() => {
        const topBaseId = Object.entries(output.baselineMetrics.boxUsage).sort(
          (a, b) => b[1] - a[1]
        )[0]?.[0];
        const topOptId = Object.entries(output.optimizedMetrics.boxUsage).sort(
          (a, b) => b[1] - a[1]
        )[0]?.[0];
        const topBase =
          output.baselineSuite.find((b) => b.id === topBaseId) ??
          output.baselineSuite[1] ??
          output.baselineSuite[0];
        const topOpt =
          output.optimizedSuite.find((b) => b.id === topOptId) ??
          output.optimizedSuite[0];
        // Use effective cut-down median height for Multi-Depth boxes on pallet
        const optPalletDims =
          topOpt.isMultiDepth && topOpt.scoreHeightsIn?.length
            ? {
                l: topOpt.innerDims.l,
                w: topOpt.innerDims.w,
                h: topOpt.scoreHeightsIn[
                  Math.floor(topOpt.scoreHeightsIn.length / 2)
                ],
              }
            : topOpt.innerDims;

        return (
          <PalletCanvas3D
            baselineBoxIn={topBase.innerDims}
            optimizedBoxIn={optPalletDims}
            baselineFt3PerOrder={
              output.baselineMetrics.totalOuterVolumeFt3 /
              Math.max(1, output.baselineMetrics.packedCount)
            }
            optimizedFt3PerOrder={
              output.optimizedMetrics.totalOuterVolumeFt3 /
              Math.max(1, output.optimizedMetrics.packedCount)
            }
            isZh={isZh}
            metric={isEu}
          />
        );
      })()}

      {/* 4-Tier Fragile-Padding Sensitivity Stress Test Matrix */}
      {output?.sensitivityMatrix && (
        <SensitivityMatrixCard
          rows={output.sensitivityMatrix}
          activePaddingCm={options.bufferPaddingCm}
          onSelectPadding={onSelectPadding}
          locale={locale}
        />
      )}

      {/* Click-to-3D Real Audited Order Inspector */}
      {auditedWins.length > 0 && (
        <div className="studio-card overflow-hidden no-print">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-6 py-4">
            <div className="flex items-center gap-2">
              <Box className="h-4 w-4 text-cobalt" />
              <div>
                <h3 className="text-sm font-semibold text-ink">
                  {isZh
                    ? "抽樣 25 筆訂單中省最多的幾筆：點選可在 3D 檢視"
                    : "Largest savings among 25 sampled orders: click a row to inspect in 3D"}
                </h3>
                <p className="mt-0.5 text-xs text-slate">
                  {isZh
                    ? "不只看平均值——點任何一筆真實訂單，立刻在 Step 1 旋轉檢視換箱前後 3D 裝箱結果。"
                    : "Don't just trust averages — click any real order below to open its exact 3D before/after packing."}
                </p>
              </div>
            </div>
            <span className="rounded-full border border-hairline bg-stone px-3 py-1 font-mono text-[11px] text-slate">
              {datasetLabel}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-hairline bg-stone font-mono text-[11px] text-steel uppercase">
                  <th className="px-6 py-2.5">
                    {isZh ? "真實訂單編號" : "Order ID"}
                  </th>
                  <th className="px-4 py-2.5">
                    {isZh ? "空箱率變化" : "Empty Air Change"}
                  </th>
                  <th className="px-4 py-2.5">
                    {isZh ? "指定紙箱" : "Assigned Box"}
                  </th>
                  {showMoney && (
                    <th className="px-4 py-2.5">
                      {isZh ? "單筆省費" : "Order Savings"}
                    </th>
                  )}
                  <th className="px-6 py-2.5 text-right">
                    {isZh ? "3D 檢視" : "3D Inspect"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {auditedWins.map((row) => (
                  <tr
                    key={row.orderId}
                    onClick={() => onInspectOrderIn3D(row.orderId)}
                    className="cursor-pointer transition-colors hover:bg-cobalt-soft/50"
                  >
                    <td className="px-6 py-3 font-mono font-semibold text-ink">
                      {row.orderId}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums">
                      <span className="text-coral">
                        {row.baseEmptyPct.toFixed(1)}%
                      </span>{" "}
                      →{" "}
                      <span className="font-semibold text-sage">
                        {row.optEmptyPct.toFixed(1)}%
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate">
                      {row.optBoxId}
                    </td>
                    {showMoney && (
                      <td className="px-4 py-3 font-mono font-semibold text-sage tabular-nums">
                        {row.savedUsd >= 0 ? "+" : ""}$
                        {row.savedUsd.toFixed(2)}
                      </td>
                    )}
                    <td className="px-6 py-3 text-right">
                      <span className="inline-flex items-center gap-1 rounded-lg border border-cobalt-border bg-cobalt-soft px-2.5 py-1 font-mono text-[11px] font-medium text-cobalt">
                        {isZh ? "開 3D 看" : "Inspect 3D"} →
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
