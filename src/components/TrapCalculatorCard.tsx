"use client";

import { useMarket } from "@/lib/market";
import { getCandidateCatalog } from "@/engine/boxCatalog";
import { DEFAULT_LDPE_GRAMS_PER_LITER, KG_PER_LB } from "@/engine/types";

import React, { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileCheck2,
  Printer,
  Ruler,
  ShieldCheck,
} from "lucide-react";
import {
  IntegrityChecksumRecord,
  verifyIntegrityChecksum,
} from "@/engine/cryptoAudit";

const FoldingBox3D = dynamic(
  () => import("@/components/FoldingBox3D").then((m) => m.FoldingBox3D),
  {
    ssr: false,
    loading: () => (
      <div className="h-[200px] w-full animate-pulse rounded-xl bg-stage" />
    ),
  }
);
import { BoardGrade, CarrierName, CarrierRegime } from "@/engine/types";
import {
  computeDimSafeInnerDims,
  computeOuterDims,
  evaluateBoardMetrics,
} from "@/engine/corrugatedPhysics";
import { calculateCarrierCharge } from "@/engine/carrierRates";
import {
  buildFefco0201Dieline,
  generateFefco0201Dxf,
} from "@/engine/dxfGenerator";
import { Dictionary } from "@/i18n/translations";

interface TrapCalculatorCardProps {
  carrier: CarrierName;
  regime: CarrierRegime;
  boardGrade: BoardGrade;
  onExportPassport: () => void;
  onOpenPackingSlip: () => void;
  hasAuditData: boolean;
  checksumRecord?: IntegrityChecksumRecord | null;
  onBackToStep2: () => void;
  t: Dictionary;
}

