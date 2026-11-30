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
      <div className="h-[310px] w-full animate-pulse bg-obsidian sm:h-[360px]" />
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
  const [presetKey, setPresetKey] = useState<"hero" | "diagonal" | "multidepth">(
    "hero"
  );
  const [showVoidFill, setShowVoidFill] = useState<boolean>(true);
  const [xrayMode, setXrayMode] = useState<boolean>(true);
  const [animSeed, setAnimSeed] = useState<number>(1);

  // Step 2: Optimizer Settings (Progressive disclosure: Advanced collapsed by default)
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
            annualizedOrders: annualVolume,
            computeFullPareto: true,
          });
        } else {
          setOptOutput(
            optimizeBoxSuite({
              orders,
              targetK,
              options,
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
            annualizedOrders: annualVolume,
            computeFullPareto: true,
          })
        );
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
    <div className="min-h-[100dvh] bg-obsidian text-chalk">
      <HeaderBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        locale={locale}
        onToggleLocale={setLocale}
        t={t}
      />

      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8">
        {/* ================= STEP 1: SEE THE WASTE (3-SECOND 3D DEMO) ================= */}
        {activeTab === "step1" && (
          <div className="space-y-6">
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
              <div className="max-w-2xl">
                <h1
                  className="font-bold tracking-tight text-chalk"
                  style={{ fontSize: "clamp(1.75rem, 3vw, 2.5rem)", lineHeight: 1.15 }}
                >
                  {t.step1.headline}
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-aluminum">
                  {t.step1.subhead}
                </p>
              </div>

              {/* Example Picker + View Toggles */}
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
                      setAnimSeed((s) => s + 1);
                    }}
                    className={`min-h-[36px] rounded-md border px-3 text-xs font-medium transition-colors ${
                      presetKey === p.id
                        ? "border-signal bg-signal-soft text-signal-hover"
                        : "border-line bg-panel text-aluminum hover:border-chalk/30 hover:text-chalk"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Dual 3D Studio Viewports */}
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {heroComparison.baselineCarton && (
                <div className="overflow-hidden rounded-lg border border-alert/40 bg-panel">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
                    <div>
                      <h2 className="text-sm font-semibold text-chalk">
                        {t.step1.beforeTitle}
                      </h2>
                      <p className="text-xs text-aluminum">
                        {t.step1.beforeSub}
                      </p>
                    </div>
                    <span
                      className={`rounded px-2 py-1 font-mono text-[10px] font-semibold ${
                        heroComparison.baselineCarton.voidFill.ppwrCompliant
                          ? "bg-mint-soft text-mint"
                          : "bg-alert-soft text-alert"
                      }`}
                    >
                      {heroComparison.baselineCarton.voidFill.ppwrCompliant
                        ? t.step1.euPass
                        : t.step1.euFail}
                    </span>
                  </div>

                  <CartonCanvas3D
                    carton={heroComparison.baselineCarton}
                    variant="baseline"
                    showVoidFill={showVoidFill}
                    xrayMode={xrayMode}
                    animSeed={animSeed}
                  />

                  <div className="grid grid-cols-2 gap-3 border-t border-line bg-panel px-4 py-3.5 sm:grid-cols-4">
                    <div>
                      <div className="text-[11px] text-steel">
                        {t.step1.emptyAir}
                      </div>
                      <div className="mt-0.5 font-mono text-base font-bold text-alert tabular-nums">
                        {(
                          heroComparison.baselineCarton.voidFill
                            .emptySpaceRatio * 100
                        ).toFixed(1)}
                        %
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-steel">
                        {t.step1.billedSize}
                      </div>
                      <div className="mt-0.5 font-mono text-sm font-semibold text-chalk tabular-nums">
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
                    <div>
                      <div className="text-[11px] text-steel">
                        {t.step1.billedWeight}
                      </div>
                      <div className="mt-0.5 font-mono text-sm font-semibold text-alert tabular-nums">
                        {heroComparison.baselineCarton.carrier.billableWeightLb}{" "}
                        lb
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-steel">
                        {t.step1.estCost}
                      </div>
                      <div className="mt-0.5 font-mono text-sm font-semibold text-chalk tabular-nums">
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
                <div className="overflow-hidden rounded-lg border border-mint/45 bg-panel">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
                    <div>
                      <h2 className="text-sm font-semibold text-chalk">
                        {t.step1.afterTitle}
                      </h2>
                      <p className="text-xs text-aluminum">
                        {t.step1.afterSub}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {heroComparison.optimizedCarton.usedDiagonalRotation && (
                        <span className="rounded bg-graphite px-2 py-1 font-mono text-[10px] font-semibold text-chalk">
                          {t.step1.diagonalTag}
                        </span>
                      )}
                      {heroComparison.optimizedCarton.wasCutDown && (
                        <span className="rounded bg-graphite px-2 py-1 font-mono text-[10px] font-semibold text-chalk">
                          {t.step1.cutDownTag}
                        </span>
                      )}
                      <span
                        className={`rounded px-2 py-1 font-mono text-[10px] font-semibold ${
                          heroComparison.optimizedCarton.voidFill.ppwrCompliant
                            ? "bg-mint-soft text-mint"
                            : "bg-alert-soft text-alert"
                        }`}
                      >
                        {heroComparison.optimizedCarton.voidFill.ppwrCompliant
                          ? t.step1.euPass
                          : t.step1.euFail}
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

                  <div className="grid grid-cols-2 gap-3 border-t border-line bg-panel px-4 py-3.5 sm:grid-cols-4">
                    <div>
                      <div className="text-[11px] text-steel">
                        {t.step1.emptyAir}
                      </div>
                      <div className="mt-0.5 font-mono text-base font-bold text-mint tabular-nums">
                        {(
                          heroComparison.optimizedCarton.voidFill
                            .emptySpaceRatio * 100
                        ).toFixed(1)}
                        %
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-steel">
                        {t.step1.billedSize}
                      </div>
                      <div className="mt-0.5 font-mono text-sm font-semibold text-chalk tabular-nums">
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
                      <div className="text-[11px] text-steel">
                        {t.step1.billedWeight}
                      </div>
                      <div className="mt-0.5 font-mono text-sm font-semibold text-mint tabular-nums">
                        {
                          heroComparison.optimizedCarton.carrier
                            .billableWeightLb
                        }{" "}
                        lb
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-steel">
                        {t.step1.estCost}
                      </div>
                      <div className="mt-0.5 font-mono text-sm font-semibold text-mint tabular-nums">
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

            {/* Viewport Utility Bar + Clear Next Step CTA */}
            <div className="flex flex-col items-start justify-between gap-4 rounded-lg border border-line bg-panel px-5 py-4 sm:flex-row sm:items-center no-print">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAnimSeed((s) => s + 1)}
                  className="flex min-h-[36px] items-center gap-1.5 rounded-md border border-line bg-graphite px-3 text-xs font-medium text-chalk hover:border-signal"
                >
                  <Play className="h-3.5 w-3.5 text-signal" />
                  <span>{t.step1.replay}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowVoidFill((v) => !v)}
                  className={`flex min-h-[36px] items-center gap-1.5 rounded-md border px-3 text-xs font-medium ${
                    showVoidFill
                      ? "border-signal/60 bg-signal-soft text-signal-hover"
                      : "border-line bg-graphite text-aluminum"
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>{t.step1.showBubbles}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setXrayMode((v) => !v)}
                  className={`flex min-h-[36px] items-center gap-1.5 rounded-md border px-3 text-xs font-medium ${
                    xrayMode
                      ? "border-signal/60 bg-signal-soft text-signal-hover"
                      : "border-line bg-graphite text-aluminum"
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>{t.step1.xrayBox}</span>
                </button>
                <span className="ml-2 hidden font-mono text-[11px] text-steel xl:inline">
                  {t.step1.dragTip}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setActiveTab("step2")}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md bg-signal px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-signal-hover sm:w-auto"
              >
                <span>{t.step1.nextCta}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* ================= STEP 2: FIND YOUR BEST BOXES (GUIDED WORKBENCH) ================= */}
        {activeTab === "step2" && (
          <div className="space-y-6">
            <div className="max-w-3xl">
              <h1 className="text-2xl font-bold tracking-tight text-chalk sm:text-3xl">
                {t.step2.title}
              </h1>
              <p className="mt-1.5 text-sm text-aluminum">{t.step2.subtitle}</p>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left Guided Inspector Sidebar (4 cols) */}
              <aside className="space-y-4 lg:col-span-4 no-print">
                {/* 1. Choose Data */}
                <div className="rounded-lg border border-line bg-panel p-4">
                  <h2 className="text-xs font-bold tracking-wide text-chalk uppercase">
                    {t.step2.section1Title}
                  </h2>
                  <p className="mt-1 text-xs text-aluminum">
                    {t.step2.section1Hint}
                  </p>
                  <div className="mt-3 space-y-2">
                    <button
                      type="button"
                      onClick={() => setDatasetMode("olist-3k-multi")}
                      className={`flex min-h-[40px] w-full items-center justify-between rounded-md border px-3 text-xs font-medium ${
                        datasetMode === "olist-3k-multi"
                          ? "border-signal bg-signal-soft text-signal-hover"
                          : "border-line bg-obsidian text-aluminum hover:text-chalk"
                      }`}
                    >
                      <span>{t.step2.datasetMulti3k}</span>
                      <span className="font-mono text-[10px]">Olist</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDatasetMode("olist-10k")}
                      className={`flex min-h-[40px] w-full items-center justify-between rounded-md border px-3 text-xs font-medium ${
                        datasetMode === "olist-10k"
                          ? "border-signal bg-signal-soft text-signal-hover"
                          : "border-line bg-obsidian text-aluminum hover:text-chalk"
                      }`}
                    >
                      <span>{t.step2.datasetMixed10k}</span>
                      <span className="font-mono text-[10px]">Olist</span>
                    </button>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".csv,text/csv"
                      onChange={handleCsvUpload}
                      className="hidden"
                    />
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-md border border-line bg-graphite px-3 text-xs font-medium text-chalk hover:border-signal"
                      >
                        <Upload className="h-3.5 w-3.5 text-signal" />
                        <span>{t.step2.uploadCsv}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadSampleCsv}
                        className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-md border border-line bg-obsidian px-3 text-xs font-medium text-aluminum hover:text-chalk"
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
                        className="flex min-h-[34px] w-full items-center justify-center gap-1.5 rounded border border-line bg-obsidian text-xs text-aluminum hover:text-chalk"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>{t.step2.resetData}</span>
                      </button>
                    )}

                    {csvError && (
                      <div className="flex items-start gap-2 rounded bg-alert-soft p-2.5 text-xs text-alert">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{csvError}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* 2. Basic Setup (Only 3 essential controls!) */}
                <div className="space-y-4 rounded-lg border border-line bg-panel p-4">
                  <h2 className="text-xs font-bold tracking-wide text-chalk uppercase">
                    {t.step2.section2Title}
                  </h2>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="text-aluminum">
                        {t.step2.boxCountLabel}
                      </span>
                      <span className="font-mono font-bold text-signal-hover tabular-nums">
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
                      className="cad-slider"
                    />
                    <p className="mt-1 text-[11px] text-steel">
                      {t.step2.boxCountHint}
                    </p>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs text-aluminum">
                      {t.step2.carrierLabel}
                    </label>
                    <select
                      value={carrier}
                      onChange={(e) =>
                        setCarrier(e.target.value as CarrierName)
                      }
                      className="min-h-[38px] w-full rounded-md border border-line bg-obsidian px-3 font-mono text-xs text-chalk focus:border-signal focus:outline-none"
                    >
                      <option value="UPS">UPS Ground</option>
                      <option value="FedEx">FedEx Ground</option>
                      <option value="USPS">USPS Ground Advantage</option>
                    </select>
                  </div>

                  <div>
                    <div className="mb-1.5 text-xs text-aluminum">
                      {t.step2.annualOrdersLabel}
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {[10000, 50000, 250000].map((vol) => (
                        <button
                          key={vol}
                          type="button"
                          onClick={() => setAnnualVolume(vol)}
                          className={`min-h-[36px] rounded-md border font-mono text-xs font-medium tabular-nums ${
                            annualVolume === vol
                              ? "border-signal bg-signal text-white"
                              : "border-line bg-obsidian text-aluminum hover:text-chalk"
                          }`}
                        >
                          {vol.toLocaleString()}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 3. Collapsible Advanced Options (Hidden by default!) */}
                <div className="overflow-hidden rounded-lg border border-line bg-panel">
                  <button
                    type="button"
                    onClick={() => setAdvancedOpen((v) => !v)}
                    className="flex min-h-[48px] w-full items-center justify-between px-4 py-3 text-left hover:bg-graphite/60"
                  >
                    <div>
                      <div className="text-xs font-semibold text-chalk">
                        {t.step2.advancedToggle}
                      </div>
                      <div className="text-[11px] text-steel">
                        {t.step2.advancedHint}
                      </div>
                    </div>
                    {advancedOpen ? (
                      <ChevronUp className="h-4 w-4 text-aluminum" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-aluminum" />
                    )}
                  </button>

                  {advancedOpen && (
                    <div className="space-y-4 border-t border-line p-4">
                      {/* 2024 vs 2026/12/21 Tariff Toggle */}
                      <div>
                        <div className="mb-1.5 text-xs text-aluminum">
                          {t.step2.tariffRuleLabel}
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => setRegime("legacy-2024")}
                            className={`min-h-[34px] rounded border px-2 text-xs font-medium ${
                              regime === "legacy-2024"
                                ? "border-chalk bg-graphite text-chalk"
                                : "border-line bg-obsidian text-steel"
                            }`}
                          >
                            {t.step2.legacy2024}
                          </button>
                          <button
                            type="button"
                            onClick={() => setRegime("current-2026-12-21")}
                            className={`min-h-[34px] rounded border px-2 font-mono text-xs font-semibold ${
                              regime === "current-2026-12-21"
                                ? "border-alert bg-alert-soft text-alert"
                                : "border-line bg-obsidian text-steel"
                            }`}
                          >
                            {t.step2.current2026}
                          </button>
                        </div>
                      </div>

                      {/* Fragile Padding Slider */}
                      <div>
                        <div className="mb-1 flex justify-between text-xs">
                          <span className="text-aluminum">
                            {t.step2.paddingLabel}
                          </span>
                          <span className="font-mono text-chalk tabular-nums">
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
                          className="cad-slider"
                        />
                      </div>

                      {/* Board Strength & Mailer */}
                      <div className="grid grid-cols-1 gap-3">
                        <div>
                          <label className="mb-1 block text-xs text-aluminum">
                            {t.step2.boardGradeLabel}
                          </label>
                          <select
                            value={boardGrade}
                            onChange={(e) =>
                              setBoardGrade(e.target.value as BoardGrade)
                            }
                            className="min-h-[36px] w-full rounded border border-line bg-obsidian px-2.5 text-xs text-chalk"
                          >
                            <option value="32-ECT-C">{t.step2.board32}</option>
                            <option value="44-ECT-C">{t.step2.board44}</option>
                            <option value="48-ECT-BC">{t.step2.board48}</option>
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-xs text-aluminum">
                            {t.step2.mailerLabel}
                          </label>
                          <select
                            value={mailerPolicy}
                            onChange={(e) =>
                              setMailerPolicy(e.target.value as MailerPolicy)
                            }
                            className="min-h-[36px] w-full rounded border border-line bg-obsidian px-2.5 text-xs text-chalk"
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

                      {/* Feature Switches */}
                      <div className="space-y-1.5">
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
                            className={`flex min-h-[38px] w-full items-center justify-between gap-2 rounded border px-3 py-1.5 text-left text-xs ${
                              sw.on
                                ? "border-mint/50 bg-mint-soft text-mint"
                                : "border-line bg-obsidian text-aluminum"
                            }`}
                          >
                            <span>{sw.label}</span>
                            <CheckCircle2
                              className={`h-3.5 w-3.5 shrink-0 ${
                                sw.on ? "text-mint" : "text-line"
                              }`}
                            />
                          </button>
                        ))}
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
                  onGoStep3={() => setActiveTab("step3")}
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
    </div>
  );
}
