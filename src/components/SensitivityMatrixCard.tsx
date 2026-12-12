"use client";

import { useShowMoney } from "@/lib/market";

import React from "react";
import { ShieldCheck } from "lucide-react";
import { SensitivityRow } from "@/engine/suiteOptimizer";
import { Locale } from "@/i18n/translations";

interface SensitivityMatrixCardProps {
  rows: SensitivityRow[];
  activePaddingCm: number;
  onSelectPadding: (cm: number) => void;
  locale: Locale;
}

export function SensitivityMatrixCard({
  rows,
  activePaddingCm,
  onSelectPadding,
  locale,
}: SensitivityMatrixCardProps) {
  const showMoney = useShowMoney();
  const isZh = locale === "zh-TW";
  if (rows.length === 0) return null;

  const labelMap: Record<SensitivityRow["label"], string> = isZh
    ? {
        ideal: "0.0 cm（理想貼合）",
        standard: "0.5 cm（一般緩衝）",
        fragile: "1.0 cm（易碎防撞）",
        heavy: "2.0 cm（重度玻璃防撞）",
      }
    : {
        ideal: "0.0 cm (Snug Fit)",
        standard: "0.5 cm (Standard)",
        fragile: "1.0 cm (Fragile)",
        heavy: "2.0 cm (Heavy Glass)",
      };

  return (
    <div className="studio-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-6 py-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-cobalt" />
          <div>
            <h3 className="text-sm font-semibold text-ink">
              {isZh
                ? "易碎緩衝敏感度壓力測試（4 檔安全餘裕對照）"
                : "Fragile-Padding Sensitivity Stress Test (4 Cushioning Tiers)"}
            </h3>
            <p className="mt-0.5 text-xs text-slate">
              {isZh
                ? "同一組箱型、全部訂單，只改緩衝厚度重新裝箱；點選任一列可套用。緩衝越厚，空箱率 ≤50% 的訂單明顯變少——易碎品需要另外的解法。"
                : "Same box set and all orders, re-packed at each padding; click a tier to apply it. With thicker cushioning far fewer orders stay at ≤50% empty space — fragile goods need a different fix."}
            </p>
          </div>
        </div>
      </div>

      <div
        className="scroll-x-hint overflow-x-auto"
        tabIndex={0}
        role="region"
        aria-label={isZh ? "緩衝厚度對照表" : "Padding tiers compared"}
      >
        <table className="w-full min-w-[620px] text-left text-xs">
          <thead>
            <tr className="border-b border-hairline bg-stone text-xs font-medium text-slate">
              <th className="px-6 py-2.5">
                {isZh ? "緩衝厚度情境" : "Padding Tier"}
              </th>
              <th className="px-4 py-2.5">
                {isZh ? "空箱率 ≤50% 的訂單" : "Orders ≤50% empty"}
              </th>
              <th className="px-4 py-2.5">
                {isZh ? "年度減廢 (kg)" : "Waste Cut (kg/yr)"}
              </th>
              <th className="px-4 py-2.5">
                {isZh ? "年度減碳（t）" : "CO₂e Cut (t)"}
              </th>
              {showMoney && (
                <th className="px-6 py-2.5 text-right">
                  {isZh ? "每單省（中位數）" : "Saved / order (median)"}
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {rows.map((r) => {
              const isSelected = Math.abs(activePaddingCm - r.paddingCm) < 0.05;
              return (
                <tr
                  key={r.paddingCm}
                  onClick={() => onSelectPadding(r.paddingCm)}
                  className={`cursor-pointer transition-colors ${
                    isSelected
                      ? "bg-cobalt-soft/70"
                      : "hover:bg-stone/80"
                  }`}
                >
                  <td className="whitespace-nowrap px-6 py-3 font-medium text-ink">
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectPadding(r.paddingCm);
                      }}
                      className="flex min-h-[28px] items-center gap-2 text-left font-medium text-ink underline-offset-2 hover:underline"
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${
                          isSelected ? "bg-cobalt" : "bg-hairline-strong"
                        }`}
                      />
                      <span>{labelMap[r.label]}</span>
                    </button>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono tabular-nums">
                    <span className="font-semibold text-sage">
                      {r.ppwrCompliancePct.toFixed(1)}%
                    </span>{" "}
                    <span className="text-steel">
                      ({r.ppwrGainPp >= 0 ? "+" : ""}
                      {r.ppwrGainPp.toFixed(1)} pp)
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono font-semibold text-ink tabular-nums">
                    {r.wasteSavedKg.toLocaleString()} kg
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-sage tabular-nums">
                    {r.co2eSavedMT.toFixed(2)} t
                  </td>
                  {showMoney && (
                    <td className="px-6 py-3 text-right font-mono font-semibold text-cobalt tabular-nums">
                      ${r.costSavedUsd.toFixed(2)}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {showMoney && (
        <p className="border-t border-hairline bg-stone px-6 py-2.5 text-xs leading-relaxed text-slate" data-testid="median-step-note">
          {isZh
            ? "為什麼好幾檔省的金額一樣：這欄是「中位數訂單」，而運費是按級距計價。緩衝變厚時，典型訂單仍落在同一個級距，金額就不變；變的是空箱率與包材重量。"
            : "Why several tiers show the same saving: this column is the median order, and carrier rates move in steps. With thicker padding the typical order stays in the same step, so the amount does not move; the empty space and the packaging mass do."}
        </p>
      )}
    </div>
  );
}
