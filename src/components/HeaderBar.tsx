"use client";

import React from "react";
import { Box, Globe } from "lucide-react";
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
  const tabs: Array<{ id: StudioTab; label: string }> = [
    { id: "step1", label: t.steps.step1 },
    { id: "step2", label: t.steps.step2 },
    { id: "step3", label: t.steps.step3 },
    { id: "method", label: t.steps.method },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-hairline/90 bg-sheet/90 backdrop-blur-md no-print">
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-8">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onSelectTab("step1")}
          className="flex items-center gap-2.5 text-left focus:outline-none"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-ink text-white shadow-xs">
            <Box className="h-4 w-4" strokeWidth={2} />
          </div>
          <div>
            <div className="text-[15px] font-bold tracking-tight text-ink">
              {t.brand.name}
            </div>
            <div className="text-[11px] leading-tight text-steel">
              {t.brand.tag}
            </div>
          </div>
        </button>

        {/* Segmented Pill Stepper */}
        <nav
          className="order-3 flex w-full items-center gap-1 overflow-x-auto rounded-full border border-hairline bg-mist p-1 lg:order-2 lg:w-auto"
          aria-label="Workflow steps"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`min-h-[36px] shrink-0 rounded-full px-4 py-1.5 text-xs font-medium transition-all ${
                  active
                    ? "bg-sheet text-ink shadow-[0_1px_3px_rgba(15,23,42,0.08)]"
                    : "text-slate hover:text-ink"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* Language Segmented Switch */}
        <div
          className="order-2 flex items-center rounded-full border border-hairline bg-mist p-0.5 lg:order-3"
          role="group"
          aria-label="Language"
        >
          <button
            type="button"
            onClick={() => onToggleLocale("en")}
            className={`flex min-h-[32px] min-w-[46px] items-center justify-center gap-1 rounded-full px-2.5 font-mono text-xs font-medium transition-all ${
              locale === "en"
                ? "bg-sheet text-ink shadow-xs"
                : "text-steel hover:text-ink"
            }`}
          >
            <Globe className="h-3 w-3" />
            <span>EN</span>
          </button>
          <button
            type="button"
            onClick={() => onToggleLocale("zh-TW")}
            className={`flex min-h-[32px] min-w-[48px] items-center justify-center rounded-full px-2.5 text-xs font-medium transition-all ${
              locale === "zh-TW"
                ? "bg-sheet text-ink shadow-xs"
                : "text-steel hover:text-ink"
            }`}
          >
            繁中
          </button>
        </div>
      </div>
    </header>
  );
}
