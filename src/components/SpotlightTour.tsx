"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, X } from "lucide-react";
import { StudioTab } from "@/i18n/translations";

interface SpotlightTourProps {
  open: boolean;
  onClose: () => void;
  onJumpTab: (tab: StudioTab) => void;
  isZh: boolean;
  /** Switches the language from inside the tour (the header toggle sits under the dimmed layer) */
  onToggleLocale?: () => void;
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

// The main path only: what is wasted → the 10,000-order result → the one-click Shopify
// store → the DXF. Drop test and A4 scanner stay one click away in the Step 1 dock.
const TOUR_STEPS: TourStepDef[] = [
  {
    selector: '[data-tour="studio-hero"]',
    tab: "step1",
    badgeEn: "1 / 4 · Live 3D Comparison",
    badgeZh: "1 / 4 · 3D 即時雙箱對比",
    titleEn: "See the empty space in a real order",
    titleZh: "一秒切換範例或抽真實訂單",
    bodyEn:
      "Compare the stock box (labelled CURRENT) with a right-sized one (BOXSUITE): the blue pillows are the plastic void fill BoxSuite removes. Switch presets or draw a real Kaggle Olist order.",
    bodyZh:
      "比較庫存箱（標示「公版箱」）和合身箱（「最佳化」），藍色氣泡就是 BoxSuite 要減掉的塑膠填充。可以切換範例或抽一筆真實 Kaggle Olist 訂單。",
  },
  {
    selector: '[data-tour="step2-tab"]',
    tab: "step2",
    badgeEn: "2 / 4 · 10,000 real orders",
    badgeZh: "2 / 4 · 一萬筆真實訂單",
    titleEn: "Find the box sizes that waste least",
    titleZh: "找出最少浪費的 K 種紙箱",
    bodyEn:
      "Replays 10,000 real orders: the top row shows kg of cardboard and plastic per 1,000 orders and the share within the EU 2030 50% empty-space cap, before → after.",
    bodyZh:
      "重跑 1 萬筆真實訂單：最上面那一列顯示每千單用了幾公斤紙板和塑膠，以及空箱率在歐盟 2030 年 50% 上限以內的比例（前 → 後）。",
  },
  {
    selector: '[data-tour="shopify-sample"]',
    tab: "step2",
    badgeEn: "3 / 4 · One-click demo store",
    badgeZh: "3 / 4 · 一鍵範例商店",
    titleEn: "Try it on a Shopify store export",
    titleZh: "用 Shopify 匯出檔試一次",
    bodyEn:
      "Click Sample Shopify Store: 200 synthetic orders in Shopify's export format, product sizes estimated by the ML model, and the box set recomputed. Your own orders + products CSVs work the same way.",
    bodyZh:
      "點「Shopify 範例商店」：200 筆 Shopify 匯出格式的合成訂單，商品尺寸由 ML 模型預估，並重新算出箱組。你自己的訂單與商品 CSV 也是同樣用法。",
  },
  {
    selector: '[data-tour="step3-tab"]',
    tab: "step3",
    badgeEn: "4 / 4 · Box check & factory DXF",
    badgeZh: "4 / 4 · 單箱體檢與工廠刀模",
    titleEn: "Check a box & download the 1:1 .DXF",
    titleZh: "體檢單一箱型並下載 1:1 工廠刀模",
    bodyEn:
      "Check common benchmark boxes, fold the 3D dieline, download 1:1 .DXF cut files for your supplier, and export the empty-space ratio report (JSON) and a warehouse packing guide.",
    bodyZh:
      "這頁可體檢常見基準箱、拉動 3D 摺箱動畫、下載給紙箱廠的 1:1 .DXF 刀模，並匯出空箱率報告（JSON）與倉庫打包指引。",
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
  onToggleLocale,
}: SpotlightTourProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const [targetRect, setTargetRect] = useState<RectBox | null>(null);
  const [viewport, setViewport] = useState({ w: 1280, h: 800 });
  const cardRef = useRef<HTMLDivElement | null>(null);
  // The card stays hidden until its target has been measured, so it does not appear in the
  // middle of the screen and then move into place (each frame of that move is a layout shift)
  const [measured, setMeasured] = useState(false);
  // Focus moves into the card once it is shown (a hidden element cannot take focus)
  useEffect(() => {
    if (open && measured) cardRef.current?.focus({ preventScroll: true });
  }, [open, stepIdx, measured]);
  useEffect(() => {
    if (!open) setMeasured(false);
  }, [open]);

  // Opening moves focus into the tour card; closing hands it back to where it was
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => previous?.focus();
  }, [open]);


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
    const bringIntoView = () => {
      const el = document.querySelector(current.selector);
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.top < 0 || r.bottom > window.innerHeight) el.scrollIntoView({ block: "center" });
      measureTarget();
    };
    const t1 = setTimeout(bringIntoView, 80);
    // Shown after the second measurement: by then the step's page has settled
    const t2 = setTimeout(() => {
      bringIntoView();
      setMeasured(true);
    }, 260);
    window.addEventListener("resize", measureTarget);
    window.addEventListener("scroll", measureTarget, true);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener("resize", measureTarget);
      window.removeEventListener("scroll", measureTarget, true);
    };
  }, [open, current.tab, current.selector, measureTarget, onJumpTab]);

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

  const narrow = viewport.w < 640;
  if (narrow) {
    const targetInLowerHalf = targetRect ? targetRect.top + targetRect.height / 2 > viewport.h / 2 : false;
    cardStyle = targetInLowerHalf
      ? { top: "12px", left: "12px", width: `${viewport.w - 24}px` }
      : { bottom: "12px", left: "12px", width: `${viewport.w - 24}px` };
  } else if (targetRect) {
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
        ref={cardRef}
        tabIndex={-1}
        style={{ ...cardStyle, visibility: measured ? "visible" : "hidden" }}
        className="fixed z-[51] max-h-[calc(100vh-28px)] overflow-y-auto rounded-2xl border border-cobalt-border bg-sheet shadow-[0_20px_50px_rgba(15,23,42,0.28)]"
      >
        <div className="flex items-center justify-between border-b border-hairline bg-canvas/80 px-4 py-2.5">
          <span className="font-mono text-xs font-bold text-cobalt">
            {isZh ? current.badgeZh : current.badgeEn}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-medium text-slate hover:bg-stone hover:text-ink"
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
            <div className="flex items-center gap-2">
              <span className="flex items-center gap-1" aria-hidden="true">
                {TOUR_STEPS.map((_, i) => (
                  <span
                    key={i}
                    className={`h-1.5 rounded-full transition-all ${
                      i === stepIdx ? "w-5 bg-cobalt" : "w-1.5 bg-hairline-strong"
                    }`}
                  />
                ))}
              </span>
              {onToggleLocale && (
                <button
                  type="button"
                  onClick={onToggleLocale}
                  className="rounded-lg px-1.5 text-xs font-medium text-cobalt underline underline-offset-2"
                >
                  {isZh ? "English" : "繁體中文"}
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {stepIdx > 0 && (
                <button
                  type="button"
                  onClick={() => setStepIdx((s) => s - 1)}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-hairline bg-sheet px-2.5 text-xs font-medium text-ink hover:bg-stone"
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
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-cobalt px-3 text-xs font-semibold text-white hover:bg-cobalt-hover"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{isZh ? "開始使用" : "Done"}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setStepIdx((s) => s + 1)}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-ink px-3 text-xs font-semibold text-white hover:bg-ink/90"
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
