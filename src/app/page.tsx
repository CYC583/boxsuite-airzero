"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Layers,
  Play,
  RotateCcw,
  Sliders,
  Upload,
} from "lucide-react";
import {
  BoardGrade,
  BoxSpec,
  CarrierName,
  CarrierRegime,
  MailerPolicy,
  Order,
  PackingOptions,
} from "@/engine/types";
import {
  DIAGONAL_SHOWCASE_ORDER,
  getCandidateCatalog,
  getSmbBaselineSuite,
  HERO_SHOWCASE_ORDER,
} from "@/engine/boxCatalog";
import { packOrderWithSuite } from "@/engine/packer3d";
import {
  optimizeBoxSuite,
  parseOrdersCsv,
  SuiteOptimizationOutput,
} from "@/engine/suiteOptimizer";
import { computeImpactDelta } from "@/engine/impactCalculator";
import { Locale, TRANSLATIONS } from "@/i18n/translations";
import { HeaderBar } from "@/components/HeaderBar";
import { TrapCalculatorCard } from "@/components/TrapCalculatorCard";
import { BenchmarkDashboard } from "@/components/BenchmarkDashboard";
import {
  CleaningReport,
  MethodologyView,
} from "@/components/MethodologyView";

const CartonCanvas3D = dynamic(
  () =>
    import("@/components/CartonCanvas3D").then((mod) => mod.CartonCanvas3D),
  {
    ssr: false,
    loading: () => (
      <div className="h-[300px] w-full animate-pulse bg-blueprint sm:h-[340px]" />
    ),
  }
);

interface CompactOrder {
  id: string;
  items: Array<[string, string, number, number, number, number]>;
}

const MULTIDEPTH_SHOWCASE_ORDER: Order = {
  orderId: "OLIST-MD-003",
  items: [
    {
      sku: "SKU-HARDCOVER-ATLAS",
      category: "books",
      lIn: 10.2,
      wIn: 8.1,
      hIn: 2.2,
      weightLb: 1.8,
    },
    {
      sku: "SKU-NOTEBOOK-DUO",
      category: "stationery",
      lIn: 8.5,
      wIn: 5.5,
      hIn: 1.1,
      weightLb: 0.7,
    },
  ],
};

