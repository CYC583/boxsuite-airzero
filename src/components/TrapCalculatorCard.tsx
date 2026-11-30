"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileCheck2,
  Printer,
  Ruler,
} from "lucide-react";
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
  hasAuditData: boolean;
  onBackToStep2: () => void;
  t: Dictionary;
}

export function TrapCalculatorCard({
  carrier,
  regime,
  boardGrade,
  onExportPassport,
  hasAuditData,
  onBackToStep2,
  t,
}: TrapCalculatorCardProps) {
  const [l, setL] = useState(12);
  const [w, setW] = useState(12);
  const [h, setH] = useState(12);
  const [weightLb, setWeightLb] = useState(4);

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

  const handleDownloadDxf = () => {
    const dxf = generateFefco0201Dxf(audit.dsInner);
    const blob = new Blob([dxf], { type: "application/dxf" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `boxsuite-dimsafe-${audit.dsInner.l}x${audit.dsInner.w}x${audit.dsInner.h}-FEFCO0201.dxf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const presets = [
    { label: t.step3.presetUsps, l: 12, w: 12, h: 12, wt: 4 },
    { label: t.step3.presetSmb, l: 12, w: 10, h: 8, wt: 3 },
    { label: t.step3.presetCube, l: 16, w: 16, h: 16, wt: 8 },
    { label: t.step3.presetUpsCliff, l: 21, w: 21, h: 23, wt: 14 },
  ];

  const svgPad = 1.5;
  const vbW = audit.dieline.totalWidthIn + svgPad * 2;
  const vbH = audit.dieline.totalHeightIn + svgPad * 2;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-3xl">
          <h1 className="text-2xl font-bold tracking-tight text-chalk sm:text-3xl">
            {t.step3.title}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-aluminum">
            {t.step3.subtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={onBackToStep2}
          className="flex min-h-[40px] items-center gap-1.5 rounded-md border border-line bg-panel px-3.5 text-xs font-medium text-aluminum hover:border-chalk/40 hover:text-chalk no-print"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{t.step3.backToStep2}</span>
        </button>
      </div>

      {/* Quick Presets */}
      <div className="flex flex-wrap gap-2">
        {presets.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => {
              setL(p.l);
              setW(p.w);
              setH(p.h);
              setWeightLb(p.wt);
            }}
            className={`min-h-[38px] rounded-md border px-3 font-mono text-xs font-medium transition-colors ${
              l === p.l && w === p.w && h === p.h
                ? "border-signal bg-signal-soft text-signal-hover"
                : "border-line bg-panel text-aluminum hover:border-chalk/30 hover:text-chalk"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 7 Cols: Sliders + Side-by-Side Comparison */}
        <div className="space-y-5 lg:col-span-7">
          <div className="grid grid-cols-2 gap-4 rounded-lg border border-line bg-panel p-5 sm:grid-cols-4">
            {[
              { label: t.step3.length, val: l, set: setL, min: 6, max: 24, unit: '"' },
              { label: t.step3.width, val: w, set: setW, min: 6, max: 24, unit: '"' },
              { label: t.step3.height, val: h, set: setH, min: 4, max: 24, unit: '"' },
              { label: t.step3.weight, val: weightLb, set: setWeightLb, min: 1, max: 35, unit: " lb" },
            ].map((ctrl) => (
              <div key={ctrl.label}>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="text-aluminum">{ctrl.label}</span>
                  <span className="font-mono font-semibold text-chalk tabular-nums">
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
                  className="cad-slider"
                />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Old Standard Box */}
            <div className="rounded-lg border border-alert/40 bg-panel p-5">
              <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
                <h2 className="text-sm font-semibold text-chalk">
                  {t.step3.oldBoxTitle}
                </h2>
                <span className="rounded bg-alert-soft px-2 py-0.5 font-mono text-[10px] font-semibold text-alert">
                  {t.step3.oldBoxBadge}
                </span>
              </div>
              <dl className="mt-4 space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <dt className="text-aluminum">{t.step3.innerSize}</dt>
                  <dd className="font-mono text-chalk tabular-nums">
                    {audit.stdInner.l}×{audit.stdInner.w}×{audit.stdInner.h}&quot;
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-aluminum">{t.step3.realOuter}</dt>
                  <dd className="font-mono text-aluminum tabular-nums">
                    {audit.stdOd.l}×{audit.stdOd.w}×{audit.stdOd.h}&quot;
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-aluminum">{t.step3.carrierBilled}</dt>
                  <dd className="font-mono font-bold text-alert tabular-nums">
                    {audit.stdCharge.billedOuterDims.l}×
                    {audit.stdCharge.billedOuterDims.w}×
                    {audit.stdCharge.billedOuterDims.h}&quot;
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-aluminum">{t.step3.billedVol}</dt>
                  <dd className="font-mono text-chalk tabular-nums">
                    {audit.stdCharge.billedVolumeIn3.toLocaleString()} in³
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-aluminum">{t.step3.billedWt}</dt>
                  <dd className="font-mono font-semibold text-alert tabular-nums">
                    {audit.stdCharge.billableWeightLb} lb
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-aluminum">{t.step3.cardboardArea}</dt>
                  <dd className="font-mono text-chalk tabular-nums">
                    {audit.stdBoard.blankAreaSqFt.toFixed(2)} ft²
                  </dd>
                </div>
                <div className="flex justify-between border-t border-line pt-2.5">
                  <dt className="font-medium text-chalk">
                    {t.step3.estShipping}
                  </dt>
                  <dd className="font-mono text-base font-bold text-alert tabular-nums">
                    ${audit.stdCharge.totalShippingUsd.toFixed(2)}
                  </dd>
                </div>
              </dl>
              {(audit.stdCharge.ahsTriggered ||
                (carrier === "USPS" &&
                  audit.stdCharge.billedVolumeIn3 > 1728 &&
                  audit.dsCharge.billedVolumeIn3 <= 1728)) && (
                <div className="mt-3 flex items-start gap-2 rounded bg-alert-soft p-2.5 text-xs text-alert">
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
            <div className="rounded-lg border border-mint/45 bg-panel p-5">
              <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
                <h2 className="text-sm font-semibold text-chalk">
                  {t.step3.smartBoxTitle}
                </h2>
                <span className="rounded bg-mint-soft px-2 py-0.5 font-mono text-[10px] font-semibold text-mint">
                  -{audit.areaSavedPct.toFixed(1)}% {t.step3.smartBoxBadge}
                </span>
              </div>
              <dl className="mt-4 space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <dt className="text-aluminum">{t.step3.innerSize}</dt>
                  <dd className="font-mono font-bold text-mint tabular-nums">
                    {audit.dsInner.l}×{audit.dsInner.w}×{audit.dsInner.h}&quot;
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-aluminum">{t.step3.realOuter}</dt>
                  <dd className="font-mono text-aluminum tabular-nums">
                    {audit.dsOd.l}×{audit.dsOd.w}×{audit.dsOd.h}&quot;
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-aluminum">{t.step3.carrierBilled}</dt>
                  <dd className="font-mono font-bold text-mint tabular-nums">
                    {audit.dsCharge.billedOuterDims.l}×
                    {audit.dsCharge.billedOuterDims.w}×
                    {audit.dsCharge.billedOuterDims.h}&quot;
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-aluminum">{t.step3.billedVol}</dt>
                  <dd className="font-mono text-chalk tabular-nums">
                    {audit.dsCharge.billedVolumeIn3.toLocaleString()} in³
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-aluminum">{t.step3.billedWt}</dt>
                  <dd className="font-mono font-semibold text-mint tabular-nums">
                    {audit.dsCharge.billableWeightLb} lb
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-aluminum">{t.step3.cardboardArea}</dt>
                  <dd className="font-mono text-chalk tabular-nums">
                    {audit.dsBoard.blankAreaSqFt.toFixed(2)} ft²
                  </dd>
                </div>
                <div className="flex justify-between border-t border-line pt-2.5">
                  <dt className="font-medium text-chalk">
                    {t.step3.estShipping}
                  </dt>
                  <dd className="font-mono text-base font-bold text-mint tabular-nums">
                    ${audit.dsCharge.totalShippingUsd.toFixed(2)}
                  </dd>
                </div>
              </dl>
              <div className="mt-3 flex items-start gap-2 rounded bg-mint-soft p-2.5 text-xs text-mint">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{t.step3.smartWin}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right 5 Cols: Dark CAD 2D Blueprint + All Export Actions */}
        <div className="flex flex-col justify-between gap-5 rounded-lg border border-line bg-panel p-5 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Ruler className="h-4 w-4 text-signal" />
                <h2 className="text-sm font-semibold text-chalk">
                  {t.step3.blueprintTitle}
                </h2>
              </div>
              <span className="font-mono text-xs text-aluminum tabular-nums">
                {audit.dieline.totalWidthIn.toFixed(2)}&quot; ×{" "}
                {audit.dieline.totalHeightIn.toFixed(2)}&quot;
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-aluminum">
              {t.step3.blueprintSub}
            </p>

            {/* Dark AutoCAD-style Blueprint */}
            <div className="cad-grid mt-4 rounded-md border border-line bg-obsidian p-3">
              <svg
                viewBox={`${-svgPad} ${-svgPad} ${vbW} ${vbH}`}
                className="h-48 w-full"
                role="img"
                aria-label="FEFCO 0201 2D Cut Blueprint"
              >
                <rect
                  x={audit.dieline.glueTabIn}
                  y={0}
                  width={audit.dieline.totalWidthIn - audit.dieline.glueTabIn}
                  height={audit.dieline.totalHeightIn}
                  fill="#D4A373"
                  fillOpacity={0.14}
                />
                {audit.dieline.segments.map((seg, idx) => (
                  <line
                    key={idx}
                    x1={seg.x1}
                    y1={audit.dieline.totalHeightIn - seg.y1}
                    x2={seg.x2}
                    y2={audit.dieline.totalHeightIn - seg.y2}
                    stroke={seg.layer === "CUT" ? "#EF4444" : "#10B981"}
                    strokeWidth={seg.layer === "CUT" ? 0.34 : 0.26}
                    strokeDasharray={
                      seg.layer === "CREASE" ? "0.8 0.5" : undefined
                    }
                  />
                ))}
              </svg>
              <div className="mt-2 flex items-center justify-between border-t border-line pt-2 font-mono text-[11px] text-aluminum">
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-0.5 w-3.5 bg-alert" />
                  {t.step3.cutLine}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-0.5 w-3.5 border-t border-dashed border-mint" />
                  {t.step3.foldLine}
                </span>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between rounded bg-obsidian px-3 py-2 font-mono text-xs">
              <span className="text-aluminum">{t.step3.stackLimit}</span>
              <span className="font-semibold text-chalk tabular-nums">
                {audit.dsBoard.safeStackLoadLb.toFixed(1)} lb
              </span>
            </div>

            <button
              type="button"
              onClick={handleDownloadDxf}
              className="mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md bg-signal px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-signal-hover"
            >
              <Download className="h-4 w-4" />
              <span>{t.step3.downloadDxf}</span>
            </button>
          </div>

          {/* Compliance & Warehouse Guide Exports */}
          <div className="border-t border-line pt-4 no-print">
            <h3 className="text-xs font-semibold text-chalk">
              {t.step3.exportsTitle}
            </h3>
            <p className="mt-0.5 text-[11px] text-aluminum">
              {t.step3.exportsSub}
            </p>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                disabled={!hasAuditData}
                onClick={onExportPassport}
                className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-md border border-line bg-graphite px-3 text-xs font-medium text-chalk hover:border-signal disabled:opacity-40"
              >
                <FileCheck2 className="h-3.5 w-3.5 text-mint" />
                <span>{t.step3.exportPassport}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-md border border-line bg-graphite px-3 text-xs font-medium text-chalk hover:border-signal"
              >
                <Printer className="h-3.5 w-3.5 text-signal" />
                <span>{t.step3.exportGuide}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
