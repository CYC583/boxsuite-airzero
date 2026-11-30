"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  Layers,
  Play,
  Printer,
  RotateCcw,
  Upload,
} from "lucide-react";
import {
  BoardGrade,
  BoxSpec,
  CarrierName,
  CarrierRegime,
  MailerPolicy,
  Order,
  OrderItem,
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
import { computeOuterDims } from "@/engine/corrugatedPhysics";
import { Locale, StudioTab, TRANSLATIONS } from "@/i18n/translations";
import { HeaderBar } from "@/components/HeaderBar";
import { TrapCalculatorCard } from "@/components/TrapCalculatorCard";
import { BenchmarkDashboard } from "@/components/BenchmarkDashboard";
import { OrderSandboxDrawer } from "@/components/OrderSandboxDrawer";
import { PackingSlipModal } from "@/components/PackingSlipModal";
import { CarrierShowdownStrip } from "@/components/CarrierShowdownStrip";
import type { SyncedCameraState } from "@/components/CartonCanvas3D";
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
      <div className="h-[310px] w-full animate-pulse bg-stage sm:h-[360px]" />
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

const SAMPLE_CSV_CONTENT = [
  "order_id,sku,category,length_in,width_in,height_in,weight_lb",
  "ORD-1001,CERAMIC-MUG,housewares,6.5,4.0,4.5,1.1",
  "ORD-1001,COFFEE-GRINDER,small_appliances,5.5,3.0,4.2,0.9",
  "ORD-1002,CARBON-TRIPOD,electronics,15.0,2.0,1.5,1.4",
  "ORD-1003,COTTON-HOODIE,fashion_male_clothing,11.0,8.5,1.8,0.8",
  "ORD-1004,HARDCOVER-BOOK,books,10.0,8.0,2.0,1.6",
  "ORD-1004,DESK-LAMP,housewares,9.0,6.0,4.5,2.1",
].join("\n");

export default function BoxSuiteStudioPage() {
  const [locale, setLocale] = useState<Locale>("en");
  const [activeTab, setActiveTab] = useState<StudioTab>("step1");
  const t = TRANSLATIONS[locale];

  // Step 1: 3D Studio View Controls
  const [presetKey, setPresetKey] = useState<
    "hero" | "diagonal" | "multidepth" | "custom"
  >("hero");
  const [customOrder, setCustomOrder] = useState<Order>(HERO_SHOWCASE_ORDER);
  const [showVoidFill, setShowVoidFill] = useState<boolean>(true);
  const [xrayMode, setXrayMode] = useState<boolean>(true);
  const [animSeed, setAnimSeed] = useState<number>(1);
  const [visibleStep, setVisibleStep] = useState<number>(99);
  const [highlightedIndex, setHighlightedIndex] = useState<number | null>(null);
  const cameraSyncRef = useRef<SyncedCameraState>({
    position: [12, 9, 13],
    activeViewport: null,
  });
  const olistDrawIdxRef = useRef<number>(0);

  // Step 2: Optimizer Settings
  const [advancedOpen, setAdvancedOpen] = useState<boolean>(false);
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
  const [slipModalOpen, setSlipModalOpen] = useState<boolean>(false);
  const [customBaseline, setCustomBaseline] = useState<BoxSpec[]>(() =>
    getSmbBaselineSuite("32-ECT-C")
  );

  // Dataset & Worker State
  const [datasetMode, setDatasetMode] = useState<
    "olist-3k-multi" | "olist-10k" | "custom"
  >("olist-3k-multi");
  const [orders, setOrders] = useState<Order[]>([]);
  const [customCsvInfo, setCustomCsvInfo] = useState<string | null>(null);
  const [csvError, setCsvError] = useState<string | null>(null);
  const [cleaningReport, setCleaningReport] = useState<CleaningReport | null>(
    null
  );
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

  useEffect(() => {
    fetch("/data/olist-cleaning-report.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setCleaningReport(data);
      })
      .catch(() => {});
  }, []);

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
            setOptOutput(
              optimizeBoxSuite({
                orders,
                targetK,
                options,
                customBaselineSuite: customBaseline,
                annualizedOrders: annualVolume,
                computeFullPareto: true,
              })
            );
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
            customBaselineSuite: customBaseline,
            annualizedOrders: annualVolume,
            computeFullPareto: true,
          });
        } else {
          setOptOutput(
            optimizeBoxSuite({
              orders,
              targetK,
              options,
              customBaselineSuite: customBaseline,
              annualizedOrders: annualVolume,
              computeFullPareto: true,
            })
          );
          setIsOptimizing(false);
        }
      } catch {
        setOptOutput(
          optimizeBoxSuite({
            orders,
            targetK,
            options,
            customBaselineSuite: customBaseline,
            annualizedOrders: annualVolume,
            computeFullPareto: true,
          })
        );
        setIsOptimizing(false);
      }
    }, 60);

    return () => clearTimeout(timer);
  }, [orders, targetK, options, annualVolume, customBaseline]);

  useEffect(() => {
    return () => {
      workerRef.current?.terminate();
    };
  }, []);

  const heroComparison = useMemo(() => {
    const activeOrder =
      presetKey === "custom"
        ? customOrder
        : presetKey === "hero"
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
  }, [presetKey, customOrder, boardGrade, options, enableDimSafe, enableMultiDepth]);

  const handleUpdateCustomOrder = (items: OrderItem[]) => {
    setCustomOrder({
      orderId:
        presetKey === "custom" ? customOrder.orderId : "CUSTOM-SANDBOX-01",
      items,
    });
    setPresetKey("custom");
    setVisibleStep(items.length);
    setHighlightedIndex(null);
    setAnimSeed((s) => s + 1);
  };

  const handleDrawRealOlistOrder = () => {
    const multiPool = orders.filter(
      (o) => o.items.length >= 2 && o.items.length <= 5
    );
    const pool = multiPool.length > 0 ? multiPool : orders;
    if (pool.length === 0) return;
    const picked = pool[olistDrawIdxRef.current % pool.length];
    olistDrawIdxRef.current += 7; // deterministic stride across real Olist orders
    setCustomOrder({
      orderId: `OLIST-${picked.orderId}`,
      items: picked.items,
    });
    setPresetKey("custom");
    setVisibleStep(picked.items.length);
    setHighlightedIndex(null);
    setAnimSeed((s) => s + 1);
  };

  const handleInspectOrderIn3D = (orderId: string) => {
    const found = orders.find((o) => o.orderId === orderId);
    if (!found) return;
    setCustomOrder({
      orderId: `OLIST-${found.orderId}`,
      items: found.items,
    });
    setPresetKey("custom");
    setVisibleStep(found.items.length);
    setHighlightedIndex(null);
    setAnimSeed((s) => s + 1);
    setActiveTab("step1");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const impact = useMemo(() => {
    if (!optOutput) return null;
    return computeImpactDelta(
      optOutput.baselineMetrics,
      optOutput.optimizedMetrics,
      annualVolume
    );
  }, [optOutput, annualVolume]);

  const datasetLabel =
    datasetMode === "custom" && customCsvInfo
      ? customCsvInfo
      : datasetMode === "olist-10k"
        ? t.step2.datasetMixed10k
        : t.step2.datasetMulti3k;

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvError(null);

    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseOrdersCsv(String(reader.result ?? ""));
      if (parsed.error) {
        setCsvError(parsed.error);
        return;
      }
      setDatasetMode("custom");
      setOrders(parsed.orders);
      setCustomCsvInfo(
        `${file.name} (${parsed.orders.length.toLocaleString()})`
      );
    };
    reader.readAsText(file);
  };

  const handleDownloadSampleCsv = () => {
    const blob = new Blob([SAMPLE_CSV_CONTENT], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "boxsuite-sample-orders.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPassportJson = () => {
    if (!optOutput || !impact) return;
    const passport = {
      schema: "EU-PPWR-2025-40-ART-24-COMPLIANCE-PASSPORT/v1.0",
      generatedAt: new Date().toISOString(),
      dataset: datasetLabel,
      annualizedOrderVolume: annualVolume,
      auditSummary: {
        baselinePpwrCompliancePct: Number(
          (optOutput.baselineMetrics.ppwrComplianceRate * 100).toFixed(2)
        ),
        optimizedPpwrCompliancePct: Number(
          (optOutput.optimizedMetrics.ppwrComplianceRate * 100).toFixed(2)
        ),
        annualCorrugatedSavedKg: impact.boardSavedKg,
        annualLdpeSavedKg: impact.ldpeSavedKg,
        annualTotalCo2eSavedMT: impact.totalCo2eSavedMT,
        annualEstimatedSavingsUsd: impact.totalSavedUsd,
      },
      recommendedBoxSuite: optOutput.optimizedSuite.map((box) => ({
        id: box.id,
        innerDimsIn: box.innerDims,
        outerDimsIn: computeOuterDims(box.innerDims, box.boardGrade, false),
        boardGrade: box.boardGrade,
      })),
    };

    const blob = new Blob([JSON.stringify(passport, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `boxsuite-eu-ppwr-audit-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-[100dvh] bg-mist text-ink">
      <HeaderBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        locale={locale}
        onToggleLocale={setLocale}
        t={t}
      />

      <main className="mx-auto max-w-[1400px] px-5 py-7 sm:px-8 sm:py-9">
        {/* ================= STEP 1: SEE THE WASTE ================= */}
        {activeTab === "step1" && (
          <div className="space-y-6">
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
              <div className="max-w-2xl">
                <h1
                  className="font-bold tracking-tight text-ink"
                  style={{ fontSize: "clamp(1.75rem, 3vw, 2.5rem)", lineHeight: 1.14 }}
                >
                  {t.step1.headline}
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-slate">
                  {t.step1.subhead}
                </p>
              </div>

              {/* Example Preset Chips */}
              <div className="flex flex-wrap items-center gap-2 no-print">
                <span className="mr-1 text-xs font-medium text-steel">
                  {t.step1.pickExample}
                </span>
                {(
                  [
                    { id: "hero", label: t.step1.presetHero },
                    { id: "diagonal", label: t.step1.presetDiagonal },
                    { id: "multidepth", label: t.step1.presetMultiDepth },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setPresetKey(p.id);
                      setVisibleStep(99);
                      setHighlightedIndex(null);
                      setAnimSeed((s) => s + 1);
                    }}
                    className={`min-h-[38px] rounded-xl border px-3.5 text-xs font-medium transition-all ${
                      presetKey === p.id
                        ? "border-cobalt-border bg-cobalt-soft text-cobalt shadow-xs"
                        : "border-hairline bg-sheet text-slate hover:border-hairline-strong hover:text-ink"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Clean Elevated Dual 3D Viewports (zero harsh outer red/green borders) */}
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              {heroComparison.baselineCarton && (
                <div className="studio-card overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-5 py-4">
                    <div>
                      <h2 className="text-sm font-semibold text-ink">
                        {t.step1.beforeTitle}
                      </h2>
                      <p className="text-xs text-slate">{t.step1.beforeSub}</p>
                    </div>
                    <span
                      className={`rounded-full border px-2.5 py-1 font-mono text-[10px] font-semibold ${
                        heroComparison.baselineCarton.voidFill.ppwrCompliant
                          ? "border-sage-border bg-sage-soft text-sage"
                          : "border-coral-border bg-coral-soft text-coral"
                      }`}
                    >
                      {heroComparison.baselineCarton.voidFill.ppwrCompliant
                        ? t.step1.euPass
                        : t.step1.euFail}
                    </span>
                  </div>

                  <CartonCanvas3D
                    viewportId="baseline"
                    carton={heroComparison.baselineCarton}
                    variant="baseline"
                    showVoidFill={showVoidFill}
                    xrayMode={xrayMode}
                    animSeed={animSeed}
                    visibleStepCount={visibleStep}
                    highlightedIndex={highlightedIndex}
                    cameraSyncRef={cameraSyncRef}
                  />

                  <div className="grid grid-cols-2 divide-x divide-hairline border-t border-hairline bg-sheet sm:grid-cols-4">
                    <div className="px-4 py-3.5">
                      <div className="text-[11px] text-steel">
                        {t.step1.emptyAir}
                      </div>
                      <div className="mt-0.5 font-mono text-base font-bold text-coral tabular-nums">
                        {(
                          heroComparison.baselineCarton.voidFill
                            .emptySpaceRatio * 100
                        ).toFixed(1)}
                        %
                      </div>
                    </div>
                    <div className="px-4 py-3.5">
                      <div className="text-[11px] text-steel">
                        {t.step1.billedSize}
                      </div>
                      <div className="mt-0.5 font-mono text-sm font-semibold text-ink tabular-nums">
                        {
                          heroComparison.baselineCarton.carrier.billedOuterDims
                            .l
                        }
                        ×
                        {
                          heroComparison.baselineCarton.carrier.billedOuterDims
                            .w
                        }
                        ×
                        {
                          heroComparison.baselineCarton.carrier.billedOuterDims
                            .h
                        }
                        &quot;
                      </div>
                    </div>
                    <div className="px-4 py-3.5">
                      <div className="text-[11px] text-steel">
                        {t.step1.billedWeight}
                      </div>
                      <div className="mt-0.5 font-mono text-sm font-semibold text-coral tabular-nums">
                        {heroComparison.baselineCarton.carrier.billableWeightLb}{" "}
                        lb
                      </div>
                    </div>
                    <div className="px-4 py-3.5">
                      <div className="text-[11px] text-steel">
                        {t.step1.estCost}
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

              {heroComparison.optimizedCarton && (
                <div className="studio-card overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-5 py-4">
                    <div>
                      <h2 className="text-sm font-semibold text-ink">
                        {t.step1.afterTitle}
                      </h2>
                      <p className="text-xs text-slate">{t.step1.afterSub}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {heroComparison.optimizedCarton.usedDiagonalRotation && (
                        <span className="rounded-full border border-cobalt-border bg-cobalt-soft px-2.5 py-1 font-mono text-[10px] font-semibold text-cobalt">
                          {t.step1.diagonalTag}
                        </span>
                      )}
                      {heroComparison.optimizedCarton.wasCutDown && (
                        <span className="rounded-full border border-cobalt-border bg-cobalt-soft px-2.5 py-1 font-mono text-[10px] font-semibold text-cobalt">
                          {t.step1.cutDownTag}
                        </span>
                      )}
                      <span
                        className={`rounded-full border px-2.5 py-1 font-mono text-[10px] font-semibold ${
                          heroComparison.optimizedCarton.voidFill.ppwrCompliant
                            ? "border-sage-border bg-sage-soft text-sage"
                            : "border-coral-border bg-coral-soft text-coral"
                        }`}
                      >
                        {heroComparison.optimizedCarton.voidFill.ppwrCompliant
                          ? t.step1.euPass
                          : t.step1.euFail}
                      </span>
                    </div>
                  </div>

                  <CartonCanvas3D
                    viewportId="optimized"
                    carton={heroComparison.optimizedCarton}
                    variant="optimized"
                    showVoidFill={showVoidFill}
                    xrayMode={xrayMode}
                    animSeed={animSeed}
                    visibleStepCount={visibleStep}
                    highlightedIndex={highlightedIndex}
                    cameraSyncRef={cameraSyncRef}
                  />

                  <div className="grid grid-cols-2 divide-x divide-hairline border-t border-hairline bg-sheet sm:grid-cols-4">
                    <div className="px-4 py-3.5">
                      <div className="text-[11px] text-steel">
                        {t.step1.emptyAir}
                      </div>
                      <div className="mt-0.5 font-mono text-base font-bold text-sage tabular-nums">
                        {(
                          heroComparison.optimizedCarton.voidFill
                            .emptySpaceRatio * 100
                        ).toFixed(1)}
                        %
                      </div>
                    </div>
                    <div className="px-4 py-3.5">
                      <div className="text-[11px] text-steel">
                        {t.step1.billedSize}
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
                    <div className="px-4 py-3.5">
                      <div className="text-[11px] text-steel">
                        {t.step1.billedWeight}
                      </div>
                      <div className="mt-0.5 font-mono text-sm font-semibold text-sage tabular-nums">
                        {
                          heroComparison.optimizedCarton.carrier
                            .billableWeightLb
                        }{" "}
                        lb
                      </div>
                    </div>
                    <div className="px-4 py-3.5">
                      <div className="text-[11px] text-steel">
                        {t.step1.estCost}
                      </div>
                      <div className="mt-0.5 font-mono text-sm font-semibold text-sage tabular-nums">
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

            {/* Interactive Step Scrubber, Item Legend & Custom Order Sandbox */}
            <OrderSandboxDrawer
              order={heroComparison.order}
              optimizedCarton={heroComparison.optimizedCarton}
              visibleStep={visibleStep}
              onChangeVisibleStep={setVisibleStep}
              highlightedIndex={highlightedIndex}
              onHoverItem={setHighlightedIndex}
              onUpdateCustomOrder={handleUpdateCustomOrder}
              onDrawRealOlistOrder={handleDrawRealOlistOrder}
              hasRealOlistOrders={orders.length > 0}
              locale={locale}
            />

            {/* Live 3-Carrier Tariff Shock Showdown (UPS vs FedEx vs USPS) */}
            <CarrierShowdownStrip
              baselineCarton={heroComparison.baselineCarton}
              optimizedCarton={heroComparison.optimizedCarton}
              locale={locale}
            />

            {/* Bottom Utility Dock + Single Primary CTA */}
            <div className="studio-card flex flex-col items-start justify-between gap-4 px-5 py-4 sm:flex-row sm:items-center no-print">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAnimSeed((s) => s + 1)}
                  className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-hairline bg-sheet px-3.5 text-xs font-medium text-ink shadow-xs transition-all hover:border-hairline-strong hover:bg-stone"
                >
                  <Play className="h-3.5 w-3.5 text-cobalt" />
                  <span>{t.step1.replay}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowVoidFill((v) => !v)}
                  className={`flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-medium transition-all ${
                    showVoidFill
                      ? "border-cobalt-border bg-cobalt-soft text-cobalt"
                      : "border-hairline bg-sheet text-slate hover:text-ink"
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>{t.step1.showBubbles}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setXrayMode((v) => !v)}
                  className={`flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-medium transition-all ${
                    xrayMode
                      ? "border-cobalt-border bg-cobalt-soft text-cobalt"
                      : "border-hairline bg-sheet text-slate hover:text-ink"
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>{t.step1.xrayBox}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSlipModalOpen(true)}
                  className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-hairline bg-sheet px-3.5 text-xs font-medium text-ink shadow-xs transition-all hover:border-hairline-strong hover:bg-stone"
                >
                  <Printer className="h-3.5 w-3.5 text-cobalt" />
                  <span>
                    {locale === "zh-TW" ? "打包指引卡 / JSON" : "Packing Slip & JSON"}
                  </span>
                </button>
                <span className="ml-2 hidden font-mono text-[11px] text-steel xl:inline">
                  {t.step1.dragTip}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setActiveTab("step2")}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-ink px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-ink/90 active:translate-y-[1px] sm:w-auto"
              >
                <span>{t.step1.nextCta}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* ================= STEP 2: FIND YOUR BEST BOXES ================= */}
        {activeTab === "step2" && (
          <div className="space-y-6">
            <div className="max-w-3xl">
              <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                {t.step2.title}
              </h1>
              <p className="mt-1.5 text-sm text-slate">{t.step2.subtitle}</p>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left Guided Inspector (4 cols) */}
              <aside className="space-y-5 lg:col-span-4 no-print">
                {/* 1. Choose Data */}
                <div className="studio-card p-5">
                  <h2 className="text-xs font-bold tracking-wide text-ink uppercase">
                    {t.step2.section1Title}
                  </h2>
                  <p className="mt-1 text-xs text-slate">
                    {t.step2.section1Hint}
                  </p>
                  <div className="mt-3.5 space-y-2">
                    <button
                      type="button"
                      onClick={() => setDatasetMode("olist-3k-multi")}
                      className={`flex min-h-[42px] w-full items-center justify-between rounded-xl border px-3.5 text-xs font-medium transition-all ${
                        datasetMode === "olist-3k-multi"
                          ? "border-cobalt-border bg-cobalt-soft text-cobalt"
                          : "border-hairline bg-stone text-slate hover:border-hairline-strong hover:text-ink"
                      }`}
                    >
                      <span>{t.step2.datasetMulti3k}</span>
                      <span className="font-mono text-[10px] opacity-75">
                        Olist
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDatasetMode("olist-10k")}
                      className={`flex min-h-[42px] w-full items-center justify-between rounded-xl border px-3.5 text-xs font-medium transition-all ${
                        datasetMode === "olist-10k"
                          ? "border-cobalt-border bg-cobalt-soft text-cobalt"
                          : "border-hairline bg-stone text-slate hover:border-hairline-strong hover:text-ink"
                      }`}
                    >
                      <span>{t.step2.datasetMixed10k}</span>
                      <span className="font-mono text-[10px] opacity-75">
                        Olist
                      </span>
                    </button>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".csv,text/csv"
                      onChange={handleCsvUpload}
                      className="hidden"
                    />
                    <div className="grid grid-cols-2 gap-2 pt-1.5">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-hairline bg-sheet px-3 text-xs font-medium text-ink shadow-xs transition-all hover:border-hairline-strong hover:bg-stone"
                      >
                        <Upload className="h-3.5 w-3.5 text-cobalt" />
                        <span>{t.step2.uploadCsv}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadSampleCsv}
                        className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-hairline bg-stone px-3 text-xs font-medium text-slate transition-all hover:text-ink"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>{t.step2.downloadTemplate}</span>
                      </button>
                    </div>

                    {datasetMode === "custom" && (
                      <button
                        type="button"
                        onClick={() => {
                          setDatasetMode("olist-3k-multi");
                          setCustomCsvInfo(null);
                          setCsvError(null);
                        }}
                        className="flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-xl border border-hairline bg-stone text-xs text-slate hover:text-ink"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>{t.step2.resetData}</span>
                      </button>
                    )}

                    {csvError && (
                      <div className="flex items-start gap-2 rounded-xl border border-coral-border bg-coral-soft p-3 text-xs text-coral">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{csvError}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* 2. Basic Setup */}
                <div className="studio-card space-y-5 p-5">
                  <h2 className="text-xs font-bold tracking-wide text-ink uppercase">
                    {t.step2.section2Title}
                  </h2>

                  <div>
                    <div className="mb-2 flex items-center justify-between text-xs">
                      <span className="font-medium text-slate">
                        {t.step2.boxCountLabel}
                      </span>
                      <span className="font-mono font-bold text-cobalt tabular-nums">
                        {targetK}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={3}
                      max={12}
                      step={1}
                      value={targetK}
                      onChange={(e) => setTargetK(Number(e.target.value))}
                      className="studio-range"
                    />
                    <p className="mt-1.5 text-[11px] text-steel">
                      {t.step2.boxCountHint}
                    </p>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate">
                      {t.step2.carrierLabel}
                    </label>
                    <select
                      value={carrier}
                      onChange={(e) =>
                        setCarrier(e.target.value as CarrierName)
                      }
                      className="min-h-[40px] w-full rounded-xl border border-hairline bg-stone px-3 font-mono text-xs text-ink focus:border-cobalt focus:outline-none"
                    >
                      <option value="UPS">UPS Ground</option>
                      <option value="FedEx">FedEx Ground</option>
                      <option value="USPS">USPS Ground Advantage</option>
                    </select>
                  </div>

                  <div>
                    <div className="mb-1.5 text-xs font-medium text-slate">
                      {t.step2.annualOrdersLabel}
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {[10000, 50000, 250000].map((vol) => (
                        <button
                          key={vol}
                          type="button"
                          onClick={() => setAnnualVolume(vol)}
                          className={`min-h-[38px] rounded-xl border font-mono text-xs font-medium tabular-nums transition-all ${
                            annualVolume === vol
                              ? "border-cobalt bg-cobalt text-white shadow-xs"
                              : "border-hairline bg-stone text-slate hover:text-ink"
                          }`}
                        >
                          {vol.toLocaleString()}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 3. Collapsible Advanced Options */}
                <div className="studio-card overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setAdvancedOpen((v) => !v)}
                    className="flex min-h-[54px] w-full items-center justify-between px-5 py-3.5 text-left transition-colors hover:bg-stone"
                  >
                    <div>
                      <div className="text-xs font-semibold text-ink">
                        {t.step2.advancedToggle}
                      </div>
                      <div className="text-[11px] text-steel">
                        {t.step2.advancedHint}
                      </div>
                    </div>
                    {advancedOpen ? (
                      <ChevronUp className="h-4 w-4 text-steel" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-steel" />
                    )}
                  </button>

                  {advancedOpen && (
                    <div className="space-y-4 border-t border-hairline p-5">
                      <div>
                        <div className="mb-1.5 text-xs font-medium text-slate">
                          {t.step2.tariffRuleLabel}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setRegime("legacy-2024")}
                            className={`min-h-[36px] rounded-xl border px-2 text-xs font-medium ${
                              regime === "legacy-2024"
                                ? "border-ink bg-ink text-white"
                                : "border-hairline bg-stone text-slate"
                            }`}
                          >
                            {t.step2.legacy2024}
                          </button>
                          <button
                            type="button"
                            onClick={() => setRegime("current-2026-12-21")}
                            className={`min-h-[36px] rounded-xl border px-2 font-mono text-xs font-semibold ${
                              regime === "current-2026-12-21"
                                ? "border-coral-border bg-coral-soft text-coral"
                                : "border-hairline bg-stone text-slate"
                            }`}
                          >
                            {t.step2.current2026}
                          </button>
                        </div>
                      </div>

                      <div>
                        <div className="mb-1.5 flex justify-between text-xs">
                          <span className="font-medium text-slate">
                            {t.step2.paddingLabel}
                          </span>
                          <span className="font-mono font-semibold text-ink tabular-nums">
                            {bufferPaddingCm.toFixed(1)} {t.step2.paddingUnit}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={2}
                          step={0.5}
                          value={bufferPaddingCm}
                          onChange={(e) =>
                            setBufferPaddingCm(Number(e.target.value))
                          }
                          className="studio-range"
                        />
                      </div>

                      <div className="grid grid-cols-1 gap-3">
                        <div>
                          <label className="mb-1 block text-xs font-medium text-slate">
                            {t.step2.boardGradeLabel}
                          </label>
                          <select
                            value={boardGrade}
                            onChange={(e) =>
                              setBoardGrade(e.target.value as BoardGrade)
                            }
                            className="min-h-[38px] w-full rounded-xl border border-hairline bg-stone px-3 text-xs text-ink"
                          >
                            <option value="32-ECT-C">{t.step2.board32}</option>
                            <option value="44-ECT-C">{t.step2.board44}</option>
                            <option value="48-ECT-BC">{t.step2.board48}</option>
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-slate">
                            {t.step2.mailerLabel}
                          </label>
                          <select
                            value={mailerPolicy}
                            onChange={(e) =>
                              setMailerPolicy(e.target.value as MailerPolicy)
                            }
                            className="min-h-[38px] w-full rounded-xl border border-hairline bg-stone px-3 text-xs text-ink"
                          >
                            <option value="curbside-paper">
                              {t.step2.mailerPaper}
                            </option>
                            <option value="lightweight-poly">
                              {t.step2.mailerPoly}
                            </option>
                            <option value="disabled">
                              {t.step2.mailerDisabled}
                            </option>
                          </select>
                        </div>
                      </div>

                      <div className="space-y-2">
                        {[
                          {
                            on: enableDimSafe,
                            fn: () => setEnableDimSafe((v) => !v),
                            label: t.step2.dimSafeLabel,
                          },
                          {
                            on: enableDiagonalRotation,
                            fn: () => setEnableDiagonalRotation((v) => !v),
                            label: t.step2.diagonalLabel,
                          },
                          {
                            on: enableMultiDepth,
                            fn: () => setEnableMultiDepth((v) => !v),
                            label: t.step2.multiDepthLabel,
                          },
                          {
                            on: enableMultiBoxSplit,
                            fn: () => setEnableMultiBoxSplit((v) => !v),
                            label: t.step2.splitLabel,
                          },
                          {
                            on: enableSipp,
                            fn: () => setEnableSipp((v) => !v),
                            label: t.step2.sippLabel,
                          },
                        ].map((sw) => (
                          <button
                            key={sw.label}
                            type="button"
                            onClick={sw.fn}
                            className={`flex min-h-[40px] w-full items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-left text-xs font-medium transition-all ${
                              sw.on
                                ? "border-cobalt-border bg-cobalt-soft text-cobalt"
                                : "border-hairline bg-stone text-slate hover:text-ink"
                            }`}
                          >
                            <span>{sw.label}</span>
                            <CheckCircle2
                              className={`h-4 w-4 shrink-0 ${
                                sw.on ? "text-cobalt" : "text-hairline-strong"
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                      {/* Editable Current Warehouse Baseline Boxes */}
                      <div className="border-t border-hairline pt-3">
                        <div className="mb-2 flex items-center justify-between">
                          <span className="text-xs font-medium text-slate">
                            {locale === "zh-TW"
                              ? "我目前倉庫用的紙箱（對照組）"
                              : "My Current Warehouse Boxes (Baseline)"}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setCustomBaseline(getSmbBaselineSuite(boardGrade))
                            }
                            className="font-mono text-[10px] text-cobalt hover:underline"
                          >
                            {locale === "zh-TW" ? "還原預設" : "Reset"}
                          </button>
                        </div>
                        <div className="space-y-1.5">
                          {customBaseline.slice(0, 3).map((box, bIdx) => (
                            <div
                              key={box.id}
                              className="grid grid-cols-3 gap-1.5 font-mono text-[11px]"
                            >
                              {(["l", "w", "h"] as const).map((axis) => (
                                <input
                                  key={axis}
                                  type="number"
                                  min={4}
                                  max={36}
                                  step={1}
                                  aria-label={`${box.id} ${axis}`}
                                  value={box.innerDims[axis]}
                                  onChange={(e) => {
                                    const v = Math.max(
                                      4,
                                      Math.min(36, Number(e.target.value) || 8)
                                    );
                                    setCustomBaseline((prev) =>
                                      prev.map((b, i) =>
                                        i === bIdx
                                          ? {
                                              ...b,
                                              innerDims: {
                                                ...b.innerDims,
                                                [axis]: v,
                                              },
                                            }
                                          : b
                                      )
                                    );
                                  }}
                                  className="rounded-lg border border-hairline bg-stone px-2 py-1 text-center text-xs text-ink focus:border-cobalt focus:outline-none"
                                />
                              ))}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </aside>

              {/* Right Main Results Stage (8 cols) */}
              <div className="lg:col-span-8">
                <BenchmarkDashboard
                  output={optOutput}
                  impact={impact}
                  options={options}
                  annualVolume={annualVolume}
                  datasetLabel={datasetLabel}
                  isLoading={isOptimizing}
                  onSelectPadding={setBufferPaddingCm}
                  onInspectOrderIn3D={handleInspectOrderIn3D}
                  onGoStep3={() => setActiveTab("step3")}
                  locale={locale}
                  t={t}
                />
              </div>
            </div>
          </div>
        )}

        {/* ================= STEP 3: BOX CHECKUP & CUT FILES ================= */}
        {activeTab === "step3" && (
          <TrapCalculatorCard
            carrier={carrier}
            regime={regime}
            boardGrade={boardGrade}
            onExportPassport={handleExportPassportJson}
            onOpenPackingSlip={() => setSlipModalOpen(true)}
            hasAuditData={Boolean(optOutput && impact)}
            onBackToStep2={() => setActiveTab("step2")}
            t={t}
          />
        )}

        {/* ================= TAB 4: HOW WE CALCULATE ================= */}
        {activeTab === "method" && (
          <MethodologyView
            cleaningReport={cleaningReport}
            locale={locale}
            t={t}
          />
        )}
      </main>

      <PackingSlipModal
        open={slipModalOpen}
        onClose={() => setSlipModalOpen(false)}
        order={heroComparison.order}
        carton={heroComparison.optimizedCarton}
        locale={locale}
      />
    </div>
  );
}
