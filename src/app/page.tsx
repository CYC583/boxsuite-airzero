"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Download,
  Eye,
  Layers,
  PackageOpen,
  Play,
  Printer,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
  Upload,
  X,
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
  DEFAULT_LDPE_GRAMS_PER_LITER,
} from "@/engine/types";
import {
  DIAGONAL_SHOWCASE_ORDER,
  getCandidateCatalog,
  getSmbBaselineSuite,
  HERO_SHOWCASE_ORDER,
} from "@/engine/boxCatalog";
import { packOrderWithSuite } from "@/engine/packer3d";
import { verifyCartonGeometry } from "@/engine/geometryVerifier";
import { parseOrdersCsv } from "@/engine/suiteOptimizer";
import {
  importShopifyExports,
  isShopifyOrdersExport,
  isShopifyProductsExport,
  parseCsvRows,
  type ShopifyImportResult,
} from "@/engine/shopifyImport";
import type { DimModel } from "@/engine/dimensionPredictor";
import { computeImpactDelta } from "@/engine/impactCalculator";
import { computeOuterDims } from "@/engine/corrugatedPhysics";
import { Locale, StudioTab, TRANSLATIONS } from "@/i18n/translations";
import { HeaderBar } from "@/components/HeaderBar";
import { TrapCalculatorCard } from "@/components/TrapCalculatorCard";
import { BenchmarkDashboard } from "@/components/BenchmarkDashboard";
import { DatasetMode, useBoxSuiteOptimizer } from "@/hooks/useBoxSuiteOptimizer";
import { OrderSandboxDrawer } from "@/components/OrderSandboxDrawer";
import { PackingSlipModal } from "@/components/PackingSlipModal";
import { CarrierShowdownStrip } from "@/components/CarrierShowdownStrip";
import { SolverArenaCard } from "@/components/SolverArenaCard";
import { VisionScannerModal } from "@/components/VisionScannerModal";
import { SpotlightTour } from "@/components/SpotlightTour";
import {
  computeIntegrityChecksum,
  IntegrityChecksumRecord,
} from "@/engine/cryptoAudit";
import {
  ISTA_3A_DROP_PRESETS,
  simulateDropVisualization,
} from "@/engine/dropPhysics";
import {
  CleaningReport,
  MethodologyView,
} from "@/components/MethodologyView";

