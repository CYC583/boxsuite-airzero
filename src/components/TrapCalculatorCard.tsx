"use client";

import React, { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, Ruler } from "lucide-react";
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
  t: Dictionary;
}

export function TrapCalculatorCard({
  carrier,
  regime,
  boardGrade,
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

  const presetBoxes = [
    { label: t.trap.presetUspsTrap, l: 12, w: 12, h: 12, wt: 4 },
    { label: t.trap.presetSmbStock, l: 12, w: 10, h: 8, wt: 3 },
    { label: t.trap.presetUlineCube, l: 16, w: 16, h: 16, wt: 8 },
    { label: t.trap.presetUpsAhs, l: 21, w: 21, h: 23, wt: 14 },
  ];

  const svgPad = 1.5;
  const vbW = audit.dieline.totalWidthIn + svgPad * 2;
  const vbH = audit.dieline.totalHeightIn + svgPad * 2;

  return (
    <section
      id="trap-dxf"
      className="scroll-mt-20 border-t border-hairline py-12 sm:py-16"
    >
      <div className="mb-8 max-w-3xl">
        <p className="font-mono text-xs font-semibold tracking-wider text-emerald uppercase">
          {t.trap.eyebrow}
        </p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
          {t.trap.title}
        </h2>
        <p className="mt-3 text-[15px] leading-relaxed text-slate">
          {t.trap.description}
        </p>
      </div>

      {/* Quick Presets */}
      <div className="mb-6 flex flex-wrap gap-2">
        {presetBoxes.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => {
              setL(p.l);
              setW(p.w);
              setH(p.h);
              setWeightLb(p.wt);
            }}
            className={`min-h-[38px] rounded-lg border px-3 font-mono text-xs font-medium transition-all active:translate-y-[1px] ${
              l === p.l && w === p.w && h === p.h
                ? "border-emerald bg-emerald-soft text-emerald"
                : "border-hairline bg-surface text-slate hover:border-ink/30 hover:text-ink"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 7 Cols: Controls + Side-by-Side Comparison */}
        <div className="space-y-6 lg:col-span-7">
          {/* Dimension Sliders */}
          <div className="grid grid-cols-2 gap-4 rounded-xl border border-hairline bg-surface p-5 sm:grid-cols-4">
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="text-slate">{t.trap.lengthIn}</span>
                <span className="font-mono font-semibold text-ink tabular-nums">
                  {l}&quot;
                </span>
              </div>
              <input
                type="range"
                min={6}
                max={24}
                step={1}
                value={l}
                onChange={(e) => setL(Number(e.target.value))}
                className="studio-slider"
              />
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="text-slate">{t.trap.widthIn}</span>
                <span className="font-mono font-semibold text-ink tabular-nums">
                  {w}&quot;
                </span>
              </div>
              <input
                type="range"
                min={6}
                max={24}
                step={1}
                value={w}
                onChange={(e) => setW(Number(e.target.value))}
                className="studio-slider"
              />
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="text-slate">{t.trap.heightIn}</span>
                <span className="font-mono font-semibold text-ink tabular-nums">
                  {h}&quot;
                </span>
              </div>
              <input
                type="range"
                min={4}
                max={24}
                step={1}
                value={h}
                onChange={(e) => setH(Number(e.target.value))}
                className="studio-slider"
              />
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="text-slate">{t.trap.actualWeightLb}</span>
                <span className="font-mono font-semibold text-ink tabular-nums">
                  {weightLb} lb
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={35}
                step={1}
                value={weightLb}
                onChange={(e) => setWeightLb(Number(e.target.value))}
                className="studio-slider"
              />
            </div>
          </div>

          {/* Standard vs DIM-Safe Audit Comparison */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Standard Box */}
            <div className="rounded-xl border border-crimson/30 bg-surface p-5">
              <div className="flex items-center justify-between gap-2 border-b border-hairline pb-3">
                <h3 className="text-sm font-semibold text-ink">
                  {t.trap.standardBoxTitle}
                </h3>
                <span className="rounded bg-crimson-soft px-2 py-0.5 font-mono text-[11px] font-semibold text-crimson">
                  {t.trap.roundUpTrapBadge}
                </span>
              </div>
              <dl className="mt-4 space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate">{t.trap.insideDims}</dt>
                  <dd className="font-mono font-medium text-ink tabular-nums">
                    {audit.stdInner.l}×{audit.stdInner.w}×{audit.stdInner.h}&quot;
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate">{t.trap.realOuterDims}</dt>
                  <dd className="font-mono text-slate tabular-nums">
                    {audit.stdOd.l}×{audit.stdOd.w}×{audit.stdOd.h}&quot;
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate">{t.trap.carrierBilledDims}</dt>
                  <dd className="font-mono font-semibold text-crimson tabular-nums">
                    {audit.stdCharge.billedOuterDims.l}×
                    {audit.stdCharge.billedOuterDims.w}×
                    {audit.stdCharge.billedOuterDims.h}&quot;
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate">{t.trap.billedVolume}</dt>
                  <dd className="font-mono font-medium text-ink tabular-nums">
                    {audit.stdCharge.billedVolumeIn3.toLocaleString()} in³
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate">{t.trap.billableWeight}</dt>
                  <dd className="font-mono font-semibold text-crimson tabular-nums">
                    {audit.stdCharge.billableWeightLb} lb
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate">{t.trap.fefcoBlankArea}</dt>
                  <dd className="font-mono text-ink tabular-nums">
                    {audit.stdBoard.blankAreaIn2.toFixed(1)} in² (
                    {audit.stdBoard.blankAreaSqFt.toFixed(2)} ft²)
                  </dd>
                </div>
                <div className="flex justify-between border-t border-hairline pt-2.5">
                  <dt className="font-medium text-ink">{t.trap.estShipping}</dt>
                  <dd className="font-mono text-sm font-bold text-crimson tabular-nums">
                    ${audit.stdCharge.totalShippingUsd.toFixed(2)}
                  </dd>
                </div>
              </dl>
              {(audit.stdCharge.ahsTriggered ||
                (carrier === "USPS" &&
                  audit.stdCharge.billedVolumeIn3 > 1728 &&
                  audit.dsCharge.billedVolumeIn3 <= 1728)) && (
                <div className="mt-3 flex items-start gap-2 rounded-lg bg-crimson-soft p-2.5 text-xs text-crimson">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    {audit.stdCharge.ahsTriggered
                      ? t.trap.upsAhsAlert
                      : t.trap.uspsTrapAlert}
                  </span>
                </div>
              )}
            </div>

            {/* DIM-Safe Box */}
            <div className="rounded-xl border border-emerald/40 bg-surface p-5">
              <div className="flex items-center justify-between gap-2 border-b border-hairline pb-3">
                <h3 className="text-sm font-semibold text-ink">
                  {t.trap.dimSafeBoxTitle}
                </h3>
                <span className="rounded bg-emerald-soft px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald">
                  -{audit.areaSavedPct.toFixed(1)}% {t.trap.boardSavedBadge}
                </span>
              </div>
              <dl className="mt-4 space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate">{t.trap.insideDims}</dt>
                  <dd className="font-mono font-semibold text-emerald tabular-nums">
                    {audit.dsInner.l}×{audit.dsInner.w}×{audit.dsInner.h}&quot;
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate">{t.trap.realOuterDims}</dt>
                  <dd className="font-mono text-slate tabular-nums">
                    {audit.dsOd.l}×{audit.dsOd.w}×{audit.dsOd.h}&quot;
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate">{t.trap.carrierBilledDims}</dt>
                  <dd className="font-mono font-semibold text-emerald tabular-nums">
                    {audit.dsCharge.billedOuterDims.l}×
                    {audit.dsCharge.billedOuterDims.w}×
                    {audit.dsCharge.billedOuterDims.h}&quot;
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate">{t.trap.billedVolume}</dt>
                  <dd className="font-mono font-medium text-ink tabular-nums">
                    {audit.dsCharge.billedVolumeIn3.toLocaleString()} in³
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate">{t.trap.billableWeight}</dt>
                  <dd className="font-mono font-semibold text-emerald tabular-nums">
                    {audit.dsCharge.billableWeightLb} lb
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate">{t.trap.fefcoBlankArea}</dt>
                  <dd className="font-mono text-ink tabular-nums">
                    {audit.dsBoard.blankAreaIn2.toFixed(1)} in² (
                    {audit.dsBoard.blankAreaSqFt.toFixed(2)} ft²)
                  </dd>
                </div>
                <div className="flex justify-between border-t border-hairline pt-2.5">
                  <dt className="font-medium text-ink">{t.trap.estShipping}</dt>
                  <dd className="font-mono text-sm font-bold text-emerald tabular-nums">
                    ${audit.dsCharge.totalShippingUsd.toFixed(2)}
                  </dd>
                </div>
              </dl>
              <div className="mt-3 flex items-start gap-2 rounded-lg bg-emerald-soft/70 p-2.5 text-xs text-emerald">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{t.trap.dimSafeWin}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right 5 Cols: Live 2D FEFCO 0201 SVG Dieline + 1-Click DXF Download */}
        <div className="flex flex-col justify-between rounded-xl border border-hairline bg-surface p-5 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Ruler className="h-4 w-4 text-emerald" strokeWidth={1.75} />
                <h3 className="text-sm font-semibold text-ink">
                  {t.trap.dielineTitle}
                </h3>
              </div>
              <span className="font-mono text-xs text-graphite tabular-nums">
                {audit.dieline.totalWidthIn.toFixed(2)}&quot; ×{" "}
                {audit.dieline.totalHeightIn.toFixed(2)}&quot;
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate">
              {t.trap.dielineSub}
            </p>

            {/* 2D Vector Preview */}
            <div className="mt-4 rounded-lg border border-hairline bg-blueprint p-3">
              <svg
                viewBox={`${-svgPad} ${-svgPad} ${vbW} ${vbH}`}
                className="h-44 w-full"
                role="img"
                aria-label="FEFCO 0201 2D Structural Dieline"
              >
                {/* Board fill */}
                <rect
                  x={audit.dieline.glueTabIn}
                  y={0}
                  width={audit.dieline.totalWidthIn - audit.dieline.glueTabIn}
                  height={audit.dieline.totalHeightIn}
                  fill="#C29B6F"
                  fillOpacity={0.22}
                />
                {audit.dieline.segments.map((seg, idx) => (
                  <line
                    key={idx}
                    x1={seg.x1}
                    y1={audit.dieline.totalHeightIn - seg.y1}
                    x2={seg.x2}
                    y2={audit.dieline.totalHeightIn - seg.y2}
                    stroke={seg.layer === "CUT" ? "#B91C1C" : "#0F766E"}
                    strokeWidth={seg.layer === "CUT" ? 0.32 : 0.24}
                    strokeDasharray={seg.layer === "CREASE" ? "0.8 0.5" : undefined}
                  />
                ))}
              </svg>
              <div className="mt-2 flex items-center justify-between border-t border-hairline pt-2 font-mono text-[11px] text-slate">
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-0.5 w-3.5 bg-crimson" />
                  {t.trap.cutLayer}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-0.5 w-3.5 border-t border-dashed border-emerald" />
                  {t.trap.creaseLayer}
                </span>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-blueprint/60 p-3 font-mono text-[11px] text-slate">
              <div>
                <div className="text-graphite">{t.trap.mckeeBct}</div>
                <div className="mt-0.5 font-semibold text-ink tabular-nums">
                  {audit.dsBoard.safeStackLoadLb.toFixed(1)} lb (BCT{" "}
                  {audit.dsBoard.bctLbf.toFixed(0)} lbf)
                </div>
              </div>
              <div>
                <div className="text-graphite">FEFCO 0201</div>
                <div className="mt-0.5 font-semibold text-ink tabular-nums">
                  {audit.dieline.blankAreaSqFt.toFixed(3)} ft² ·{" "}
                  {audit.dsBoard.tareWeightKg.toFixed(3)} kg
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5">
            <button
              type="button"
              onClick={handleDownloadDxf}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-emerald px-4 py-2.5 text-sm font-medium text-white transition-all hover:bg-emerald-hover active:translate-y-[1px]"
            >
              <Download className="h-4 w-4" strokeWidth={1.75} />
              <span>{t.trap.downloadDxf}</span>
            </button>
            <p className="mt-1.5 text-center font-mono text-[11px] text-graphite">
              {t.trap.downloadDxfHint}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
