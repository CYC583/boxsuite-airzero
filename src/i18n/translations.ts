export type Locale = "en" | "zh-TW";
export type StudioTab = "step1" | "step2" | "step3" | "method";

export interface Dictionary {
  brand: {
    name: string;
    tag: string;
  };
  steps: {
    step1: string;
    step2: string;
    step3: string;
    method: string;
  };
  step1: {
    headline: string;
    subhead: string;
    pickExample: string;
    presetHero: string;
    presetDiagonal: string;
    presetMultiDepth: string;
    replay: string;
    showBubbles: string;
    xrayBox: string;
    beforeTitle: string;
    beforeSub: string;
    afterTitle: string;
    afterSub: string;
    emptyAir: string;
    billedSize: string;
    billedWeight: string;
    estCost: string;
    euPass: string;
    euFail: string;
    diagonalTag: string;
    cutDownTag: string;
    dragTip: string;
    summaryStrip: string;
    nextCta: string;
  };
  step2: {
    title: string;
    subtitle: string;
    section1Title: string;
    section1Hint: string;
    datasetMulti3k: string;
    datasetMixed10k: string;
    uploadCsv: string;
    downloadTemplate: string;
    resetData: string;
    section2Title: string;
    boxCountLabel: string;
    boxCountHint: string;
    carrierLabel: string;
    benchmarkLine: string;
    benchmarkLineEu: string;
    advancedHintEu: string;
    kpiCo2SubEu: string;
    ghgTruckSubEu: string;
    colInnerEu: string;
    annualOrdersLabel: string;
    advancedToggle: string;
    advancedHint: string;
    tariffRuleLabel: string;
    legacy2024: string;
    current2026: string;
    paddingLabel: string;
    paddingUnit: string;
    boardGradeLabel: string;
    board32: string;
    board44: string;
    board48: string;
    dimSafeLabel: string;
    diagonalLabel: string;
    multiDepthLabel: string;
    splitLabel: string;
    sippLabel: string;
    mailerLabel: string;
    mailerPaper: string;
    mailerPoly: string;
    mailerDisabled: string;
    kpiWaste: string;
    kpiWasteDetail: string;
    kpiCo2: string;
    kpiCo2Sub: string;
    kpiMoney: string;
    kpiMoneyFloor: string;
    kpiEuRule: string;
    kpiBaseline: string;
    boxesTableTitle: string;
    boxesTableSub: string;
    colSku: string;
    colInner: string;
    colBilled: string;
    colUsage: string;
    colBoard: string;
    colCutFile: string;
    dxfBtn: string;
    splitNote: string;
    chartTitle: string;
    chartSub: string;
    chartX: string;
    chartWaste: string;
    chartEu: string;
    ghgTitle: string;
    ghgBoard: string;
    ghgPlastic: string;
    ghgTrucks: string;
    ghgTruckSub: string;
    nextCta: string;
    boardWord: string;
  };
  step3: {
    title: string;
    subtitle: string;
    titleEu: string;
    subtitleEu: string;
    length: string;
    width: string;
    height: string;
    weight: string;
    presetUsps: string;
    presetSmb: string;
    presetCube: string;
    presetUpsCliff: string;
    oldBoxTitle: string;
    oldBoxBadge: string;
    smartBoxTitle: string;
    smartBoxBadge: string;
    innerSize: string;
    realOuter: string;
    carrierBilled: string;
    billedVol: string;
    billedWt: string;
    cardboardArea: string;
    estShipping: string;
    uspsWarning: string;
    upsWarning: string;
    smartWin: string;
    blueprintTitle: string;
    blueprintSub: string;
    cutLine: string;
    foldLine: string;
    stackLimit: string;
    downloadDxf: string;
    exportsTitle: string;
    exportsSub: string;
    exportPassport: string;
    exportGuide: string;
    backToStep2: string;
  };
  method: {
    title: string;
    subtitle: string;
    formulasTitle: string;
    datasetTitle: string;
    timelineTitle: string;
    limitsTitle: string;
    limit1Title: string;
    limit1Body: string;
    limit2Title: string;
    limit2Body: string;
    limit3Title: string;
    limit3Body: string;
    pilotTitle: string;
    pilotBody: string;
    sourcesTitle: string;
    rawProducts: string;
    validProducts: string;
    rawRows: string;
    validOrders: string;
    multiOrders: string;
  };
  fallback3d: {
    title: string;
    body: string;
    retry: string;
  };
  errorPage: {
    title: string;
    body: string;
    retry: string;
  };
}

