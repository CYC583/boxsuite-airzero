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
        ? "多目標模擬退火目標函數 J(B)（Box-Suite 最佳化）"
        : "Multi-Objective Simulated Annealing J(B) & K-Medoids Baseline",
      expr: "J(B) = Σ [ C_ship(o,B) + C_board(o,B) + C_void(o,B) + λ_ppwr·I(ESR>50%) + 5·m_board + 8·m_ldpe ]",
      note: isZh
        ? "參考 Singh & Ardjmand (2020) 與 Kandula et al. (2025)，以確定性 Mulberry32 種子於瀏覽器端平行求解帕累托最佳 K 箱組合。"
        : "Grounded in Singh & Ardjmand (2020) and Kandula et al. (2025); solved deterministically in-browser with Mulberry32 seeded Simulated Annealing.",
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
      badge: isZh ? "已生效" : "ACTIVE",
      urgent: false,
      detail: isZh
        ? "歐盟 Regulation (EU) 2025/40（PPWR）正式適用於全歐盟。"
        : "Regulation (EU) 2025/40 (PPWR) directly applicable across the EU.",
    },
    {
      date: "2026-12-21",
      badge: isZh ? "運費調整" : "RATE CHANGE",
      urgent: false,
      detail: isZh
        ? "UPS 2027 費率 2026-12-21 生效：平均調漲 5.9%，附加處理費（AHS）最低計費重量由 40 磅調為 50 磅。"
        : "UPS 2027 rates effective Dec 21, 2026: +5.9% on average; Additional Handling minimum billable weight 40 lb → 50 lb.",
    },
    {
      date: "2028-02-12",
      badge: isZh ? "計算細則" : "STANDARD",
      urgent: false,
      detail: isZh
        ? "歐盟執委會須於此日前通過空箱率計算方法（法定期限）。"
        : "Deadline for the Commission to adopt the empty-space ratio calculation method.",
    },
    {
      date: "2030-01-01",
      badge: isZh ? "全面強制" : "ENFORCED",
      urgent: false,
      detail: isZh
        ? "Art. 24：電商與運輸包裝 50% 空箱率上限開始適用（若計算細則較晚施行，則為細則生效後 36 個月）；以銷售包裝直接寄送者豁免。"
        : "Art. 24 50% empty-space cap applies to e-commerce & transport packaging (or 36 months after the methodology act, if later). Sales packaging shipped as-is is exempt.",
    },
  ];

  const citations = [
    "Regulation (EU) 2025/40 (PPWR) — Art. 10 & Art. 24 Empty Space Ratio",
    "US EPA Waste Reduction Model (WARM) Version 16 (Dec 2023)",
    "US EPA GHG Emission Factors Hub (2025/2026)",
    "FEFCO — The carbon footprint of corrugated packaging 2021 (15 July 2022)",
    "Plastics Europe — Eco-profile of Polyolefins: HDPE, LDPE, LLDPE, PP (January 2026)",
    "Eurostat ten00063 & env_waspac — EU packaging waste recycling and recovery, 2024 data",
    "DS Smith & Forbes Insights (2018) — The Empty Space Economy (190 measured e-commerce deliveries)",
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
        <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          {t.method.title}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate">
          {t.method.subtitle}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="studio-card p-6 lg:col-span-7">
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
                <div className="mt-2 overflow-x-auto rounded-xl border border-hairline bg-stone px-3.5 py-2.5 font-mono text-xs text-cobalt">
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
          <div className="studio-card p-6">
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

          <div className="studio-card p-6">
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
                      className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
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
        <div className="studio-card p-6 lg:col-span-7">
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

        <div className="studio-card p-6 lg:col-span-5">
          <h2 className="mb-3.5 text-sm font-semibold text-ink">
            {t.method.sourcesTitle}
          </h2>
          <ul className="space-y-2 font-mono text-[11px] text-slate">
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
    <div className="studio-card p-6" data-testid="ml-dim-card">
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
        const d = state.model.decisionLevel;
        const ci = (x: { mean: number; lo: number; hi: number }) =>
          `${pct(x.mean)} (95% CI ${pct(x.lo)}–${pct(x.hi)})`;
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
            <div className="overflow-x-auto lg:col-span-7">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-hairline text-[11px] text-steel">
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
              <p className="mt-2 text-[11px] leading-relaxed text-steel">
                {isZh
                  ? `k（5–60）、立方根縮放與商品頁特徵權重（0 = 只用重量），都在獨立驗證集（${m.validationSkus.toLocaleString()} SKU）上選出；測試集 ${m.testSkusTotal.toLocaleString()} SKU 只評一次，其中 ${m.testSkusWithStockBox.toLocaleString()} 個有庫存箱裝得下。Olist 尺寸是賣家申報的包裝尺寸；名稱與描述是葡萄牙文，套用到英文商店有領域差異。`
                  : `k (5–60), cube-root scaling and the listing-feature weight (0 = weight only) were chosen on a separate validation split (${m.validationSkus.toLocaleString()} SKUs); the ${m.testSkusTotal.toLocaleString()} test SKUs were scored once (${m.testSkusWithStockBox.toLocaleString()} fit some stock box). Olist dims are seller-declared package dims, and its names and descriptions are Portuguese — a domain shift for English-language shops.`}
              </p>
              <div className="mt-3 rounded-xl border border-hairline-strong bg-sheet p-3 text-[11px] leading-relaxed text-ink">
                <span className="font-semibold">
                  {isZh ? "分割式 Conformal 校準（誠實的負面結果）：" : "Split-conformal calibration (an honest negative result): "}
                </span>
                {isZh
                  ? `要讓 ${Math.round((1 - m.conformal.alpha) * 100)}% 的真實商品裝得進預估尺寸，每邊需放大 ×${m.conformal.scale.toFixed(2)}（測試集覆蓋率 ${pct(m.conformal.testCoverage)}；${m.conformal.perCategory.categories} 個主要類別介於 ${pct(m.conformal.perCategory.minCoverage)}–${pct(m.conformal.perCategory.maxCoverage)}）。放大後有 ${pct(m.noBoxRate.knnConformal)} 的商品超過所有庫存箱。光靠這些資訊無法保證單件裝得下，所以 BoxSuite 只用預估值規劃箱組，並提醒打包前實測。`
                  : `Guaranteeing that ${Math.round((1 - m.conformal.alpha) * 100)}% of real items fit inside the estimate needs every side scaled ×${m.conformal.scale.toFixed(2)} (test coverage ${pct(m.conformal.testCoverage)}; ${pct(m.conformal.perCategory.minCoverage)}–${pct(m.conformal.perCategory.maxCoverage)} across ${m.conformal.perCategory.categories} large categories), and ${pct(m.noBoxRate.knnConformal)} of scaled estimates then exceed every stock box. These inputs alone cannot guarantee a single item fits, so BoxSuite uses estimates only to plan the box set and asks you to measure before packing.`}
              </div>
            </div>
            {d && (
              <div className="rounded-xl border border-hairline bg-stone p-4 lg:col-span-5">
                <div className="font-mono text-[10px] font-semibold tracking-wider text-cobalt uppercase">
                  {isZh ? "決策層驗證：不量尺寸也能設計箱組嗎？" : "Decision-level test: design a box set without measuring?"}
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate">
                  {isZh
                    ? `${d.folds} 組互不重疊、隨機抽樣的保留訂單（每組 ${d.ordersPerFold} 筆，SKU 不在訓練集中）。用預估尺寸設計 6 款箱組，再用真實尺寸評分，與用真實尺寸設計的箱組比較：`
                    : `${d.folds} disjoint random folds of ${d.ordersPerFold} held-out orders (their SKUs removed from training). A 6-box set designed from estimated dims, scored on true dims, vs. one designed from true dims:`}
                </p>
                <dl className="mt-2.5 space-y-2 text-xs">
                  <div>
                    <dt className="text-slate">{isZh ? "保留的減廢效果（使用中的模型）" : "Waste saving kept (served model)"}</dt>
                    <dd className="font-mono font-semibold text-sage tabular-nums">{ci(d.knnWasteSavingRecovered)}</dd>
                  </div>
                  <div>
                    <dt className="text-slate">{isZh ? "保留的減廢效果（類別中位數）" : "Waste saving kept (category median)"}</dt>
                    <dd className="font-mono text-ink tabular-nums">{ci(d.categoryMedianWasteSavingRecovered)}</dd>
                  </div>
                  <div>
                    <dt className="text-slate">{isZh ? "與類別中位數的成對差異" : "Paired difference vs. category median"}</dt>
                    <dd className="font-mono text-ink tabular-nums">{ci(d.knnMinusCategoryMedian)}</dd>
                  </div>
                  <div>
                    <dt className="text-slate">{isZh ? "與只用重量 kNN 的成對差異" : "Paired difference vs. weight-only kNN"}</dt>
                    <dd className="font-mono text-ink tabular-nums">{ci(d.knnMinusWeightOnly)}</dd>
                  </div>
                </dl>
                <p className="mt-2.5 text-[11px] leading-relaxed text-steel">
                  {isZh
                    ? `抽樣池是全部訂單（多數為單件）。對類別中位數的優勢在 95% 下顯著；與只用重量的 kNN 沒有可測量的差異——商品頁特徵讓單件選箱更準，但整組箱型本來就設計得不錯。設計與對照箱組都以材料為目標最佳化，和評分的量一致。各組訓練資料大多重疊，區間略為樂觀。`
                    : `Folds are drawn from all orders (mostly single items). The gain over the category median is significant at 95%; there is no measurable difference from weight-only kNN — listing features make single-item box choice more accurate, but the box set was already well designed. Both the design and the comparison box set are optimised on materials, the quantity scored. Folds share most of their training data, so intervals are somewhat optimistic.`}
                </p>
                {state.model.decisionLevelMultiOnly && (
                  <p className="mt-2 rounded-lg border border-hairline bg-sheet p-2.5 text-[11px] leading-relaxed text-ink">
                    {isZh
                      ? `只用多件訂單（較難，${state.model.decisionLevelMultiOnly.folds} 組）：保留 ${ci(state.model.decisionLevelMultiOnly.knnWasteSavingRecovered)}，只用重量 ${pct(state.model.decisionLevelMultiOnly.weightOnlyWasteSavingRecovered.mean)}，類別中位數 ${pct(state.model.decisionLevelMultiOnly.categoryMedianWasteSavingRecovered.mean)}；與類別中位數的差異 ${ci(state.model.decisionLevelMultiOnly.knnMinusCategoryMedian)}，${state.model.decisionLevelMultiOnly.knnMinusCategoryMedian.lo > 0 ? "下限剛好高於 0，屬邊緣顯著" : "不顯著"}。`
                      : `Multi-item orders only (harder, ${state.model.decisionLevelMultiOnly.folds} folds): kept ${ci(state.model.decisionLevelMultiOnly.knnWasteSavingRecovered)}; weight only ${pct(state.model.decisionLevelMultiOnly.weightOnlyWasteSavingRecovered.mean)}, category median ${pct(state.model.decisionLevelMultiOnly.categoryMedianWasteSavingRecovered.mean)}; difference vs. category median ${ci(state.model.decisionLevelMultiOnly.knnMinusCategoryMedian)} — ${state.model.decisionLevelMultiOnly.knnMinusCategoryMedian.lo > 0 ? "borderline: the lower bound is just above 0" : "not significant"}.`}
                  </p>
                )}
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
}

