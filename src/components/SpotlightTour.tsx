"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, X } from "lucide-react";
import { StudioTab } from "@/i18n/translations";

interface SpotlightTourProps {
  open: boolean;
  onClose: () => void;
  onJumpTab: (tab: StudioTab) => void;
  isZh: boolean;
}

interface TourStepDef {
  selector: string;
  tab: StudioTab;
  badgeEn: string;
  badgeZh: string;
  titleEn: string;
  titleZh: string;
  bodyEn: string;
  bodyZh: string;
}

const TOUR_STEPS: TourStepDef[] = [
  {
    selector: '[data-tour="studio-hero"]',
    tab: "step1",
    badgeEn: "1 / 5 · Live 3D Comparison",
    badgeZh: "1 / 5 · 3D 即時雙箱對比",
    titleEn: "Pick any order & see the air tax",
    titleZh: "一秒切換範例或抽真實訂單",
    bodyEn:
      "Compare a typical oversized box (left) against BoxSuite's tight fit (right). Switch presets or draw a real Kaggle Olist order right here.",
    bodyZh:
      "這裡可以切換不同訂單範例或抽取真實 Kaggle Olist 訂單，背景 3D 舞台會即時呈現左邊公版大箱 vs 右邊最佳化貼合箱的體積與運費差距。",
  },
  {
    selector: '[data-tour="drop-test"]',
    tab: "step1",
    badgeEn: "2 / 5 · Drop Visualization",
    badgeZh: "2 / 5 · 摔落示意",
    titleEn: "Run real 46–122 cm drop tests",
    titleZh: "實測 46–122cm 剛體摔落與 G 值",
    bodyEn:
      "Click here to visualize a parcel dropped from ISTA-3A heights: items collide without overlapping, and you see impact velocity v₀, kinetic energy (J) and the moving center of gravity. Illustrative only — not a certified drop test.",
    bodyZh:
      "點這裡可示意包裹從 ISTA-3A 高度（46/76/91/122 cm）摔落時，箱內商品如何碰撞，並顯示撞擊速度 v₀、動能（焦耳）與質心移動。僅為示意，不是經認證的摔落測試。",
  },
  {
    selector: '[data-tour="vision-scan"]',
    tab: "step1",
    badgeEn: "3 / 5 · Zero-API Vision",
    badgeZh: "3 / 5 · 零 API 視覺掃描",
    titleEn: "Snap-to-3D A4 Vision Scanner",
    titleZh: "拿 A4 紙拍出商品真實毫米尺寸",
    bodyEn:
      "Use your webcam or upload a photo on an ISO A4 sheet. Pure 8×8 projective homography measures exact mm dimensions and injects the object into 3D.",
    bodyZh:
      "支援開啟鏡頭或上傳實拍照，用純線性代數 8×8 單應性矩陣攤平 A4 紙，精準量出實體商品長寬高並一鍵丟進 3D 紙箱測試。",
  },
  {
    selector: '[data-tour="step2-tab"]',
    tab: "step2",
    badgeEn: "4 / 5 · 10k-Order Optimizer",
    badgeZh: "4 / 5 · 萬單最佳紙箱套件",
    titleEn: "Optimize K boxes across 10,000 orders",
    titleZh: "算出最省錢的 K 種紙箱＋3D 棧板",
    bodyEn:
      "Switch across UPS, FedEx, USPS & DHL, 4 corrugated grades, and custom annual volume to compute Pareto-optimal boxes, 3D GMA pallet loads, CFO payback, and a live 3-algorithm race.",
    bodyZh:
      "這頁整合 4 家物流商、4 種瓦楞板與自訂年出貨量，跑出帕累托最佳箱型、3D 棧板裝載模擬、CFO 回本期與三大演算法即時競速。",
  },
  {
    selector: '[data-tour="step3-tab"]',
    tab: "step3",
    badgeEn: "5 / 5 · Factory DXF & SHA-256",
    badgeZh: "5 / 5 · 工廠刀模與完整性校驗",
    titleEn: "Download 1:1 .DXF & verify SHA-256",
    titleZh: "下載 1:1 工廠刀模與完整性校驗",
    bodyEn:
      "Audit 6 Uline/USPS benchmark boxes, fold the 3D dieline, download 1:1 AutoCAD R12 .DXF cut files, and check the SHA-256 integrity checksum of the exported passport.",
    bodyZh:
      "這頁可體檢 6 款常見基準箱、拉動 3D 摺箱動畫、下載 1:1 工廠 .DXF 刀模，並用 Web Crypto SHA-256 校驗匯出報告是否被改動。",
  },
];

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function SpotlightTour({
  open,
  onClose,
  onJumpTab,
  isZh,
}: SpotlightTourProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const [targetRect, setTargetRect] = useState<RectBox | null>(null);
  const [viewport, setViewport] = useState({ w: 1280, h: 800 });

  const current = TOUR_STEPS[stepIdx];

  const measureTarget = useCallback(() => {
    if (typeof window === "undefined") return;
    setViewport({ w: window.innerWidth, h: window.innerHeight });
    const el = document.querySelector(current.selector);
    if (!el) {
      setTargetRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    const pad = 8;
    setTargetRect({
      top: Math.max(4, r.top - pad),
      left: Math.max(4, r.left - pad),
      width: Math.min(window.innerWidth - 8, r.width + pad * 2),
      height: Math.min(window.innerHeight - 8, r.height + pad * 2),
    });
  }, [current.selector]);

  useEffect(() => {
    if (!open) return;
    onJumpTab(current.tab);
    const t1 = setTimeout(measureTarget, 80);
    const t2 = setTimeout(measureTarget, 260);
    window.addEventListener("resize", measureTarget);
    window.addEventListener("scroll", measureTarget, true);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener("resize", measureTarget);
      window.removeEventListener("scroll", measureTarget, true);
    };
  }, [open, current.tab, measureTarget, onJumpTab]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight" && stepIdx < TOUR_STEPS.length - 1) {
        setStepIdx((s) => s + 1);
      }
      if (e.key === "ArrowLeft" && stepIdx > 0) {
        setStepIdx((s) => s - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, stepIdx, onClose]);

  if (!open) return null;

  const isLast = stepIdx === TOUR_STEPS.length - 1;

  // Smart non-overlapping popover positioning using bottom-anchoring when above target
  // so multi-line wrapped cards NEVER overlap the spotlighted target at any viewport width!
  const cardW = Math.min(340, viewport.w - 24);
  const gap = 14;
  let cardStyle: React.CSSProperties = {
    top: "50%",
    left: `${Math.max(12, (viewport.w - cardW) / 2)}px`,
    width: `${cardW}px`,
    transform: "translateY(-50%)",
  };

  if (targetRect) {
    const spaceBelow = viewport.h - (targetRect.top + targetRect.height);
    const spaceAbove = targetRect.top;
    const clampedLeft = Math.min(
      viewport.w - cardW - 12,
      Math.max(12, targetRect.left + targetRect.width / 2 - cardW / 2)
    );

    if (spaceBelow >= 230) {
      // Anchor cleanly BELOW the spotlight hole
      cardStyle = {
        top: `${targetRect.top + targetRect.height + gap}px`,
        left: `${clampedLeft}px`,
        width: `${cardW}px`,
      };
    } else if (spaceAbove >= 230) {
      // Anchor cleanly ABOVE the spotlight hole via CSS `bottom` (mathematically zero overlap!)
      cardStyle = {
        bottom: `${viewport.h - targetRect.top + gap}px`,
        left: `${clampedLeft}px`,
        width: `${cardW}px`,
      };
    } else if (spaceBelow >= spaceAbove) {
      cardStyle = {
        top: `${targetRect.top + targetRect.height + 10}px`,
        left: `${clampedLeft}px`,
        width: `${cardW}px`,
      };
    } else {
      cardStyle = {
        bottom: `${viewport.h - targetRect.top + 10}px`,
        left: `${clampedLeft}px`,
        width: `${cardW}px`,
      };
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="BoxSuite Spotlight Guided Tour"
      className="fixed inset-0 z-50"
    >
      {/* True SVG Cutout Spotlight Mask — crystal clear hole around target, NO blur over UI */}
      <svg
        className="pointer-events-auto fixed inset-0 h-full w-full"
        onClick={onClose}
      >
        <defs>
          <mask id="boxsuite-spotlight-mask">
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {targetRect && (
              <rect
                x={targetRect.left}
                y={targetRect.top}
                width={targetRect.width}
                height={targetRect.height}
                rx={14}
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="rgba(15, 23, 42, 0.52)"
          mask="url(#boxsuite-spotlight-mask)"
        />
        {/* Crisp Glowing Cobalt Spotlight Ring around the exact target element */}
        {targetRect && (
          <rect
            x={targetRect.left}
            y={targetRect.top}
            width={targetRect.width}
            height={targetRect.height}
            rx={14}
            fill="none"
            stroke="#3B82F6"
            strokeWidth={3}
            className="transition-all duration-300"
          />
        )}
      </svg>

      {/* Anchored Popover Tooltip Card (never covers the spotlighted target!) */}
      <div
        style={cardStyle}
        className="fixed z-[51] max-h-[calc(100vh-28px)] overflow-y-auto rounded-2xl border border-cobalt-border bg-sheet shadow-[0_20px_50px_rgba(15,23,42,0.28)] transition-all duration-300"
      >
        <div className="flex items-center justify-between border-b border-hairline bg-canvas/80 px-4 py-2.5">
          <span className="font-mono text-[11px] font-bold text-cobalt">
            {isZh ? current.badgeZh : current.badgeEn}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-medium text-slate hover:bg-stone hover:text-ink"
          >
            <span>{isZh ? "略過" : "Skip"}</span>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="p-4">
          <h3 className="text-sm font-bold text-ink">
            {isZh ? current.titleZh : current.titleEn}
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate">
            {isZh ? current.bodyZh : current.bodyEn}
          </p>

          <div className="mt-4 flex items-center justify-between border-t border-hairline pt-3">
            <div className="flex items-center gap-1">
              {TOUR_STEPS.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`Tour step ${i + 1}`}
                  onClick={() => setStepIdx(i)}
                  className={`h-1.5 rounded-full transition-all ${
                    i === stepIdx ? "w-5 bg-cobalt" : "w-1.5 bg-hairline-strong"
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              {stepIdx > 0 && (
                <button
                  type="button"
                  onClick={() => setStepIdx((s) => s - 1)}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-hairline bg-sheet px-2.5 text-[11px] font-medium text-ink hover:bg-stone"
                >
                  <ArrowLeft className="h-3 w-3" />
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
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-cobalt px-3 text-[11px] font-semibold text-white hover:bg-cobalt-hover"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{isZh ? "開始使用" : "Done"}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setStepIdx((s) => s + 1)}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-ink px-3 text-[11px] font-semibold text-white hover:bg-ink/90"
                >
                  <span>{isZh ? "下一步" : "Next"}</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
