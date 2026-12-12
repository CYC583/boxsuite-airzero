"use client";

import { formatDims, useMarket, useShowMoney } from "@/lib/market";

import React from "react";
import dynamic from "next/dynamic";
import {
  ResponsiveContainer,
  BarChart,
  LineChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { ArrowRight, Box, ChevronDown, Download, FileSpreadsheet, Recycle } from "lucide-react";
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
  /** The "why search" comparison card, shown inside "More analysis" */
  searchComparison?: React.ReactNode;
  /** The loaded data is not the 10,000-order benchmark, so that line is shown as a reference */
  isReferenceBenchmark?: boolean;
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
  searchComparison,
  isReferenceBenchmark = false,
  locale,
  t,
}: BenchmarkDashboardProps) {
  // "More analysis" starts open, so the search comparison is seen without a click; closing it
  // unmounts the 3D pallet view and the comparison
  const [moreOpen, setMoreOpen] = React.useState(true);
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

  const headlineKpis = React.useMemo(() => {
    if (!perThousand || !output) return [];
    const baseTotal = perThousand.baselineBoardKg + perThousand.baselineLdpeKg;
    const optTotal = perThousand.optimizedBoardKg + perThousand.optimizedLdpeKg;
    const cut = perThousand.totalReductionPct;
    const kpis: Array<{ label: string; value: string; unit?: string; delta?: string; good?: boolean; sub: string }> = [
      {
        label: isZh ? "包材（紙板＋塑膠）" : "Packaging (cardboard + plastic)",
        value: optTotal.toFixed(0),
        unit: "kg",
        delta: `${cut >= 0 ? "−" : "+"}${Math.abs(cut * 100).toFixed(1)}%`,
        good: cut > 0,
        sub: isZh
          ? `原本 ${baseTotal.toFixed(0)} kg`
          : `was ${baseTotal.toFixed(0)} kg`,
      },
      {
        label: isZh ? "空箱率 ≤50% 的訂單" : "Orders ≤50% empty space",
        value: (perThousand.optimizedPpwrRate * 100).toFixed(1),
        unit: "%",
        sub: isZh
          ? `原本 ${(perThousand.baselinePpwrRate * 100).toFixed(1)}%（歐盟 2030 上限）`
          : `was ${(perThousand.baselinePpwrRate * 100).toFixed(1)}% (EU 2030 cap)`,
      },
    ];
    if (showMoney) {
      kpis.push({
        label: isZh ? "典型單筆省下（運費＋包材）" : "Saved on a typical order",
        value: `$${output.savingPerOrderUsd.median.toFixed(2)}`,
        unit: isZh ? "中位數" : "median",
        sub: isZh
          ? `未扣紙箱溢價與換箱成本；${(output.savingPerOrderUsd.shareMoreExpensive * 100).toFixed(1)}% 的訂單會變貴`
          : `Before box premiums and switching costs; ${(output.savingPerOrderUsd.shareMoreExpensive * 100).toFixed(1)}% of orders cost more`,
      });
    } else {
      const ldpeChange =
        perThousand.baselineLdpeKg > 0 ? perThousand.optimizedLdpeKg / perThousand.baselineLdpeKg - 1 : 0;
      kpis.push({
        label: isZh ? "塑膠氣泡袋" : "Plastic air pillows",
        value: perThousand.optimizedLdpeKg.toFixed(1),
        unit: "kg",
        delta: perThousand.baselineLdpeKg > 0 ? formatChangePct(ldpeChange) : undefined,
        good: ldpeChange < 0,
        sub: isZh
          ? `原本 ${perThousand.baselineLdpeKg.toFixed(1)} kg（若空隙都用氣泡袋填滿）`
          : `was ${perThousand.baselineLdpeKg.toFixed(1)} kg (if the void is filled with pillows)`,
      });
    }
    return kpis;
  }, [perThousand, output, isZh, showMoney]);

  // Box rows, shared by the desktop table and the mobile cards; bars scale to the most-used size
  const boxRows = React.useMemo(() => {
    if (!output) return [];
    const rows = output.optimizedSuite.map((box) => {
      const count = output.optimizedMetrics.boxUsage[box.id] ?? 0;
      const sharePct =
        output.optimizedMetrics.packedCount > 0
          ? (count / output.optimizedMetrics.packedCount) * 100
          : 0;
      const od = computeOuterDims(box.innerDims, box.boardGrade, options.includeBulgeTolerance);
      const billed = { l: Math.ceil(od.l), w: Math.ceil(od.w), h: Math.ceil(od.h) };
      const bm = evaluateBoardMetrics(box.innerDims, box.boardGrade, 5, options.includeBulgeTolerance);
      return { box, sharePct, billed, bm };
    });
    const maxShare = Math.max(1, ...rows.map((r) => r.sharePct));
    return rows.map((r) => ({ ...r, barPct: (r.sharePct / maxShare) * 100 }));
  }, [output, options.includeBulgeTolerance]);

  const kChartTooltip = {
    backgroundColor: "#FFFFFF",
    borderColor: "#E2E8F0",
    borderRadius: "10px",
    fontSize: "12px",
    boxShadow: "0 4px 12px rgba(15,23,42,0.08)",
  };
  const mdTitle = isZh
    ? "多段高度（MD）：箱壁預壓折線，可沿線裁低以貼合內容物"
    : "Multi-depth (MD): pre-scored walls you cut down to fit the contents";

  return (
    <div className="space-y-6">
      {/* Step 2 headline: three numbers. Assumptions, the yearly projection and the cost model
          are one click away below, not in the first screen */}
      {isLoading || !perThousand || !output ? (
        <div className="studio-card grid grid-cols-1 gap-4 p-5 sm:grid-cols-3" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-lg bg-mist" />
          ))}
        </div>
      ) : (
        <section
          className="studio-card px-5 py-4 sm:px-6 sm:py-5"
          data-testid="per-thousand-receipt"
        >
          <p className="text-sm text-slate">
            <Recycle className="mr-1.5 inline h-4 w-4 align-[-3px] text-sage" aria-hidden="true" />
            {isZh
              ? `每出貨 1,000 單 · 實測 ${perThousand.measuredOrders.toLocaleString()} 筆訂單（${datasetLabel}），對比 ${output.baselineSuite.length} 款現貨箱`
              : datasetLabel.startsWith("Shopify")
                ? `Per 1,000 orders shipped · ML-estimated sizes on ${perThousand.measuredOrders.toLocaleString()} orders (${datasetLabel}), vs. ${output.baselineSuite.length} stock sizes`
                : `Per 1,000 orders shipped · measured on ${perThousand.measuredOrders.toLocaleString()} orders (${datasetLabel}), vs. ${output.baselineSuite.length} stock sizes`}
          </p>
          <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-0">
            {headlineKpis.map((k) => (
              <div key={k.label} className="sm:border-l sm:border-hairline sm:px-5 sm:first:border-l-0 sm:first:pl-0">
                <div className="text-sm font-medium text-ink">{k.label}</div>
                <div className="mt-1 flex flex-wrap items-baseline gap-x-2 font-mono tabular-nums">
                  <span className="text-3xl font-bold tracking-tight text-ink">{k.value}</span>
                  {k.unit && <span className="text-sm text-steel">{k.unit}</span>}
                  {k.delta && (
                    <span className={`text-base font-semibold ${k.good ? "text-sage" : "text-slate"}`}>
                      {k.delta}
                    </span>
                  )}
                </div>
                <div className="mt-1 text-xs leading-relaxed text-steel">{k.sub}</div>
              </div>
            ))}
          </div>
          {perThousand.measuredOrders < 200 && (
            <div
              role="note"
              data-testid="small-sample-warning"
              className="mt-3 rounded-lg border border-hairline-strong bg-stone px-3 py-1.5 text-xs text-ink"
            >
              {isZh
                ? `只有 ${perThousand.measuredOrders} 筆訂單：樣本太小，年度推算僅供示意，請匯入至少數百筆訂單。`
                : `Only ${perThousand.measuredOrders} orders: too few for reliable figures. The yearly projections are illustrative; import at least a few hundred orders.`}
            </div>
          )}
        </section>
      )}

      <details className="group rounded-2xl border border-hairline bg-stone/70" data-testid="assumptions-details">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-5 py-3 text-sm font-medium text-ink hover:bg-stone [&::-webkit-details-marker]:hidden">
          <span>
            {isZh
              ? "假設與明細：基準測試、每 1,000 單拆解、年度推算" + (showMoney ? "、成本模型" : "")
              : "Assumptions and details: benchmark, per-1,000 breakdown, yearly projection" + (showMoney ? ", cost model" : "")}
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 text-steel transition-transform group-open:rotate-180" />
        </summary>
        <div className="space-y-4 border-t border-hairline p-4 sm:p-5">
          <p className="text-sm leading-relaxed text-slate" data-testid="benchmark-line">
            {isReferenceBenchmark && (
              <strong className="font-semibold text-ink">
                {isZh ? "參考（不是你載入的資料）：" : "For reference (not the data you loaded): "}
              </strong>
            )}
            {isEu ? t.step2.benchmarkLineEu : t.step2.benchmarkLine}
          </p>
          {impact && (
            <p className="text-sm leading-relaxed text-slate" data-testid="freight-upper-bound">
              {isZh
                ? `${t.step2.ghgTrucks}：每年最多 ${impact.freightScope3Co2eSavedMT.toFixed(2)} t CO₂e。這是上限估計（假設貨車空間等比例減少），不計入任何主數字。`
                : `${t.step2.ghgTrucks}: at most ${impact.freightScope3Co2eSavedMT.toFixed(2)} t CO₂e a year. This is an upper bound (it assumes truck space shrinks one-for-one) and is not part of any headline figure.`}
            </p>
          )}
        {/* Headline: waste per 1,000 orders, measured directly on the replayed real orders */}
        {perThousand && !isLoading && (
          <div
            className="studio-card px-5 py-4"
          >
            <h3 className="text-sm font-semibold text-ink">
              {isZh ? "每 1,000 單拆解" : "Per 1,000 orders, broken down"}
            </h3>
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
            <div className="mt-2 text-xs text-steel">
              {isZh
                ? `對比 ${output!.baselineSuite.length} 款假設的現貨箱（同樣可用紙袋與斜放，只差尺寸與多段高度），包材總重${perThousand.totalReductionPct >= 0 ? "減少" : "增加"} ${Math.abs(perThousand.totalReductionPct * 100).toFixed(1)}%；仍有 ${(100 - perThousand.optimizedPpwrRate * 100).toFixed(1)}% 訂單超過 2030 上限（增加箱型、讓堅固單品原包裝出貨可再改善）。只比較兩邊都裝得下的訂單；年度數字依年出貨量 ${annualVolume.toLocaleString()} 單推算。`
                : `vs. ${output!.baselineSuite.length} assumed stock boxes packed with the same mailers and diagonal placement (only the sizes and multi-depth differ): ${Math.abs(perThousand.totalReductionPct * 100).toFixed(1)}% ${perThousand.totalReductionPct >= 0 ? "less" : "more"} packaging by mass, yet ${(100 - perThousand.optimizedPpwrRate * 100).toFixed(1)}% of orders are still over the 2030 cap (more box sizes and shipping sturdy single items in their own packaging close more of the gap). Only orders both sets can pack are compared; yearly figures are projected to ${annualVolume.toLocaleString()} orders/yr.`}
            </div>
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
                <div className="mt-1 font-mono text-xs text-steel tabular-nums">
                  {Math.round(impact.boardSavedKg).toLocaleString()} kg{" "}
                  {t.step2.boardWord} +{" "}
                  {Math.round(impact.ldpeSavedKg).toLocaleString()} kg LDPE
                </div>
                {perThousand && perThousand.baselineLdpeKg > 0 && (
                  <div className="mt-1.5 inline-flex rounded-md border border-sage-border bg-sage-soft px-2 py-0.5 font-mono text-xs font-semibold text-sage tabular-nums">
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
                <div className="mt-1 font-mono text-xs text-steel tabular-nums">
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
                    <span className="block text-xs font-normal text-steel">
                      {isEu ? t.step2.kpiCo2SubEu : t.step2.kpiCo2Sub}
                    </span>
                  </span>
                </div>
                <div className="mt-1 font-mono text-xs text-steel tabular-nums">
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
                <div className="mt-1 font-mono text-xs leading-relaxed text-steel tabular-nums">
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
                <div className="text-xs font-semibold text-cobalt">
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
                <span className="sr-only">
                  {isZh ? "省額是逐單計算後取中位數，不等於兩個中位數相減。" : "The saving is taken order by order, then its median; it is not the gap between the two medians."}
                </span>
                <span className="rounded-lg border border-sage-border bg-sage-soft px-2.5 py-1 font-semibold text-sage">
                  {isZh ? "逐單省額的中位數" : "Median of per-order savings"} ${medSaved.toFixed(2)}
                </span>
                <span className="rounded-lg border border-hairline bg-stone px-2.5 py-1 text-slate">
                  {isZh ? "保守" : "Conservative"} $
                  {(medSaved * CONSERVATIVE_SAVINGS_FACTOR).toFixed(2)}
                </span>
              </div>
            </div>
          );
        })()}

        </div>
      </details>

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

        {/* Mobile: one card per box size (the table needs ~730px) */}
        <ul className="divide-y divide-hairline sm:hidden" data-testid="box-cards">
          {boxRows.map(({ box, sharePct, barPct, bm }) => (
            <li key={box.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <div className="font-mono text-sm font-semibold text-ink">
                  {box.id}
                  {box.isMultiDepth && (
                    <span title={mdTitle} aria-label={mdTitle} className="ml-1.5 rounded-full bg-cobalt-soft px-2 py-0.5 text-xs font-semibold text-cobalt">
                      MD
                    </span>
                  )}
                </div>
                <div className="mt-0.5 font-mono text-xs text-slate tabular-nums">
                  {formatDims(box.innerDims, market)} ·{" "}
                  {isEu
                    ? `${(bm.blankAreaSqFt * SQM_PER_SQFT).toFixed(3)} m²`
                    : `${bm.blankAreaSqFt.toFixed(2)} ft²`}
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="h-1.5 w-14 shrink-0 overflow-hidden rounded-full bg-mist">
                    <div className="h-full rounded-full bg-cobalt" style={{ width: `${Math.min(100, barPct)}%` }} />
                  </div>
                  <span className="whitespace-nowrap font-mono text-xs text-ink tabular-nums">
                    {sharePct.toFixed(1)}% {isZh ? "訂單" : "of orders"}
                    {sharePct < 0.05 && (isZh ? "（可不備）" : " (optional)")}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleDownloadBoxDxf(box.id, box.innerDims, box.scoreHeightsIn)}
                className="inline-flex min-h-11 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-hairline bg-sheet px-3 font-mono text-xs font-medium text-ink shadow-xs hover:border-cobalt-border hover:bg-cobalt-soft hover:text-cobalt no-print"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{t.step2.dxfBtn}</span>
              </button>
            </li>
          ))}
        </ul>

        <div
          className="scroll-x-hint hidden overflow-x-auto sm:block"
          tabIndex={0}
          role="region"
          aria-label={t.step2.boxesTableTitle}
        >
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-hairline bg-stone text-xs font-medium text-slate">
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
              {boxRows.map(({ box, sharePct, barPct, billed, bm }) => {
                return (
                  <tr
                    key={box.id}
                    className="transition-colors hover:bg-stone/80"
                  >
                    <td className="px-6 py-3 font-mono font-semibold text-ink">
                      {box.id}
                      {box.isMultiDepth && (
                        <span
                          title={mdTitle}
                          aria-label={mdTitle}
                          className="ml-1.5 cursor-help rounded-full bg-cobalt-soft px-2 py-0.5 text-xs font-semibold text-cobalt"
                        >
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
                            style={{ width: `${Math.min(100, barPct)}%` }}
                          />
                        </div>
                        <span className="text-ink">
                          {sharePct.toFixed(1)}%
                        </span>
                        {sharePct < 0.05 && (
                          <span className="whitespace-nowrap text-xs text-slate" data-testid="unused-size">
                            {isZh ? "這批訂單用不到，可不備" : "not used by these orders; optional"}
                          </span>
                        )}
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
                        className="inline-flex min-h-[32px] items-center gap-1 whitespace-nowrap rounded-lg border border-hairline bg-sheet px-2.5 py-1 font-mono text-xs font-medium text-ink shadow-xs transition-all hover:border-cobalt-border hover:bg-cobalt-soft hover:text-cobalt"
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
        <div className="space-y-1 border-t border-hairline bg-stone px-6 py-2.5 text-xs leading-relaxed text-slate">
          {boxRows.some((r) => r.box.isMultiDepth) && (
            <p data-testid="md-legend">
              <span className="mr-1.5 rounded-full bg-cobalt-soft px-2 py-0.5 font-mono font-semibold text-cobalt">MD</span>
              {isZh
                ? "多段高度：箱壁有預壓折線，可沿線裁低，讓箱子貼合內容物。"
                : "Multi-depth: the walls are pre-scored, so you can cut the box down to the height of its contents."}
            </p>
          )}
          <p>{t.step2.splitNote}</p>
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
            <div className="mt-3 grid grid-cols-1 gap-x-5 gap-y-4 md:grid-cols-2" data-testid="k-charts">
              <figure>
                <figcaption className="mb-1 text-xs font-medium text-ink">{t.step2.chartWaste}</figcaption>
                <div className="h-[170px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={paretoData} margin={{ top: 6, right: 12, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="k" tick={{ fontSize: 12, fill: "#475569" }} />
                      <YAxis
                        width={52}
                        tick={{ fontSize: 12, fill: "#475569" }}
                        tickFormatter={(v) => `${(v / 1000).toFixed(1)} t`}
                      />
                      <Tooltip
                        cursor={{ fill: "rgba(37, 99, 235, 0.06)" }}
                        contentStyle={kChartTooltip}
                        labelFormatter={(k) => (isZh ? `${k} 款紙箱` : `${k} box sizes`)}
                        formatter={(v) => [`${(Number(v) / 1000).toFixed(2)} t`, t.step2.chartWaste]}
                      />
                      <Bar dataKey="wasteSavedKg" fill="#2563EB" fillOpacity={0.88} radius={[4, 4, 0, 0]} maxBarSize={32} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </figure>
              <figure>
                <figcaption className="mb-1 text-xs font-medium text-ink">{t.step2.chartEu}</figcaption>
                <div className="h-[170px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={paretoData} margin={{ top: 6, right: 12, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="k" tick={{ fontSize: 12, fill: "#475569" }} />
                      <YAxis
                        width={52}
                        domain={[0, 100]}
                        ticks={[0, 50, 100]}
                        tick={{ fontSize: 12, fill: "#475569" }}
                        tickFormatter={(v) => `${v}%`}
                      />
                      <Tooltip
                        contentStyle={kChartTooltip}
                        labelFormatter={(k) => (isZh ? `${k} 款紙箱` : `${k} box sizes`)}
                        formatter={(v) => [`${v}%`, t.step2.chartEu]}
                      />
                      <Line
                        type="monotone"
                        dataKey="ppwrPct"
                        stroke="#047857"
                        strokeWidth={2.4}
                        dot={{ r: 3.5, fill: "#047857" }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </figure>
              <p className="text-center text-xs text-slate md:col-span-2">
                {isZh ? "橫軸：備幾款紙箱" : "Across: number of box sizes stocked"}
              </p>
            </div>
          )}
        </div>

        <div className="studio-card flex flex-col justify-between p-6 xl:col-span-5 xl:self-start">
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
                      <div className="mt-1 text-right font-mono text-xs text-steel">
                        {r.sub}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

        </div>
      </div>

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
            <span className="rounded-full border border-hairline bg-stone px-3 py-1 font-mono text-xs text-slate">
              {datasetLabel}
            </span>
          </div>

          {/* Phones: one tappable card per order (the table needs ~640px) */}
          <ul className="divide-y divide-hairline sm:hidden" data-testid="win-cards">
            {auditedWins.map((row) => (
              <li key={row.orderId}>
                <button
                  type="button"
                  onClick={() => onInspectOrderIn3D(row.orderId)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-cobalt-soft/50"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-mono text-sm font-semibold text-ink">{row.orderId}</span>
                    <span className="mt-0.5 block font-mono text-xs tabular-nums">
                      <span className="text-coral">{row.baseEmptyPct.toFixed(1)}%</span>
                      {" → "}
                      <span className="font-semibold text-sage">{row.optEmptyPct.toFixed(1)}%</span>
                      <span className="text-slate"> {isZh ? "空箱率" : "empty"}</span>
                    </span>
                    <span className="mt-0.5 block font-mono text-xs text-slate">{row.optBoxId}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    {showMoney && (
                      <span className="block font-mono text-sm font-semibold text-sage tabular-nums">
                        {row.savedUsd >= 0 ? "+" : ""}${row.savedUsd.toFixed(2)}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-cobalt">
                      {isZh ? "開 3D 看" : "Inspect 3D"}
                      <ArrowRight className="h-3 w-3" aria-hidden="true" />
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div
            className="scroll-x-hint hidden overflow-x-auto sm:block"
            tabIndex={0}
            role="region"
            aria-label={isZh ? "省最多的訂單" : "Orders with the largest savings"}
          >
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead>
                <tr className="border-b border-hairline bg-stone text-xs font-medium text-slate">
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
                    <td className="whitespace-nowrap px-4 py-3 font-mono tabular-nums">
                      <span className="text-coral">
                        {row.baseEmptyPct.toFixed(1)}%
                      </span>{" "}
                      →{" "}
                      <span className="font-semibold text-sage">
                        {row.optEmptyPct.toFixed(1)}%
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-slate">
                      {row.optBoxId}
                    </td>
                    {showMoney && (
                      <td className="whitespace-nowrap px-4 py-3 font-mono font-semibold text-sage tabular-nums">
                        {row.savedUsd >= 0 ? "+" : ""}$
                        {row.savedUsd.toFixed(2)}
                      </td>
                    )}
                    <td className="whitespace-nowrap px-6 py-3 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onInspectOrderIn3D(row.orderId);
                        }}
                        aria-label={`${isZh ? "開 3D 看：訂單" : "Inspect 3D: order"} ${row.orderId}`}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-cobalt-border bg-cobalt-soft px-2.5 py-1 text-xs font-medium text-cobalt hover:bg-cobalt hover:text-white"
                      >
                        {isZh ? "開 3D 看" : "Inspect 3D"}
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Deeper checks: open by default, can be folded; the page still ends on the next step */}
      <details
        open={moreOpen}
        className="group rounded-2xl border border-hairline bg-stone/70"
        data-testid="more-analysis"
        onToggle={(e) => setMoreOpen(e.currentTarget.open)}
      >
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-5 py-3 text-sm font-medium text-ink hover:bg-stone [&::-webkit-details-marker]:hidden">
          <span>
            {isZh
              ? "更多分析：棧板裝載、易碎緩衝測試、為什麼要用搜尋選箱"
              : "More analysis: pallet load, fragile-padding test, why search for the sizes"}
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 text-steel transition-transform group-open:rotate-180" />
        </summary>
        {moreOpen && (
          <div className="space-y-6 border-t border-hairline p-4 sm:p-5">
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

            {searchComparison}
          </div>
        )}
      </details>

      <div className="studio-card flex flex-wrap items-center justify-between gap-3 px-5 py-4 no-print">
        <p className="text-sm text-slate">
          {isZh
            ? "箱型定好了：下一步逐一體檢，並下載可直接給紙箱廠的刀模檔。"
            : "Sizes chosen. Next, check each box and download the cut file for your box maker."}
        </p>
        <button
          type="button"
          onClick={onGoStep3}
          className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-ink px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-ink/90 active:translate-y-[1px]"
        >
          <span>{t.step2.nextCta}</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