const UnifiedStudio3D = dynamic(
  () =>
    import("@/components/UnifiedStudio3D").then((mod) => mod.UnifiedStudio3D),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-stage font-mono text-xs text-steel">
        Loading 3D Packaging Studio...
      </div>
    ),
  }
);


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
  const isZh = locale === "zh-TW";

  // Step 1: Full-Bleed 3D Studio Controls
  const [presetKey, setPresetKey] = useState<
    "hero" | "diagonal" | "multidepth" | "custom"
  >("hero");
  const [customOrder, setCustomOrder] = useState<Order>(HERO_SHOWCASE_ORDER);
  const [showVoidFill, setShowVoidFill] = useState<boolean>(true);
  const [xrayMode, setXrayMode] = useState<boolean>(true);
  const [flapsOpen, setFlapsOpen] = useState<boolean>(true);
  const [showCogStress, setShowCogStress] = useState<boolean>(false);
  const [dropTrigger, setDropTrigger] = useState<number>(0);
  const [dropHeightIn, setDropHeightIn] = useState<number>(36);
  const [visionModalOpen, setVisionModalOpen] = useState<boolean>(false);
  const [checksumRecord, setChecksumRecord] = useState<IntegrityChecksumRecord | null>(null);
  const [animSeed, setAnimSeed] = useState<number>(1);
  const [visibleStep, setVisibleStep] = useState<number>(99);
  const [highlightedIndex, setHighlightedIndex] = useState<number | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(false);
  const [tourOpen, setTourOpen] = useState<boolean>(false);
  const inspectorRef = useRef<HTMLElement | null>(null);
  const olistDrawIdxRef = useRef<number>(0);

  // Auto-open Spotlight Guided Tour once on first visit (real user browsers only)
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (navigator.webdriver) return;
    const seen = window.localStorage.getItem("boxsuite_tour_seen_v1");
    if (!seen) {
      setTourOpen(true);
    }
  }, []);

  const handleCloseTour = () => {
    setTourOpen(false);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("boxsuite_tour_seen_v1", "1");
    }
  };

  const handleToggleInspector = () => {
    setInspectorOpen((prev) => {
      const next = !prev;
      if (next) {
        requestAnimationFrame(() => {
          setTimeout(() => {
            inspectorRef.current?.scrollIntoView({
              behavior: "smooth",
              block: "start",
            });
          }, 60);
        });
      }
      return next;
    });
  };

  // Step 2: Optimizer Settings
  const [advancedOpen, setAdvancedOpen] = useState<boolean>(false);
  const [regime, setRegime] = useState<CarrierRegime>("current-2026-12-21");
  const [carrier, setCarrier] = useState<CarrierName>("UPS");
  const [boardGrade, setBoardGrade] = useState<BoardGrade>("32-ECT-C");
  const [targetK, setTargetK] = useState<number>(6);
  const [bufferPaddingCm, setBufferPaddingCm] = useState<number>(0.5);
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
  const [datasetMode, setDatasetMode] = useState<DatasetMode>("olist-10k"); // mixed single + multi-item orders: the representative default
  const [customCsvInfo, setCustomCsvInfo] = useState<string | null>(null);
  const [shopifyNotes, setShopifyNotes] = useState<Pick<
    ShopifyImportResult,
    "typeMapping" | "measureFirst" | "cappedLineItems" | "heavySkus"
  > | null>(null);
  const [csvError, setCsvError] = useState<string | null>(null);
  const [cleaningReport, setCleaningReport] = useState<CleaningReport | null>(
    null
  );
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
      ldpeGramsPerLiter: DEFAULT_LDPE_GRAMS_PER_LITER,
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
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data: CleaningReport) => setCleaningReport(data))
      .catch((err) => console.warn("Olist cleaning report failed to load:", err));
  }, []);

  const {
    orders,
    setOrders,
    optOutput,
    isOptimizing,
    dataError,
    setDataError,
    optError,
  } = useBoxSuiteOptimizer({
    datasetMode,
    isZh,
    targetK,
    options,
    customBaseline,
    annualVolume,
  });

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
  }, [
    presetKey,
    customOrder,
    boardGrade,
    options,
    enableDimSafe,
    enableMultiDepth,
  ]);

  const geoCheck = useMemo(
    () =>
      heroComparison.optimizedCarton
        ? verifyCartonGeometry(heroComparison.optimizedCarton)
        : null,
    [heroComparison.optimizedCarton]
  );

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
    olistDrawIdxRef.current += 7;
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

  const applyImportedOrders = (imported: Order[], info: string) => {
    setDatasetMode("custom");
    setDataError(null);
    setOrders(imported);
    setCustomCsvInfo(info);
    setShopifyNotes(null);
  };

  // One BoxSuite/Olist CSV, or a Shopify orders export + products export selected together
  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = ""; // allow re-selecting the same files
    if (files.length === 0) return;
    setCsvError(null);

    try {
      const texts = await Promise.all(files.map((f) => f.text()));
      const headersOf = (text: string) => parseCsvRows(text.slice(0, 4000))[0] ?? [];
      const ordersIdx = texts.findIndex((t) => isShopifyOrdersExport(headersOf(t)));
      const productsIdx = texts.findIndex((t) => isShopifyProductsExport(headersOf(t)));

      if (ordersIdx >= 0 || productsIdx >= 0) {
        if (ordersIdx < 0 || productsIdx < 0) {
          setCsvError(
            isZh
              ? "Shopify 匯入需要同時選取「訂單匯出」與「商品匯出」兩個 CSV。"
              : "For Shopify, select both the orders export and the products export together."
          );
          return;
        }
        const r = await fetch("/data/dim-model.json");
        if (!r.ok) throw new Error(`Size model failed to load (HTTP ${r.status})`);
        const model = (await r.json()) as DimModel;
        const res = importShopifyExports(texts[ordersIdx], texts[productsIdx], model);
        if (res.error) {
          setCsvError(res.error);
          return;
        }
        applyImportedOrders(
          res.orders,
          isZh
            ? `Shopify · ${res.orders.length.toLocaleString()} 筆訂單 · ${res.skusEstimated} 個 SKU 尺寸為 ML 預估${res.skippedLineItems ? ` · 略過 ${res.skippedLineItems} 筆無法對應或數量無效的明細` : ""}${res.excludedOrders ? ` · 排除 ${res.excludedOrders} 筆已取消／退款訂單` : ""}`
            : `Shopify · ${res.orders.length.toLocaleString()} orders · ${res.skusEstimated} SKU sizes estimated by ML${res.skippedLineItems ? ` · ${res.skippedLineItems} line item${res.skippedLineItems === 1 ? "" : "s"} skipped (no product match or invalid quantity)` : ""}${res.excludedOrders ? ` · ${res.excludedOrders} cancelled/refunded order${res.excludedOrders === 1 ? "" : "s"} excluded` : ""}`
        );
        setShopifyNotes({
          typeMapping: res.typeMapping,
          measureFirst: res.measureFirst,
          cappedLineItems: res.cappedLineItems,
          heavySkus: res.heavySkus,
        });
        return;
      }

      const parsed = parseOrdersCsv(texts[0]);
      if (parsed.error) {
        setCsvError(parsed.error);
        return;
      }
      const notes: string[] = [];
      if (parsed.droppedRows)
        notes.push(
          isZh
            ? `略過 ${parsed.droppedRows} 列（缺尺寸或單邊 >48 in：${parsed.oversizeRows}）`
            : `${parsed.droppedRows} row${parsed.droppedRows === 1 ? "" : "s"} skipped (missing size, or a side >48 in: ${parsed.oversizeRows})`
        );
      if (parsed.invalidQuantityRows)
        notes.push(
          isZh
            ? `${parsed.invalidQuantityRows} 列數量無效（0、負數或非數字），已略過`
            : `${parsed.invalidQuantityRows} row(s) with an invalid quantity (0, negative or not a number) skipped`
        );
      if (parsed.cappedQuantityRows)
        notes.push(
          isZh
            ? `${parsed.cappedQuantityRows} 列數量超過 50，已以 50 計`
            : `${parsed.cappedQuantityRows} row(s) had quantity >50 and were capped at 50`
        );
      if (parsed.defaultWeightRows)
        notes.push(
          isZh
            ? `${parsed.defaultWeightRows} 列無重量，暫以 1 lb 計`
            : `${parsed.defaultWeightRows} row${parsed.defaultWeightRows === 1 ? "" : "s"} had no weight; 1 lb assumed`
        );
      applyImportedOrders(
        parsed.orders,
        `${files[0].name} (${parsed.orders.length.toLocaleString()})${notes.length ? " · " + notes.join(" · ") : ""}`
      );
    } catch (err) {
      console.error("Order import failed:", err);
      setCsvError(
        isZh
          ? `匯入失敗：${err instanceof Error ? err.message : String(err)}`
          : `Import failed: ${err instanceof Error ? err.message : String(err)}`
      );
    }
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

  useEffect(() => {
    if (!optOutput || !impact) {
      setChecksumRecord(null);
      return;
    }
    let cancelled = false;

    // Run real independent geometric verification over live packed cartons (zero hardcoded proofs)
    let cartonsAudited = 0;
    let overlaps = 0;
    let outOfBounds = 0;
    let unsupportedItems = 0;
    let allValid = true;

    const cartonsToAudit = optOutput.sampleResultsOptimized.flatMap((r) =>
      r.success ? r.cartons : []
    );
    if (heroComparison.optimizedCarton) {
      cartonsToAudit.push(heroComparison.optimizedCarton);
    }

    for (const c of cartonsToAudit) {
      cartonsAudited++;
      const check = verifyCartonGeometry(c);
      if (!check.valid) allValid = false;
      overlaps += check.overlapErrors.length;
      outOfBounds += check.outOfBoundsErrors.length;
      unsupportedItems += check.supportErrors.length;
    }

    computeIntegrityChecksum({
      schemaVersion: "boxsuite-ppwr-evidence-v2",
      generatedAtIso: new Date().toISOString().slice(0, 16) + ":00Z",
      datasetSource: datasetLabel,
      solverSeed: optOutput.telemetry.seed,
      geometryProof: {
        cartonsAudited,
        allValid,
        overlaps,
        outOfBounds,
        unsupportedItems,
        baseSupportMinPct: 60,
      },
      regulation: {
        framework: "Regulation (EU) 2025/40 (PPWR Art. 24)",
        emptySpaceCapPct: 50,
        voidFillCountsAsEmpty: true,
      },
      metrics: {
        ordersEvaluated: optOutput.telemetry.ordersEvaluated,
        ppwrComplianceBeforePct: Number(
          (optOutput.baselineMetrics.ppwrComplianceRate * 100).toFixed(2)
        ),
        ppwrComplianceAfterPct: Number(
          (optOutput.optimizedMetrics.ppwrComplianceRate * 100).toFixed(2)
        ),
        cardboardSavedKgYear: impact.boardSavedKg,
        ldpeSavedKgYear: impact.ldpeSavedKg,
        co2eAvoidedMtYear: impact.totalCo2eSavedMT,
        annualCostSavedUsd: impact.totalSavedUsd,
      },
    }).then((cert) => {
      if (!cancelled) setChecksumRecord(cert);
    });
    return () => {
      cancelled = true;
    };
  }, [optOutput, impact, datasetLabel, heroComparison.optimizedCarton]);

  const handleExportPassportJson = () => {
    if (!optOutput || !impact) return;
    const passport = {
      schema: "boxsuite-empty-space-self-assessment/v3",
      notice: "Self-assessment against the EU PPWR Art. 24 50% empty-space cap; not a compliance certificate.",
      generatedAt: new Date().toISOString(),
      dataset: datasetLabel,
      annualizedOrderVolume: annualVolume,
      integrityChecksum: checksumRecord
        ? {
            algorithm: "SHA-256",
            sha256Hex: checksumRecord.sha256Hex,
            fingerprint: checksumRecord.shortFingerprint,
            payload: checksumRecord.payload,
          }
        : null,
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

  const baseAirPct = heroComparison.baselineCarton
    ? Math.round(heroComparison.baselineCarton.voidFill.emptySpaceRatio * 100)
    : 77;
  const optAirPct = heroComparison.optimizedCarton
    ? Math.round(heroComparison.optimizedCarton.voidFill.emptySpaceRatio * 100)
    : 27;
  const parcelSaveUsd =
    heroComparison.baselineCarton && heroComparison.optimizedCarton
      ? Math.max(
          0,
          heroComparison.baselineCarton.carrier.totalShippingUsd -
            heroComparison.optimizedCarton.carrier.totalShippingUsd
        )
      : 0;
  const dropHudStats = useMemo(() => {
    if (
      dropTrigger <= 0 ||
      !heroComparison.baselineCarton ||
      !heroComparison.optimizedCarton
    ) {
      return null;
    }
    return {
      baseDrop: simulateDropVisualization(heroComparison.baselineCarton, {
        dropHeightIn,
        airPillowsActive: showVoidFill,
      }),
      optDrop: simulateDropVisualization(heroComparison.optimizedCarton, {
        dropHeightIn,
        airPillowsActive: showVoidFill,
      }),
    };
  }, [
    dropTrigger,
    dropHeightIn,
    showVoidFill,
    heroComparison.baselineCarton,
    heroComparison.optimizedCarton,
  ]);

  const totalItems = Math.max(
    1,
    heroComparison.optimizedCarton?.placements.length ?? 1
  );

  return (
    <div className="min-h-[100dvh] bg-mist text-ink">
      <HeaderBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onStartTour={() => setTourOpen(true)}
        locale={locale}
        onToggleLocale={setLocale}
        t={t}
      />

      {/* ================= STEP 1: FULL-BLEED 3D STUDIO + FLOATING HUD ================= */}
      {activeTab === "step1" && (
        <div className="relative flex flex-col">
          {/* Full-Viewport 3D Stage */}
          <div className="relative h-[calc(100dvh-108px)] min-h-[520px] w-full overflow-hidden bg-stage xl:h-[calc(100dvh-64px)]">
            {heroComparison.baselineCarton &&
              heroComparison.optimizedCarton && (
                <UnifiedStudio3D
                  baselineCarton={heroComparison.baselineCarton}
                  optimizedCarton={heroComparison.optimizedCarton}
                  showVoidFill={showVoidFill}
                  xrayMode={xrayMode}
                  flapsOpen={flapsOpen}
                  showCogStress={showCogStress}
                  dropTrigger={dropTrigger}
                  dropHeightIn={dropHeightIn}
                  animSeed={animSeed}
                  visibleStepCount={visibleStep}
                  highlightedIndex={highlightedIndex}
                  isZh={isZh}
                />
              )}

            {/* TOP-LEFT: Editorial Story Floating Card */}
            <div className="pointer-events-none absolute top-3 left-3 right-3 z-10 flex flex-col justify-between gap-2.5 sm:top-5 sm:left-5 sm:right-5 md:flex-row md:items-start">
              <div
                data-tour="studio-hero"
                className="pointer-events-auto max-w-md rounded-2xl border border-white/80 bg-sheet/88 p-3.5 shadow-[0_10px_34px_rgba(15,23,42,0.08)] backdrop-blur-md sm:p-4.5"
              >
                <h1 className="text-lg font-bold tracking-tight text-ink sm:text-2xl">
                  {isZh
                    ? `這個箱子有 ${baseAirPct}% 是空氣，塞的是塑膠。`
                    : `This box is ${baseAirPct}% air, filled with plastic.`}
                </h1>
                <p className="mt-1 hidden text-xs leading-relaxed text-slate lg:block">
                  {t.step1.subhead}
                </p>

                {/* Live Delta Pill Row */}
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 font-mono text-[11px] sm:mt-3 sm:gap-2">
                  <span className="rounded-full border border-sage-border bg-sage-soft px-2.5 py-1 font-semibold text-sage tabular-nums">
                    {baseAirPct}% → {optAirPct}% {isZh ? "空箱率" : "air"}
                  </span>
                  {heroComparison.baselineCarton && heroComparison.optimizedCarton && (
                    <span className="rounded-full border border-sage-border bg-sage-soft px-2.5 py-1 font-semibold text-sage tabular-nums">
                      {isZh ? "塑膠 " : "plastic "}
                      {Math.round(heroComparison.baselineCarton.voidFill.ldpeMassKg * 1000)}
                      {" → "}
                      {Math.round(heroComparison.optimizedCarton.voidFill.ldpeMassKg * 1000)} g
                    </span>
                  )}
                  {heroComparison.optimizedCarton && (
                    <span
                      className={`rounded-full border px-2.5 py-1 font-semibold ${
                        heroComparison.optimizedCarton.voidFill.ppwrCompliant
                          ? "border-sage-border bg-sage-soft text-sage"
                          : "border-coral-border bg-coral-soft text-coral"
                      }`}
                    >
                      {heroComparison.optimizedCarton.voidFill.ppwrCompliant
                        ? isZh
                          ? "符合 2030 歐盟上限"
                          : "PPWR 2030 READY"
                        : isZh
                          ? "超出 2030 上限"
                          : "OVER 2030 CAP"}
                    </span>
                  )}
                  <span className="rounded-full border border-hairline bg-stone px-2.5 py-1 text-slate tabular-nums">
                    -${parcelSaveUsd.toFixed(2)}/{isZh ? "單運費" : "box shipping"}
                  </span>
                </div>

                {/* Preset Switcher */}
                <div className="mt-3.5 flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: "hero", label: isZh ? "3 件多品項" : "3-Item Order" },
                      { id: "diagonal", label: isZh ? "15\" 斜放腳架" : '15" Angled' },
                      { id: "multidepth", label: isZh ? "折線壓低" : "Fold-Down" },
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
                      className={`min-h-[30px] rounded-lg border px-2.5 text-[11px] font-medium transition-all ${
                        presetKey === p.id
                          ? "border-cobalt-border bg-cobalt-soft text-cobalt"
                          : "border-hairline bg-sheet text-slate hover:text-ink"
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={orders.length === 0}
                    onClick={handleDrawRealOlistOrder}
                    className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-hairline bg-sheet px-2.5 text-[11px] font-medium text-ink hover:border-cobalt-border hover:bg-cobalt-soft hover:text-cobalt disabled:opacity-40"
                  >
                    <Shuffle className="h-3 w-3 text-cobalt" />
                    <span>{isZh ? "抽真實訂單" : "Real Olist"}</span>
                  </button>
                </div>
              </div>

              {/* TOP-RIGHT: Geometry Stamp + Slide-Over Inspector Toggle */}
              <div className="pointer-events-auto flex flex-wrap items-center gap-2">
                {geoCheck && (
                  <div
                    className={`hidden items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[11px] font-medium shadow-sm backdrop-blur-md sm:inline-flex ${
                      geoCheck.valid
                        ? "border-white/80 bg-sheet/88 text-sage"
                        : "border-coral-border bg-coral-soft text-coral"
                    }`}
                  >
                    {geoCheck.valid ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertCircle className="h-3.5 w-3.5" />}
                    <span>
                      {geoCheck.valid
                        ? isZh
                          ? "0 穿模 · 底面支撐皆 ≥60%"
                          : "0 overlaps · all items ≥60% supported"
                        : isZh
                          ? `檢查：${geoCheck.overlapErrors.length} 穿模 · ${geoCheck.outOfBoundsErrors.length} 越界 · ${geoCheck.supportErrors.length} 支撐不足`
                          : `CHECK: ${geoCheck.overlapErrors.length} overlaps · ${geoCheck.outOfBoundsErrors.length} out of bounds · ${geoCheck.supportErrors.length} under-supported`}
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleToggleInspector}
                  className={`flex min-h-[38px] items-center gap-1.5 rounded-full border px-4 text-xs font-semibold shadow-sm backdrop-blur-md transition-all ${
                    inspectorOpen
                      ? "border-ink bg-ink text-white"
                      : "border-white/80 bg-sheet/90 text-ink hover:bg-sheet"
                  }`}
                >
                  {inspectorOpen ? (
                    <X className="h-3.5 w-3.5" />
                  ) : (
                    <SlidersHorizontal className="h-3.5 w-3.5 text-cobalt" />
                  )}
                  <span>
                    {isZh ? "詳情、三家運費與自訂" : "Inspect, Rates & Edit"}
                  </span>
                </button>
              </div>
            </div>

            {/* LIVE ISTA-3A DROP PHYSICS TELEMETRY HUD + DUAL-TRACE G-FORCE OSCILLOSCOPE */}
            {dropHudStats && (() => {
              const maxG = Math.max(
                42,
                dropHudStats.baseDrop.peakGForce * 1.15,
                dropHudStats.optDrop.peakGForce * 1.15
              );
              const toPath = (trace: Array<{ tMs: number; g: number }>) =>
                trace
                  .map((pt, idx) => {
                    const x = (idx / Math.max(1, trace.length - 1)) * 180;
                    const y = 34 - Math.min(32, (pt.g / maxG) * 32);
                    return `${idx === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
                  })
                  .join(" ");
              const threshY = (34 - Math.min(32, (28 / maxG) * 32)).toFixed(1);

              return (
                <div className="pointer-events-none absolute right-3 bottom-20 left-3 z-10 flex justify-center sm:bottom-22 no-print">
                  <div className="pointer-events-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-hairline bg-sheet/96 px-3.5 py-2.5 shadow-lg backdrop-blur-md">
                    {/* ISTA-3A Official Inch/cm Height Selector */}
                    <div className="flex flex-wrap items-center gap-1">
                      <span
                        title="ISTA-3A Table 1 / ASTM D4169 DC-13 standard parcel drop heights (exact inches converted to cm)"
                        className="mr-1 font-mono text-[10px] font-bold text-slate uppercase"
                      >
                        ISTA-3A:
                      </span>
                      {ISTA_3A_DROP_PRESETS.map((p) => (
                        <button
                          key={p.heightIn}
                          type="button"
                          title={isZh ? p.labelZh : p.labelEn}
                          onClick={() => {
                            setDropHeightIn(p.heightIn);
                            setDropTrigger((d) => d + 1);
                          }}
                          className={`rounded-lg px-2 py-0.5 font-mono text-[10px] font-semibold transition-all ${
                            dropHeightIn === p.heightIn
                              ? "bg-cobalt text-white shadow-xs"
                              : "bg-stone text-slate hover:text-ink"
                          }`}
                        >
                          {p.heightIn}&quot;/{p.heightCm}cm
                        </button>
                      ))}
                    </div>

                    {/* Dual-Trace G-Force Shock Oscilloscope (90-frame live solver trace) */}
                    <div className="hidden items-center gap-2 rounded-lg border border-hairline bg-canvas px-2 py-1 sm:flex">
                      <svg
                        viewBox="0 0 180 36"
                        className="h-7 w-[140px] overflow-visible"
                        aria-label="G-Force Shock Pulse Oscilloscope"
                      >
                        <line
                          x1={0}
                          y1={threshY}
                          x2={180}
                          y2={threshY}
                          stroke="#E11D48"
                          strokeOpacity={0.35}
                          strokeDasharray="3 2"
                          strokeWidth={1}
                        />
                        <path
                          d={toPath(dropHudStats.baseDrop.gTrace)}
                          fill="none"
                          stroke="#E11D48"
                          strokeWidth={1.6}
                        />
                        <path
                          d={toPath(dropHudStats.optDrop.gTrace)}
                          fill="none"
                          stroke="#059669"
                          strokeWidth={1.6}
                        />
                      </svg>
                      <span className="font-mono text-[9px] leading-tight text-steel">
                        G(t)
                        <br />
                        0–1.8s
                      </span>
                    </div>

                    {/* Live Classical Mechanics Telemetry */}
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] tabular-nums">
                      <span className="text-slate">
                        v₀=
                        <strong className="text-ink">
                          {dropHudStats.baseDrop.impactVelocityMs}m/s
                        </strong>
                      </span>
                      <span className="text-slate">
                        E_k=
                        <strong className="text-ink">
                          {dropHudStats.baseDrop.kineticEnergyJ}J
                        </strong>
                      </span>
                      <span className="text-slate">
                        J=
                        <strong className="text-ink">
                          {dropHudStats.baseDrop.momentumImpulseNs}N·s
                        </strong>
                      </span>
                      <span className="text-hairline-strong">|</span>
                      <span className="font-semibold text-coral">
                        {isZh ? "公版" : "Cur"}: {dropHudStats.baseDrop.peakGForce}G (
                        {dropHudStats.baseDrop.maxInternalTravelCm}cm)
                      </span>
                      <span className="text-steel">→</span>
                      <span className="font-semibold text-sage">
                        BoxSuite: {dropHudStats.optDrop.peakGForce}G (
                        {dropHudStats.optDrop.maxInternalTravelCm}cm)
                      </span>
                      <button
                        type="button"
                        onClick={() => setDropTrigger(0)}
                        aria-label="Close Drop HUD"
                        className="ml-0.5 rounded p-0.5 text-steel hover:bg-stone hover:text-ink"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* BOTTOM-CENTER: Figma-Style Floating Studio Dock */}
            <div className="pointer-events-none absolute right-2 bottom-3 left-2 z-10 flex justify-center sm:right-4 sm:bottom-5 sm:left-4 no-print">
              <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1 rounded-2xl border border-white/85 bg-sheet/92 px-2 py-1.5 shadow-[0_12px_36px_rgba(15,23,42,0.12)] backdrop-blur-md sm:gap-1.5 sm:px-3 sm:py-2">
                <button
                  type="button"
                  onClick={() => setAnimSeed((s) => s + 1)}
                  className="flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-ink hover:bg-stone"
                >
                  <Play className="h-3.5 w-3.5 text-cobalt" />
                  <span className="hidden sm:inline">{t.step1.replay}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setFlapsOpen((v) => !v)}
                  className={`flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium transition-colors ${
                    flapsOpen
                      ? "bg-cobalt-soft text-cobalt"
                      : "text-slate hover:bg-stone hover:text-ink"
                  }`}
                >
                  <PackageOpen className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">
                    {isZh ? "開合上蓋" : "Flaps"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowVoidFill((v) => !v)}
                  className={`flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium transition-colors ${
                    showVoidFill
                      ? "bg-cobalt-soft text-cobalt"
                      : "text-slate hover:bg-stone hover:text-ink"
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t.step1.showBubbles}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setXrayMode((v) => !v)}
                  className={`flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium transition-colors ${
                    xrayMode
                      ? "bg-cobalt-soft text-cobalt"
                      : "text-slate hover:bg-stone hover:text-ink"
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t.step1.xrayBox}</span>
                </button>

                <button
                  type="button"
                  data-tour="drop-test"
                  title={
                    isZh
                      ? "掉落示意（非 ISTA 認證測試）：採 ISTA-3A 的 46/76/91/122 cm 掉落高度，v₀=√2gh"
                      : "Drop illustration (not an ISTA test): ISTA-3A drop heights 46/76/91/122 cm, v₀=√2gh"
                  }
                  onClick={() => {
                    setFlapsOpen(false);
                    setDropTrigger((d) => d + 1);
                  }}
                  className="flex min-h-[36px] items-center gap-1.5 rounded-xl border border-coral-border bg-coral-soft px-3 text-xs font-semibold text-coral transition-colors hover:bg-coral-soft/80"
                >
                  <Activity className="h-3.5 w-3.5" />
                  <span>
                    {isZh
                      ? `${Math.round(dropHeightIn * 2.54)}cm 摔落`
                      : "Drop Test"}
                  </span>
                </button>

                <button
                  type="button"
                  title={isZh ? "顯示 3D 質心偏移與 BCT 承壓" : "3D Center of Gravity & BCT Stress"}
                  aria-label={isZh ? "重心熱圖 (CoG)" : "Center of Gravity (CoG)"}
                  onClick={() => setShowCogStress((v) => !v)}
                  className={`flex min-h-[36px] items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium transition-colors ${
                    showCogStress
                      ? "bg-sage-soft text-sage"
                      : "text-slate hover:bg-stone hover:text-ink"
                  }`}
                >
                  <Crosshair className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">
                    {isZh ? "重心熱圖" : "CoG"}
                  </span>
                </button>

                <button
                  type="button"
                  data-tour="vision-scan"
                  title={isZh ? "零 API 電腦視覺：A4 紙單應性量測" : "Zero-API A4 Projective Homography Scanner"}
                  aria-label={isZh ? "視覺掃描 A4" : "Scan A4 Vision"}
                  onClick={() => setVisionModalOpen(true)}
                  className="flex min-h-[36px] items-center gap-1.5 rounded-xl border border-cobalt-border bg-cobalt-soft/70 px-2.5 text-xs font-semibold text-cobalt transition-colors hover:bg-cobalt-soft"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">
                    {isZh ? "視覺掃描" : "Scan A4"}
                  </span>
                </button>

                <div className="mx-1 hidden h-5 w-px bg-hairline sm:block" />

                <div className="hidden items-center gap-2 px-2 sm:flex">
                  <span className="font-mono text-[11px] text-steel">
                    {Math.min(visibleStep, totalItems)}/{totalItems}
                  </span>
                  <input
                    type="range"
                    min={1}
                    max={totalItems}
                    step={1}
                    value={Math.min(visibleStep, totalItems)}
                    onChange={(e) => setVisibleStep(Number(e.target.value))}
                    className="studio-range w-20"
                  />
                </div>

                <div className="mx-1 hidden h-5 w-px bg-hairline sm:block" />

                <button
                  type="button"
                  onClick={() => setSlipModalOpen(true)}
                  className="hidden min-h-[36px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-slate hover:bg-stone hover:text-ink md:flex"
                >
                  <Printer className="h-3.5 w-3.5 text-cobalt" />
                  <span>{isZh ? "打包單" : "Slip"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("step2")}
                  className="flex min-h-[38px] items-center gap-1.5 rounded-xl bg-ink px-4 text-xs font-semibold text-white shadow-xs transition-all hover:bg-ink/90"
                >
                  <span>{t.step1.nextCta}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Expandable Below-Stage Deep Inspector (auto-scrolls into view when opened) */}
          {inspectorOpen && (
            <section
              ref={inspectorRef}
              className="mx-auto w-full max-w-[1400px] scroll-mt-20 space-y-5 px-5 py-7 sm:px-8"
            >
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
              <CarrierShowdownStrip
                baselineCarton={heroComparison.baselineCarton}
                optimizedCarton={heroComparison.optimizedCarton}
                locale={locale}
              />
            </section>
          )}
        </div>
      )}

      {/* ================= STEP 2, STEP 3, METHOD (Editorial Studio Container) ================= */}
      {activeTab !== "step1" && (
        <main className="mx-auto max-w-[1400px] px-5 py-8 sm:px-8 sm:py-10">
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
                        multiple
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
                      <p className="text-[11px] leading-relaxed text-steel">
                        {isZh
                          ? "Shopify 店家：同時選取「訂單匯出」與「商品匯出」CSV，尺寸由 ML 依類型＋重量預估。範例："
                          : "Shopify shops: select your orders export and products export together; sizes are estimated by ML from type + weight. Samples: "}
                        <a
                          href="/data/sample-shopify-orders.csv"
                          download
                          className="text-cobalt underline-offset-2 hover:underline"
                        >
                          orders.csv
                        </a>
                        {" · "}
                        <a
                          href="/data/sample-shopify-products.csv"
                          download
                          className="text-cobalt underline-offset-2 hover:underline"
                        >
                          products.csv
                        </a>
                      </p>

                      {datasetMode === "custom" && (
                        <button
                          type="button"
                          onClick={() => {
                            setDatasetMode("olist-10k");
                            setCustomCsvInfo(null);
                            setShopifyNotes(null);
                            setCsvError(null);
                          }}
                          className="flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-xl border border-hairline bg-stone text-xs text-slate hover:text-ink"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>{t.step2.resetData}</span>
                        </button>
                      )}

                      {datasetMode === "custom" && shopifyNotes && (
                        <div
                          data-testid="shopify-import-notes"
                          className="space-y-1.5 rounded-xl border border-hairline bg-stone p-3 text-[11px] leading-relaxed text-slate"
                        >
                          <p>
                            <span className="font-semibold text-ink">
                              {isZh ? "類型對應（ML 用）：" : "Type → size category (used by ML): "}
                            </span>
                            {shopifyNotes.typeMapping
                              .map((m) => `${m.type} → ${m.category}`)
                              .join(" · ")}
                          </p>
                          <p>
                            <span className="font-semibold text-ink">
                              {isZh ? "建議先實測：" : "Measure these first: "}
                            </span>
                            {shopifyNotes.measureFirst
                              .slice(0, 5)
                              .map(
                                (m) =>
                                  `${m.sku} (${m.units} ${isZh ? "件" : m.units === 1 ? "unit" : "units"}${
                                    m.reason === "unknown-type"
                                      ? isZh ? "，類型未知" : ", unknown type"
                                      : m.reason === "few-neighbours"
                                        ? isZh ? "，同類資料少" : ", few similar products"
                                        : ""
                                  })`
                              )
                              .join(" · ")}
                          </p>
                          {(shopifyNotes.cappedLineItems > 0 || shopifyNotes.heavySkus.length > 0) && (
                            <p className="text-coral">
                              {shopifyNotes.cappedLineItems > 0 &&
                                (isZh
                                  ? `${shopifyNotes.cappedLineItems} 筆明細數量超過 20，已以 20 計。`
                                  : `${shopifyNotes.cappedLineItems} line item(s) had quantity >20 and were capped at 20. `)}
                              {shopifyNotes.heavySkus.length > 0 &&
                                (isZh
                                  ? `超過 70 lb 的商品（${shopifyNotes.heavySkus.join("、")}）尺寸是外推值，請務必實測。`
                                  : `Items over 70 lb (${shopifyNotes.heavySkus.join(", ")}) are far outside the training data; measure them.`)}
                            </p>
                          )}
                        </div>
                      )}

                      {csvError && (
                        <div className="flex items-start gap-2 rounded-xl border border-coral-border bg-coral-soft p-3 text-xs text-coral">
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                          <span>{csvError}</span>
                        </div>
                      )}

                      {(dataError || optError) && (
                        <div
                          role="alert"
                          className="flex items-start gap-2 rounded-xl border border-coral-border bg-coral-soft p-3 text-xs text-coral"
                        >
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                          <span>
                            {dataError ??
                              (isZh
                                ? `計算失敗：${optError}。請調整設定或重新整理。`
                                : `Optimization failed: ${optError}. Adjust the settings or reload.`)}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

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
                      <div className="mb-1.5 text-xs font-medium text-slate">
                        {t.step2.carrierLabel}
                      </div>
                      <div className="grid grid-cols-4 gap-1 rounded-xl border border-hairline bg-stone p-1">
                        {(
                          [
                            { id: "UPS", label: "UPS", sub: "Ground" },
                            { id: "FedEx", label: "FedEx", sub: "Ground" },
                            { id: "USPS", label: "USPS", sub: "Adv." },
                            { id: "DHL", label: "DHL", sub: "Express" },
                          ] as const
                        ).map((c) => {
                          const active = carrier === c.id;
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => setCarrier(c.id)}
                              className={`flex min-h-[38px] flex-col items-center justify-center rounded-lg px-1 py-1 text-center transition-all ${
                                active
                                  ? "bg-sheet font-semibold text-cobalt shadow-xs ring-1 ring-cobalt-border"
                                  : "text-slate hover:text-ink"
                              }`}
                            >
                              <span className="font-mono text-[11px] leading-tight">
                                {c.label}
                              </span>
                              <span className="text-[9px] leading-tight text-steel">
                                {c.sub}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate">
                        <span>{t.step2.annualOrdersLabel}</span>
                        <span className="font-mono text-[11px] font-semibold text-cobalt tabular-nums">
                          {annualVolume.toLocaleString()} {isZh ? "單/年" : "/yr"}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[10000, 50000, 250000].map((vol) => (
                          <button
                            key={vol}
                            type="button"
                            onClick={() => setAnnualVolume(vol)}
                            className={`flex min-h-[34px] items-center justify-center rounded-xl border font-mono text-xs font-medium tabular-nums transition-all ${
                              annualVolume === vol
                                ? "border-cobalt bg-cobalt text-white shadow-xs"
                                : "border-hairline bg-stone text-slate hover:text-ink"
                            }`}
                          >
                            {vol.toLocaleString()}
                          </button>
                        ))}
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        <span className="text-[11px] text-steel">
                          {isZh ? "自訂年單量：" : "Custom:"}
                        </span>
                        <input
                          type="number"
                          min={1000}
                          max={5000000}
                          step={1000}
                          value={annualVolume}
                          onChange={(e) => {
                            const v = Math.max(
                              1000,
                              Math.min(5000000, Number(e.target.value) || 1000)
                            );
                            setAnnualVolume(v);
                          }}
                          className="h-8 flex-1 rounded-lg border border-hairline bg-sheet px-2.5 font-mono text-xs text-ink outline-none focus:border-cobalt"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Collapsible Advanced Options */}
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
                            <div className="mb-1.5 text-xs font-medium text-slate">
                              {t.step2.boardGradeLabel}
                            </div>
                            <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-hairline bg-stone p-1 sm:grid-cols-4">
                              {(
                                [
                                  { id: "32-ECT-E", label: "32-E", sub: isZh ? "薄浪郵寄" : "Micro" },
                                  { id: "32-ECT-C", label: "32-C", sub: isZh ? "標準單層" : "Std" },
                                  { id: "44-ECT-C", label: "44-C", sub: isZh ? "重載加厚" : "Heavy" },
                                  { id: "48-ECT-BC", label: "48-BC", sub: isZh ? "雙瓦楞" : "Double" },
                                ] as const
                              ).map((g) => (
                                <button
                                  key={g.id}
                                  type="button"
                                  onClick={() => setBoardGrade(g.id)}
                                  className={`flex min-h-[36px] flex-col items-center justify-center rounded-lg px-1.5 py-1 transition-all ${
                                    boardGrade === g.id
                                      ? "bg-sheet font-semibold text-cobalt shadow-xs ring-1 ring-cobalt-border"
                                      : "text-slate hover:text-ink"
                                  }`}
                                >
                                  <span className="font-mono text-[11px] leading-tight">
                                    {g.label}
                                  </span>
                                  <span className="text-[9px] leading-tight text-steel">
                                    {g.sub}
                                  </span>
                                </button>
                              ))}
                            </div>
                          </div>
                          <div>
                            <div className="mb-1.5 text-xs font-medium text-slate">
                              {t.step2.mailerLabel}
                            </div>
                            <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-hairline bg-stone p-1">
                              {(
                                [
                                  { id: "curbside-paper", label: isZh ? "無塑紙袋" : "Paper" },
                                  { id: "lightweight-poly", label: isZh ? "輕量塑袋" : "Poly" },
                                  { id: "disabled", label: isZh ? "全用紙箱" : "Box Only" },
                                ] as const
                              ).map((m) => (
                                <button
                                  key={m.id}
                                  type="button"
                                  onClick={() => setMailerPolicy(m.id)}
                                  className={`flex min-h-[34px] items-center justify-center rounded-lg px-2 text-[11px] font-medium transition-all ${
                                    mailerPolicy === m.id
                                      ? "bg-sheet font-semibold text-cobalt shadow-xs ring-1 ring-cobalt-border"
                                      : "text-slate hover:text-ink"
                                  }`}
                                >
                                  {m.label}
                                </button>
                              ))}
                            </div>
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

                        <div className="border-t border-hairline pt-3">
                          <div className="mb-2 flex items-center justify-between">
                            <span className="text-xs font-medium text-slate">
                              {isZh
                                ? "我目前倉庫用的紙箱（對照組）"
                                : "My Current Warehouse Boxes (Baseline)"}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setCustomBaseline(
                                  getSmbBaselineSuite(boardGrade)
                                )
                              }
                              className="font-mono text-[10px] text-cobalt hover:underline"
                            >
                              {isZh ? "還原預設" : "Reset"}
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
                <div className="space-y-6 lg:col-span-8">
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
                  <SolverArenaCard
                    orders={orders}
                    targetK={targetK}
                    options={options}
                    isZh={isZh}
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === "step3" && (
            <TrapCalculatorCard
              carrier={carrier}
              regime={regime}
              boardGrade={boardGrade}
              onExportPassport={handleExportPassportJson}
              onOpenPackingSlip={() => setSlipModalOpen(true)}
              hasAuditData={Boolean(optOutput && impact)}
              checksumRecord={checksumRecord}
              onBackToStep2={() => setActiveTab("step2")}
              t={t}
            />
          )}

          {activeTab === "method" && (
            <MethodologyView
              cleaningReport={cleaningReport}
              locale={locale}
              t={t}
            />
          )}
        </main>
      )}

      <PackingSlipModal
        open={slipModalOpen}
        onClose={() => setSlipModalOpen(false)}
        order={heroComparison.order}
        carton={heroComparison.optimizedCarton}
        locale={locale}
      />

      <VisionScannerModal
        open={visionModalOpen}
        onClose={() => setVisionModalOpen(false)}
        onInjectScannedItem={(item) => {
          const nextItems = [...heroComparison.order.items, item];
          handleUpdateCustomOrder(nextItems);
          setDropTrigger(0);
          setAnimSeed((s) => s + 1);
        }}
        isZh={isZh}
      />

      <SpotlightTour
        open={tourOpen}
        onClose={handleCloseTour}
        onJumpTab={setActiveTab}
        isZh={isZh}
      />
    </div>
  );
}
