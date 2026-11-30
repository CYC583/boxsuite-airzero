"use client";

import React from "react";
import {
  BarChart3,
  BookOpen,
  Box,
  Check,
  Compass,
  Globe,
  Ruler,
} from "lucide-react";
import { Dictionary, Locale, StudioTab } from "@/i18n/translations";

interface HeaderBarProps {
  activeTab: StudioTab;
  onSelectTab: (tab: StudioTab) => void;
  onStartTour?: () => void;
  locale: Locale;
  onToggleLocale: (next: Locale) => void;
  t: Dictionary;
}

export function HeaderBar({
  activeTab,
  onSelectTab,
  onStartTour,
  locale,
  onToggleLocale,
  t,
}: HeaderBarProps) {
  const isZh = locale === "zh-TW";
  const stepOrder: Record<StudioTab, number> = {
    step1: 1,
    step2: 2,
    step3: 3,
    method: 4,
  };
  const currentNum = stepOrder[activeTab];

  const workflowSteps: Array<{
    id: StudioTab;
    num: number;
    shortTitle: string;
    fullTitle: string;
    Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  }> = [
    {
      id: "step1",
      num: 1,
      shortTitle: isZh ? "3D 剖面" : "3D Studio",
      fullTitle: isZh ? "看懂浪費" : "See the Waste",
      Icon: Box,
    },
    {
      id: "step2",
      num: 2,
      shortTitle: isZh ? "最佳紙箱" : "Best Boxes",
      fullTitle: isZh ? "算出最佳紙箱" : "Optimize Suite",
      Icon: BarChart3,
    },
    {
      id: "step3",
      num: 3,
      shortTitle: isZh ? "體檢刀模" : "Cut & DXF",
      fullTitle: isZh ? "紙箱體檢與刀模" : "Checkup & DXF",
      Icon: Ruler,
    },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-hairline/90 bg-sheet/92 backdrop-blur-md no-print">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5 sm:px-6 lg:px-8">
        {/* Brand (always top-left) — Custom Isometric Nested-Cube Studio Mark */}
        <button
          type="button"
          onClick={() => onSelectTab("step1")}
          className="order-1 flex shrink-0 items-center gap-2.5 text-left focus:outline-none"
        >
          <svg
            viewBox="0 0 64 64"
            fill="none"
            className="h-8 w-8 shrink-0 rounded-xl shadow-xs sm:h-9 sm:w-9"
            aria-hidden="true"
          >
            <rect width="64" height="64" rx="16" fill="#0F172A" />
            <path
              d="M32 10L52 21.5V44.5L32 56L12 44.5V21.5L32 10Z"
              stroke="#64748B"
              strokeWidth="2.2"
              strokeDasharray="3 2.5"
              strokeLinejoin="round"
            />
            <path
              d="M32 19L45 26.5V41.5L32 49L19 41.5V26.5L32 19Z"
              fill="#2563EB"
            />
            <path d="M32 19L45 26.5L32 34L19 26.5L32 19Z" fill="#93C5FD" />
            <path d="M32 34L45 26.5V41.5L32 49V34Z" fill="#1D4ED8" />
            <path
              d="M32 34V49M32 34L19 26.5M32 34L45 26.5"
              stroke="#EFF6FF"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
          <div>
            <div className="text-sm font-bold tracking-tight text-ink sm:text-[15px]">
              {t.brand.name}
            </div>
            <div className="hidden text-[11px] leading-tight text-steel sm:block">
              {t.brand.tag}
            </div>
          </div>
        </button>

        {/* Right Controls: Tour + How We Calculate + Language (always top-right, never clipped!) */}
        <div className="order-2 flex shrink-0 items-center gap-1.5 sm:gap-2 xl:order-3">
          {onStartTour && (
            <button
              type="button"
              onClick={onStartTour}
              className="flex min-h-[34px] items-center gap-1 rounded-xl border border-cobalt-border bg-cobalt-soft/60 px-2.5 text-xs font-semibold text-cobalt transition-all hover:bg-cobalt-soft"
              title={isZh ? "互動導覽" : "Quick Tour"}
            >
              <Compass className="h-3.5 w-3.5" />
              <span className="hidden md:inline">{isZh ? "導覽" : "Tour"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onSelectTab("method")}
            className={`flex min-h-[34px] items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition-all sm:px-3 ${
              activeTab === "method"
                ? "border-ink bg-ink text-white"
                : "border-hairline bg-sheet text-slate hover:border-hairline-strong hover:text-ink"
            }`}
            title={t.steps.method}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t.steps.method}</span>
          </button>

          <div
            className="flex items-center rounded-xl border border-hairline bg-mist p-0.5"
            role="group"
            aria-label="Language"
          >
            <button
              type="button"
              onClick={() => onToggleLocale("en")}
              className={`flex min-h-[30px] min-w-[38px] items-center justify-center gap-1 rounded-lg px-2 font-mono text-[11px] font-medium transition-all ${
                locale === "en"
                  ? "bg-sheet text-ink shadow-xs"
                  : "text-steel hover:text-ink"
              }`}
            >
              <Globe className="hidden h-3 w-3 sm:inline" />
              <span>EN</span>
            </button>
            <button
              type="button"
              onClick={() => onToggleLocale("zh-TW")}
              className={`flex min-h-[30px] min-w-[40px] items-center justify-center rounded-lg px-2 text-[11px] font-medium transition-all ${
                locale === "zh-TW"
                  ? "bg-sheet text-ink shadow-xs"
                  : "text-steel hover:text-ink"
              }`}
            >
              繁中
            </button>
          </div>
        </div>

        {/* Connected Architectural Progress Stepper (wraps cleanly to centered 2nd row below xl) */}
        <nav
          aria-label="Workflow steps"
          className="order-3 flex w-full items-center justify-center border-t border-hairline/70 pt-2 xl:order-2 xl:w-auto xl:border-t-0 xl:pt-0"
        >
          <ol className="flex items-center justify-center">
            {workflowSteps.map((step, idx) => {
              const isActive = activeTab === step.id;
              const isCompleted =
                activeTab !== "method" && currentNum > step.num;
              const StepIcon = step.Icon;

              return (
                <li key={step.id} className="flex items-center">
                  <button
                    type="button"
                    data-tour={`${step.id}-tab`}
                    onClick={() => onSelectTab(step.id)}
                    className={`group flex min-h-[36px] items-center gap-1.5 rounded-xl px-2 py-1 transition-all sm:gap-2 sm:px-3 ${
                      isActive
                        ? "bg-cobalt-soft text-cobalt ring-1 ring-cobalt-border"
                        : "text-slate hover:bg-stone hover:text-ink"
                    }`}
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-bold transition-all sm:h-6 sm:w-6 sm:text-[11px] ${
                        isActive
                          ? "bg-cobalt text-white shadow-[0_2px_8px_rgba(37,99,235,0.35)]"
                          : isCompleted
                            ? "bg-sage text-white"
                            : "border border-hairline-strong bg-sheet text-steel group-hover:border-ink/40 group-hover:text-ink"
                      }`}
                    >
                      {isCompleted ? (
                        <Check className="h-3 w-3 sm:h-3.5 sm:w-3.5" strokeWidth={2.5} />
                      ) : (
                        `0${step.num}`
                      )}
                    </span>

                    <span className="flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold">
                      <StepIcon
                        className={`hidden h-3.5 w-3.5 md:inline ${
                          isActive
                            ? "text-cobalt"
                            : isCompleted
                              ? "text-sage"
                              : "text-steel"
                        }`}
                        strokeWidth={1.8}
                      />
                      <span className="sm:hidden">{step.shortTitle}</span>
                      <span className="hidden sm:inline">{step.fullTitle}</span>
                    </span>
                  </button>

                  {idx < workflowSteps.length - 1 && (
                    <div
                      className="mx-1 h-[2px] w-3 rounded-full bg-hairline sm:mx-2 sm:w-7"
                      aria-hidden="true"
                    >
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          currentNum > step.num && activeTab !== "method"
                            ? "w-full bg-sage"
                            : isActive
                              ? "w-1/2 bg-cobalt"
                              : "w-0"
                        }`}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
      </div>
    </header>
  );
}
