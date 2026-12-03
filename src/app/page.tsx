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
  getEuBaselineSuite,
  getSmbBaselineSuite,
  HERO_SHOWCASE_ORDER,
} from "@/engine/boxCatalog";
import { packOrderWithSuite } from "@/engine/packer3d";
import { verifyCartonGeometry } from "@/engine/geometryVerifier";
import { importOrderFiles, type ShopifyNotes } from "@/lib/orderImport";
import { MarketContext, type Market } from "@/lib/market";
import { ShopifyImportNotes } from "@/components/ShopifyImportNotes";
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
  DROP_HEIGHT_PRESETS,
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

// Flags: "ships_in_own_packaging" only takes effect on single-item orders (ORD-1005);
// "fragile" always gets a box with at least 2 cm padding (ORD-1001's mug).
const SAMPLE_CSV_CONTENT = [
  "order_id,sku,category,length_in,width_in,height_in,weight_lb,ships_in_own_packaging,fragile",
  "ORD-1001,CERAMIC-MUG,housewares,6.5,4.0,4.5,1.1,,yes",
  "ORD-1001,COFFEE-GRINDER,small_appliances,5.5,3.0,4.2,0.9,,",
  "ORD-1002,CARBON-TRIPOD,electronics,15.0,2.0,1.5,1.4,,",
  "ORD-1003,COTTON-HOODIE,fashion_male_clothing,11.0,8.5,1.8,0.8,,",
  "ORD-1004,HARDCOVER-BOOK,books,10.0,8.0,2.0,1.6,,",
  "ORD-1004,DESK-LAMP,housewares,9.0,6.0,4.5,2.1,,",
  "ORD-1005,BOXED-BLENDER,small_appliances,9.0,8.0,15.0,7.5,yes,",
].join("\n");

