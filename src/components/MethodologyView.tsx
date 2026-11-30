"use client";

import React from "react";
import { BookOpen, Calendar, Database, ShieldAlert } from "lucide-react";
import { Dictionary, Locale } from "@/i18n/translations";

export interface CleaningReport {
  source: string;
  rawProducts: number;
  droppedProductsMissingOrZero: number;
  droppedProductsOutlierOver30InOr65Lb: number;
  validProducts: number;
  rawOrderItemRows: number;
  droppedOrderItemRows: number;
  totalValidUniqueOrders: number;
  totalValidMultiItemOrders: number;
  multiItemSharePct: number;
  exportedMixed10kOrders: number;
  exportedMulti3kOrders: number;
}

interface MethodologyViewProps {
  cleaningReport: CleaningReport | null;
  locale: Locale;
  t: Dictionary;
}

export function MethodologyView({
  cleaningReport,
  locale,
  t,
}: MethodologyViewProps) {
  const isZh = locale === "zh-TW";

  const formulas = [
    {
      name: isZh
        ? "歐盟 PPWR 第 24 條空箱率公式"
        : "EU PPWR Art. 24 Empty Space Ratio",
      expr: "ESR = (V_inner_box - Σ V_sales_packaging) / V_inner_box <= 50%",
      note: isZh
        ? "所有塑膠氣泡袋、紙團與泡棉填充材皆依法計入「空箱空間」，無法用塞滿緩衝材規避。"
        : "All bubble wrap, air pillows, kraft paper, and foam legally count as empty space under Regulation (EU) 2025/40.",
    },
    {
      name: isZh
        ? "2026 物流商三邊無條件進位材積重"
        : "2026 Carrier Ceiling-Inch DIM Weight",
      expr: "Billable_lb = max(ceil(W_gross), ceil(ceil(L_OD)*ceil(W_OD)*ceil(H_OD) / 139))",
      note: isZh
        ? "單瓦楞 C 浪外徑 OD = (L+0.375\", W+0.375\", H+0.625\")；UPS 2026/12/21 新增 50 磅 AHS 保底重；USPS 超過 1,728 in³ 改採 139 除數。"
        : "C-Flute OD = (L+0.375\", W+0.375\", H+0.625\"). UPS 2026/12/21 adds 50 lb AHS minimum weight; USPS PB 22705 applies 139 divisor above 1,728 in³.",
    },
    {
      name: isZh
        ? "FEFCO 0201 紙板面積與 McKee 抗壓強度"
        : "FEFCO 0201 Blank Area & McKee BCT (1963)",
      expr: "A_blank = (2L + 2W + 1.25)(H + W)  |  BCT = 5.87 * ECT * sqrt(h * 2(L_OD + W_OD))",
      note: isZh
        ? "32-ECT 單瓦楞基重 544.32 g/m²（0.1115 lb/ft²），安全堆疊係數 5.0。"
        : "32-ECT C-Flute basis weight = 544.32 g/m² (0.1115 lb/ft²), warehouse stacking safety factor = 5.0.",
    },
    {
      name: isZh
        ? "美國 EPA WARM v16 減碳係數"
        : "US EPA WARM v16 & Freight Scope 3",
      expr: "Corrugated: 3.32 MTCO₂e/short ton  |  LDPE Film: 1.82 MTCO₂e/short ton  |  Truck: 1.309 kg/mi",
      note: isZh
        ? "EPA WARM v16 明載 LDPE 緩衝膜回收不可行（NA），源頭減量是唯一有效減廢方式。"
        : "WARM v16 marks LDPE void-fill film recycling as NA; source reduction is the only viable path.",
    },
  ];

  const timeline = [
    {
      date: "2026-08-12",
      badge: isZh ? "已生效" : "ACTIVE",
      urgent: false,
      detail: isZh
        ? "歐盟 Regulation (EU) 2025/40（PPWR）正式適用於全歐盟。"
        : "Regulation (EU) 2025/40 (PPWR) directly applicable across the EU.",
    },
    {
      date: "2026-12-21",
      badge: isZh ? "運費重罰" : "TARIFF CLIFF",
      urgent: true,
      detail: isZh
        ? "UPS 2027 新費率上路：調漲 5.9%、AHS 保底計費重由 40 磅跳升至 50 磅。"
        : "UPS 2027 GRI active: +5.9% rates, AHS minimum weight jumps 40 lb -> 50 lb.",
    },
    {
      date: "2028-02-12",
      badge: isZh ? "計算細則" : "STANDARD",
      urgent: false,
      detail: isZh
        ? "歐盟執委會發布空箱率統一計算方法施行細則。"
        : "EU Commission publishes standardized empty-space ratio calculation act.",
    },
    {
      date: "2030-01-01",
      badge: isZh ? "全面強制" : "ENFORCED",
      urgent: false,
      detail: isZh
        ? "電商與運輸包裝 50% 空箱率上限強制執法（SIPP 原箱直寄豁免）。"
        : "Strict 50% empty-space ceiling enforced for e-commerce (SIPP exempt).",
    },
  ];

  const citations = [
    "Regulation (EU) 2025/40 (PPWR) — Art. 10 & Art. 24 Empty Space Ratio",
    "US EPA Waste Reduction Model (WARM) Version 16 (Dec 2023)",
    "US EPA GHG Emission Factors Hub (2025/2026)",
    "USPS Postal Bulletin pb22705 (July 12, 2026) — 139 DIM Divisor",
    "UPS 2027 General Rate Increase (Effective Dec 21, 2026)",
    "Amazon Sustainability Packaging Report (2025) — 5.4M Metric Tons Avoided",
    "Fraunhofer IML CASTN — Enterprise Carton Set Optimization",
    "Singh & Ardjmand (2020), Journal of Business Logistics",
    "Kandula, Roy & Akartunali (2025), Production & Operations Management",
    "Olist Brazilian E-Commerce Public Dataset (github.com/olist/work-at-olist-data)",
  ];

  return (
    <div className="space-y-6">
      <div className="max-w-3xl">
        <h1 className="text-2xl font-bold tracking-tight text-chalk sm:text-3xl">
          {t.method.title}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-aluminum">
          {t.method.subtitle}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-line bg-panel p-5 lg:col-span-7">
          <div className="mb-4 flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-signal" />
            <h2 className="text-sm font-semibold text-chalk">
              {t.method.formulasTitle}
            </h2>
          </div>
          <div className="divide-y divide-line">
            {formulas.map((f) => (
              <div key={f.name} className="py-3.5 first:pt-0 last:pb-0">
                <div className="text-xs font-semibold text-chalk">{f.name}</div>
                <div className="mt-1.5 overflow-x-auto rounded bg-obsidian px-3 py-2 font-mono text-xs text-mint">
                  {f.expr}
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-aluminum">
                  {f.note}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-lg border border-line bg-panel p-5">
            <div className="mb-3 flex items-center gap-2">
              <Database className="h-4 w-4 text-signal" />
              <h2 className="text-sm font-semibold text-chalk">
                {t.method.datasetTitle}
              </h2>
            </div>
            {cleaningReport ? (
              <dl className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <dt className="text-aluminum">{t.method.rawProducts}</dt>
                  <dd className="font-mono text-chalk tabular-nums">
                    {cleaningReport.rawProducts.toLocaleString()}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-aluminum">{t.method.validProducts}</dt>
                  <dd className="font-mono text-mint tabular-nums">
                    {cleaningReport.validProducts.toLocaleString()}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-aluminum">{t.method.rawRows}</dt>
                  <dd className="font-mono text-chalk tabular-nums">
                    {cleaningReport.rawOrderItemRows.toLocaleString()}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-aluminum">{t.method.validOrders}</dt>
                  <dd className="font-mono font-semibold text-chalk tabular-nums">
                    {cleaningReport.totalValidUniqueOrders.toLocaleString()}
                  </dd>
                </div>
                <div className="flex justify-between border-t border-line pt-2">
                  <dt className="text-aluminum">{t.method.multiOrders}</dt>
                  <dd className="font-mono font-semibold text-mint tabular-nums">
                    {cleaningReport.totalValidMultiItemOrders.toLocaleString()}{" "}
                    ({cleaningReport.multiItemSharePct}%)
                  </dd>
                </div>
              </dl>
            ) : (
              <div className="h-24 animate-pulse rounded bg-graphite" />
            )}
          </div>

          <div className="rounded-lg border border-line bg-panel p-5">
            <div className="mb-3 flex items-center gap-2">
              <Calendar className="h-4 w-4 text-signal" />
              <h2 className="text-sm font-semibold text-chalk">
                {t.method.timelineTitle}
              </h2>
            </div>
            <div className="space-y-3">
              {timeline.map((item) => (
                <div
                  key={item.date}
                  className="border-l-2 border-line pl-3"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-chalk">
                      {item.date}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                        item.urgent
                          ? "bg-alert-soft text-alert"
                          : "bg-mint-soft text-mint"
                      }`}
                    >
                      {item.badge}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-aluminum">
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-line bg-panel p-5 lg:col-span-7">
          <div className="mb-3 flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-alert" />
            <h2 className="text-sm font-semibold text-chalk">
              {t.method.limitsTitle}
            </h2>
          </div>
          <div className="space-y-3 text-xs leading-relaxed text-aluminum">
            <div>
              <h3 className="font-semibold text-chalk">
                {t.method.limit1Title}
              </h3>
              <p className="mt-0.5">{t.method.limit1Body}</p>
            </div>
            <div>
              <h3 className="font-semibold text-chalk">
                {t.method.limit2Title}
              </h3>
              <p className="mt-0.5">{t.method.limit2Body}</p>
            </div>
            <div className="rounded bg-obsidian p-3">
              <h3 className="font-semibold text-chalk">
                {t.method.pilotTitle}
              </h3>
              <p className="mt-0.5">{t.method.pilotBody}</p>
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-line bg-panel p-5 lg:col-span-5">
          <h2 className="mb-3 text-sm font-semibold text-chalk">
            {t.method.sourcesTitle}
          </h2>
          <ul className="space-y-1.5 font-mono text-[11px] text-aluminum">
            {citations.map((c, idx) => (
              <li key={idx}>
                [{idx + 1}] {c}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
