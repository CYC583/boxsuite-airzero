"use client";

import React from "react";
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
import { Download, FileCheck2, Printer } from "lucide-react";
import { ImpactDelta, PackingOptions, ParetoPoint, SuiteMetrics } from "@/engine/types";
import { SuiteOptimizationOutput } from "@/engine/suiteOptimizer";
import {
  computeOuterDims,
  evaluateBoardMetrics,
} from "@/engine/corrugatedPhysics";
import { generateFefco0201Dxf } from "@/engine/dxfGenerator";
import { Dictionary } from "@/i18n/translations";

interface BenchmarkDashboardProps {
  output: SuiteOptimizationOutput | null;
  impact: ImpactDelta | null;
  options: PackingOptions;
  annualVolume: number;
  datasetLabel: string;
  isLoading: boolean;
  t: Dictionary;
}

export function BenchmarkDashboard({
  output,
  impact,
  options,
  annualVolume,
  datasetLabel,
  isLoading,
  t,
}: BenchmarkDashboardProps) {
  const paretoData = React.useMemo(() => {
    if (!output) return [];
    return output.paretoFrontier.map((pt: ParetoPoint) => ({
      k: `${pt.k}`,
      wasteSavedKg: Math.round(pt.impactVsBaseline.totalPhysicalWasteSavedKg),
      ppwrPct: Number((pt.metrics.ppwrComplianceRate * 100).toFixed(1)),
      costSavedUsd: Math.round(pt.impactVsBaseline.totalSavedUsd),
    }));
  }, [output]);

  const handleDownloadBoxDxf = (
    boxId: string,
    inner: { l: number; w: number; h: number }
  ) => {
    const dxf = generateFefco0201Dxf(inner);
    const blob = new Blob([dxf], { type: "application/dxf" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `boxsuite-${boxId}-${inner.l}x${inner.w}x${inner.h}.dxf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPassportJson = () => {
    if (!output || !impact) return;
    const passport = {
      schema: "EU-PPWR-2025-40-ART-24-COMPLIANCE-PASSPORT/v1.0",
      generatedAt: new Date().toISOString(),
      dataset: datasetLabel,
      annualizedOrderVolume: annualVolume,
      carrierConfig: {
        carrier: options.carrier,
        regime: options.regime,
        boardGrade: options.boardGrade,
        bufferPaddingCm: options.bufferPaddingCm,
        dimSafeEnabled: options.enableDimSafe,
        diagonalRotationEnabled: options.enableDiagonalRotation,
        multiDepthEnabled: options.enableMultiDepth,
        sippEnabled: options.enableSipp,
        mailerPolicy: options.mailerPolicy,
      },
      auditSummary: {
        baselinePpwrCompliancePct: Number(
          (output.baselineMetrics.ppwrComplianceRate * 100).toFixed(2)
        ),
        optimizedPpwrCompliancePct: Number(
          (output.optimizedMetrics.ppwrComplianceRate * 100).toFixed(2)
        ),
        avgEmptySpaceRatioPct: Number(
          (output.optimizedMetrics.avgEmptySpaceRatio * 100).toFixed(2)
        ),
        annualCorrugatedSavedKg: impact.boardSavedKg,
        annualLdpeSavedKg: impact.ldpeSavedKg,
        annualTotalCo2eSavedMT: impact.totalCo2eSavedMT,
        annualEstimatedSavingsUsd: impact.totalSavedUsd,
        conservativeSavingsFloorUsd: impact.conservativeSavedUsd,
      },
      recommendedBoxSuite: output.optimizedSuite.map((box) => ({
        id: box.id,
        name: box.name,
        innerDimsIn: box.innerDims,
        outerDimsIn: computeOuterDims(
          box.innerDims,
          box.boardGrade,
          options.includeBulgeTolerance
        ),
        boardGrade: box.boardGrade,
        isDimSafe: Boolean(box.isDimSafe),
        isMultiDepth: Boolean(box.isMultiDepth),
        scoreHeightsIn: box.scoreHeightsIn ?? [],
        orderCountInSample: output.optimizedMetrics.boxUsage[box.id] ?? 0,
      })),
      sampleOrderAudits: output.sampleResultsOptimized.slice(0, 15).map((r) => ({
        orderId: r.orderId,
        zeroBoxMode: r.zeroBoxMode,
        ppwrCompliant: r.ppwrCompliant,
        maxEmptySpaceRatio: r.maxEmptySpaceRatio,
        cartons: r.cartons.map((c) => ({
          boxId: c.boxSpec.id,
          effectiveInnerDimsIn: c.effectiveInnerDims,
          billedOuterDimsIn: c.carrier.billedOuterDims,
          emptySpaceRatio: c.voidFill.emptySpaceRatio,
          ppwrExempt: c.voidFill.ppwrExempt,
          ppwrExemptReason: c.voidFill.ppwrExemptReason ?? null,
          placements: c.placements,
        })),
      })),
    };

    const blob = new Blob([JSON.stringify(passport, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `boxsuite-eu-ppwr-passport-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const optMetrics: SuiteMetrics | null = output?.optimizedMetrics ?? null;

  return (
    <section
      id="benchmark"
      className="scroll-mt-20 border-t border-hairline py-12 sm:py-16"
    >
      <div className="mb-8 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div className="max-w-3xl">
          <p className="font-mono text-xs font-semibold tracking-wider text-emerald uppercase">
            {t.benchmark.eyebrow}
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            {t.benchmark.title}
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-slate">
            {t.benchmark.description}
          </p>
        </div>

        {/* Export Actions */}
        <div className="flex flex-wrap gap-2.5 no-print">
          <button
            type="button"
            disabled={!output}
            onClick={handleExportPassportJson}
            className="flex min-h-[44px] items-center gap-2 rounded-lg bg-emerald px-4 py-2 text-xs font-medium text-white transition-all hover:bg-emerald-hover active:translate-y-[1px] disabled:opacity-50"
          >
            <FileCheck2 className="h-4 w-4" strokeWidth={1.75} />
            <span>{t.benchmark.exportPassportJson}</span>
          </button>
          <button
            type="button"
            disabled={!output}
            onClick={() => window.print()}
            className="flex min-h-[44px] items-center gap-2 rounded-lg border border-hairline bg-surface px-4 py-2 text-xs font-medium text-ink transition-all hover:border-ink/30 active:translate-y-[1px] disabled:opacity-50"
          >
            <Printer className="h-4 w-4" strokeWidth={1.75} />
            <span>{t.benchmark.exportPackingSlip}</span>
          </button>
        </div>
      </div>

      {/* Pareto Chart + GHG Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Pareto Frontier Chart (7 cols) */}
        <div className="rounded-xl border border-hairline bg-surface p-5 lg:col-span-7">
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-ink">
                {t.benchmark.paretoTitle}
              </h3>
              <p className="mt-0.5 text-xs text-slate">
                {t.benchmark.paretoSub}
              </p>
            </div>
            <span className="rounded bg-blueprint px-2 py-1 font-mono text-[11px] font-medium text-slate">
              {datasetLabel}
            </span>
          </div>

          {isLoading || !output ? (
            <div className="h-[280px] w-full animate-pulse rounded-lg bg-blueprint" />
          ) : (
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={paretoData}
                  margin={{ top: 10, right: 16, left: 0, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E4E4E0" />
                  <XAxis
                    dataKey="k"
                    tick={{ fontSize: 12, fill: "#52525B" }}
                    label={{
                      value: t.benchmark.paretoXAxis,
                      position: "insideBottom",
                      offset: -4,
                      fontSize: 11,
                      fill: "#71717A",
                    }}
                  />
                  <YAxis
                    yAxisId="left"
                    tick={{ fontSize: 11, fill: "#52525B" }}
                    tickFormatter={(v) => `${(v / 1000).toFixed(1)}t`}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    domain={[0, 100]}
                    tick={{ fontSize: 11, fill: "#0F766E" }}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#FFFFFF",
                      borderColor: "#E4E4E0",
                      borderRadius: "8px",
                      fontSize: "12px",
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
                    name={t.benchmark.paretoWasteAxis}
                    fill="#0F766E"
                    fillOpacity={0.82}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={36}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="ppwrPct"
                    name={t.benchmark.paretoPpwrAxis}
                    stroke="#18181B"
                    strokeWidth={2.2}
                    dot={{ r: 4, fill: "#18181B" }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* GHG Breakdown & Engine Telemetry (5 cols) */}
        <div className="flex flex-col justify-between gap-5 rounded-xl border border-hairline bg-surface p-5 lg:col-span-5">
          <div>
            <h3 className="text-sm font-semibold text-ink">
              {t.benchmark.ghgBreakdownTitle}
            </h3>
            {isLoading || !impact ? (
              <div className="mt-4 space-y-3">
                <div className="h-8 animate-pulse rounded bg-blueprint" />
                <div className="h-8 animate-pulse rounded bg-blueprint" />
                <div className="h-8 animate-pulse rounded bg-blueprint" />
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                {[
                  {
                    label: t.benchmark.corrugatedSource,
                    val: impact.corrugatedCo2eSavedMT,
                    mass: `${impact.boardSavedKg.toLocaleString()} kg`,
                    color: "bg-emerald",
                  },
                  {
                    label: t.benchmark.ldpeSource,
                    val: impact.ldpeCo2eSavedMT,
                    mass: `${impact.ldpeSavedKg.toLocaleString()} kg`,
                    color: "bg-ink",
                  },
                  {
                    label: t.benchmark.freightScope3,
                    val: impact.freightScope3Co2eSavedMT,
                    mass: t.benchmark.trailerCubeLabel,
                    color: "bg-kraft",
                  },
                ].map((row) => {
                  const pct =
                    impact.totalCo2eSavedMT > 0
                      ? Math.min(100, (row.val / impact.totalCo2eSavedMT) * 100)
                      : 0;
                  return (
                    <div key={row.label}>
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="text-slate">{row.label}</span>
                        <span className="font-mono font-semibold text-ink tabular-nums">
                          {row.val.toFixed(2)} MT ({pct.toFixed(0)}%)
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-blueprint">
                        <div
                          className={`h-full rounded-full ${row.color} transition-all duration-300`}
                          style={{ width: `${Math.max(2, pct)}%` }}
                        />
                      </div>
                      <div className="mt-0.5 text-right font-mono text-[10px] text-graphite">
                        {row.mass}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Engine Optimization Breakdown */}
          {optMetrics && impact && (
            <div className="border-t border-hairline pt-4">
              <h4 className="mb-3 font-mono text-[11px] font-semibold tracking-wider text-graphite uppercase">
                {t.benchmark.zeroBoxSummary}
              </h4>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: t.benchmark.sippOrders, val: optMetrics.zeroBoxSippCount },
                  { label: t.benchmark.mailerOrders, val: optMetrics.zeroBoxMailerCount },
                  { label: t.benchmark.splitOrders, val: optMetrics.splitShipmentCount },
                  { label: t.benchmark.diagonalOrders, val: optMetrics.diagonalRotatedCount },
                  { label: t.benchmark.multiDepthOrders, val: optMetrics.multiDepthCutCount },
                  { label: t.benchmark.ahsAvoided, val: impact.ahsAvoidedCount },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-lg bg-blueprint/70 px-2.5 py-2"
                  >
                    <div className="font-mono text-sm font-semibold text-ink tabular-nums">
                      {item.val.toLocaleString()}
                    </div>
                    <div className="truncate text-[11px] text-slate">
                      {item.label}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Optimized K-Box Procurement Specification Table */}
      <div className="mt-6 rounded-xl border border-hairline bg-surface">
        <div className="border-b border-hairline px-5 py-4">
          <h3 className="text-sm font-semibold text-ink">
            {t.benchmark.recommendedSuiteTitle}
          </h3>
          <p className="mt-0.5 text-xs text-slate">
            {t.benchmark.recommendedSuiteSub}
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-hairline bg-blueprint/60 font-mono text-[11px] text-slate uppercase">
                <th className="px-5 py-3">{t.benchmark.colBoxId}</th>
                <th className="px-4 py-3">{t.benchmark.colInnerDims}</th>
                <th className="px-4 py-3">{t.benchmark.colOuterBilled}</th>
                <th className="px-4 py-3">{t.benchmark.colUsage}</th>
                <th className="px-4 py-3">{t.benchmark.colBlankArea}</th>
                <th className="px-5 py-3 text-right no-print">
                  {t.benchmark.colDxf}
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
                    className="transition-colors hover:bg-blueprint/40"
                  >
                    <td className="px-5 py-3 font-mono font-semibold text-ink">
                      {box.id}
                      {box.isMultiDepth && (
                        <span className="ml-2 rounded bg-emerald-soft px-1.5 py-0.5 text-[10px] text-emerald">
                          MD
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-ink tabular-nums">
                      {box.innerDims.l}×{box.innerDims.w}×{box.innerDims.h}&quot;
                    </td>
                    <td className="px-4 py-3 font-mono text-slate tabular-nums">
                      {billed.l}×{billed.w}×{billed.h}&quot;
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-16 overflow-hidden rounded-full bg-blueprint">
                          <div
                            className="h-full bg-emerald"
                            style={{ width: `${Math.min(100, sharePct)}%` }}
                          />
                        </div>
                        <span className="text-ink">
                          {sharePct.toFixed(1)}%
                        </span>
                        <span className="text-graphite">({count})</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate tabular-nums">
                      {bm.blankAreaSqFt.toFixed(2)} ft² ·{" "}
                      {bm.tareWeightKg.toFixed(2)} kg
                    </td>
                    <td className="px-5 py-3 text-right no-print">
                      <button
                        type="button"
                        onClick={() =>
                          handleDownloadBoxDxf(box.id, box.innerDims)
                        }
                        className="inline-flex min-h-[32px] items-center gap-1 rounded border border-hairline bg-surface px-2.5 py-1 font-mono text-[11px] font-medium text-emerald transition-colors hover:border-emerald hover:bg-emerald-soft/40"
                      >
                        <Download className="h-3 w-3" />
                        <span>{t.benchmark.downloadDxfShort}</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="border-t border-hairline bg-blueprint/40 px-5 py-2.5 font-mono text-[11px] text-graphite">
          {t.benchmark.splitFootnote}
        </div>
      </div>
    </section>
  );
}
