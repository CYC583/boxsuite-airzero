"use client";

import React from "react";
import { Box, Clock, Globe, Menu, X } from "lucide-react";
import { CarrierRegime } from "@/engine/types";
import { Dictionary, Locale } from "@/i18n/translations";

interface HeaderBarProps {
  locale: Locale;
  onToggleLocale: (next: Locale) => void;
  regime: CarrierRegime;
  onChangeRegime: (next: CarrierRegime) => void;
  t: Dictionary;
}

export function HeaderBar({
  locale,
  onToggleLocale,
  regime,
  onChangeRegime,
  t,
}: HeaderBarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-hairline bg-surface/95 backdrop-blur-sm no-print">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        {/* Brand */}
        <a
          href="#workbench"
          className="flex items-center gap-3 focus:outline-none"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald text-white">
            <Box className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-base font-semibold tracking-tight text-ink">
                {t.brand.name}
              </span>
              <span className="hidden rounded bg-emerald-soft px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wide text-emerald xl:inline-block">
                {t.brand.badge}
              </span>
            </div>
            <p className="truncate text-xs text-slate">{t.brand.subtitle}</p>
          </div>
        </a>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-5 lg:flex">
          <a
            href="#workbench"
            className="text-sm font-medium text-slate transition-colors hover:text-ink"
          >
            {t.nav.workbench}
          </a>
          <a
            href="#trap-dxf"
            className="text-sm font-medium text-slate transition-colors hover:text-ink"
          >
            {t.nav.trapDxf}
          </a>
          <a
            href="#benchmark"
            className="text-sm font-medium text-slate transition-colors hover:text-ink"
          >
            {t.nav.benchmark}
          </a>
          <a
            href="#methodology"
            className="text-sm font-medium text-slate transition-colors hover:text-ink"
          >
            {t.nav.methodology}
          </a>
        </nav>

        {/* Right Controls: Tariff Time Machine + Language */}
        <div className="flex items-center gap-2.5">
          {/* Tariff Time Machine */}
          <div
            className="hidden items-center rounded-lg border border-hairline bg-blueprint p-0.5 sm:flex"
            role="group"
            aria-label={t.tariffToggle.label}
          >
            <button
              type="button"
              onClick={() => onChangeRegime("legacy-2024")}
              className={`flex min-h-[34px] items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-all ${
                regime === "legacy-2024"
                  ? "bg-surface text-ink shadow-xs"
                  : "text-slate hover:text-ink"
              }`}
            >
              <Clock className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>{t.tariffToggle.legacy2024}</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeRegime("current-2026-12-21")}
              className={`flex min-h-[34px] items-center gap-1.5 rounded-md px-2.5 font-mono text-xs font-semibold transition-all ${
                regime === "current-2026-12-21"
                  ? "bg-crimson text-white shadow-xs"
                  : "text-slate hover:text-ink"
              }`}
            >
              <span>{t.tariffToggle.current2026}</span>
            </button>
          </div>

          {/* Language Switcher */}
          <div
            className="flex items-center rounded-lg border border-hairline bg-blueprint p-0.5"
            role="group"
            aria-label="Language"
          >
            <button
              type="button"
              onClick={() => onToggleLocale("en")}
              className={`flex min-h-[34px] min-w-[44px] items-center justify-center gap-1 rounded-md px-2 font-mono text-xs font-medium transition-all ${
                locale === "en"
                  ? "bg-surface text-ink shadow-xs"
                  : "text-slate hover:text-ink"
              }`}
            >
              <Globe className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>EN</span>
            </button>
            <button
              type="button"
              onClick={() => onToggleLocale("zh-TW")}
              className={`flex min-h-[34px] min-w-[48px] items-center justify-center rounded-md px-2 text-xs font-medium transition-all ${
                locale === "zh-TW"
                  ? "bg-surface text-ink shadow-xs"
                  : "text-slate hover:text-ink"
              }`}
            >
              繁中
            </button>
          </div>

          {/* Mobile Menu Button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-hairline bg-surface text-ink lg:hidden"
            aria-label="Toggle Menu"
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown */}
      {mobileMenuOpen && (
        <div className="border-t border-hairline bg-surface px-4 py-3 lg:hidden">
          <div className="flex flex-col gap-2">
            <a
              href="#workbench"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-md px-2 py-2 text-sm font-medium text-ink hover:bg-blueprint"
            >
              {t.nav.workbench}
            </a>
            <a
              href="#trap-dxf"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-md px-2 py-2 text-sm font-medium text-ink hover:bg-blueprint"
            >
              {t.nav.trapDxf}
            </a>
            <a
              href="#benchmark"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-md px-2 py-2 text-sm font-medium text-ink hover:bg-blueprint"
            >
              {t.nav.benchmark}
            </a>
            <a
              href="#methodology"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-md px-2 py-2 text-sm font-medium text-ink hover:bg-blueprint"
            >
              {t.nav.methodology}
            </a>
            <div className="mt-2 flex items-center gap-2 border-t border-hairline pt-2 sm:hidden">
              <button
                type="button"
                onClick={() => onChangeRegime("legacy-2024")}
                className={`flex-1 rounded-md px-3 py-2 text-xs font-medium ${
                  regime === "legacy-2024"
                    ? "bg-ink text-white"
                    : "bg-blueprint text-slate"
                }`}
              >
                {t.tariffToggle.legacy2024}
              </button>
              <button
                type="button"
                onClick={() => onChangeRegime("current-2026-12-21")}
                className={`flex-1 rounded-md px-3 py-2 font-mono text-xs font-semibold ${
                  regime === "current-2026-12-21"
                    ? "bg-crimson text-white"
                    : "bg-blueprint text-slate"
                }`}
              >
                {t.tariffToggle.current2026}
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
