"use client";

import React, { useState } from "react";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Camera,
  CheckCircle2,
  Ruler,
  X,
} from "lucide-react";
import { StudioTab } from "@/i18n/translations";

interface SpotlightTourProps {
  open: boolean;
  onClose: () => void;
  onJumpTab: (tab: StudioTab) => void;
  isZh: boolean;
}

export function SpotlightTour({
  open,
  onClose,
  onJumpTab,
  isZh,
}: SpotlightTourProps) {
  const [stepIdx, setStepIdx] = useState(0);

  if (!open) return null;

  const steps = [
    {
      tab: "step1" as StudioTab,
      badge: isZh ? "第 1 步 · 3D 即時透視" : "Step 1 · Live 3D Studio",
      title: isZh
        ? "3 秒看懂：你正在花大錢寄送空氣"
        : "See the hidden air tax in 3 seconds",
      body: isZh
        ? "左側是電商最常見的公版大箱（塞滿塑膠氣泡袋），右側是 BoxSuite 算出的貼合紙箱。試著點擊底部的「90cm 摔落」看真實碰撞衝擊、開啟「重心熱圖」看 3D 質心偏移，或點右上「詳情、三家運費與自訂」展開細節！"
        : "Left shows a typical oversized box stuffed with plastic air pillows; right shows BoxSuite's tight fit. Click 'Drop Test' for 90cm cavity impact, toggle 'CoG' for 3D center-of-gravity, or click 'Inspect, Rates & Edit' to compare carriers.",
      Icon: Activity,
      accent: "bg-coral-soft text-coral border-coral-border",
    },
    {
      tab: "step1" as StudioTab,
      badge: isZh ? "第 2 步 · 零 API 電腦視覺" : "Step 2 · Zero-API Vision",
      title: isZh
        ? "拿一張 A4 紙，拍出商品真實毫米尺寸"
        : "Measure any real item on an A4 sheet",
      body: isZh
        ? "不用手動拿尺量！點擊底部「視覺掃描（Scan A4）」即可開啟鏡頭或上傳照片，系統用純線性代數 8×8 透視單應性矩陣攤平 A4 紙，量出精準長寬高並一鍵丟進 3D 紙箱實測。"
        : "Skip the ruler: click 'Scan A4' in the bottom dock to use your webcam or upload a photo. Our pure-math 8×8 projective homography rectifies an ISO A4 sheet and injects the scanned item straight into 3D.",
      Icon: Camera,
      accent: "bg-cobalt-soft text-cobalt border-cobalt-border",
    },
    {
      tab: "step2" as StudioTab,
      badge: isZh ? "第 3 步 · 萬單最佳紙箱套件" : "Step 3 · 10k-Order Suite Optimizer",
      title: isZh
        ? "上傳訂單 CSV，反推最省錢的 K 種紙箱"
        : "Find your optimal K-box suite across 10k orders",
      body: isZh
        ? "在 Step 2 切換 4 大物流商（UPS / FedEx / USPS / DHL）、4 種瓦楞板強度與自訂年出貨量，背景模擬退火引擎會算出帕累托最佳箱型、3D 倉庫棧板裝載對比、CFO 投資回本期，以及三大演算法同場競速證明。"
        : "In Step 2, switch across UPS / FedEx / USPS / DHL, 4 corrugated grades, and your exact annual volume. Watch our SA engine compute Pareto-optimal boxes, 3D GMA pallet loads, CFO payback, and a live 3-algorithm race.",
      Icon: BarChart3,
      accent: "bg-sage-soft text-sage border-sage-border",
    },
    {
      tab: "step3" as StudioTab,
      badge: isZh ? "第 4 步 · 工廠刀模與防竄改憑證" : "Step 4 · Factory DXF & SHA-256 Gate",
      title: isZh
        ? "下載 1:1 工廠 .DXF 刀模與歐盟合規憑證"
        : "Export 1:1 Factory .DXF & SHA-256 Audit",
      body: isZh
        ? "在 Step 3 體驗 6 款業界常見箱型的「紙厚進位陷阱」、拉動 3D 摺箱預覽，直接下載 1:1 AutoCAD R12 .DXF 寄給紙箱廠打樣，並透過 Web Crypto SHA-256 驗證與模擬竄改測試，確保減碳數據 100% 可稽核。"
        : "In Step 3, test 6 industry-standard boxes for the ceiling-inch billing trap, fold the 3D dieline, download 1:1 AutoCAD R12 .DXF cut files, and run live SHA-256 tamper verification on your EU PPWR passport.",
      Icon: Ruler,
      accent: "bg-cobalt-soft text-cobalt border-cobalt-border",
    },
  ];

  const current = steps[stepIdx];
  const StepIcon = current.Icon;
  const isLast = stepIdx === steps.length - 1;

  const goTo = (nextIdx: number) => {
    setStepIdx(nextIdx);
    onJumpTab(steps[nextIdx].tab);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="BoxSuite Guided Tour"
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/45 p-4 backdrop-blur-[2px] sm:items-center"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-hairline bg-sheet shadow-2xl">
        {/* Top Spotlight Header */}
        <div className="flex items-center justify-between border-b border-hairline bg-canvas/70 px-5 py-3.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${current.accent}`}
          >
            <StepIcon className="h-3.5 w-3.5" />
            <span>{current.badge}</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate hover:bg-stone hover:text-ink"
          >
            <span>{isZh ? "略過導覽" : "Skip"}</span>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6">
          <h2 className="text-lg font-bold tracking-tight text-ink">
            {current.title}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate">
            {current.body}
          </p>

          {/* Progress Dots */}
          <div className="mt-5 flex items-center justify-between border-t border-hairline pt-4">
            <div className="flex items-center gap-1.5">
              {steps.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`Step ${i + 1}`}
                  onClick={() => goTo(i)}
                  className={`h-2 rounded-full transition-all ${
                    i === stepIdx ? "w-6 bg-cobalt" : "w-2 bg-hairline-strong hover:bg-steel"
                  }`}
                />
              ))}
              <span className="ml-2 font-mono text-[11px] text-steel">
                {stepIdx + 1} / {steps.length}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {stepIdx > 0 && (
                <button
                  type="button"
                  onClick={() => goTo(stepIdx - 1)}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-hairline bg-sheet px-3 text-xs font-medium text-ink hover:bg-stone"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>{isZh ? "上一步" : "Back"}</span>
                </button>
              )}
              {isLast ? (
                <button
                  type="button"
                  onClick={() => {
                    onJumpTab("step1");
                    onClose();
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-cobalt px-4 text-xs font-semibold text-white shadow-xs hover:bg-cobalt-hover"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{isZh ? "開始體驗" : "Start Exploring"}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => goTo(stepIdx + 1)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-ink px-4 text-xs font-semibold text-white shadow-xs hover:bg-ink/90"
                >
                  <span>{isZh ? "下一步" : "Next"}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