export const TRANSLATIONS: Record<Locale, Dictionary> = {
  en: {
    brand: {
      name: "BoxSuite",
      tag: "3D Packaging Studio",
    },
    steps: {
      step1: "See the Waste",
      step2: "Best Boxes",
      step3: "Check & Cut",
      method: "How We Calculate",
    },
    step1: {
      headline: "You are shipping air — and plastic to fill it.",
      subhead:
        "Most online stores ship small orders inside oversized boxes stuffed with plastic air pillows. Pick an example below to see the 3D difference in 3 seconds.",
      pickExample: "Try an example order:",
      presetHero: "3-Item Order (Big Waste Cut)",
      presetDiagonal: "15\" Long Tripod (Angled Fit)",
      presetMultiDepth: "Flat Books (Fold-Down Height)",
      replay: "Replay Packing",
      showBubbles: "Air Pillows",
      xrayBox: "See-Through Box",
      beforeTitle: "What Stores Use Today",
      beforeSub: "Standard stock box — mostly empty air & plastic fill",
      afterTitle: "Right-Sized by BoxSuite",
      afterSub: "Snug fit — less cardboard, less plastic, smaller billed size",
      emptyAir: "Empty Air Inside",
      billedSize: "Carrier Billed Size",
      billedWeight: "Billed Weight",
      estCost: "Est. Shipping",
      euPass: "EMPTY SPACE ≤50% (EU 2030 CAP)",
      euFail: "EMPTY SPACE >50% (EU 2030 CAP)",
      diagonalTag: "30° ANGLED FIT",
      cutDownTag: "HEIGHT FOLDED DOWN",
      dragTip: "Drag either 3D box to rotate · Scroll to zoom",
      summaryStrip:
        "Ready to test this on thousands of real store orders (or your own CSV)?",
      nextCta: "Step 2: Results on 10,000 Real Orders",
    },
    step2: {
      title: "Find the exact box sizes your shop should buy.",
      subtitle:
        "Choose a real public dataset below or upload your own order CSV. Everything calculates privately in your browser.",
      section1Title: "1. Choose Order Data",
      section1Hint: "Start with real Kaggle Olist orders or upload your own file",
      datasetMulti3k: "3,000 Real Multi-Item Orders",
      datasetMixed10k: "10,000 Real Store Orders",
      uploadCsv: "Upload Your CSV",
      downloadTemplate: "Sample CSV",
      resetData: "Back to Olist",
      section2Title: "2. Basic Setup",
      boxCountLabel: "How many box sizes to stock?",
      boxCountHint: "Fewer boxes save shelf space; more boxes cut wasted air",
      carrierLabel: "Shipping Carrier",
      benchmarkLine:
        "Benchmark, 10,000 real Olist orders, vs. 4 stock sizes with the same mailers and diagonal placement: packaging mass −13.5%, plastic air pillows −50% (pre-scored heights and smaller boxes together), orders within the 50% cap 7.2% → 25.4% (vs. 10 stock sizes: packaging mass −6.6%). Per shop (25 sellers, sizes chosen from earlier orders, scored on later ones), against 6 stock sizes, the median is −11.3% to −17.3%, depending on which 6.",
      benchmarkLineEu:
        "Benchmark, 10,000 real Olist orders, vs. 4 metric stock sizes with the same mailers and diagonal placement: packaging mass −11.1%, plastic air pillows −51% (pre-scored heights and smaller boxes together), orders within the 50% cap 7.2% → 27.3% (vs. 10 stock sizes: packaging mass −4.3%). Per shop (25 sellers, sizes chosen from earlier orders, scored on later ones), against 6 stock sizes, the median is −15.2% to −15.5%, depending on which 6.",
      advancedHintEu: "Fragile padding, mailers, cardboard grade & baseline boxes",
      kpiCo2SubEu: "EU factors: FEFCO 2021 board (cradle-to-grave), Plastics Europe 2026 LDPE resin (cradle-to-gate)",
      ghgTruckSubEu: "Upper-bound estimate with a US EPA truck factor; not in the headline",
      colInnerEu: "Inside Size (mm)",
      annualOrdersLabel: "Yearly Order Volume",
      advancedToggle: "Advanced Packaging Options",
      advancedHint: "Fragile padding, 2026/12/21 UPS rules, mailers & board grade",
      tariffRuleLabel: "Carrier Pricing Rule",
      legacy2024: "2024 Old Rules",
      current2026: "2026/12/21 New Rules",
      paddingLabel: "Extra Fragile Padding",
      paddingUnit: "cm / side",
      boardGradeLabel: "Cardboard Strength",
      board32: "32-ECT Standard Single-Wall",
      board44: "44-ECT Heavy Single-Wall",
      board48: "48-ECT Double-Wall",
      dimSafeLabel: "Shave Box Size to Avoid Carrier Round-Up (DIM-Safe)",
      diagonalLabel: "Angle Long Items Diagonally",
      multiDepthLabel: "Allow Cut-Down Multi-Depth Boxes",
      splitLabel: "Split Huge Orders into 2 Small Boxes",
      sippLabel: "Ship Sturdy Single Items in Own Box (SIPP)",
      mailerLabel: "Soft Clothes & Bags",
      mailerPaper: "Paper Mailer (curbside recyclable)",
      mailerPoly: "Thin Plastic Poly Mailer",
      mailerDisabled: "Cardboard Boxes Only",
      kpiWaste: "Packaging Avoided / Year",
      kpiWasteDetail: "Cardboard + plastic air pillows",
      kpiCo2: "CO₂e Avoided / Year",
      kpiCo2Sub: "US EPA WARM v16, materials only (US end-of-life factors)",
      kpiMoney: "Shipping + Packaging Saved (US rates)",
      kpiMoneyFloor: "Conservative floor",
      kpiEuRule: "Orders ≤50% Empty Space",
      kpiBaseline: "Before",
      boxesTableTitle: "Recommended Box Sizes to Order",
      boxesTableSub:
        "Order these sizes from your supplier, or click .DXF to download a ready-to-cut factory pattern.",
      colSku: "Box Size ID",
      colInner: "Inside Size (in)",
      colBilled: "Carrier Billed (in)",
      colUsage: "Orders Covered",
      colBoard: "Cardboard / Box",
      colCutFile: "Cut File",
      dxfBtn: "Get .DXF",
      splitNote:
        "* Percentages can add up to slightly over 100% when oversized orders are split into 2 smaller boxes.",
      chartTitle: "How Many Box Sizes Should You Stock?",
      chartSub: "By number of sizes stocked: packaging avoided per year, and the share of orders with ≤50% empty space",
      chartX: "Number of Box Sizes (K)",
      chartWaste: "Packaging saved per year (tonnes)",
      chartEu: "≤50% empty (%)",
      ghgTitle: "Where the CO₂ Savings Come From (t CO₂e / yr)",
      ghgBoard: "Less Cardboard Manufactured",
      ghgPlastic: "Fewer Plastic Air Pillows",
      ghgTrucks: "Fewer Delivery Truck Trips",
      ghgTruckSub: "Upper-bound estimate, not in the headline",
      nextCta: "Step 3: Check & Cut (download cut files)",
      boardWord: "cardboard",
    },
    step3: {
      title: "Check how carriers bill a box & download factory cut files.",
      titleEu: "Check any box against the 50% empty-space cap & download factory cut files.",
      subtitleEu:
        "Enter a box's inside size and what goes in it: see the empty-space ratio (all void fill counts as empty, PPWR Art. 24(3)), the cardboard it takes and the plastic needed to fill the void.",
      subtitle:
        "Suppliers sell boxes by Inside Size, but UPS, FedEx, and USPS scan Outside Size and round every fraction UP. That extra 0.375\" of cardboard wall bumps a 12×12×12\" box up to 13×13×13\".",
      length: "Box Length (in)",
      width: "Box Width (in)",
      height: "Box Height (in)",
      weight: "Package Weight (lb)",
      presetUsps: '12×12×12" (USPS Trap)',
      presetSmb: '12×10×8" (Common Box)',
      presetCube: '16×16×16" (Large Cube)',
      presetUpsCliff: '21×21×23" (UPS 50lb Penalty)',
      oldBoxTitle: "Standard Whole-Inch Box",
      oldBoxBadge: "Round-up penalty",
      smartBoxTitle: "BoxSuite Shaved-Down Size",
      smartBoxBadge: "less board",
      innerSize: "Inside Size",
      realOuter: "Real Outside Size (+wall)",
      carrierBilled: "What Carrier Bills You For",
      billedVol: "Billed Volume",
      billedWt: "Billed Weight",
      cardboardArea: "Flat Cardboard Needed",
      estShipping: "Est. Parcel Cost",
      uspsWarning: "Crosses 1,728 in³ USPS limit — billed by size instead of weight!",
      upsWarning: "Triggers UPS/FedEx Oversize fee + 50 lb minimum weight on Dec 21!",
      smartWin: "Stays just under the carrier's next rounding step, so nothing is rounded up.",
      blueprintTitle: "1:1 Flat Cardboard Cut Blueprint (FEFCO 0201)",
      blueprintSub:
        "Send this .DXF file directly to any box factory. Red solid lines = cut, blue dashed lines = fold.",
      cutLine: "Cut Line (Solid)",
      foldLine: "Fold Line (Dashed)",
      stackLimit: "Safe Warehouse Stack Load",
      downloadDxf: "Download 1:1 Factory .DXF Cut File",
      exportsTitle: "Empty-Space Self-Check & Warehouse Downloads",
      exportsSub: "Export each order's empty-space ratio (EU PPWR Art. 24(3) definition), or print packing sheets for staff.",
      exportPassport: "Download Empty-Space Ratio Report (.JSON)",
      exportGuide: "Print the packing slip for the Step 1 order (.PDF)",
      backToStep2: "Back to Step 2",
    },
    method: {
      title: "How We Calculate Everything",
      subtitle:
        "Every number is traceable: a carrier rate approximation (stated below), box geometry, CO₂e factors (US EPA WARM v16 in US mode; FEFCO and Plastics Europe in EU mode) and real Kaggle Olist orders. The one ML part, size estimates for products without dimensions, is tested on held-out data.",
      formulasTitle: "Engineering Formulas & the Empty-Space Ratio Definition",
      datasetTitle: "How the Olist Dataset Was Cleaned",
      timelineTitle: "Key 2026–2030 Deadlines",
      limitsTitle: "Honest Limitations & Real-World Testing Plan",
      limit1Title: "1. Public order data doesn't label fragile items",
      limit1Body:
        "The Kaggle Olist dataset includes real product sizes and weights, not fragility tags. Open Advanced Options in Step 2 and drag the Fragile Padding slider (0–2 cm) to see strict protective cushioning bounds.",
      limit2Title: "2. Shipping discounts vary by store contract",
      limit2Body:
        "Shipping costs use a Zone-5 ground rate approximation × 0.75 (a typical small-business discount), not your contract. Because deeper discounts shrink the gap, a second figure keeps only 65% of the computed saving as a conservative floor.",
      limit3Title: "3. Our assumed 4-box set is on the wasteful side",
      limit3Body:
        "The only measured study we found (DS Smith, 2018: 190 deliveries from 44 online retailers in 5 countries, 498 products) reports average empty space from 18% (clothing and footwear) to 64% (glassware) by product category. Our assumed 4-box set averages 75–76% empty on the Olist orders, above that whole range; the excerpt we could read does not say how empty space was measured, so the figures are not strictly comparable. In DHL's carton-set study (Singh & Ardjmand, 2020) one warehouse stocked 9 sizes, more than our 4, and we found no public count for small shops. Read the −13.5% headline (vs. 4 stock sizes) as the upper end: the like-for-like results against 6 or 10 stock sizes (−8.2%, −6.6%) are the more defensible figures; with as many sizes as the stock set it is −3.7% (4), −8.2% (6) and −12.2% (10).",
      pilotTitle: "How a Real Store Validates Savings in 30 Days",
      pilotBody:
        "Compare 30 days before vs. 30 days after switching box sizes using three real invoices: carrier dimensional-weight bills, cardboard box purchase tonnage, and air-pillow film rolls used per 1,000 orders.",
      sourcesTitle: "Official Sources & Research",
      rawProducts: "Raw Olist Products",
      validProducts: "Clean Products Used",
      rawRows: "Raw Order Rows",
      validOrders: "Valid Unique Orders",
      multiOrders: "Multi-Item Orders (2+ items)",
    },
    fallback3d: {
      title: "3D preview could not load on this device",
      body: "Every number here is computed without 3D. Step 2 (box-set optimization) and Step 3 (DXF export) still work.",
      retry: "Try 3D again",
    },
    errorPage: {
      title: "Something went wrong on this page",
      body: "This view hit an unexpected error. Reload it to continue; the optimizer runs entirely in your browser.",
      retry: "Reload view",
    },
  },
  "zh-TW": {
    brand: {
      name: "BoxSuite",
      tag: "3D 減廢裝箱工作室",
    },
    steps: {
      step1: "看懂浪費",
      step2: "最佳紙箱",
      step3: "體檢刀模",
      method: "計算依據",
    },
    step1: {
      headline: "你寄出的包裹，一大半都是空氣。",
      subhead:
        "多數電商用過大的公版紙箱出貨，塞滿塑膠氣泡袋還多繳材積運費。點選下方範例，3 秒看懂 3D 裝箱差別。",
      pickExample: "選一筆範例訂單試看：",
      presetHero: "3 件商品訂單（大幅減廢）",
      presetDiagonal: "15 吋長條腳架（斜放省一半）",
      presetMultiDepth: "扁平書本（折線壓低高度）",
      replay: "重播裝箱過程",
      showBubbles: "顯示塑膠氣泡袋",
      xrayBox: "透明透視紙箱",
      beforeTitle: "一般電商現在的做法",
      beforeSub: "公版大紙箱 — 塞滿空氣與塑膠緩衝材",
      afterTitle: "BoxSuite 算出的合身紙箱",
      afterSub: "剛剛好裝下 — 少用紙板、少用塑膠、計費材積更小",
      emptyAir: "箱內浪費空氣",
      billedSize: "物流商計費尺寸",
      billedWeight: "計費重量",
      estCost: "預估運費",
      euPass: "空箱率 ≤50%（歐盟 2030 上限）",
      euFail: "空箱率 >50%（歐盟 2030 上限）",
      diagonalTag: "30° 對角斜放",
      cutDownTag: "折線裁切壓低",
      dragTip: "用滑鼠拖曳任一 3D 紙箱即可旋轉 · 滾輪可縮放",
      summaryStrip: "想用數千筆真實電商訂單（或你自己的訂單 CSV）算看看嗎？",
      nextCta: "下一步：看 10,000 筆真實訂單結果",
    },
    step2: {
      title: "算出你的店最該採購哪幾種紙箱尺寸。",
      subtitle:
        "先選一組公開真實訂單，或直接上傳你的訂單 CSV。所有運算都在瀏覽器完成，不會上傳到外部伺服器。",
      section1Title: "1. 選擇訂單資料",
      section1Hint: "可直接用真實 Kaggle Olist 訂單，或匯入自己的檔案",
      datasetMulti3k: "3,000 筆真實多件訂單",
      datasetMixed10k: "10,000 筆真實全站訂單",
      uploadCsv: "上傳我的 CSV",
      downloadTemplate: "下載範例 CSV",
      resetData: "切回 Olist 訂單",
      section2Title: "2. 基本設定",
      boxCountLabel: "想準備幾種紙箱尺寸？",
      boxCountHint: "箱種越少越省倉儲空間；箱種越多越省紙板與空氣",
      carrierLabel: "合作物流商",
      benchmarkLine:
        "基準測試（10,000 筆真實 Olist 訂單，對 4 款現貨箱，同樣使用紙袋與斜放）：包材總重 −13.5%，塑膠氣泡袋 −50%（來自預壓線高度與較小的箱子），空箱率 50% 以內的訂單 7.2% → 25.4%（對 10 款現貨箱：包材總重 −6.6%）。逐店測試（25 個賣家，用較早的訂單選箱、較晚的訂單評分），對 6 款現貨箱：中位數 −11.3% 到 −17.3%，視那 6 款怎麼選而定。",
      benchmarkLineEu:
        "基準測試（10,000 筆真實 Olist 訂單，對 4 款公制現貨箱，同樣使用紙袋與斜放）：包材總重 −11.1%，塑膠氣泡袋 −51%（來自預壓線高度與較小的箱子），空箱率 50% 以內的訂單 7.2% → 27.3%（對 10 款現貨箱：包材總重 −4.3%）。逐店測試（25 個賣家，用較早的訂單選箱、較晚的訂單評分），對 6 款現貨箱：中位數 −15.2% 到 −15.5%，視那 6 款怎麼選而定。",
      advancedHintEu: "易碎緩衝、紙袋、紙板等級與對照組紙箱",
      kpiCo2SubEu: "歐盟係數：FEFCO 2021 紙板（搖籃到墳墓）、Plastics Europe 2026 LDPE 樹脂（搖籃到出廠）",
      ghgTruckSubEu: "上限估計，使用美國 EPA 卡車係數，未計入主數字",
      colInnerEu: "紙箱內徑（mm）",
      annualOrdersLabel: "每年出貨量",
      advancedToggle: "進階包裝設定（選填）",
      advancedHint: "易碎品緩衝、2026/12/21 新費率、郵寄袋與紙板強度",
      tariffRuleLabel: "物流計費規則",
      legacy2024: "2024 舊制",
      current2026: "2026/12/21 新制",
      paddingLabel: "易碎品安全緩衝厚度",
      paddingUnit: "cm／每側",
      boardGradeLabel: "瓦楞紙板強度",
      board32: "32-ECT 標準單瓦楞",
      board44: "44-ECT 加厚單瓦楞",
      board48: "48-ECT 雙層重載瓦楞",
      dimSafeLabel: "微縮內徑避開物流無條件進位（DIM-Safe）",
      diagonalLabel: "長條商品自動斜角擺放",
      multiDepthLabel: "使用可折疊壓低的多深度紙箱",
      splitLabel: "超大訂單自動拆成 2 個小箱",
      sippLabel: "堅固單品直接原箱寄出（不加外箱）",
      mailerLabel: "服飾與柔軟商品",
      mailerPaper: "改用紙袋（可隨紙類回收）",
      mailerPoly: "改用輕量塑膠破壞袋",
      mailerDisabled: "全部使用瓦楞紙箱",
      kpiWaste: "每年少用的包材",
      kpiWasteDetail: "瓦楞紙板 ＋ 塑膠氣泡袋",
      kpiCo2: "每年減少碳排",
      kpiCo2Sub: "依美國 EPA WARM v16，僅計材料（美國回收／掩埋係數）",
      kpiMoney: "運費＋包材節省（美國費率）",
      kpiMoneyFloor: "保守合約下限",
      kpiEuRule: "空箱率 ≤50% 的訂單",
      kpiBaseline: "原本基準",
      boxesTableTitle: "建議採購的最佳紙箱清單",
      boxesTableSub:
        "照這份尺寸向紙箱商叫貨，或點右側「下載 .DXF」直接寄給紙箱廠打樣。",
      colSku: "箱型編號",
      colInner: "紙箱內徑（吋）",
      colBilled: "物流計費外徑（吋）",
      colUsage: "涵蓋訂單比例",
      colBoard: "單箱紙板用量",
      colCutFile: "刀模檔",
      dxfBtn: "下載 .DXF",
      splitNote:
        "＊當超大訂單拆成 2 個小箱寄送時，各箱型涵蓋比例加總可能會略高於 100%。",
      chartTitle: "該備幾種紙箱最划算？",
      chartSub: "依備箱款數看：每年少用的包材，以及空箱率 ≤50% 的訂單比例",
      chartX: "紙箱種類數（K）",
      chartWaste: "每年少用的包材（公噸）",
      chartEu: "空箱率 ≤50%（%）",
      ghgTitle: "減碳成效來源拆解（公噸 CO₂e／年）",
      ghgBoard: "少製造瓦楞紙板",
      ghgPlastic: "少用塑膠氣泡袋",
      ghgTrucks: "減少貨運卡車趟次",
      ghgTruckSub: "上限估計，未計入主數字",
      nextCta: "下一步：體檢刀模（下載刀模檔）",
      boardWord: "瓦楞紙板",
    },
    step3: {
      title: "檢查運費怎麼計價，直接下載 1:1 工廠刀模。",
      titleEu: "檢查任一紙箱是否在 50% 空箱率上限內，並下載 1:1 工廠刀模。",
      subtitleEu:
        "輸入紙箱內徑與要裝的商品尺寸，看空箱率（所有緩衝材都算空間，PPWR 第 24(3) 條）、需要的紙板量，以及填滿空隙要用的塑膠量。",
      subtitle:
        "紙箱目錄寫的是「內徑」，但 UPS、FedEx、USPS 掃描的是「外徑」且有小數就無條件進位。紙牆多出 0.375 吋，就讓 12×12×12 吋箱被當成 13×13×13 吋收費。",
      length: "紙箱長度（吋）",
      width: "紙箱寬度（吋）",
      height: "紙箱高度（吋）",
      weight: "包裹重量（磅）",
      presetUsps: '12×12×12"（USPS 陷阱）',
      presetSmb: '12×10×8"（常見中箱）',
      presetCube: '16×16×16"（大型方箱）',
      presetUpsCliff: '21×21×23"（UPS 50 磅重罰）',
      oldBoxTitle: "市售整數公版箱",
      oldBoxBadge: "無條件進位加價",
      smartBoxTitle: "BoxSuite 微縮黃金尺寸",
      smartBoxBadge: "省紙板",
      innerSize: "紙箱內徑",
      realOuter: "加上紙牆後的真實外徑",
      carrierBilled: "物流商實際計費尺寸",
      billedVol: "計費體積",
      billedWt: "最終計費重量",
      cardboardArea: "需要裁切的紙板面積",
      estShipping: "預估單箱運費",
      uspsWarning: "超過 USPS 1,728 in³ 門檻，從實重計費跳成昂貴材積重！",
      upsWarning: "觸發大型件附加費 ＋ 12/21 UPS 50 磅最低計費重！",
      smartWin: "剛好在運費下一個進位級距以下，不會被進位多收。",
      blueprintTitle: "1:1 紙箱平面展開刀模圖（FEFCO 0201）",
      blueprintSub:
        "下載 .DXF 後可直接寄給紙箱廠開模。紅實線＝裁切線，藍虛線＝壓痕折線。",
      cutLine: "裁切線（實線）",
      foldLine: "壓痕折線（虛線）",
      stackLimit: "倉庫安全堆疊承重",
      downloadDxf: "下載 1:1 工廠用 .DXF 刀模檔",
      exportsTitle: "空箱率報告與倉庫打包指引",
      exportsSub: "可匯出每筆訂單的空箱率（依歐盟 PPWR 第 24(3) 條定義），或列印給倉庫打包人員參考。",
      exportPassport: "下載空箱率報告（.JSON）",
      exportGuide: "列印步驟 1 那筆訂單的打包單（.PDF）",
      backToStep2: "回到第 2 步",
    },
    method: {
      title: "所有數字是怎麼算出來的？",
      subtitle:
        "每個數字都可追溯：運費近似模型（下方說明）、紙箱幾何、減碳係數（美國模式用美國 EPA WARM v16；歐盟模式用 FEFCO 與 Plastics Europe）與真實 Kaggle Olist 訂單。唯一的 ML 部分，是替沒有尺寸的商品預估尺寸，並已用保留資料測試。",
      formulasTitle: "工程公式與空箱率定義",
      datasetTitle: "Kaggle Olist 真實訂單清洗紀錄",
      timelineTitle: "2026–2030 關鍵法規與漲價時間表",
      limitsTitle: "誠實揭露模型限制與落地驗證方式",
      limit1Title: "1. 公開訂單資料沒有標記易碎品",
      limit1Body:
        "Kaggle Olist 資料包含真實商品尺寸與重量，但沒有易碎標籤。你可以在第 2 步展開「進階包裝設定」，拉動「易碎品安全緩衝厚度（0–2 cm）」檢查防撞區間。",
      limit2Title: "2. 實際運費折扣會因店家合約不同",
      limit2Body:
        "運費採 Zone 5 陸運費率近似值 × 0.75（常見小商家折扣），不是你的實際合約。折扣越深、差距越小，所以另外顯示只保留 65% 節省的保守下限。",
      limit3Title: "3. 我們假設的 4 款箱組偏向浪費",
      limit3Body:
        "我們找到唯一有實測的研究（DS Smith 2018：5 國 44 家網路零售商、190 筆包裹、498 件商品），各商品類別的平均空隙從 18%（服飾鞋類）到 64%（玻璃製品）。我們假設的 4 款箱組在 Olist 訂單上平均 75–76% 是空的，高於整個區間；我們能讀到的報告摘要沒有說明空隙怎麼量，所以兩者不能嚴格比較。DHL 的箱組研究（Singh & Ardjmand 2020）中有一座倉庫備了 9 種尺寸，多於我們的 4 種；小商家備幾種箱，我們找不到公開統計。因此 −13.5% 的主數字（對 4 款現貨箱）應視為上限，對 6 或 10 種庫存尺寸的同條件結果（−8.2%、−6.6%）較站得住；尺寸數和現貨箱組相同時，分別是 −3.7%（4 種）、−8.2%（6 種）、−12.2%（10 種）。",
      pilotTitle: "真實店家 30 天實測驗證方式",
      pilotBody:
        "實際導入時，只需比對換箱前後各 30 天的三張帳單：物流材積重運費帳單、每千單紙箱進貨噸數、以及每千單氣泡袋捲數消耗量。",
      sourcesTitle: "官方資料來源與學術引用",
      rawProducts: "原始商品總數",
      validProducts: "清洗後有效商品數",
      rawRows: "原始訂單明細筆數",
      validOrders: "有效獨立訂單總數",
      multiOrders: "多件商品訂單數（2 件以上）",
    },
    fallback3d: {
      title: "此裝置無法載入 3D 預覽",
      body: "頁面上的數字都不需要 3D 就能算出。第 2 步（箱組最佳化）與第 3 步（DXF 刀模匯出）照常可用。",
      retry: "重新載入 3D",
    },
    errorPage: {
      title: "這個頁面發生錯誤",
      body: "畫面發生非預期錯誤，重新載入即可繼續；最佳化計算全部在你的瀏覽器內執行。",
      retry: "重新載入畫面",
    },
  },
};
