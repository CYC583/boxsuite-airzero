"use client";

import React from "react";
import { BookOpen, Calendar, Database, ShieldAlert, Sparkles } from "lucide-react";
import type { DimModel } from "@/engine/dimensionPredictor";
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
        : "US EPA WARM v16 (materials)",
      expr: "Board avoided: 2.44 MTCO₂e/short ton (−3.14 recycled − −5.58 source reduction; 5.76 if it would have been landfilled)  |  LDPE film: 1.82",
      note: isZh
        ? "少用一個紙箱的效益 = 這個箱子原本的處理方式 − 源頭減量。保守假設它原本會被回收（2.44），若原本會被掩埋則為 5.76。WARM v16 標示 LDPE 緩衝膜回收不可行（NA）。貨運減碳（每車英里 1.309 kg）只當上限估計，不計入主數字。"
        : "Avoiding a box saves the difference between its end of life and source reduction. We assume it would have been recycled (2.44); if landfilled, 5.76. WARM v16 marks LDPE film recycling as NA. Freight (1.309 kg/truck-mile) is an upper-bound side estimate, not in the headline.",
    },
    {
      name: isZh
        ? "歐盟模式減碳係數（FEFCO／Plastics Europe）"
        : "EU mode factors (FEFCO / Plastics Europe)",
      expr: "Board: 0.491 kg CO₂e/kg (FEFCO 2021, cradle-to-grave)  |  LDPE resin: 2.16 kg CO₂e/kg (Plastics Europe 2026, cradle-to-gate)",
      note: isZh
        ? "歐盟模式不用 WARM，改用歐洲資料：FEFCO 2021 瓦楞包材碳足跡 491 kg CO₂e／噸（閉環回收，含生物源排放與吸存；只算化石排放為 669），以及 Plastics Europe 2026 年 1 月的 LDPE 樹脂 eco-profile。LDPE 的吹膜加工與廢棄階段未計入（我們找不到可引用的歐盟每公斤廢棄係數），所以塑膠數字可能偏低（推論）。參考：Eurostat 2024 年歐盟紙類包材回收率 85.7%、塑膠包材 42.3%，塑膠包材有 31.6% 進能源回收。兩套方法不同，歐盟與美國數字不宜直接比較。"
        : "EU mode replaces WARM with European data: FEFCO's 2021 corrugated footprint, 491 kg CO₂e/t (closed-loop recycling, including biogenic emissions and removals; fossil alone is 669), and Plastics Europe's January 2026 LDPE resin eco-profile. LDPE film extrusion and end of life are not included (we found no EU per-kg end-of-life factor we could cite), so the plastic figure is likely low (our inference). Context: Eurostat 2024 recycles 85.7% of EU paper & cardboard packaging and 42.3% of plastic packaging; 31.6% of plastic packaging goes to energy recovery. The two methods differ, so EU and US figures should not be compared directly.",
    },
    {
      name: isZh
        ? "選箱目標函數 J(B) 與搜尋（Box-Suite 最佳化）"
        : "Box-set objective J(B) and search",
      expr: "J(B) = Σ_o min_{b∈B} [ C(o,b)† + 2.5·I(empty > 50%) + 5·m_board + 8·m_ldpe ]   († US mode only: shipping + packaging $)",
      note: isZh
        ? "每筆訂單單獨以 3D 裝進每個候選箱，算出成本表；一個加權目標，不是 Pareto 搜尋。搜尋：逐一加入讓 J 降最多的尺寸（greedy forward selection），再做「一換一」交換直到沒有交換能降低 J（局部搜尋）；4 款以內會再窮舉所有組合，得到 J 的精確最佳解；全程確定性。6 款時，我們在 10,000 筆訂單的基準測試上窮舉所有組合（美國模式 169,911 組、歐盟模式 98,280 組），確認「逐一加入＋交換」已達最佳解。最多用 10,000 筆訂單設計，再用全部訂單重算結果。問題設定參考 Singh & Ardjmand (2020) 與 Kandula et al. (2025)。比箱子輕主要靠「用自己的訂單做 3D 試裝來選尺寸」，不是靠權重：同一個搜尋只算包材重量，6–12 款時還輕 0.1–1.9%；預設權重用這一點重量換來：多數款數下塑膠更少、更多訂單在 50% 上限內，美國模式運費也更低。"
        : "Every order is packed in 3D alone in every candidate box to build a cost table; one weighted objective, not a Pareto search. Search: add the size that lowers J most (greedy forward selection), then swap one chosen size for another until no swap lowers J (local search); for sets of up to 4 sizes every combination is then checked, so the result is the exact optimum of J; fully deterministic. At 6 sizes an exhaustive check on the 10,000-order benchmark (169,911 sets in US mode, 98,280 in EU mode) confirms that greedy + swaps reaches the optimum. Designed on up to 10,000 orders, then re-scored on every order. Problem framing after Singh & Ardjmand (2020) and Kandula et al. (2025). The mass saving comes from choosing sizes by packing your own orders in 3D, not from the weights: the same search on packaging mass alone is 0.1–1.9% lighter at 6–12 sizes; the default weights trade that, at most sizes, for less film and more orders within the 50% cap, and in US mode for cheaper shipping.",
    },
    {
      name: isZh
        ? "摔落運動學示意（46/76/91/122 cm）"
        : "Drop Kinematics Visualization (46/76/91/122 cm)",
      expr: "v₀ = √(2gh) [3.00–4.89 m/s]  |  E_k = ½mv₀² (J)  |  J = mv₀ (N·s)  |  6-pass Gauss-Seidel MTV => 0 overlap",
      note: isZh
        ? "逐幀（dt=0.02s）計算撞擊速度、動能、壁面反彈、商品間 3D AABB 碰撞與質心偏移，用來看「箱內留空多少、商品會怎麼晃」。沒有緩衝材料模型，不預測破損；實際破損要在試點中用實體摔箱量測。"
        : "Integrates impact velocity, kinetic energy, sub-stepped wall restitution, pairwise AABB separation and the moving center of gravity frame by frame (dt = 0.02 s) to show how items move in the void. There is no cushioning model and it does not predict breakage; that is measured with physical drops in a pilot.",
    },
    {
      name: isZh
        ? "8×8 單應性透視校正矩陣 H（Snap-to-3D 零 API 視覺）"
        : "8×8 Direct Linear Transform (DLT) Projective Homography",
      expr: "u = (h₀x + h₁y + h₂)/(h₆x + h₇y + 1),  v = (h₃x + h₄y + h₅)/(h₆x + h₇y + 1)  |  ISO 216 A4 = 297×210 mm",
      note: isZh
        ? "純 TypeScript 部分主元高斯消去法求解 3×3 單應性矩陣，單元測試實測重投影誤差 < 0.01 mm，零外部視覺 API。"
        : "Pure TypeScript Gaussian Elimination with partial pivoting solving exact 3×3 homography; unit-tested < 0.01 mm reprojection error, zero cloud API.",
    },
    {
      name: isZh
        ? "幾何複查（重疊、超出箱外、底面支撐）"
        : "Geometry Re-check (overlap, outside the box, base support)",
      expr: "∀ i≠j: AABBᵢ ∩ AABBⱼ = ∅  |  AABBᵢ ⊆ box interior  |  base contact ≥ 60%",
      note: isZh
        ? "用獨立於裝箱器的程式重新檢查每一箱：商品兩兩不重疊、都在箱內、底面至少 60% 有支撐。介面上檢查本次的前 25 單；npm run benchmark 檢查全部 1 萬單。這只是程式自我檢查，不是第三方驗證。"
        : "A checker separate from the packer re-tests every box: no two items overlap, every item is inside the box, and at least 60% of each item's base is supported. The UI checks the first 25 orders of the run; npm run benchmark checks all 10,000. This is a self-check by our code, not third-party verification.",
    },
  ];

  const timeline = [
    {
      date: "2026-08-12",
      badge: isZh ? "已生效" : "In force",
      urgent: false,
      detail: isZh
        ? "歐盟 Regulation (EU) 2025/40（PPWR）正式適用於全歐盟。"
        : "Regulation (EU) 2025/40 (PPWR) directly applicable across the EU.",
    },
    {
      date: "2026-12-21",
      badge: isZh ? "運費調整" : "Rate change",
      urgent: false,
      detail: isZh
        ? "UPS 2027 費率 2026-12-21 生效：平均調漲 5.9%，附加處理費（AHS）最低計費重量由 40 磅調為 50 磅。"
        : "UPS 2027 rates effective Dec 21, 2026: +5.9% on average; Additional Handling minimum billable weight 40 lb → 50 lb.",
    },
    {
      date: "2028-02-12",
      badge: isZh ? "計算細則期限" : "Method due",
      urgent: false,
      detail: isZh
        ? "歐盟執委會須於此日前通過空箱率計算方法（法定期限）。"
        : "Deadline for the Commission to adopt the empty-space ratio calculation method.",
    },
    {
      date: "2030-01-01",
      badge: isZh ? "最早適用日" : "Earliest start",
      urgent: false,
      detail: isZh
        ? "Art. 24：電商與運輸包裝 50% 空箱率上限開始適用（若計算細則較晚施行，則為細則生效後 36 個月）；以銷售包裝直接寄送者豁免。"
        : "Art. 24 50% empty-space cap applies to e-commerce & transport packaging (or 36 months after the methodology act, if later). Sales packaging shipped as-is is exempt.",
    },
  ];

  // Same list as the Devpost "Sources" section, so the app and the write-up cite the same things
  const citations: Array<{ label: string; href?: string }> = [
    { label: "Regulation (EU) 2025/40 (PPWR), Art. 10 & Art. 24 (empty space ratio)", href: "https://eur-lex.europa.eu/eli/reg/2025/40/oj" },
    { label: "Olist Brazilian E-Commerce Public Dataset", href: "https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce" },
    { label: "US EPA Waste Reduction Model (WARM) v16", href: "https://www.epa.gov/waste-reduction-model" },
    { label: "US EPA GHG Emission Factors Hub", href: "https://www.epa.gov/climateleadership/ghg-emission-factors-hub" },
    { label: "FEFCO, The carbon footprint of corrugated packaging 2021 (15 July 2022)", href: "https://www.fefco.org/sites/default/files/files/The%20carbon%20footprint%20of%20corrugated%20packaging%202021.pdf" },
    { label: "Plastics Europe, Eco-profile of Polyolefins (January 2026)", href: "https://plasticseurope.org/?p=263" },
    { label: "Eurostat ten00063: packaging waste recycling rates (2024 data)", href: "https://ec.europa.eu/eurostat/databrowser/view/ten00063/default/table" },
    { label: "DS Smith & Forbes Insights (2018): 190 measured e-commerce deliveries", href: "https://www.dssmith.com/contentassets/e2ffc8d49a734fe48f0ff43b5814e175/dssp-livre-blanc-empty-space-fr.pdf" },
    { label: "Singh & Ardjmand (2020), carton set optimization at DHL (Supply Chain Dive summary)", href: "https://www.supplychaindive.com/news/dhl-carton-utilization-set-optimization-research-warehouse-box-shipping-cost-ecommerce-order/593164/" },
    { label: "Kandula, Roy & Akartunali (2025), Production & Operations Management" },
    { label: "Pregis PRO PAK'R 200×130 mm air-pillow film specifications", href: "https://uk.pregis.com/globalassets/resources/eu/airspeed/pro-pakr/films/200x130-ld-2.3/pro-pakr-200x130-ld-2.3-en.pdf" },
    { label: "USPS Postal Bulletin 22705 (139 DIM divisor, July 2026)", href: "https://about.usps.com/postal-bulletin/2026/pb22705/html/updt_001.htm" },
    { label: "UPS 2027 rates, effective Dec 21, 2026", href: "https://www.logisticsmgmt.com/article/ups_announces_5.9_average_rate_increase_for_2027_effective_december_21" },
    { label: "Uline box prices (plain vs. multi-depth)", href: "https://www.uline.com/Product/Detail/S-4120" },
    { label: "US BLS OEWS May 2025, Packers and Packagers, Hand (53-7064)", href: "https://www.bls.gov/oes/" },
    { label: "Packwire custom shipping boxes (price at 500 units)", href: "https://www.packwire.com/custom-shipping-boxes" },
  ];

  return (
    <div className="space-y-6">
      <div className="max-w-3xl">
        <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          {t.method.title}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate">
          {t.method.subtitle}
        </p>
        <nav aria-label={isZh ? "本頁目錄" : "On this page"} className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm" data-testid="method-toc">
          {[
            { href: "#m-formulas", label: t.method.formulasTitle },
            { href: "#m-data", label: t.method.datasetTitle },
            { href: "#m-deadlines", label: t.method.timelineTitle },
            { href: "#m-ml", label: isZh ? "機器學習尺寸預估" : "ML size estimator" },
            { href: "#m-limits", label: t.method.limitsTitle },
            { href: "#m-sources", label: t.method.sourcesTitle },
          ].map((x) => (
            <a key={x.href} href={x.href} className="inline-flex min-h-11 items-center font-medium text-cobalt underline underline-offset-2 sm:min-h-[28px]">
              {x.label}
            </a>
          ))}
        </nav>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div id="m-formulas" className="studio-card scroll-mt-28 p-6 lg:col-span-7">
          <div className="mb-4 flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-cobalt" />
            <h2 className="text-sm font-semibold text-ink">
              {t.method.formulasTitle}
            </h2>
          </div>
          <div className="divide-y divide-hairline">
            {formulas.map((f) => (
              <div key={f.name} className="py-4 first:pt-0 last:pb-0">
                <div className="text-xs font-semibold text-ink">{f.name}</div>
                <div
                  tabIndex={0}
                  role="region"
                  aria-label={f.name}
                  className="mt-2 overflow-x-auto rounded-xl border border-hairline bg-stone px-3.5 py-2.5 font-mono text-xs text-cobalt">
                  {f.expr}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate">
                  {f.note}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-6 lg:col-span-5">
          <div id="m-data" className="studio-card scroll-mt-28 p-6">
            <div className="mb-3.5 flex items-center gap-2">
              <Database className="h-4 w-4 text-cobalt" />
              <h2 className="text-sm font-semibold text-ink">
                {t.method.datasetTitle}
              </h2>
            </div>
            {cleaningReport ? (
              <dl className="space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate">{t.method.rawProducts}</dt>
                  <dd className="font-mono text-ink tabular-nums">
                    {cleaningReport.rawProducts.toLocaleString()}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate">{t.method.validProducts}</dt>
                  <dd className="font-mono font-medium text-sage tabular-nums">
                    {cleaningReport.validProducts.toLocaleString()}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate">{t.method.rawRows}</dt>
                  <dd className="font-mono text-ink tabular-nums">
                    {cleaningReport.rawOrderItemRows.toLocaleString()}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate">{t.method.validOrders}</dt>
                  <dd className="font-mono font-semibold text-ink tabular-nums">
                    {cleaningReport.totalValidUniqueOrders.toLocaleString()}
                  </dd>
                </div>
                <div className="flex justify-between border-t border-hairline pt-2.5">
                  <dt className="text-slate">{t.method.multiOrders}</dt>
                  <dd className="font-mono font-semibold text-cobalt tabular-nums">
                    {cleaningReport.totalValidMultiItemOrders.toLocaleString()}{" "}
                    ({cleaningReport.multiItemSharePct}%)
                  </dd>
                </div>
              </dl>
            ) : (
              <div className="h-24 animate-pulse rounded-xl bg-mist" />
            )}
          </div>

          <div id="m-deadlines" className="studio-card scroll-mt-28 p-6">
            <div className="mb-3.5 flex items-center gap-2">
              <Calendar className="h-4 w-4 text-cobalt" />
              <h2 className="text-sm font-semibold text-ink">
                {t.method.timelineTitle}
              </h2>
            </div>
            <div className="space-y-3.5">
              {timeline.map((item) => (
                <div
                  key={item.date}
                  className="border-l-2 border-hairline pl-3.5"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-ink">
                      {item.date}
                    </span>
                    <span
                      className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${
                        item.urgent
                          ? "bg-coral-soft text-coral"
                          : "bg-sage-soft text-sage"
                      }`}
                    >
                      {item.badge}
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

      <DimModelCard isZh={isZh} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div id="m-limits" className="studio-card scroll-mt-28 p-6 lg:col-span-7">
          <div className="mb-3.5 flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-coral" />
            <h2 className="text-sm font-semibold text-ink">
              {t.method.limitsTitle}
            </h2>
          </div>
          <div className="space-y-3.5 text-xs leading-relaxed text-slate">
            <div>
              <h3 className="font-semibold text-ink">
                {t.method.limit1Title}
              </h3>
              <p className="mt-0.5">{t.method.limit1Body}</p>
            </div>
            <div>
              <h3 className="font-semibold text-ink">
                {t.method.limit2Title}
              </h3>
              <p className="mt-0.5">{t.method.limit2Body}</p>
            </div>
            <div>
              <h3 className="font-semibold text-ink">
                {t.method.limit3Title}
              </h3>
              <p className="mt-0.5">{t.method.limit3Body}</p>
            </div>
            <div className="rounded-xl border border-hairline bg-stone p-3.5">
              <h3 className="font-semibold text-ink">
                {t.method.pilotTitle}
              </h3>
              <p className="mt-0.5">{t.method.pilotBody}</p>
            </div>
          </div>
        </div>

        <div id="m-sources" className="studio-card scroll-mt-28 p-6 lg:col-span-5">
          <h2 className="mb-3.5 text-sm font-semibold text-ink">
            {t.method.sourcesTitle}
          </h2>
          <ol className="text-xs leading-relaxed text-slate sm:space-y-2">
            {citations.map((c, idx) => (
              <li key={c.label} className="flex gap-2">
                <span className="py-3 font-mono text-steel tabular-nums sm:py-0.5">[{idx + 1}]</span>
                {c.href ? (
                  <a
                    href={c.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block py-3 text-ink underline decoration-hairline-strong underline-offset-2 hover:text-cobalt hover:decoration-cobalt sm:py-0.5"
                  >
                    {c.label}
                  </a>
                ) : (
                  <span>{c.label}</span>
                )}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}

/** Hold-out evaluation of the ML SKU dimension predictor, read from the served model file */
function DimModelCard({ isZh }: { isZh: boolean }) {
  const [state, setState] = React.useState<
    { status: "loading" } | { status: "error" } | { status: "ready"; model: DimModel }
  >({ status: "loading" });

  React.useEffect(() => {
    let alive = true;
    fetch("/data/dim-model.json")
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<DimModel>;
      })
      .then((model) => alive && setState({ status: "ready", model }))
      .catch((err) => {
        console.warn("Dimension model metrics failed to load:", err);
        if (alive) setState({ status: "error" });
      });
    return () => {
      alive = false;
    };
  }, []);

  const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

  return (
    <div id="m-ml" className="studio-card scroll-mt-28 p-6" data-testid="ml-dim-card">
      <div className="mb-1 flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-cobalt" />
        <h2 className="text-sm font-semibold text-ink">
          {isZh
            ? "機器學習：從類別、重量與商品頁特徵預估尺寸（保留集驗證）"
            : "Machine Learning: Predicting SKU Dimensions from Category, Weight and Listing Features (Hold-out)"}
        </h2>
      </div>
      <p className="mb-4 max-w-3xl text-xs leading-relaxed text-slate">
        {isZh
          ? "小商家通常知道每件商品的類別與運送重量，卻沒量過長寬高。我們用 Olist 真實商品訓練類別條件化的 kNN 回歸：距離用對數重量，再加上 Shopify 商品匯出也有的三個商品頁特徵（名稱長度、描述長度、照片數，與幣別無關），依重量立方根縮放（可調選項）。以商品群組（類別＋重量＋尺寸）雜湊切出 20% 從未見過的商品做測試，並與只用重量的 kNN 及兩個簡單基準比較。"
          : "Small merchants know each product's category and shipping weight but rarely its L×W×H. We train a category-conditioned kNN regressor on real Olist products: distance on log weight plus three currency-free listing features a Shopify products export also has (name length, description length, photo count), with cube-root weight scaling as a tuned option. 20% of product groups (category + weight + dims) are held out by hash; we compare against weight-only kNN and two naive baselines."}
      </p>
      {state.status === "loading" && <div className="h-32 animate-pulse rounded-xl bg-mist" />}
      {state.status === "error" && (
        <p className="text-xs text-coral">
          {isZh ? "模型評估資料載入失敗，請重新整理。" : "Could not load model metrics — please reload."}
        </p>
      )}
      {state.status === "ready" && state.model.metrics && (() => {
        const m = state.model.metrics;
        const d = state.model.measureFirst;
        const pp = (x: number) => `${x >= 0 ? "+" : "−"}${Math.abs(x * 100).toFixed(1)} pp`;
        const gainCi = (x: { mean: number; lo: number; hi: number }) =>
          `${pp(x.mean)} (95% CI ${pp(x.lo)} ${isZh ? "到" : "to"} ${pp(x.hi)})`;
        const top5 = d?.measured.find((x) => x.n === 5);
        const rows = [
          { key: "globalMedian" as const, label: isZh ? "全體中位數（基準）" : "Global median (baseline)" },
          { key: "categoryMedian" as const, label: isZh ? "類別中位數（基準）" : "Category median (baseline)" },
          { key: "knn" as const, label: isZh ? `kNN，只用重量（k = ${m.weightOnly.k}）` : `kNN, weight only (k = ${m.weightOnly.k})` },
          {
            key: "knnFeatures" as const,
            label: isZh
              ? `kNN＋商品頁特徵（k = ${m.selectedK}，使用中）`
              : `kNN + listing features (k = ${m.selectedK}, served)`,
          },
        ];
        return (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div
              className="scroll-x-hint overflow-x-auto lg:col-span-7"
              tabIndex={0}
              role="region"
              aria-label={isZh ? "各模型的保留集結果" : "Held-out results by model"}
            >
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-hairline text-xs text-steel">
                    <th className="py-2 pr-3 font-medium">{isZh ? `模型（測試 ${m.testSkusWithStockBox.toLocaleString()} SKU）` : `Model (${m.testSkusWithStockBox.toLocaleString()} test SKUs)`}</th>
                    <th className="py-2 pr-3 font-medium">{isZh ? "體積誤差中位數" : "Median volume error"}</th>
                    <th className="py-2 pr-3 font-medium">{isZh ? "選到同一個箱" : "Same box chosen"}</th>
                    <th className="py-2 font-medium">{isZh ? "箱子太小" : "Box too small"}</th>
                  </tr>
                </thead>
                <tbody className="font-mono tabular-nums">
                  {rows.map((r) => (
                    <tr key={r.key} className="border-b border-hairline last:border-0">
                      <td className="py-2 pr-3 font-sans text-ink">{r.label}</td>
                      <td className={`py-2 pr-3 ${r.key === "knnFeatures" ? "font-semibold text-sage" : "text-ink"}`}>×{m.medianVolumeErrorFactor[r.key].toFixed(2)}</td>
                      <td className="py-2 pr-3 text-ink">{pct(m.sameBoxRate[r.key])}</td>
                      <td className="py-2 text-ink">{pct(m.undersizeRate[r.key])}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2 text-xs leading-relaxed text-steel">
                {isZh
                  ? `k（5–60）、立方根縮放與商品頁特徵權重（0 = 只用重量），都在獨立驗證集（${m.validationSkus.toLocaleString()} SKU）上選出；測試集 ${m.testSkusTotal.toLocaleString()} SKU 只評一次，其中 ${m.testSkusWithStockBox.toLocaleString()} 個有庫存箱裝得下。Olist 尺寸是賣家申報的包裝尺寸；名稱與描述是葡萄牙文，套用到英文商店有領域差異。`
                  : `k (5–60), cube-root scaling and the listing-feature weight (0 = weight only) were chosen on a separate validation split (${m.validationSkus.toLocaleString()} SKUs); the ${m.testSkusTotal.toLocaleString()} test SKUs were scored once (${m.testSkusWithStockBox.toLocaleString()} fit some stock box). Olist dims are seller-declared package dims, and its names and descriptions are Portuguese — a domain shift for English-language shops.`}
              </p>
              <div className="mt-3 border-l-2 border-hairline-strong pl-3 text-xs leading-relaxed text-ink">
                <span className="font-semibold">
                  {isZh ? "分割式 Conformal 校準（誠實的負面結果）：" : "Split-conformal calibration (an honest negative result): "}
                </span>
                {isZh
                  ? `要讓 ${Math.round((1 - m.conformal.alpha) * 100)}% 的真實商品裝得進預估尺寸，每邊需放大 ×${m.conformal.scale.toFixed(2)}（測試集覆蓋率 ${pct(m.conformal.testCoverage)}；${m.conformal.perCategory.categories} 個主要類別介於 ${pct(m.conformal.perCategory.minCoverage)}–${pct(m.conformal.perCategory.maxCoverage)}）。放大後有 ${pct(m.noBoxRate.knnConformal)} 的商品超過所有庫存箱。光靠這些資訊無法保證單件裝得下，所以 BoxSuite 只用預估值規劃箱組，並提醒打包前實測。`
                  : `Guaranteeing that ${Math.round((1 - m.conformal.alpha) * 100)}% of real items fit inside the estimate needs every side scaled ×${m.conformal.scale.toFixed(2)} (test coverage ${pct(m.conformal.testCoverage)}; ${pct(m.conformal.perCategory.minCoverage)}–${pct(m.conformal.perCategory.maxCoverage)} across ${m.conformal.perCategory.categories} large categories), and ${pct(m.noBoxRate.knnConformal)} of scaled estimates then exceed every stock box. These inputs alone cannot guarantee a single item fits, so BoxSuite uses estimates only to plan the box set and asks you to measure before packing.`}
              </div>
            </div>
            {d && top5 && (
              <div className="border-t border-hairline pt-5 lg:col-span-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6" data-testid="ml-measure-first">
                <div className="text-sm font-semibold text-ink">
                  {isZh ? "決策層驗證：一家店要量幾件商品？" : "Decision-level test: how many products must a shop measure?"}
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate">
                  {isZh
                    ? `${d.shops} 家最大的 Olist 賣家，每家的商品都從訓練資料移除。用前半段訂單設計 ${d.boxSizes} 款箱組，用後半段的真實尺寸評分；保留率 = 平均節省 ÷ 每件商品都實測時的平均節省（每家中位數 ${d.medianSkus} 個商品）。`
                    : `${d.shops} largest Olist sellers, each one's products removed from training. A ${d.boxSizes}-size set is designed on the earlier half of its orders and scored on the later half's true dims; kept = mean saving ÷ mean saving with every product measured (median ${d.medianSkus} products per shop).`}
                </p>
                <p className="mt-2.5 text-xs text-steel">
                  {isZh ? "保留率，依其餘商品的尺寸怎麼估：" : "Kept, by how the rest of the products are sized:"}
                </p>
                <div
                  className="mt-1 overflow-x-auto"
                  tabIndex={0}
                  role="region"
                  aria-label={isZh ? "量幾件商品的保留率" : "Saving kept by number of products measured"}
                >
                <table className="w-full min-w-[440px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-hairline text-xs text-steel">
                      <th className="py-1.5 pr-2 font-medium">{isZh ? "實測幾件（佔件數）" : "Measured (share of units)"}</th>
                      <th className="py-1.5 pr-2 font-medium">{isZh ? "模型" : "Model"}</th>
                      <th className="py-1.5 pr-2 font-medium">{isZh ? "抄最接近的已量商品" : "Nearest measured"}</th>
                      <th className="py-1.5 pr-2 font-medium">{isZh ? "類別中位數" : "Category median"}</th>
                      <th className="py-1.5 font-medium">{isZh ? "單一中位尺寸" : "One median size"}</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono tabular-nums">
                    <tr className="border-b border-hairline">
                      <td className="py-1.5 pr-2 font-sans text-ink">{isZh ? "0（都不量）" : "0 (none)"}</td>
                      <td className="py-1.5 pr-2 text-ink">{pct(d.kept.modelOnly)}</td>
                      <td className="py-1.5 pr-2 text-steel">—</td>
                      <td className="py-1.5 pr-2 text-steel">—</td>
                      <td className="py-1.5 text-ink">{pct(d.kept.globalMedian)}</td>
                    </tr>
                    {d.measured.map((x) => (
                      <tr key={x.n} className="border-b border-hairline last:border-0">
                        <td className="py-1.5 pr-2 font-sans text-ink">
                          {x.n} ({pct(x.medianUnitShare)})
                        </td>
                        <td className={`py-1.5 pr-2 ${x.n === 5 ? "font-semibold text-sage" : "text-ink"}`}>{pct(x.keptRestModel)}</td>
                        <td className="py-1.5 pr-2 text-ink">{pct(x.keptRestNearestMeasured)}</td>
                        <td className="py-1.5 pr-2 text-ink">{pct(x.keptRestCategoryMedian)}</td>
                        <td className="py-1.5 text-ink">{pct(x.keptRestGlobalMedian)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
                <p className="mt-2.5 text-xs leading-relaxed text-ink">
                  {isZh
                    ? `量前 5 名、其餘用模型：保留 ${pct(top5.keptRestModel)}（佔全量測節省的比例）。和「其餘用單一中位尺寸」配對比較，包材節省率多 ${gainCi(top5.modelGain)}，${top5.modelGain.shopsBetter}/${d.shops} 家店變好。但兩個不用模型的簡單做法差不多一樣好：和「抄最接近的已量商品」比 ${gainCi(top5.vsNearestMeasured)}，和「類別中位數」比 ${gainCi(top5.vsCategoryMedian)}，都不顯著。真正有效的是先量暢銷品。`
                    : `Measure the top 5, model for the rest: ${pct(top5.keptRestModel)} of the full saving kept. Paired against one median size for the rest, the packaging saving is ${gainCi(top5.modelGain)} higher, better in ${top5.modelGain.shopsBetter} of ${d.shops} shops. Two rules with no model do about as well: vs. copying the nearest measured product ${gainCi(top5.vsNearestMeasured)}, vs. the category median ${gainCi(top5.vsCategoryMedian)}, neither significant. Measuring the best sellers is what does the work.`}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-steel">
                  {isZh
                    ? `誠實的限制：完全不量、只靠模型只保留 ${pct(d.kept.modelOnly)}，不比通用箱組（保留 ${pct(d.kept.genericSet)}）好（差異 ${gainCi(d.modelOnlyMinusGeneric)}），所以 BoxSuite 不建議這樣用。舊版的隨機抽樣測試（保留 96.7%）已撤回：那個測試裡，完全不估尺寸的箱組也能保留約 98%，分不出方法好壞。`
                    : `Honest limit: with nothing measured the model keeps ${pct(d.kept.modelOnly)}, no better than a generic set built from other shops' orders (${pct(d.kept.genericSet)} kept; difference ${gainCi(d.modelOnlyMinusGeneric)}), so BoxSuite does not recommend that. An earlier random-fold test (96.7% kept) is retracted: there a set designed with no size estimates kept about 98% too, so it could not tell methods apart.`}
                </p>
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
}