export default function BoxSuitePage() {
  const [locale, setLocale] = useState<Locale>("en");
  const t = TRANSLATIONS[locale];

  // Global Optimization & Sensitivity State
  const [regime, setRegime] = useState<CarrierRegime>("current-2026-12-21");
  const [carrier, setCarrier] = useState<CarrierName>("UPS");
  const [boardGrade, setBoardGrade] = useState<BoardGrade>("32-ECT-C");
  const [targetK, setTargetK] = useState<number>(6);
  const [bufferPaddingCm, setBufferPaddingCm] = useState<number>(0);
  const [enableDimSafe, setEnableDimSafe] = useState<boolean>(true);
  const [enableDiagonalRotation, setEnableDiagonalRotation] =
    useState<boolean>(true);
  const [enableMultiDepth, setEnableMultiDepth] = useState<boolean>(true);
  const [enableMultiBoxSplit, setEnableMultiBoxSplit] = useState<boolean>(true);
  const [enableSipp, setEnableSipp] = useState<boolean>(false);
  const [mailerPolicy, setMailerPolicy] =
    useState<MailerPolicy>("curbside-paper");
  const [annualVolume, setAnnualVolume] = useState<number>(50000);

  // 3D Hero Viewport Controls
  const [presetKey, setPresetKey] = useState<"hero" | "diagonal" | "multidepth">(
    "hero"
  );
  const [showVoidFill, setShowVoidFill] = useState<boolean>(true);
  const [xrayMode, setXrayMode] = useState<boolean>(true);
  const [animSeed, setAnimSeed] = useState<number>(1);

  // Dataset State (Real Olist JSONs + Custom CSV)
  const [datasetMode, setDatasetMode] = useState<
    "olist-10k" | "olist-3k-multi" | "custom"
  >("olist-3k-multi");
  const [orders, setOrders] = useState<Order[]>([]);
  const [customCsvInfo, setCustomCsvInfo] = useState<string | null>(null);
  const [csvError, setCsvError] = useState<string | null>(null);
  const [cleaningReport, setCleaningReport] = useState<CleaningReport | null>(
    null
  );

  // Optimization Result State
  const [optOutput, setOptOutput] = useState<SuiteOptimizationOutput | null>(
    null
  );
  const [isOptimizing, setIsOptimizing] = useState<boolean>(true);
  const workerRef = useRef<Worker | null>(null);
  const reqIdRef = useRef<number>(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const options: PackingOptions = useMemo(
    () => ({
      carrier,
      regime,
      boardGrade,
      bufferPaddingCm,
      enableDimSafe,
      enableDiagonalRotation,
      enableMultiBoxSplit,
      enableMultiDepth,
      enableSipp,
      mailerPolicy,
      ldpeGramsPerLiter: 6,
      includeBulgeTolerance: false,
      carrierRateDiscount: 0.75,
    }),
    [
      carrier,
      regime,
      boardGrade,
      bufferPaddingCm,
      enableDimSafe,
      enableDiagonalRotation,
      enableMultiBoxSplit,
      enableMultiDepth,
      enableSipp,
      mailerPolicy,
    ]
  );

  // Load Olist cleaning audit report once
  useEffect(() => {
    fetch("/data/olist-cleaning-report.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setCleaningReport(data);
      })
      .catch(() => {});
  }, []);

  // Load Olist dataset JSON when mode changes
  useEffect(() => {
    if (datasetMode === "custom") return;
    let cancelled = false;
    setIsOptimizing(true);
    const url =
      datasetMode === "olist-10k"
        ? "/data/olist-10k-mixed.json"
        : "/data/olist-3k-multi.json";

    fetch(url)
      .then((r) => r.json())
      .then((raw: CompactOrder[]) => {
        if (cancelled) return;
        const parsed: Order[] = raw.map((o) => ({
          orderId: o.id,
          items: o.items.map(([sku, category, lIn, wIn, hIn, weightLb]) => ({
            sku,
            category,
            lIn,
            wIn,
            hIn,
            weightLb,
          })),
        }));
        setOrders(parsed);
      })
      .catch(() => {
        if (!cancelled) setOrders([HERO_SHOWCASE_ORDER, DIAGONAL_SHOWCASE_ORDER]);
      });

    return () => {
      cancelled = true;
    };
  }, [datasetMode]);

  // Run Box-Suite Optimization in Web Worker (with clean synchronous fallback)
  useEffect(() => {
    if (orders.length === 0) return;

    setIsOptimizing(true);
    const reqId = ++reqIdRef.current;

    const timer = setTimeout(() => {
      try {
        if (!workerRef.current && typeof Worker !== "undefined") {
          workerRef.current = new Worker(
            new URL("../engine/workers/optimizer.worker.ts", import.meta.url)
          );
          workerRef.current.onmessage = (e) => {
            const msg = e.data;
            if (msg.requestId !== reqIdRef.current) return;
            if (msg.type === "RESULT" && msg.output) {
              setOptOutput(msg.output);
            }
            setIsOptimizing(false);
          };
          workerRef.current.onerror = () => {
            const syncOut = optimizeBoxSuite({
              orders,
              targetK,
              options,
              annualizedOrders: annualVolume,
              computeFullPareto: true,
            });
            setOptOutput(syncOut);
            setIsOptimizing(false);
          };
        }

        if (workerRef.current) {
          workerRef.current.postMessage({
            type: "OPTIMIZE",
            requestId: reqId,
            orders,
            targetK,
            options,
            annualizedOrders: annualVolume,
            computeFullPareto: true,
          });
        } else {
          const syncOut = optimizeBoxSuite({
            orders,
            targetK,
            options,
            annualizedOrders: annualVolume,
            computeFullPareto: true,
          });
          setOptOutput(syncOut);
          setIsOptimizing(false);
        }
      } catch {
        const syncOut = optimizeBoxSuite({
          orders,
          targetK,
          options,
          annualizedOrders: annualVolume,
          computeFullPareto: true,
        });
        setOptOutput(syncOut);
        setIsOptimizing(false);
      }
    }, 60);

    return () => clearTimeout(timer);
  }, [orders, targetK, options, annualVolume]);

  useEffect(() => {
    return () => {
      workerRef.current?.terminate();
    };
  }, []);

  // Compute live Hero 3D Comparison (instant 0ms deterministic solve)
  const heroComparison = useMemo(() => {
    const activeOrder =
      presetKey === "hero"
        ? HERO_SHOWCASE_ORDER
        : presetKey === "diagonal"
          ? DIAGONAL_SHOWCASE_ORDER
          : MULTIDEPTH_SHOWCASE_ORDER;

    const baseSuite = getSmbBaselineSuite(boardGrade);
    const baselineRes = packOrderWithSuite(activeOrder, baseSuite, {
      ...options,
      enableDimSafe: false,
      enableDiagonalRotation: false,
      enableMultiDepth: false,
      enableMultiBoxSplit: false,
      enableSipp: false,
      mailerPolicy: "disabled",
    });

    const optSuite: BoxSpec[] =
      presetKey === "multidepth"
        ? [
            {
              id: "MD-12x10x8",
              name: '12×10×8" Multi-Depth',
              innerDims: { l: 12, w: 10, h: 8 },
              boardGrade,
              maxWeightLb: 45,
              isMultiDepth: true,
              scoreHeightsIn: [4, 6],
            },
          ]
        : presetKey === "diagonal"
          ? [
              {
                id: "OPT-14x10x4",
                name: '14×10×4" Diagonal Fit',
                innerDims: { l: 14, w: 10, h: 4 },
                boardGrade,
                maxWeightLb: 40,
              },
            ]
          : getCandidateCatalog({
              grade: boardGrade,
              dimSafe: enableDimSafe,
              multiDepth: enableMultiDepth,
            });

    const optRes = packOrderWithSuite(activeOrder, optSuite, {
      ...options,
      enableSipp: false,
      mailerPolicy: "disabled",
    });

    return {
      order: activeOrder,
      baselineCarton: baselineRes.cartons[0],
      optimizedCarton: optRes.cartons[0],
    };
  }, [presetKey, boardGrade, options, enableDimSafe, enableMultiDepth]);

  const impact = useMemo(() => {
    if (!optOutput) return null;
    return computeImpactDelta(
      optOutput.baselineMetrics,
      optOutput.optimizedMetrics,
      annualVolume
    );
  }, [optOutput, annualVolume]);

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvError(null);

    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? "");
      const parsed = parseOrdersCsv(text);
      if (parsed.error) {
        setCsvError(parsed.error);
        return;
      }
      setDatasetMode("custom");
      setOrders(parsed.orders);
      setCustomCsvInfo(
        `${file.name} (${parsed.orders.length.toLocaleString()} orders)`
      );
    };
    reader.readAsText(file);
  };

  const datasetLabel =
    datasetMode === "custom" && customCsvInfo
      ? customCsvInfo
      : datasetMode === "olist-10k"
        ? t.controls.datasetMixed10k
        : t.controls.datasetMulti3k;

  return (
    <div className="min-h-[100dvh] bg-canvas text-ink">
      <HeaderBar
        locale={locale}
        onToggleLocale={setLocale}
        regime={regime}
        onChangeRegime={setRegime}
        t={t}
      />

      <main className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        {/* HERO WORKBENCH SECTION */}
        <section id="workbench" className="scroll-mt-20 py-8 sm:py-10">
          {/* Asymmetric Left-Aligned Editorial Header */}
          <div className="grid grid-cols-1 items-end gap-6 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <p className="font-mono text-xs font-semibold tracking-wider text-emerald uppercase">
                {t.hero.eyebrow}
              </p>
              <h1
                className="mt-2 font-semibold tracking-[-0.03em] text-ink"
                style={{ fontSize: "clamp(1.75rem, 3.2vw, 2.75rem)", lineHeight: 1.12 }}
              >
                {t.hero.title}
              </h1>
              <p className="mt-3 max-w-[65ch] text-[15px] leading-relaxed text-slate">
                {t.hero.description}
              </p>
            </div>

            {/* Active Regime Alert Strip */}
            <div className="lg:col-span-4">
              <div
                className={`rounded-xl border p-4 ${
                  regime === "current-2026-12-21"
                    ? "border-crimson/30 bg-crimson-soft/50"
                    : "border-hairline bg-surface"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] font-semibold tracking-wide text-slate uppercase">
                    {t.tariffToggle.label}
                  </span>
                  <span
                    className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold ${
                      regime === "current-2026-12-21"
                        ? "bg-crimson text-white"
                        : "bg-blueprint text-ink"
                    }`}
                  >
                    {regime === "current-2026-12-21"
                      ? t.tariffToggle.current2026
                      : t.tariffToggle.legacy2024}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-ink">
                  {t.tariffToggle.cliffNotice}
                </p>
              </div>
            </div>
          </div>

          {/* 3D Preset & Viewport Toolbar */}
          <div className="mt-7 flex flex-wrap items-center justify-between gap-3 no-print">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: "hero", label: t.hero.presetHero },
                  { id: "diagonal", label: t.hero.presetDiagonal },
                  { id: "multidepth", label: t.hero.presetMultiDepth },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setPresetKey(p.id);
                    setAnimSeed((s) => s + 1);
                  }}
                  className={`min-h-[38px] rounded-lg border px-3 text-xs font-medium transition-all active:translate-y-[1px] ${
                    presetKey === p.id
                      ? "border-emerald bg-emerald text-white"
                      : "border-hairline bg-surface text-slate hover:border-ink/30 hover:text-ink"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setAnimSeed((s) => s + 1)}
                className="flex min-h-[36px] items-center gap-1.5 rounded-lg border border-hairline bg-surface px-3 text-xs font-medium text-ink hover:border-ink/30 active:translate-y-[1px]"
              >
                <Play className="h-3.5 w-3.5 text-emerald" />
                <span>{t.hero.replayAnimation}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowVoidFill((v) => !v)}
                className={`flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${
                  showVoidFill
                    ? "border-emerald/40 bg-emerald-soft/60 text-emerald"
                    : "border-hairline bg-surface text-slate"
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>{t.hero.toggleVoidFill}</span>
              </button>
              <button
                type="button"
                onClick={() => setXrayMode((v) => !v)}
                className={`flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${
                  xrayMode
                    ? "border-emerald/40 bg-emerald-soft/60 text-emerald"
                    : "border-hairline bg-surface text-slate"
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                <span>{t.hero.toggleXray}</span>
              </button>
            </div>
          </div>

          {/* DUAL-VIEWPORT 3D X-RAY SPLIT SCREEN */}
          <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2">
            {/* LEFT: Baseline Oversized Box */}
            {heroComparison.baselineCarton && (
              <div className="overflow-hidden rounded-xl border border-crimson/35 bg-surface">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-4 py-3">
                  <div>
                    <h2 className="text-sm font-semibold text-ink">
                      {t.hero.baselineLabel}
                    </h2>
                    <p className="text-xs text-slate">{t.hero.baselineSub}</p>
                  </div>
                  <span
                    className={`rounded px-2 py-1 font-mono text-[11px] font-semibold ${
                      heroComparison.baselineCarton.voidFill.ppwrCompliant
                        ? "bg-emerald-soft text-emerald"
                        : "bg-crimson-soft text-crimson"
                    }`}
                  >
                    {heroComparison.baselineCarton.voidFill.ppwrCompliant
                      ? t.hero.ppwrPass
                      : t.hero.ppwrFail}
                  </span>
                </div>

                <CartonCanvas3D
                  carton={heroComparison.baselineCarton}
                  variant="baseline"
                  showVoidFill={showVoidFill}
                  xrayMode={xrayMode}
                  animSeed={animSeed}
                />

                <div className="grid grid-cols-2 gap-3 border-t border-hairline bg-surface px-4 py-3.5 sm:grid-cols-4">
                  <div>
                    <div className="text-[11px] text-graphite">
                      {t.hero.emptySpace}
                    </div>
                    <div className="mt-0.5 font-mono text-sm font-bold text-crimson tabular-nums">
                      {(
                        heroComparison.baselineCarton.voidFill.emptySpaceRatio *
                        100
                      ).toFixed(1)}
                      %
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-graphite">
                      {t.hero.billedOuter}
                    </div>
                    <div className="mt-0.5 font-mono text-sm font-semibold text-ink tabular-nums">
                      {heroComparison.baselineCarton.carrier.billedOuterDims.l}×
                      {heroComparison.baselineCarton.carrier.billedOuterDims.w}×
                      {heroComparison.baselineCarton.carrier.billedOuterDims.h}
                      &quot;
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-graphite">
                      {t.hero.dimWeight}
                    </div>
                    <div className="mt-0.5 font-mono text-sm font-semibold text-crimson tabular-nums">
                      {heroComparison.baselineCarton.carrier.billableWeightLb}{" "}
                      lb
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-graphite">
                      {t.hero.shippingCost}
                    </div>
                    <div className="mt-0.5 font-mono text-sm font-semibold text-ink tabular-nums">
                      $
                      {heroComparison.baselineCarton.carrier.totalShippingUsd.toFixed(
                        2
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* RIGHT: BoxSuite Optimized Box */}
            {heroComparison.optimizedCarton && (
              <div className="overflow-hidden rounded-xl border border-emerald/45 bg-surface">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-4 py-3">
                  <div>
                    <h2 className="text-sm font-semibold text-ink">
                      {t.hero.optimizedLabel}
                    </h2>
                    <p className="text-xs text-slate">{t.hero.optimizedSub}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {heroComparison.optimizedCarton.usedDiagonalRotation && (
                      <span className="rounded bg-ink px-2 py-1 font-mono text-[10px] font-semibold text-white">
                        {t.hero.diagonalBadge}
                      </span>
                    )}
                    {heroComparison.optimizedCarton.wasCutDown && (
                      <span className="rounded bg-ink px-2 py-1 font-mono text-[10px] font-semibold text-white">
                        {t.hero.multiDepthBadge}
                      </span>
                    )}
                    <span
                      className={`rounded px-2 py-1 font-mono text-[11px] font-semibold ${
                        heroComparison.optimizedCarton.voidFill.ppwrCompliant
                          ? "bg-emerald-soft text-emerald"
                          : "bg-crimson-soft text-crimson"
                      }`}
                    >
                      {heroComparison.optimizedCarton.voidFill.ppwrCompliant
                        ? t.hero.ppwrPass
                        : t.hero.ppwrFail}
                    </span>
                  </div>
                </div>

                <CartonCanvas3D
                  carton={heroComparison.optimizedCarton}
                  variant="optimized"
                  showVoidFill={showVoidFill}
                  xrayMode={xrayMode}
                  animSeed={animSeed}
                />

                <div className="grid grid-cols-2 gap-3 border-t border-hairline bg-surface px-4 py-3.5 sm:grid-cols-4">
                  <div>
                    <div className="text-[11px] text-graphite">
                      {t.hero.emptySpace}
                    </div>
                    <div className="mt-0.5 font-mono text-sm font-bold text-emerald tabular-nums">
                      {(
                        heroComparison.optimizedCarton.voidFill
                          .emptySpaceRatio * 100
                      ).toFixed(1)}
                      %
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-graphite">
                      {t.hero.billedOuter}
                    </div>
                    <div className="mt-0.5 font-mono text-sm font-semibold text-ink tabular-nums">
                      {
                        heroComparison.optimizedCarton.carrier.billedOuterDims
                          .l
                      }
                      ×
                      {
                        heroComparison.optimizedCarton.carrier.billedOuterDims
                          .w
                      }
                      ×
                      {
                        heroComparison.optimizedCarton.carrier.billedOuterDims
                          .h
                      }
                      &quot;
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-graphite">
                      {t.hero.dimWeight}
                    </div>
                    <div className="mt-0.5 font-mono text-sm font-semibold text-emerald tabular-nums">
                      {heroComparison.optimizedCarton.carrier.billableWeightLb}{" "}
                      lb
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-graphite">
                      {t.hero.shippingCost}
                    </div>
                    <div className="mt-0.5 font-mono text-sm font-semibold text-emerald tabular-nums">
                      $
                      {heroComparison.optimizedCarton.carrier.totalShippingUsd.toFixed(
                        2
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
          <p className="mt-2 text-right font-mono text-[11px] text-graphite no-print">
            {t.hero.dragHint}
          </p>

          {/* 4 AUDITABLE IMPACT KPI STRIP */}
          <div className="mt-7 grid grid-cols-1 divide-y divide-hairline overflow-hidden rounded-xl border border-hairline bg-surface sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
            {/* KPI 1: PPWR Compliance */}
            <div className="p-5">
              <div className="text-xs font-medium text-slate">
                {t.kpis.ppwrRate}
              </div>
              {isOptimizing || !optOutput || !impact ? (
                <div className="mt-2 h-8 w-28 animate-pulse rounded bg-blueprint" />
              ) : (
                <>
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <span className="font-mono text-2xl font-bold text-emerald tabular-nums">
                      {(
                        optOutput.optimizedMetrics.ppwrComplianceRate * 100
                      ).toFixed(1)}
                      %
                    </span>
                    <span className="font-mono text-xs font-semibold text-emerald tabular-nums">
                      +{impact.ppwrComplianceGainPp.toFixed(1)} pp
                    </span>
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-graphite tabular-nums">
                    {t.kpis.baselinePrefix}:{" "}
                    {(
                      optOutput.baselineMetrics.ppwrComplianceRate * 100
                    ).toFixed(1)}
                    %
                  </div>
                </>
              )}
              <p className="mt-1 text-[11px] text-slate">{t.kpis.ppwrSub}</p>
            </div>

            {/* KPI 2: Physical Waste */}
            <div className="p-5">
              <div className="text-xs font-medium text-slate">
                {t.kpis.physicalWaste}
              </div>
              {isOptimizing || !impact ? (
                <div className="mt-2 h-8 w-32 animate-pulse rounded bg-blueprint" />
              ) : (
                <>
                  <div className="mt-1.5 font-mono text-2xl font-bold text-ink tabular-nums">
                    {Math.round(
                      impact.totalPhysicalWasteSavedKg
                    ).toLocaleString()}{" "}
                    <span className="text-sm font-medium text-slate">kg</span>
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-graphite tabular-nums">
                    {Math.round(impact.boardSavedKg).toLocaleString()} kg{" "}
                    {t.kpis.boardUnitLabel} +{" "}
                    {Math.round(impact.ldpeSavedKg).toLocaleString()} kg LDPE
                  </div>
                </>
              )}
              <p className="mt-1 text-[11px] text-slate">
                {t.kpis.physicalWasteSub}
              </p>
            </div>

            {/* KPI 3: GHG Avoided */}
            <div className="p-5">
              <div className="text-xs font-medium text-slate">
                {t.kpis.ghgAvoided}
              </div>
              {isOptimizing || !impact ? (
                <div className="mt-2 h-8 w-32 animate-pulse rounded bg-blueprint" />
              ) : (
                <>
                  <div className="mt-1.5 font-mono text-2xl font-bold text-emerald tabular-nums">
                    {impact.totalCo2eSavedMT.toFixed(2)}{" "}
                    <span className="text-sm font-medium">MTCO₂e</span>
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-graphite tabular-nums">
                    {annualVolume.toLocaleString()} {t.controls.ordersUnit}
                  </div>
                </>
              )}
              <p className="mt-1 text-[11px] text-slate">
                {t.kpis.ghgAvoidedSub}
              </p>
            </div>

            {/* KPI 4: Cost Saved */}
            <div className="p-5">
              <div className="text-xs font-medium text-slate">
                {t.kpis.costSaved}
              </div>
              {isOptimizing || !impact ? (
                <div className="mt-2 h-8 w-32 animate-pulse rounded bg-blueprint" />
              ) : (
                <>
                  <div className="mt-1.5 font-mono text-2xl font-bold text-ink tabular-nums">
                    ${Math.round(impact.totalSavedUsd).toLocaleString()}
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-graphite tabular-nums">
                    {t.kpis.conservativeBound}: $
                    {Math.round(impact.conservativeSavedUsd).toLocaleString()}
                  </div>
                </>
              )}
              <p className="mt-1 text-[11px] text-slate">
                {t.kpis.costSavedSub}
              </p>
            </div>
          </div>

          {/* OPTIMIZATION & SENSITIVITY CONTROL DECK */}
          <div className="mt-6 rounded-xl border border-hairline bg-surface p-5 no-print">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-4">
              <div className="flex items-center gap-2">
                <Sliders className="h-4 w-4 text-emerald" strokeWidth={1.75} />
                <div>
                  <h2 className="text-sm font-semibold text-ink">
                    {t.controls.title}
                  </h2>
                  <p className="text-xs text-slate">{t.controls.subtitle}</p>
                </div>
              </div>

              {/* Dataset Selector + CSV Import */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDatasetMode("olist-3k-multi")}
                  className={`min-h-[36px] rounded-lg border px-3 font-mono text-xs font-medium ${
                    datasetMode === "olist-3k-multi"
                      ? "border-emerald bg-emerald-soft text-emerald"
                      : "border-hairline bg-canvas text-slate hover:text-ink"
                  }`}
                >
                  {t.controls.datasetMulti3k}
                </button>
                <button
                  type="button"
                  onClick={() => setDatasetMode("olist-10k")}
                  className={`min-h-[36px] rounded-lg border px-3 font-mono text-xs font-medium ${
                    datasetMode === "olist-10k"
                      ? "border-emerald bg-emerald-soft text-emerald"
                      : "border-hairline bg-canvas text-slate hover:text-ink"
                  }`}
                >
                  {t.controls.datasetMixed10k}
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleCsvUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex min-h-[36px] items-center gap-1.5 rounded-lg border border-hairline bg-surface px-3 text-xs font-medium text-ink hover:border-emerald hover:text-emerald"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>{t.controls.uploadCsvBtn}</span>
                </button>
                {datasetMode === "custom" && (
                  <button
                    type="button"
                    onClick={() => {
                      setDatasetMode("olist-3k-multi");
                      setCustomCsvInfo(null);
                      setCsvError(null);
                    }}
                    className="flex min-h-[36px] items-center gap-1 rounded-lg border border-hairline bg-blueprint px-2.5 text-xs text-slate hover:text-ink"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{t.controls.resetOlistBtn}</span>
                  </button>
                )}
              </div>
            </div>

            {csvError && (
              <div className="mt-3 flex items-center gap-2 rounded-lg bg-crimson-soft px-3 py-2 text-xs text-crimson">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{csvError}</span>
              </div>
            )}

            <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Sliders Column (5 cols) */}
              <div className="space-y-5 lg:col-span-5">
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-ink">
                      {t.controls.suiteSizeLabel}
                    </span>
                    <span className="font-mono font-semibold text-emerald tabular-nums">
                      K = {targetK} {t.controls.boxesUnit}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={3}
                    max={12}
                    step={1}
                    value={targetK}
                    onChange={(e) => setTargetK(Number(e.target.value))}
                    className="studio-slider"
                  />
                  <p className="mt-1 text-[11px] text-graphite">
                    {t.controls.suiteSizeHint}
                  </p>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-ink">
                      {t.controls.bufferLabel}
                    </span>
                    <span className="font-mono font-semibold text-ink tabular-nums">
                      {bufferPaddingCm.toFixed(1)} {t.controls.perSideUnit}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={2}
                    step={0.5}
                    value={bufferPaddingCm}
                    onChange={(e) => setBufferPaddingCm(Number(e.target.value))}
                    className="studio-slider"
                  />
                  <p className="mt-1 text-[11px] text-graphite">
                    {t.controls.bufferHint}
                  </p>
                </div>

                {/* Annual Volume Scale */}
                <div>
                  <div className="mb-1.5 text-xs font-medium text-ink">
                    {t.controls.annualVolumeLabel}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {[10000, 50000, 250000].map((vol) => (
                      <button
                        key={vol}
                        type="button"
                        onClick={() => setAnnualVolume(vol)}
                        className={`min-h-[36px] rounded-lg border font-mono text-xs font-medium tabular-nums ${
                          annualVolume === vol
                            ? "border-emerald bg-emerald text-white"
                            : "border-hairline bg-canvas text-slate hover:text-ink"
                        }`}
                      >
                        {vol.toLocaleString()}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Selectors & Feature Toggles (7 cols) */}
              <div className="space-y-4 lg:col-span-7">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-ink">
                      {t.controls.carrierLabel}
                    </label>
                    <select
                      value={carrier}
                      onChange={(e) =>
                        setCarrier(e.target.value as CarrierName)
                      }
                      className="min-h-[40px] w-full rounded-lg border border-hairline bg-canvas px-3 font-mono text-xs text-ink focus:border-emerald focus:outline-none"
                    >
                      <option value="UPS">UPS Ground</option>
                      <option value="FedEx">FedEx Ground</option>
                      <option value="USPS">USPS Ground Advantage</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-ink">
                      {t.controls.boardGradeLabel}
                    </label>
                    <select
                      value={boardGrade}
                      onChange={(e) =>
                        setBoardGrade(e.target.value as BoardGrade)
                      }
                      className="min-h-[40px] w-full rounded-lg border border-hairline bg-canvas px-3 font-mono text-xs text-ink focus:border-emerald focus:outline-none"
                    >
                      <option value="32-ECT-C">{t.controls.board32}</option>
                      <option value="44-ECT-C">{t.controls.board44}</option>
                      <option value="48-ECT-BC">{t.controls.board48}</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-ink">
                      {t.controls.mailerLabel}
                    </label>
                    <select
                      value={mailerPolicy}
                      onChange={(e) =>
                        setMailerPolicy(e.target.value as MailerPolicy)
                      }
                      className="min-h-[40px] w-full rounded-lg border border-hairline bg-canvas px-3 text-xs text-ink focus:border-emerald focus:outline-none"
                    >
                      <option value="curbside-paper">
                        {t.controls.mailerPaper}
                      </option>
                      <option value="lightweight-poly">
                        {t.controls.mailerPoly}
                      </option>
                      <option value="disabled">
                        {t.controls.mailerDisabled}
                      </option>
                    </select>
                  </div>
                </div>

                {/* Feature Switches */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {[
                    {
                      checked: enableDimSafe,
                      toggle: () => setEnableDimSafe((v) => !v),
                      label: t.controls.dimSafeLabel,
                    },
                    {
                      checked: enableDiagonalRotation,
                      toggle: () => setEnableDiagonalRotation((v) => !v),
                      label: t.controls.diagonalLabel,
                    },
                    {
                      checked: enableMultiDepth,
                      toggle: () => setEnableMultiDepth((v) => !v),
                      label: t.controls.multiDepthLabel,
                    },
                    {
                      checked: enableMultiBoxSplit,
                      toggle: () => setEnableMultiBoxSplit((v) => !v),
                      label: t.controls.multiSplitLabel,
                    },
                    {
                      checked: enableSipp,
                      toggle: () => setEnableSipp((v) => !v),
                      label: t.controls.sippLabel,
                    },
                  ].map((sw) => (
                    <button
                      key={sw.label}
                      type="button"
                      onClick={sw.toggle}
                      aria-pressed={sw.checked}
                      className={`flex min-h-[42px] items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs font-medium transition-all ${
                        sw.checked
                          ? "border-emerald bg-emerald-soft/60 text-emerald"
                          : "border-hairline bg-canvas text-slate hover:text-ink"
                      }`}
                    >
                      <span className="leading-snug">{sw.label}</span>
                      <CheckCircle2
                        className={`h-4 w-4 shrink-0 ${
                          sw.checked ? "text-emerald" : "text-hairline"
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2: 12x12x12 TRAP & 1:1 DXF GENERATOR */}
        <TrapCalculatorCard
          carrier={carrier}
          regime={regime}
          boardGrade={boardGrade}
          t={t}
        />

        {/* SECTION 3: OLIST 10K BENCHMARK & PARETO FRONTIER */}
        <BenchmarkDashboard
          output={optOutput}
          impact={impact}
          options={options}
          annualVolume={annualVolume}
          datasetLabel={datasetLabel}
          isLoading={isOptimizing}
          t={t}
        />

        {/* SECTION 4: TRANSPARENT METHODOLOGY & PPWR TIMELINE */}
        <MethodologyView
          cleaningReport={cleaningReport}
          locale={locale}
          t={t}
        />
      </main>

      <footer className="border-t border-hairline bg-surface py-8 no-print">
        <div className="mx-auto flex max-w-[1440px] flex-col justify-between gap-3 px-4 text-xs text-slate sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div>
            <div className="font-semibold text-ink">{t.footer.tagline}</div>
            <div className="mt-0.5">{t.footer.builtFor}</div>
          </div>
          <div className="font-mono text-[11px] text-graphite">
            {t.footer.zeroBackend}
          </div>
        </div>
      </footer>
    </div>
  );
}