/** The same sample in centimetres and grams, offered in EU mode */
const SAMPLE_CSV_CONTENT_METRIC = [
  "order_id,sku,category,length_cm,width_cm,height_cm,weight_g,ships_in_own_packaging,fragile",
  "ORD-1001,CERAMIC-MUG,housewares,16.5,10.2,11.4,500,,yes",
  "ORD-1001,COFFEE-GRINDER,small_appliances,14.0,7.6,10.7,410,,",
  "ORD-1002,CARBON-TRIPOD,electronics,38.1,5.1,3.8,635,,",
  "ORD-1003,COTTON-HOODIE,fashion_male_clothing,27.9,21.6,4.6,360,,",
  "ORD-1004,HARDCOVER-BOOK,books,25.4,20.3,5.1,725,,",
  "ORD-1004,DESK-LAMP,housewares,22.9,15.2,11.4,950,,",
  "ORD-1005,BOXED-BLENDER,small_appliances,22.9,20.3,38.1,3400,yes,",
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
  const [market, setMarket] = useState<Market>("us");
  const [slipModalOpen, setSlipModalOpen] = useState<boolean>(false);
  const [customBaselineUs, setCustomBaselineUs] = useState<BoxSpec[]>(() =>
    getSmbBaselineSuite("32-ECT-C")
  );
  // EU mode compares against the same four boxes in metric stock sizes (edited in mm)
  const [customBaselineEu, setCustomBaselineEu] = useState<BoxSpec[]>(() =>
    getEuBaselineSuite("32-ECT-C")
  );
  const isEu = market === "eu";
  const customBaseline = isEu ? customBaselineEu : customBaselineUs;
  const setCustomBaseline = isEu ? setCustomBaselineEu : setCustomBaselineUs;

  // Dataset & Worker State
  const [datasetMode, setDatasetMode] = useState<DatasetMode>("olist-10k"); // mixed single + multi-item orders: the representative default
  const [customCsvInfo, setCustomCsvInfo] = useState<string | null>(null);
  const [shopifyNotes, setShopifyNotes] = useState<ShopifyNotes | null>(null);
  const [csvError, setCsvError] = useState<string | null>(null);
  const [importWarnings, setImportWarnings] = useState<string[]>([]);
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
      // EU mode: metric stock sizes, every box picked on materials + the 50% cap only (no
      // carrier rates), and no US inch-rounded DIM-safe sizes
      objective: market === "eu" ? ("materials" as const) : ("cost" as const),
      ...(market === "eu" ? { enableDimSafe: false, catalog: "eu-metric" as const } : {}),
    }),
    [
      market,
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

    const baseSuite = isEu ? getEuBaselineSuite(boardGrade) : getSmbBaselineSuite(boardGrade);
    const mm = (v: number) => Math.round((v / 25.4) * 10000) / 10000;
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
            isEu
              ? {
                  id: "EU-MD-300x250x200",
                  name: "300×250×200 mm Multi-Depth",
                  innerDims: { l: mm(300), w: mm(250), h: mm(200) },
                  boardGrade,
                  maxWeightLb: 45,
                  isMultiDepth: true,
                  scoreHeightsIn: [mm(100), mm(150)],
                }
              : {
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
              isEu
                ? {
                    id: "EU-350x250x100",
                    name: "350×250×100 mm Diagonal Fit",
                    innerDims: { l: mm(350), w: mm(250), h: mm(100) },
                    boardGrade,
                    maxWeightLb: 40,
                  }
                : {
                    id: "OPT-14x10x4",
                    name: '14×10×4" Diagonal Fit',
                    innerDims: { l: 14, w: 10, h: 4 },
                    boardGrade,
                    maxWeightLb: 40,
                  },
            ]
          : getCandidateCatalog({
              grade: boardGrade,
              dimSafe: isEu ? false : enableDimSafe,
              multiDepth: enableMultiDepth,
              catalog: options.catalog,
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
    isEu,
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
      annualVolume,
      isEu ? "eu-lca" : "us-epa-warm"
    );
  }, [optOutput, annualVolume, isEu]);

  const datasetLabel =
    datasetMode === "custom" && customCsvInfo
      ? customCsvInfo
      : datasetMode === "olist-10k"
        ? t.step2.datasetMixed10k
        : t.step2.datasetMulti3k;

  const loadDimModel = async (): Promise<DimModel> => {
    const r = await fetch("/data/dim-model.json");
    if (!r.ok) throw new Error(`Size model failed to load (HTTP ${r.status})`);
    return (await r.json()) as DimModel;
  };

  const applyImportedOrders = (imported: Order[], info: string) => {
    setDatasetMode("custom");
    setDataError(null);
    setOrders(imported);
    setCustomCsvInfo(info);
    setShopifyNotes(null);
  };

  // One BoxSuite/Olist CSV, or a Shopify orders export + products export selected together
  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files ?? []);
    e.target.value = ""; // allow re-selecting the same files
    if (fileList.length === 0) return;
    await runImport(() =>
      Promise.all(fileList.map(async (f) => ({ name: f.name, text: await f.text() })))
    );
  };

  // One click: load the bundled 200-order Shopify sample store (orders + products exports)
  const [shopifySampleLoading, setShopifySampleLoading] = useState(false);
  const handleTryShopifySample = async () => {
    setShopifySampleLoading(true);
    try {
      await runImport(async () => {
        const get = async (name: string) => {
          const r = await fetch(`/data/${name}`);
          if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
          return { name, text: await r.text() };
        };
        return Promise.all([
          get("sample-shopify-store-orders.csv"),
          get("sample-shopify-store-products.csv"),
        ]);
      });
    } finally {
      setShopifySampleLoading(false);
    }
  };

  const runImport = async (readFiles: () => Promise<Array<{ name: string; text: string }>>) => {
    setCsvError(null);
    setImportWarnings([]);
    try {
      const files = await readFiles();
      const res = await importOrderFiles(files, loadDimModel, isZh);
      if (!res.ok) {
        setCsvError(res.error);
        return;
      }
      applyImportedOrders(res.orders, res.summary);
      setShopifyNotes(res.shopifyNotes);
      setImportWarnings(res.warnings);
      // Items the shop marked to ship in their own packaging only count when the option is on
      if (res.hasSippFlags) setEnableSipp(true);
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
    const blob = new Blob([isEu ? SAMPLE_CSV_CONTENT_METRIC : SAMPLE_CSV_CONTENT], {
      type: "text/csv",
    });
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
    let cartonsChecked = 0;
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
      cartonsChecked++;
      const check = verifyCartonGeometry(c);
      if (!check.valid) allValid = false;
      overlaps += check.overlapErrors.length;
      outOfBounds += check.outOfBoundsErrors.length;
      unsupportedItems += check.supportErrors.length;
    }

    computeIntegrityChecksum({
      schemaVersion: "boxsuite-evidence-v3",
      generatedAtIso: new Date().toISOString().slice(0, 16) + ":00Z",
      datasetSource: datasetLabel,
      solverSeed: optOutput.telemetry.seed,
      geometryCheck: {
        scope: "first 25 orders of the run + the Step 1 order (all orders: npm run benchmark)",
        cartonsChecked,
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
        ordersWithinEmptySpaceCapBeforePct: Number(
          (optOutput.baselineMetrics.ppwrComplianceRate * 100).toFixed(2)
        ),
        ordersWithinEmptySpaceCapAfterPct: Number(
          (optOutput.optimizedMetrics.ppwrComplianceRate * 100).toFixed(2)
        ),
        cardboardSavedKgYear: impact.boardSavedKg,
        ldpeSavedKgYear: impact.ldpeSavedKg,
        co2eAvoidedMtYear:
          Math.round((impact.corrugatedCo2eSavedMT + impact.ldpeCo2eSavedMT) * 100) / 100,
        co2eFactorSet: impact.co2eFactorSet,
        freightCo2eUpperBoundMtYear: Math.round(impact.freightScope3Co2eSavedMT * 100) / 100,
        annualCostSavedUsd: impact.totalSavedUsd,
        medianSavingPerOrderUsd: optOutput.savingPerOrderUsd.median,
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
      notice: "Empty-space ratio per order, as defined in EU PPWR Art. 24(3), on the inner box volume.",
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
      summary: {
        ordersWithinEmptySpaceCapBeforePct: Number(
          (optOutput.baselineMetrics.ppwrComplianceRate * 100).toFixed(2)
        ),
        ordersWithinEmptySpaceCapAfterPct: Number(
          (optOutput.optimizedMetrics.ppwrComplianceRate * 100).toFixed(2)
        ),
        annualCorrugatedSavedKg: impact.boardSavedKg,
        annualLdpeSavedKg: impact.ldpeSavedKg,
        annualMaterialsCo2eSavedMT:
          Math.round((impact.corrugatedCo2eSavedMT + impact.ldpeCo2eSavedMT) * 100) / 100,
        materialsCo2eFactors:
          impact.co2eFactorSet === "eu-lca"
            ? "EU: FEFCO 2021 corrugated cradle-to-grave 0.491 kg/kg; Plastics Europe 2026 LDPE resin cradle-to-gate 2.16 kg/kg"
            : "US EPA WARM v16 (US end-of-life)",
        freightCo2eUpperBoundMT: Math.round(impact.freightScope3Co2eSavedMT * 100) / 100,
        medianSavingPerOrderUsd: optOutput.savingPerOrderUsd.median,
        annualSavingsSumUsd: impact.totalSavedUsd,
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
    a.download = `boxsuite-empty-space-report-${new Date().toISOString().slice(0, 10)}.json`;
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
    <MarketContext.Provider value={market}>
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
                  showMoney={market === "us"}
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
                          ? "空箱率 ≤50%"
                          : "≤50% EMPTY SPACE"
                        : isZh
                          ? "空箱率 >50%"
                          : ">50% EMPTY SPACE"}
                    </span>
                  )}
                  {market === "us" && (
                    <span className="rounded-full border border-hairline bg-stone px-2.5 py-1 text-slate tabular-nums">
                      -${parcelSaveUsd.toFixed(2)}/{isZh ? "單運費" : "box shipping"}
                    </span>
                  )}
                </div>
                {heroComparison.optimizedCarton &&
                  !heroComparison.optimizedCarton.voidFill.ppwrCompliant && (
                    <p className="mt-2 text-[11px] leading-relaxed text-slate">
                      {isZh
                        ? `合身箱把空間從 ${baseAirPct}% 降到 ${optAirPct}%，但這筆仍超過 50%——很多訂單都是這樣。全部訂單的比例看第 2 步。`
                        : `Right-sizing cuts the air from ${baseAirPct}% to ${optAirPct}%, yet this order is still over 50% — many are. Step 2 shows the share across all orders.`}
                    </p>
                  )}

                {/* Preset Switcher */}
                <div className="mt-3.5 flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: "hero", label: isZh ? "3 件多品項" : "3-Item Order" },
                      {
                        id: "diagonal",
                        label: isEu
                          ? isZh
                            ? "38 cm 斜放腳架"
                            : "38 cm Angled"
                          : isZh
                            ? "15\" 斜放腳架"
                            : '15" Angled',
                      },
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
                    {isEu
                      ? isZh
                        ? "詳情與自訂"
                        : "Inspect & Edit"
                      : isZh
                        ? "詳情、三家運費與自訂"
                        : "Inspect, Rates & Edit"}
                  </span>
                </button>
              </div>
            </div>

            {/* Drop illustration HUD + dual-trace G-force trace */}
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
                    {/* Drop-height selector (common parcel drop heights, in and cm) */}
                    <div className="flex flex-wrap items-center gap-1">
                      <span
                        title={isZh ? "常見包裹摔落高度（英吋換算公分）" : "Common parcel drop heights (inches converted to cm)"}
                        className="mr-1 font-mono text-[10px] font-bold text-slate uppercase"
                      >
                        {isZh ? "高度：" : "Height:"}
                      </span>
                      {DROP_HEIGHT_PRESETS.map((p) => (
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
                          {isEu ? `${p.heightCm} cm` : <>{p.heightIn}&quot;/{p.heightCm}cm</>}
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
                      ? "摔落示意：46/76/91/122 cm，v₀=√2gh"
                      : "Drop illustration: 46/76/91/122 cm, v₀=√2gh"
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
              {!isEu && (
                <CarrierShowdownStrip
                  baselineCarton={heroComparison.baselineCarton}
                  optimizedCarton={heroComparison.optimizedCarton}
                  locale={locale}
                />
              )}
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
                <p className="mt-1 text-xs text-steel" data-testid="benchmark-line">
                  {isEu ? t.step2.benchmarkLineEu : t.step2.benchmarkLine}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                {/* Left Guided Inspector (4 cols): sticky on desktop so the long results column
                    never leaves a tall empty gap beside it */}
                <aside className="space-y-5 lg:sticky lg:top-20 lg:col-span-4 lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-y-auto lg:pr-1 no-print">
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
                      <button
                        type="button"
                        onClick={handleTryShopifySample}
                        disabled={shopifySampleLoading}
                        data-testid="try-shopify-sample"
                        className={`flex min-h-[42px] w-full items-center justify-between rounded-xl border px-3.5 text-left text-xs font-medium transition-all disabled:cursor-wait disabled:opacity-70 ${
                          datasetMode === "custom" && shopifyNotes
                            ? "border-cobalt-border bg-cobalt-soft text-cobalt"
                            : "border-hairline bg-stone text-slate hover:border-hairline-strong hover:text-ink"
                        }`}
                      >
                        <span>
                          {shopifySampleLoading
                            ? isZh
                              ? "載入範例商店中…"
                              : "Loading sample store…"
                            : isZh
                              ? "Shopify 範例商店（200 單，尺寸由 ML 預估）"
                              : "Sample Shopify Store (200 orders, sizes by ML)"}
                        </span>
                        <span className="shrink-0 pl-2 font-mono text-[10px] opacity-75">
                          {isZh ? "合成" : "Synthetic"}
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
                          ? "Shopify 店家：同時選取「訂單匯出」與「商品匯出」CSV，尺寸由 ML 依類型、重量與標題／描述長度、照片數預估。範例："
                          : "Shopify shops: select your orders export and products export together; sizes are estimated by ML from type, weight and title/description length and photo count. Samples: "}
                        <a
                          href="/data/sample-shopify-store-orders.csv"
                          download
                          className="text-cobalt underline-offset-2 hover:underline"
                        >
                          orders.csv (200)
                        </a>
                        {" · "}
                        <a
                          href="/data/sample-shopify-store-products.csv"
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
                            setImportWarnings([]);
                          }}
                          className="flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-xl border border-hairline bg-stone text-xs text-slate hover:text-ink"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>{t.step2.resetData}</span>
                        </button>
                      )}

                      {datasetMode === "custom" && importWarnings.length > 0 && (
                        <div
                          role="note"
                          data-testid="import-warnings"
                          className="space-y-1 rounded-xl border border-coral-border bg-coral-soft p-3 text-[11px] leading-relaxed text-coral"
                        >
                          {importWarnings.map((w) => (
                            <p key={w}>{w}</p>
                          ))}
                        </div>
                      )}

                      {datasetMode === "custom" && shopifyNotes && (
                        <ShopifyImportNotes notes={shopifyNotes} isZh={isZh} />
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
                        {isZh ? "市場" : "Market"}
                      </div>
                      <div className="grid grid-cols-2 gap-1 rounded-xl border border-hairline bg-stone p-1" role="radiogroup" aria-label={isZh ? "市場" : "Market"}>
                        {(
                          [
                            { id: "us", label: isZh ? "美國（含運費）" : "US (with costs)" },
                            { id: "eu", label: isZh ? "歐盟（只看減廢）" : "EU (waste only)" },
                          ] as const
                        ).map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            role="radio"
                            aria-checked={market === m.id}
                            onClick={() => setMarket(m.id)}
                            className={`min-h-[36px] rounded-lg px-2 text-xs font-medium transition-all ${
                              market === m.id
                                ? "border border-cobalt-border bg-sheet text-cobalt shadow-sm"
                                : "text-slate hover:text-ink"
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                      {market === "eu" && (
                        <p className="mt-1.5 text-[11px] leading-relaxed text-steel">
                          {isZh
                            ? "歐盟模式從常見的公制 FEFCO 尺寸（mm）挑箱，每張訂單的箱子也只依紙板＋塑膠重量與 50% 上限決定，不看任何物流商運費；對照組是同樣 4 種箱子的公制版本。"
                            : "EU mode picks from common metric FEFCO sizes (mm); the box set and each order's box are chosen on cardboard + plastic mass and the 50% cap only, with no carrier rates. The baseline is the same four boxes in metric sizes."}
                        </p>
                      )}
                    </div>

                    {!isEu && (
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
                    )}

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
                          {isEu ? t.step2.advancedHintEu : t.step2.advancedHint}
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
                        {!isEu && (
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
                        )}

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
                                  // EU: flute names (E, C, BC) instead of US ECT grades
                                  { id: "32-ECT-E", label: isEu ? "E" : "32-E", sub: isZh ? "薄浪郵寄" : "Micro" },
                                  { id: "32-ECT-C", label: isEu ? "C" : "32-C", sub: isZh ? "標準單層" : "Std" },
                                  { id: "44-ECT-C", label: isEu ? "C+" : "44-C", sub: isZh ? "重載加厚" : "Heavy" },
                                  { id: "48-ECT-BC", label: isEu ? "BC" : "48-BC", sub: isZh ? "雙瓦楞" : "Double" },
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
                            // DIM-safe insets dodge US carriers' inch round-up: not offered in EU mode
                            ...(isEu
                              ? []
                              : [
                                  {
                                    on: enableDimSafe,
                                    fn: () => setEnableDimSafe((v) => !v),
                                    label: t.step2.dimSafeLabel,
                                  },
                                ]),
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
                                ? `我目前倉庫用的紙箱（對照組，${isEu ? "mm" : "吋"}）`
                                : `My Current Warehouse Boxes (Baseline, ${isEu ? "mm" : "in"})`}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setCustomBaseline(
                                  isEu
                                    ? getEuBaselineSuite(boardGrade)
                                    : getSmbBaselineSuite(boardGrade)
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
                                    // EU: edited in mm (100–900), stored in inches like every engine size
                                    min={isEu ? 100 : 4}
                                    max={isEu ? 900 : 36}
                                    step={isEu ? 10 : 1}
                                    aria-label={`${box.id} ${axis}${isEu ? " (mm)" : " (in)"}`}
                                    value={
                                      isEu
                                        ? Math.round(box.innerDims[axis] * 25.4)
                                        : box.innerDims[axis]
                                    }
                                    onChange={(e) => {
                                      const raw = Number(e.target.value);
                                      const v = isEu
                                        ? Math.max(100, Math.min(900, raw || 200)) / 25.4
                                        : Math.max(4, Math.min(36, raw || 8));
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
    </MarketContext.Provider>
  );
}
