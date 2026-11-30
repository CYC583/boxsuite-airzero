"use client";

import React from "react";
import {
  BarChart3,
  BookOpen,
  Box,
  Check,
  Globe,
  Ruler,
} from "lucide-react";
import { Dictionary, Locale, StudioTab } from "@/i18n/translations";

interface HeaderBarProps {
  activeTab: StudioTab;
  onSelectTab: (tab: StudioTab) => void;
  locale: Locale;
  onToggleLocale: (next: Locale) => void;
  t: Dictionary;
}

export function HeaderBar({
  activeTab,
  onSelectTab,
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
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onSelectTab("step1")}
          className="flex shrink-0 items-center gap-2.5 text-left focus:outline-none"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-ink text-white shadow-xs">
            <Box className="h-4 w-4" strokeWidth={2} />
          </div>
          <div className="hidden sm:block">
            <div className="text-[15px] font-bold tracking-tight text-ink">
              {t.brand.name}
            </div>
            <div className="text-[11px] leading-tight text-steel">
              {t.brand.tag}
            </div>
          </div>
        </button>

        {/* Connected Architectural Progress Stepper (Zero Scrollbar, Zero Clipping) */}
        <nav
          aria-label="Workflow steps"
          className="flex items-center justify-center"
        >
          <ol className="flex items-center">
            {workflowSteps.map((step, idx) => {
              const isActive = activeTab === step.id;
              const isCompleted =
                activeTab !== "method" && currentNum > step.num;
              const StepIcon = step.Icon;

              return (
                <li key={step.id} className="flex items-center">
                  <button
                    type="button"
                    onClick={() => onSelectTab(step.id)}
                    className={`group flex min-h-[38px] items-center gap-2 rounded-xl px-2.5 py-1.5 transition-all sm:px-3.5 ${
                      isActive
                        ? "bg-cobalt-soft text-cobalt ring-1 ring-cobalt-border"
                        : "text-slate hover:bg-stone hover:text-ink"
                    }`}
                  >
                    {/* Step Number / Completed Check Circle */}
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold transition-all ${
                        isActive
                          ? "bg-cobalt text-white shadow-[0_2px_8px_rgba(37,99,235,0.35)]"
                          : isCompleted
                            ? "bg-sage text-white"
                            : "border border-hairline-strong bg-sheet text-steel group-hover:border-ink/40 group-hover:text-ink"
                      }`}
                    >
                      {isCompleted ? (
                        <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                      ) : (
                        `0${step.num}`
                      )}
                    </span>

                    {/* Label + Subtle Icon */}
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

                  {/* Animated Connector Line */}
                  {idx < workflowSteps.length - 1 && (
                    <div
                      className="mx-1 h-[2px] w-4 rounded-full bg-hairline sm:mx-2 sm:w-8"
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

        {/* Right Controls: How We Calculate + Language */}
        <div className="flex shrink-0 items-center gap-2">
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
            <span className="hidden lg:inline">{t.steps.method}</span>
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
      </div>
    </header>
  );
}
