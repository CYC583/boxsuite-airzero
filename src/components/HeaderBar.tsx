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
    <header className="sticky top-0 z-40 border-b border-line bg-panel/95 backdrop-blur-md no-print">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onSelectTab("step1")}
          className="flex items-center gap-2.5 text-left focus:outline-none"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-signal text-white">
            <Box className="h-4 w-4" strokeWidth={2} />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-chalk">
              {t.brand.name}
            </div>
            <div className="text-[11px] leading-none text-aluminum">
              {t.brand.tag}
            </div>
          </div>
        </button>

        {/* Guided 3-Step Workspace Bar */}
        <nav
          className="order-3 flex w-full items-center gap-1 overflow-x-auto pb-0.5 lg:order-2 lg:w-auto lg:pb-0"
          aria-label="Workflow steps"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`min-h-[38px] shrink-0 rounded-md px-3.5 py-1.5 text-xs font-medium transition-all ${
                  active
                    ? "bg-signal text-white shadow-sm"
                    : "text-aluminum hover:bg-graphite hover:text-chalk"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* Language Toggle */}
        <div
          className="order-2 flex items-center rounded-md border border-line bg-obsidian p-0.5 lg:order-3"
          role="group"
          aria-label="Language"
        >
          <button
            type="button"
            onClick={() => onToggleLocale("en")}
            className={`flex min-h-[32px] min-w-[44px] items-center justify-center gap-1 rounded px-2 font-mono text-xs font-medium transition-colors ${
              locale === "en"
                ? "bg-graphite text-chalk"
                : "text-steel hover:text-chalk"
            }`}
          >
            <Globe className="h-3 w-3" />
            <span>EN</span>
          </button>
          <button
            type="button"
            onClick={() => onToggleLocale("zh-TW")}
            className={`flex min-h-[32px] min-w-[46px] items-center justify-center rounded px-2 text-xs font-medium transition-colors ${
              locale === "zh-TW"
                ? "bg-graphite text-chalk"
                : "text-steel hover:text-chalk"
            }`}
          >
            繁中
          </button>
        </div>
      </div>
    </header>
  );
}