export function TrapCalculatorCard({
  carrier,
  regime,
  boardGrade,
  onExportPassport,
  onOpenPackingSlip,
  hasAuditData,
  checksumRecord,
  onBackToStep2,
  t,
}: TrapCalculatorCardProps) {
  const isEu = useMarket() === "eu";
  // EU check: a box's inside size and its contents, in mm
  const [euBox, setEuBox] = useState({ l: 300, w: 250, h: 200 });
  const [euItem, setEuItem] = useState({ l: 165, w: 102, h: 114 });
  const [l, setL] = useState(12);
  const [w, setW] = useState(12);
  const [h, setH] = useState(12);
  const [weightLb, setWeightLb] = useState(4);
  const [foldProgress, setFoldProgress] = useState(0.72);
  const [verifyState, setVerifyState] = useState<"idle" | "verified" | "failed">("idle");

  const audit = useMemo(() => {
    const stdInner = { l, w, h };
    const stdOd = computeOuterDims(stdInner, boardGrade, true);
    const stdBoard = evaluateBoardMetrics(stdInner, boardGrade, weightLb, true);
    const stdCharge = calculateCarrierCharge({
      carrier,
      regime,
      outerDims: stdOd,
      actualWeightLb: weightLb + stdBoard.tareWeightLb,
    });

    const dsInner = computeDimSafeInnerDims(stdInner, boardGrade);
    const dsOd = computeOuterDims(dsInner, boardGrade, true);
    const dsBoard = evaluateBoardMetrics(dsInner, boardGrade, weightLb, true);
    const dsCharge = calculateCarrierCharge({
      carrier,
      regime,
      outerDims: dsOd,
      actualWeightLb: weightLb + dsBoard.tareWeightLb,
    });

    const dieline = buildFefco0201Dieline(dsInner);
    const areaSavedPct =
      stdBoard.blankAreaIn2 > 0
        ? ((stdBoard.blankAreaIn2 - dsBoard.blankAreaIn2) /
            stdBoard.blankAreaIn2) *
          100
        : 0;

    return {
      stdInner,
      stdOd,
      stdBoard,
      stdCharge,
      dsInner,
      dsOd,
      dsBoard,
      dsCharge,
      dieline,
      areaSavedPct,
    };
  }, [l, w, h, weightLb, carrier, regime, boardGrade]);

  const eu = useMemo(() => {
    const toIn = (d: { l: number; w: number; h: number }) => ({
      l: d.l / 25.4,
      w: d.w / 25.4,
      h: d.h / 25.4,
    });
    const sorted = (d: { l: number; w: number; h: number }) => [d.l, d.w, d.h].sort((a, b) => b - a);
    const fits = (box: { l: number; w: number; h: number }, item: { l: number; w: number; h: number }) => {
      const b = sorted(box);
      const i = sorted(item);
      return i.every((v, k) => v <= b[k]);
    };
    const itemVolMm3 = euItem.l * euItem.w * euItem.h;
    const evalBox = (boxMm: { l: number; w: number; h: number }) => {
      const boxVolMm3 = boxMm.l * boxMm.w * boxMm.h;
      const empty = Math.max(0, 1 - itemVolMm3 / boxVolMm3);
      const voidLiters = Math.max(0, boxVolMm3 - itemVolMm3) / 1e6;
      const board = evaluateBoardMetrics(toIn(boxMm), boardGrade, 2, false);
      return {
        boxMm,
        fits: fits(boxMm, euItem),
        empty,
        ldpeG: voidLiters * DEFAULT_LDPE_GRAMS_PER_LITER,
        boardM2: board.blankAreaSqFt * 0.09290304,
        boardG: board.tareWeightKg * 1000,
        stackKg: board.safeStackLoadLb * KG_PER_LB,
      };
    };
    // Smallest metric stock size that takes the contents with 5 mm clearance per side
    const padded = { l: euItem.l + 10, w: euItem.w + 10, h: euItem.h + 10 };
    const stock = getCandidateCatalog({ catalog: "eu-metric" })
      .map((b) => ({
        l: Math.round(b.innerDims.l * 25.4),
        w: Math.round(b.innerDims.w * 25.4),
        h: Math.round(b.innerDims.h * 25.4),
      }))
      .filter((b) => fits(b, padded))
      .sort((a, b) => a.l * a.w * a.h - b.l * b.w * b.h)[0];
    return {
      current: evalBox(euBox),
      rightSized: stock ? evalBox(stock) : null,
      boxIn: toIn(euBox),
      itemsLiters: itemVolMm3 / 1e6,
    };
  }, [euBox, euItem, boardGrade]);
  // The right column (dieline, fold preview, stack load) follows the box being checked
  const dieline = isEu ? buildFefco0201Dieline(eu.boxIn) : audit.dieline;
  const showMoney = !isEu;

  const handleDownloadDxf = () => {
    if (isEu) {
      const dxf = generateFefco0201Dxf(eu.boxIn, undefined, [], "mm");
      const blob = new Blob([dxf], { type: "application/dxf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `boxsuite-${euBox.l}x${euBox.w}x${euBox.h}mm-FEFCO0201.dxf`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }
    const dxf = generateFefco0201Dxf(audit.dsInner);
    const blob = new Blob([dxf], { type: "application/dxf" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `boxsuite-dimsafe-${audit.dsInner.l}x${audit.dsInner.w}x${audit.dsInner.h}-FEFCO0201.dxf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const isZh = t.step3.cutLine.includes("裁切");
  const presets = [
    {
      label: isZh ? '8×6×4" · DTC 小盒 (Uline S-4086)' : '8×6×4" · Small DTC (Uline S-4086)',
      l: 8,
      w: 6,
      h: 4,
      wt: 1.5,
    },
    {
      label: isZh ? '10×8×6" · 電商主力小箱 (Uline S-4106)' : '10×8×6" · Amazon Small (Uline S-4106)',
      l: 10,
      w: 8,
      h: 6,
      wt: 2.5,
    },
    { label: `${t.step3.presetSmb} (Uline S-4128)`, l: 12, w: 10, h: 8, wt: 3 },
    { label: `${t.step3.presetUsps} (PB 22705)`, l: 12, w: 12, h: 12, wt: 4 },
    { label: `${t.step3.presetCube} (Uline S-4166)`, l: 16, w: 16, h: 16, wt: 8 },
    { label: `${t.step3.presetUpsCliff} (AHS 50lb)`, l: 21, w: 21, h: 23, wt: 14 },
  ];

  const svgPad = 1.5;
  const vbW = dieline.totalWidthIn + svgPad * 2;
  const vbH = dieline.totalHeightIn + svgPad * 2;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-3xl">
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            {isEu ? t.step3.titleEu : t.step3.title}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate">
            {isEu ? t.step3.subtitleEu : t.step3.subtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={onBackToStep2}
          className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-hairline bg-sheet px-4 text-xs font-medium text-slate shadow-xs transition-all hover:border-hairline-strong hover:text-ink no-print"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{t.step3.backToStep2}</span>
        </button>
      </div>

      {/* Preset Chips (US carrier presets; EU presets live in the EU check below) */}
      {!isEu && (
      <div className="flex flex-wrap gap-2">
        {presets.map((p) => {
          const active = l === p.l && w === p.w && h === p.h;
          return (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                setL(p.l);
                setW(p.w);
                setH(p.h);
                setWeightLb(p.wt);
              }}
              className={`min-h-[38px] rounded-xl border px-3.5 font-mono text-xs font-medium transition-all ${
                active
                  ? "border-cobalt-border bg-cobalt-soft text-cobalt shadow-xs"
                  : "border-hairline bg-sheet text-slate hover:border-hairline-strong hover:text-ink"
              }`}
            >
              {p.label}
            </button>
          );
        })}
      </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {isEu ? (
          <EuBoxCheck
            box={euBox}
            item={euItem}
            onBox={setEuBox}
            onItem={setEuItem}
            result={eu}
            isZh={isZh}
          />
        ) : (
        /* Left 7 Cols: Sliders + Side-by-Side Comparison */
        <div className="space-y-6 lg:col-span-7">
          <div className="studio-card grid grid-cols-2 gap-5 p-6 sm:grid-cols-4">
            {[
              { label: t.step3.length, val: l, set: setL, min: 6, max: 24, unit: '"' },
              { label: t.step3.width, val: w, set: setW, min: 6, max: 24, unit: '"' },
              { label: t.step3.height, val: h, set: setH, min: 4, max: 24, unit: '"' },
              { label: t.step3.weight, val: weightLb, set: setWeightLb, min: 1, max: 35, unit: " lb" },
            ].map((ctrl) => (
              <div key={ctrl.label}>
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-medium text-slate">{ctrl.label}</span>
                  <span className="font-mono font-semibold text-ink tabular-nums">
                    {ctrl.val}
                    {ctrl.unit}
                  </span>
                </div>
                <input
                  type="range"
                  min={ctrl.min}
                  max={ctrl.max}
                  step={1}
                  value={ctrl.val}
                  onChange={(e) => ctrl.set(Number(e.target.value))}
                  className="studio-range"
                />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            {/* Old Standard Box */}
            <div className="studio-card p-6">
              <div className="flex items-center justify-between gap-2 border-b border-hairline pb-3.5">
                <h2 className="text-sm font-semibold text-ink">
                  {t.step3.oldBoxTitle}
                </h2>
                <span className="rounded-full border border-coral-border bg-coral-soft px-2.5 py-0.5 font-mono text-[10px] font-semibold text-coral">
                  {t.step3.oldBoxBadge}
                </span>
              </div>
              <dl className="mt-4 space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate">{t.step3.innerSize}</dt>
                  <dd className="font-mono text-ink tabular-nums">
                    {audit.stdInner.l}×{audit.stdInner.w}×{audit.stdInner.h}&quot;
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate">{t.step3.realOuter}</dt>
                  <dd className="font-mono text-steel tabular-nums">
                    {audit.stdOd.l}×{audit.stdOd.w}×{audit.stdOd.h}&quot;
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate">{t.step3.carrierBilled}</dt>
                  <dd className="font-mono font-bold text-coral tabular-nums">
                    {audit.stdCharge.billedOuterDims.l}×
                    {audit.stdCharge.billedOuterDims.w}×
                    {audit.stdCharge.billedOuterDims.h}&quot;
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate">{t.step3.billedVol}</dt>
                  <dd className="font-mono text-ink tabular-nums">
                    {audit.stdCharge.billedVolumeIn3.toLocaleString()} in³
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate">{t.step3.billedWt}</dt>
                  <dd className="font-mono font-semibold text-coral tabular-nums">
                    {audit.stdCharge.billableWeightLb} lb
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate">{t.step3.cardboardArea}</dt>
                  <dd className="font-mono text-ink tabular-nums">
                    {audit.stdBoard.blankAreaSqFt.toFixed(2)} ft²
                  </dd>
                </div>
                <div className="flex justify-between border-t border-hairline pt-3">
                  <dt className="font-medium text-ink">
                    {t.step3.estShipping}
                  </dt>
                  <dd className="font-mono text-base font-bold text-coral tabular-nums">
                    {showMoney ? `$${audit.stdCharge.totalShippingUsd.toFixed(2)}` : "—"}
                  </dd>
                </div>
              </dl>
              {(audit.stdCharge.ahsTriggered ||
                (carrier === "USPS" &&
                  audit.stdCharge.billedVolumeIn3 > 1728 &&
                  audit.dsCharge.billedVolumeIn3 <= 1728)) && (
                <div className="mt-4 flex items-start gap-2 rounded-xl border border-coral-border bg-coral-soft p-3 text-xs text-coral">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    {audit.stdCharge.ahsTriggered
                      ? t.step3.upsWarning
                      : t.step3.uspsWarning}
                  </span>
                </div>
              )}
            </div>

            {/* Smart Shaved-Down Box */}
            <div className="studio-card p-6">
              <div className="flex items-center justify-between gap-2 border-b border-hairline pb-3.5">
                <h2 className="text-sm font-semibold text-ink">
                  {t.step3.smartBoxTitle}
                </h2>
                <span className="rounded-full border border-sage-border bg-sage-soft px-2.5 py-0.5 font-mono text-[10px] font-semibold text-sage">
                  -{audit.areaSavedPct.toFixed(1)}% {t.step3.smartBoxBadge}
                </span>
              </div>
              <dl className="mt-4 space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate">{t.step3.innerSize}</dt>
                  <dd className="font-mono font-bold text-sage tabular-nums">
                    {audit.dsInner.l}×{audit.dsInner.w}×{audit.dsInner.h}&quot;
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate">{t.step3.realOuter}</dt>
                  <dd className="font-mono text-steel tabular-nums">
                    {audit.dsOd.l}×{audit.dsOd.w}×{audit.dsOd.h}&quot;
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate">{t.step3.carrierBilled}</dt>
                  <dd className="font-mono font-bold text-sage tabular-nums">
                    {audit.dsCharge.billedOuterDims.l}×
                    {audit.dsCharge.billedOuterDims.w}×
                    {audit.dsCharge.billedOuterDims.h}&quot;
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate">{t.step3.billedVol}</dt>
                  <dd className="font-mono text-ink tabular-nums">
                    {audit.dsCharge.billedVolumeIn3.toLocaleString()} in³
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate">{t.step3.billedWt}</dt>
                  <dd className="font-mono font-semibold text-sage tabular-nums">
                    {audit.dsCharge.billableWeightLb} lb
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate">{t.step3.cardboardArea}</dt>
                  <dd className="font-mono text-ink tabular-nums">
                    {audit.dsBoard.blankAreaSqFt.toFixed(2)} ft²
                  </dd>
                </div>
                <div className="flex justify-between border-t border-hairline pt-3">
                  <dt className="font-medium text-ink">
                    {t.step3.estShipping}
                  </dt>
                  <dd className="font-mono text-base font-bold text-sage tabular-nums">
                    {showMoney ? `$${audit.dsCharge.totalShippingUsd.toFixed(2)}` : "—"}
                  </dd>
                </div>
              </dl>
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-sage-border bg-sage-soft p-3 text-xs text-sage">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{t.step3.smartWin}</span>
              </div>
            </div>
          </div>
        </div>

        )}
        {/* Right 5 Cols: Clean Architectural Paper Blueprint + Exports */}
        <div className="studio-card flex flex-col justify-between gap-6 p-6 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Ruler className="h-4 w-4 text-cobalt" />
                <h2 className="text-sm font-semibold text-ink">
                  {t.step3.blueprintTitle}
                </h2>
              </div>
              <span className="font-mono text-xs text-steel tabular-nums">
                {isEu ? (
                  `${Math.round(dieline.totalWidthIn * 25.4)} × ${Math.round(dieline.totalHeightIn * 25.4)} mm`
                ) : (
                  <>
                    {dieline.totalWidthIn.toFixed(2)}&quot; × {dieline.totalHeightIn.toFixed(2)}&quot;
                  </>
                )}
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate">
              {t.step3.blueprintSub}
            </p>

            {/* Architectural Blueprint Preview */}
            <div className="blueprint-grid mt-4 rounded-xl border border-hairline p-4">
              <svg
                viewBox={`${-svgPad} ${-svgPad} ${vbW} ${vbH}`}
                className="h-48 w-full"
                role="img"
                aria-label="FEFCO 0201 2D Cut Blueprint"
              >
                <rect
                  x={dieline.glueTabIn}
                  y={0}
                  width={dieline.totalWidthIn - dieline.glueTabIn}
                  height={dieline.totalHeightIn}
                  fill="#CFA172"
                  fillOpacity={0.2}
                />
                {dieline.segments.map((seg, idx) => (
                  <line
                    key={idx}
                    x1={seg.x1}
                    y1={dieline.totalHeightIn - seg.y1}
                    x2={seg.x2}
                    y2={dieline.totalHeightIn - seg.y2}
                    stroke={seg.layer === "CUT" ? "#E11D48" : "#2563EB"}
                    strokeWidth={seg.layer === "CUT" ? 0.34 : 0.26}
                    strokeDasharray={
                      seg.layer === "CREASE" ? "0.8 0.5" : undefined
                    }
                  />
                ))}
              </svg>
              <div className="mt-3 flex items-center justify-between border-t border-hairline pt-2.5 font-mono text-[11px] text-slate">
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-0.5 w-3.5 bg-coral" />
                  {t.step3.cutLine}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-0.5 w-3.5 border-t border-dashed border-cobalt" />
                  {t.step3.foldLine}
                </span>
              </div>
            </div>

            {/* Interactive 2D Sheet -> 3D Folded Box Live Preview */}
            <div className="mt-4 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate">
                  {t.step3.cutLine.includes("裁切")
                    ? "3D 摺疊展開預覽（平面紙板 → 立體紙箱）"
                    : "3D Fold Preview (Flat Sheet → Box)"}
                </span>
                <span className="font-mono font-semibold text-cobalt tabular-nums">
                  {Math.round(foldProgress * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={foldProgress}
                onChange={(e) => setFoldProgress(Number(e.target.value))}
                className="studio-range"
              />
              <FoldingBox3D dims={isEu ? eu.boxIn : audit.dsInner} foldProgress={foldProgress} />
            </div>

            <div className="mt-3 flex items-center justify-between rounded-xl bg-stone px-3.5 py-2.5 font-mono text-xs">
              <span className="text-slate">{t.step3.stackLimit}</span>
              <span className="font-semibold text-ink tabular-nums">
                {isEu
                  ? `${eu.current.stackKg.toFixed(0)} kg`
                  : `${audit.dsBoard.safeStackLoadLb.toFixed(1)} lb`}
              </span>
            </div>

            <button
              type="button"
              onClick={handleDownloadDxf}
              className="mt-4 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-ink px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-ink/90 active:translate-y-[1px]"
            >
              <Download className="h-4 w-4" />
              <span>{t.step3.downloadDxf}</span>
            </button>
          </div>

          <div className="border-t border-hairline pt-4 no-print">
            <h3 className="text-xs font-semibold text-ink">
              {t.step3.exportsTitle}
            </h3>
            <p className="mt-0.5 text-[11px] text-steel">
              {t.step3.exportsSub}
            </p>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                disabled={!hasAuditData}
                onClick={onExportPassport}
                className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-hairline bg-sheet px-3 text-xs font-medium text-ink shadow-xs transition-all hover:border-hairline-strong hover:bg-stone disabled:opacity-40"
              >
                <FileCheck2 className="h-3.5 w-3.5 text-sage" />
                <span>{t.step3.exportPassport}</span>
              </button>
              <button
                type="button"
                onClick={onOpenPackingSlip}
                className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-hairline bg-sheet px-3 text-xs font-medium text-ink shadow-xs transition-all hover:border-hairline-strong hover:bg-stone"
              >
                <Printer className="h-3.5 w-3.5 text-cobalt" />
                <span>{t.step3.exportGuide}</span>
              </button>
            </div>

            {/* SHA-256 integrity checksum (detects edits to an exported passport; not a signature) */}
            {checksumRecord && (
              <div className="mt-3 rounded-xl border border-sage-border bg-sage-soft/50 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-sage">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>
                      {t.step3.cutLine.includes("裁切")
                        ? "SHA-256 完整性校驗碼（Web Crypto，非數位簽章）"
                        : "SHA-256 Integrity Checksum (Web Crypto, not a signature)"}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await verifyIntegrityChecksum(checksumRecord);
                        setVerifyState(res.valid ? "verified" : "failed");
                      }}
                      className="rounded-lg border border-sage-border bg-sheet px-2 py-0.5 font-mono text-[10px] font-semibold text-sage hover:bg-sage-soft"
                    >
                      {verifyState === "verified"
                        ? t.step3.cutLine.includes("裁切")
                          ? "✓ 雜湊驗證通過"
                          : "✓ HASH VERIFIED"
                        : t.step3.cutLine.includes("裁切")
                          ? "驗證校驗碼"
                          : "Verify Integrity"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(checksumRecord.canonicalJson);
                      }}
                      className="rounded-lg border border-hairline bg-sheet px-2 py-0.5 font-mono text-[10px] font-semibold text-slate hover:bg-stone hover:text-ink"
                    >
                      {t.step3.cutLine.includes("裁切")
                        ? "複製明文 JSON"
                        : "Copy Preimage"}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const tampered = {
                          ...checksumRecord,
                          payload: {
                            ...checksumRecord.payload,
                            metrics: {
                              ...checksumRecord.payload.metrics,
                              co2eAvoidedMtYear:
                                checksumRecord.payload.metrics.co2eAvoidedMtYear + 99.9,
                            },
                          },
                        };
                        const res = await verifyIntegrityChecksum(tampered);
                        setVerifyState(res.valid ? "verified" : "failed");
                      }}
                      className="rounded-lg border border-coral-border bg-sheet px-2 py-0.5 font-mono text-[10px] font-semibold text-coral hover:bg-coral-soft"
                    >
                      {t.step3.cutLine.includes("裁切")
                        ? "模擬改動一個數字"
                        : "Edit One Number"}
                    </button>
                  </div>
                </div>
                {verifyState === "failed" && (
                  <div className="mt-1.5 rounded-lg border border-coral-border bg-coral-soft px-2.5 py-1 font-mono text-[10px] font-bold text-coral">
                    {t.step3.cutLine.includes("裁切")
                      ? "✗ 數字被改動：SHA-256 校驗碼不符。（校驗碼可偵測匯出後的改動，但任何人都能重新計算，並非防偽簽章。）"
                      : "✗ Changed: the SHA-256 checksum no longer matches. (It detects edits after export; anyone can recompute it, so it is not a signature.)"}
                  </div>
                )}
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-slate">
                  <span>
                    {t.step3.cutLine.includes("裁切")
                      ? `即時幾何驗證：${checksumRecord.payload.geometryCheck.cartonsChecked} 箱 · ${checksumRecord.payload.geometryCheck.overlaps} 穿模 · ${checksumRecord.payload.geometryCheck.outOfBounds} 越界`
                      : `Geometry check (25 sampled orders): ${checksumRecord.payload.geometryCheck.cartonsChecked} cartons · ${checksumRecord.payload.geometryCheck.overlaps} overlaps · ${checksumRecord.payload.geometryCheck.outOfBounds} OOB`}
                  </span>
                </div>
                <div className="mt-1 break-all rounded-lg bg-sheet/80 px-2.5 py-1.5 font-mono text-[10px] text-slate">
                  SHA-256: {checksumRecord.sha256Hex}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

interface EuCheckResult {
  boxMm: { l: number; w: number; h: number };
  fits: boolean;
  empty: number;
  ldpeG: number;
  boardM2: number;
  boardG: number;
  stackKg: number;
}

/**
 * EU Step 3: check one box against the PPWR Art. 24 50% empty-space cap (all void fill counts as
 * empty space) and compare it with the smallest metric stock size that takes the same contents.
 * No carrier rates or inch rounding.
 */
function EuBoxCheck({
  box,
  item,
  onBox,
  onItem,
  result,
  isZh,
}: {
  box: { l: number; w: number; h: number };
  item: { l: number; w: number; h: number };
  onBox: (b: { l: number; w: number; h: number }) => void;
  onItem: (i: { l: number; w: number; h: number }) => void;
  result: { current: EuCheckResult; rightSized: EuCheckResult | null; itemsLiters: number };
  isZh: boolean;
}) {
  const presets = [
    { label: isZh ? "300×250×200 · 1 個馬克杯" : "300×250×200 · 1 mug", box: { l: 300, w: 250, h: 200 }, item: { l: 165, w: 102, h: 114 } },
    { label: isZh ? "400×300×250 · 1 本精裝書" : "400×300×250 · 1 hardcover book", box: { l: 400, w: 300, h: 250 }, item: { l: 254, w: 203, h: 51 } },
    { label: isZh ? "300×200×150 · 1 雙鞋盒" : "300×200×150 · 1 shoe box", box: { l: 300, w: 200, h: 150 }, item: { l: 290, w: 190, h: 110 } },
    { label: isZh ? "550×450×350 · 1 盞桌燈" : "550×450×350 · 1 desk lamp", box: { l: 550, w: 450, h: 350 }, item: { l: 229, w: 152, h: 114 } },
  ];
  const slider = (
    label: string,
    value: number,
    set: (v: number) => void,
    min: number,
    max: number
  ) => (
    <div key={label}>
      <div className="mb-2 flex items-center justify-between text-xs">
        <span className="font-medium text-slate">{label}</span>
        <span className="font-mono font-semibold text-ink tabular-nums">{value} mm</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={10}
        value={value}
        aria-label={label}
        onChange={(e) => set(Number(e.target.value))}
        className="studio-range"
      />
    </div>
  );
  const row = (r: EuCheckResult, title: string, tone: "coral" | "sage") => {
    const pass = r.fits && r.empty <= 0.5;
    return (
      <div className="studio-card p-6">
        <div className="flex items-center justify-between gap-2 border-b border-hairline pb-3.5">
          <h2 className="text-sm font-semibold text-ink">{title}</h2>
          <span
            className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
              pass ? "border-sage-border bg-sage-soft text-sage" : "border-coral-border bg-coral-soft text-coral"
            }`}
          >
            {!r.fits
              ? isZh
                ? "裝不下"
                : "DOES NOT FIT"
              : pass
                ? isZh
                  ? "空箱率 ≤50%"
                  : "≤50% EMPTY"
                : isZh
                  ? "空箱率 >50%"
                  : ">50% EMPTY"}
          </span>
        </div>
        <dl className="mt-4 space-y-2.5 text-xs">
          <div className="flex justify-between">
            <dt className="text-slate">{isZh ? "內徑" : "Inside size"}</dt>
            <dd className={`font-mono font-bold tabular-nums ${tone === "sage" ? "text-sage" : "text-ink"}`}>
              {r.boxMm.l}×{r.boxMm.w}×{r.boxMm.h} mm
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate">{isZh ? "空箱率（Art. 24(3)）" : "Empty-space ratio (Art. 24(3))"}</dt>
            <dd className="font-mono font-bold text-ink tabular-nums">{r.fits ? `${(r.empty * 100).toFixed(1)}%` : "—"}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate">{isZh ? "平面紙板" : "Flat cardboard"}</dt>
            <dd className="font-mono text-ink tabular-nums">
              {r.boardM2.toFixed(3)} m² · {Math.round(r.boardG)} g
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate">
              {isZh ? "若以氣泡袋填滿空隙（LDPE）" : "Air-pillow film if the void is filled (LDPE)"}
            </dt>
            <dd className="font-mono text-ink tabular-nums">{r.fits ? `${r.ldpeG.toFixed(1)} g` : "—"}</dd>
          </div>
        </dl>
      </div>
    );
  };
  const rs = result.rightSized;
  return (
    <div className="space-y-6 lg:col-span-7" data-testid="eu-box-check">
      <div className="flex flex-wrap gap-2">
        {presets.map((p) => {
          const active =
            box.l === p.box.l && box.w === p.box.w && box.h === p.box.h && item.l === p.item.l;
          return (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                onBox(p.box);
                onItem(p.item);
              }}
              className={`min-h-[38px] rounded-xl border px-3.5 font-mono text-xs font-medium transition-all ${
                active
                  ? "border-cobalt-border bg-cobalt-soft text-cobalt shadow-xs"
                  : "border-hairline bg-sheet text-slate hover:border-hairline-strong hover:text-ink"
              }`}
            >
              {p.label}
            </button>
          );
        })}
      </div>
      <div className="studio-card grid grid-cols-1 gap-6 p-6 sm:grid-cols-2">
        <div className="space-y-4">
          <div className="text-xs font-semibold text-ink">{isZh ? "紙箱內徑" : "Box inside size"}</div>
          {slider(isZh ? "長" : "Length", box.l, (v) => onBox({ ...box, l: v }), 100, 800)}
          {slider(isZh ? "寬" : "Width", box.w, (v) => onBox({ ...box, w: v }), 100, 600)}
          {slider(isZh ? "高" : "Height", box.h, (v) => onBox({ ...box, h: v }), 50, 500)}
        </div>
        <div className="space-y-4">
          <div className="text-xs font-semibold text-ink">
            {isZh ? "內容物外尺寸" : "Contents (outer size)"}{" "}
            <span className="font-normal text-steel">· {result.itemsLiters.toFixed(2)} L</span>
          </div>
          {slider(isZh ? "長" : "Length", item.l, (v) => onItem({ ...item, l: v }), 20, 780)}
          {slider(isZh ? "寬" : "Width", item.w, (v) => onItem({ ...item, w: v }), 20, 580)}
          {slider(isZh ? "高" : "Height", item.h, (v) => onItem({ ...item, h: v }), 20, 480)}
        </div>
      </div>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        {row(result.current, isZh ? "你的紙箱" : "Your box", "coral")}
        {rs ? (
          row(rs, isZh ? "最小合適的公制現成箱（每邊留 5 mm）" : "Smallest metric stock size that fits (5 mm per side)", "sage")
        ) : (
          <div className="studio-card p-6 text-xs text-slate">
            {isZh ? "目錄裡沒有裝得下這個內容物的現成尺寸。" : "No stock size in the catalog takes these contents."}
          </div>
        )}
      </div>
      <p className="text-[11px] leading-relaxed text-steel">
        {isZh
          ? "空箱率以內徑體積計算，所有緩衝材都算空間（PPWR 第 24(3) 條）；執委會的正式計算方法預計 2028 年公布，細節可能不同。這是自我檢查工具，不代表符合規定。"
          : "Empty space is measured on the inner volume and all void fill counts as empty (PPWR Art. 24(3)); the Commission's calculation method is due in 2028 and may differ in detail. A self-check, not a statement of compliance."}
      </p>
    </div>
  );
}
