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
        ? "依據歐盟 Regulation (EU) 2025/40 第 24 條，所有緩衝填充材（氣泡袋、氣墊、紙團、泡棉）全數強制計入空箱空間。"
        : "All void fill (LDPE air pillows, bubble wrap, kraft paper, foam) is legally counted as empty space under Regulation (EU) 2025/40.",
    },
    {
      name: isZh
        ? "2026 承運商各邊無條件進位材積重"
        : "2026 Carrier Ceiling-Inch DIM Weight",
      expr: "Billable_lb = max(ceil(W_gross), ceil(ceil(L_OD)*ceil(W_OD)*ceil(H_OD) / 139))",
      note: isZh
        ? "C 浪紙箱外徑 OD = (L+0.375\", W+0.375\", H+0.625\")；UPS 2026/12/21 新增 AHS（>10,368 in³）50 磅保底重；USPS PB 22705 超過 1,728 in³ 全面改採 139 除數。"
        : "C-Flute OD = (L+0.375\", W+0.375\", H+0.625\"). UPS 2026/12/21 adds 50 lb minimum billable weight when AHS (>10,368 in³) triggers; USPS PB 22705 applies 139 divisor above 1,728 in³.",
    },
    {
      name: isZh
        ? "FEFCO 0201 展開面積與 McKee 抗壓公式（1963）"
        : "FEFCO 0201 Blank Area & McKee BCT (1963)",
      expr: "A_blank = (2L + 2W + 1.25)(H + W)  |  BCT = 5.87 * ECT * sqrt(h * 2(L_OD + W_OD))",
      note: isZh
        ? "32-ECT 單瓦楞 C 浪基重 544.32 g/m²（0.1115 lb/ft²），紙厚 h = 5/32\"（0.15625\"），倉儲堆疊安全係數取 5.0。"
        : "32-ECT C-Flute basis weight = 544.32 g/m² (0.1115 lb/ft²), caliper h = 5/32\" (0.15625\"), stacking safety factor = 5.0.",
    },
    {
      name: isZh
        ? "US EPA WARM v16 與 GHG Hub（2025/2026）"
        : "US EPA WARM v16 & GHG Hub (2025/2026)",
      expr: "Corrugated: 3.32 MTCO₂e/short ton  |  LDPE Film: 1.82 MTCO₂e/short ton  |  Freight: 1.309 kg/mi",
      note: isZh
        ? "EPA WARM v16 明確標記 LDPE 薄膜回收為不可行（NA），源頭減量是唯一實質減廢手段。"
        : "WARM v16 explicitly marks LDPE film recycling as NA; source reduction is the only viable mitigation path.",
    },
  ];

  const timeline = [
    {
      date: "2026-08-12",
      status: isZh ? "已正式適用" : "ACTIVE",
      detail: isZh
        ? "歐盟 Regulation (EU) 2025/40（PPWR）無須各國轉化，直接適用於全歐盟。"
        : "Regulation (EU) 2025/40 (PPWR) directly applicable across all EU member states.",
    },
    {
      date: "2026-12-21",
      status: isZh ? "運費懸崖" : "TARIFF CLIFF",
      detail: isZh
        ? "UPS 2027 新制生效：平均調漲 5.9%、Ground 起跳價 $12.70、AHS 保底重由 40 磅暴增至 50 磅。"
        : "UPS 2027 GRI effective: +5.9% rates, $12.70 Ground minimum, AHS minimum weight jumps 40 lb -> 50 lb.",
    },
    {
      date: "2028-02-12",
      status: isZh ? "施行細則" : "IMPLEMENTING ACT",
      detail: isZh
        ? "歐盟執委會發布空箱率標準計算方法施行細則（Implementing Act）截止日。"
        : "European Commission publishes standardized empty-space ratio calculation Implementing Act.",
    },
    {
      date: "2030-01-01",
      status: isZh ? "50% 強制上限" : "MANDATORY CAP",
      detail: isZh
        ? "第 24 條電商與運輸包裝 50% 最大空箱率全面強制施行（第 24(5) 條豁免 SIPP 原箱直寄與循環系統）。"
        : "Art. 24 strict 50% empty-space ceiling enforced for e-commerce & transport packaging (Art. 24(5) exempts SIPP & reusable systems).",
    },
  ];

  const citations = [
    "Regulation (EU) 2025/40 (PPWR) — Art. 10 & Art. 24 Empty Space Ratio",
    "US EPA Waste Reduction Model (WARM) Version 16 (Dec 2023) — Corrugated & LDPE Chapters",
    "US EPA GHG Emission Factors Hub (2025/2026) — Medium/Heavy-Duty Freight Truck",
    "USPS Postal Bulletin pb22705 (July 12, 2026) — 139 DIM Divisor & Ceiling-Inch Rounding",
    "UPS 2027 General Rate Increase (Effective Dec 21, 2026) — 50 lb AHS Floor",
    "Amazon Sustainability Packaging Report (2025) — 5.4M Metric Tons Avoided & 28M SIPP SKUs",
    "Fraunhofer IML CASTN — Enterprise Carton Set Optimization Validation",
    "Singh & Ardjmand (2020), Journal of Business Logistics — Carton Set Optimization",
    "Kandula, Roy & Akartunali (2025), Production & Operations Management — E-commerce Box Sizing",
    "Olist Brazilian E-Commerce Public Dataset (Kaggle / github.com/olist/work-at-olist-data)",
  ];

  return (
    <section
      id="methodology"
      className="scroll-mt-20 border-t border-hairline py-12 sm:py-16"
    >
      <div className="mb-8 max-w-3xl">
        <p className="font-mono text-xs font-semibold tracking-wider text-emerald uppercase">
          {t.methodology.eyebrow}
        </p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
          {t.methodology.title}
        </h2>
        <p className="mt-3 text-[15px] leading-relaxed text-slate">
          {t.methodology.description}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Formulas (7 cols) */}
        <div className="rounded-xl border border-hairline bg-surface p-5 lg:col-span-7">
          <div className="mb-4 flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-emerald" strokeWidth={1.75} />
            <h3 className="text-sm font-semibold text-ink">
              {t.methodology.formulasTitle}
            </h3>
          </div>
          <div className="divide-y divide-hairline">
            {formulas.map((f) => (
              <div key={f.name} className="py-3.5 first:pt-0 last:pb-0">
                <div className="text-xs font-semibold text-ink">{f.name}</div>
                <div className="mt-1.5 overflow-x-auto rounded-md bg-blueprint px-3 py-2 font-mono text-xs text-ink">
                  {f.expr}
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate">
                  {f.note}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Right 5 Cols: Olist Cleaning Audit + PPWR Timeline */}
        <div className="space-y-6 lg:col-span-5">
          {/* Olist Cleaning Audit */}
          <div className="rounded-xl border border-hairline bg-surface p-5">
            <div className="mb-3 flex items-center gap-2">
              <Database className="h-4 w-4 text-emerald" strokeWidth={1.75} />
              <h3 className="text-sm font-semibold text-ink">
                {t.methodology.datasetAuditTitle}
              </h3>
            </div>
            {cleaningReport ? (
              <dl className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate">{t.methodology.rawProducts}</dt>
                  <dd className="font-mono font-medium text-ink tabular-nums">
                    {cleaningReport.rawProducts.toLocaleString()}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate">{t.methodology.validProducts}</dt>
                  <dd className="font-mono font-medium text-emerald tabular-nums">
                    {cleaningReport.validProducts.toLocaleString()}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate">{t.methodology.rawRows}</dt>
                  <dd className="font-mono font-medium text-ink tabular-nums">
                    {cleaningReport.rawOrderItemRows.toLocaleString()}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate">{t.methodology.validOrders}</dt>
                  <dd className="font-mono font-semibold text-ink tabular-nums">
                    {cleaningReport.totalValidUniqueOrders.toLocaleString()}
                  </dd>
                </div>
                <div className="flex justify-between border-t border-hairline pt-2">
                  <dt className="text-slate">
                    {t.methodology.multiItemOrders}
                  </dt>
                  <dd className="font-mono font-semibold text-emerald tabular-nums">
                    {cleaningReport.totalValidMultiItemOrders.toLocaleString()}{" "}
                    ({cleaningReport.multiItemSharePct}%)
                  </dd>
                </div>
              </dl>
            ) : (
              <div className="h-28 animate-pulse rounded bg-blueprint" />
            )}
          </div>

          {/* Regulatory Timeline */}
          <div className="rounded-xl border border-hairline bg-surface p-5">
            <div className="mb-3 flex items-center gap-2">
              <Calendar className="h-4 w-4 text-emerald" strokeWidth={1.75} />
              <h3 className="text-sm font-semibold text-ink">
                {t.methodology.ppwrTimelineTitle}
              </h3>
            </div>
            <div className="space-y-3">
              {timeline.map((item) => (
                <div
                  key={item.date}
                  className="border-l-2 border-hairline pl-3"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-ink">
                      {item.date}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                        item.date === "2026-12-21"
                          ? "bg-crimson-soft text-crimson"
                          : "bg-emerald-soft text-emerald"
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate">
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Honest Boundary Disclosures & Citations */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-hairline bg-surface p-5 lg:col-span-7">
          <div className="mb-3 flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-crimson" strokeWidth={1.75} />
            <h3 className="text-sm font-semibold text-ink">
              {t.methodology.limitationsTitle}
            </h3>
          </div>
          <div className="space-y-3 text-xs leading-relaxed text-slate">
            <div>
              <h4 className="font-semibold text-ink">
                {t.methodology.limitation1Title}
              </h4>
              <p className="mt-0.5">{t.methodology.limitation1Body}</p>
            </div>
            <div>
              <h4 className="font-semibold text-ink">
                {t.methodology.limitation2Title}
              </h4>
              <p className="mt-0.5">{t.methodology.limitation2Body}</p>
            </div>
            <div className="rounded-lg bg-blueprint/80 p-3">
              <h4 className="font-semibold text-ink">
                {t.methodology.pilotTitle}
              </h4>
              <p className="mt-0.5">{t.methodology.pilotBody}</p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-hairline bg-surface p-5 lg:col-span-5">
          <h3 className="mb-3 text-sm font-semibold text-ink">
            {t.methodology.citationsTitle}
          </h3>
          <ul className="space-y-1.5 font-mono text-[11px] text-slate">
            {citations.map((c, idx) => (
              <li key={idx} className="leading-snug">
                [{idx + 1}] {c}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
