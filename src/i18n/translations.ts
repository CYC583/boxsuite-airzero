export type Locale = "en" | "zh-TW";

export interface Dictionary {
  brand: {
    name: string;
    subtitle: string;
    badge: string;
  };
  nav: {
    workbench: string;
    trapDxf: string;
    benchmark: string;
    methodology: string;
  };
  tariffToggle: {
    label: string;
    legacy2024: string;
    current2026: string;
    cliffNotice: string;
  };
  hero: {
    eyebrow: string;
    title: string;
    description: string;
    presetHero: string;
    presetDiagonal: string;
    presetMultiDepth: string;
    playAnimation: string;
    replayAnimation: string;
    toggleVoidFill: string;
    toggleXray: string;
    baselineLabel: string;
    baselineSub: string;
    optimizedLabel: string;
    optimizedSub: string;
    emptySpace: string;
    billedOuter: string;
    dimWeight: string;
    boardArea: string;
    shippingCost: string;
    ppwrPass: string;
    ppwrFail: string;
    sippExempt: string;
    diagonalBadge: string;
    multiDepthBadge: string;
    dragHint: string;
    itemsCount: string;
  };
  controls: {
    title: string;
    subtitle: string;
    suiteSizeLabel: string;
    suiteSizeHint: string;
    carrierLabel: string;
    boardGradeLabel: string;
    bufferLabel: string;
    bufferHint: string;
    dimSafeLabel: string;
    dimSafeHint: string;
    diagonalLabel: string;
    multiDepthLabel: string;
    multiSplitLabel: string;
    sippLabel: string;
    mailerLabel: string;
    mailerDisabled: string;
    mailerPaper: string;
    mailerPoly: string;
    annualVolumeLabel: string;
    perSideUnit: string;
    board32: string;
    board44: string;
    board48: string;
    uploadCsvTitle: string;
    uploadCsvHint: string;
    uploadCsvBtn: string;
    resetOlistBtn: string;
    datasetMixed10k: string;
    datasetMulti3k: string;
    customCsvActive: string;
    optimizing: string;
    ordersUnit: string;
    boxesUnit: string;
  };
  kpis: {
    ppwrRate: string;
    ppwrSub: string;
    physicalWaste: string;
    physicalWasteSub: string;
    ghgAvoided: string;
    ghgAvoidedSub: string;
    costSaved: string;
    costSavedSub: string;
    baselinePrefix: string;
    conservativeBound: string;
    boardUnitLabel: string;
  };
  trap: {
    eyebrow: string;
    title: string;
    description: string;
    presetUspsTrap: string;
    presetSmbStock: string;
    presetUlineCube: string;
    presetUpsAhs: string;
    roundUpTrapBadge: string;
    boardSavedBadge: string;
    lengthIn: string;
    widthIn: string;
    heightIn: string;
    actualWeightLb: string;
    standardBoxTitle: string;
    dimSafeBoxTitle: string;
    insideDims: string;
    realOuterDims: string;
    carrierBilledDims: string;
    billedVolume: string;
    billableWeight: string;
    fefcoBlankArea: string;
    mckeeBct: string;
    estShipping: string;
    uspsTrapAlert: string;
    upsAhsAlert: string;
    dimSafeWin: string;
    dielineTitle: string;
    dielineSub: string;
    cutLayer: string;
    creaseLayer: string;
    downloadDxf: string;
    downloadDxfHint: string;
  };
  benchmark: {
    eyebrow: string;
    title: string;
    description: string;
    paretoTitle: string;
    paretoSub: string;
    paretoXAxis: string;
    paretoWasteAxis: string;
    paretoPpwrAxis: string;
    recommendedSuiteTitle: string;
    recommendedSuiteSub: string;
    colBoxId: string;
    colInnerDims: string;
    colOuterBilled: string;
    colUsage: string;
    colBlankArea: string;
    colDxf: string;
    downloadDxfShort: string;
    ghgBreakdownTitle: string;
    corrugatedSource: string;
    ldpeSource: string;
    freightScope3: string;
    trailerCubeLabel: string;
    splitFootnote: string;
    exportPassportJson: string;
    exportPackingSlip: string;
    zeroBoxSummary: string;
    sippOrders: string;
    mailerOrders: string;
    splitOrders: string;
    diagonalOrders: string;
    multiDepthOrders: string;
    ahsAvoided: string;
  };
  methodology: {
    eyebrow: string;
    title: string;
    description: string;
    formulasTitle: string;
    datasetAuditTitle: string;
    ppwrTimelineTitle: string;
    limitationsTitle: string;
    limitation1Title: string;
    limitation1Body: string;
    limitation2Title: string;
    limitation2Body: string;
    pilotTitle: string;
    pilotBody: string;
    rawProducts: string;
    validProducts: string;
    rawRows: string;
    validOrders: string;
    multiItemOrders: string;
    citationsTitle: string;
  };
  footer: {
    tagline: string;
    builtFor: string;
    zeroBackend: string;
  };
}

export const TRANSLATIONS: Record<Locale, Dictionary> = {
  en: {
    brand: {
      name: "BoxSuite",
      subtitle: "AirZero 3D Packaging & EU PPWR Engine",
      badge: "EU PPWR 2026 + UPS 12/21 READY",
    },
    nav: {
      workbench: "3D X-Ray Workbench",
      trapDxf: "12×12×12 Trap & DXF",
      benchmark: "Olist 10K Benchmark",
      methodology: "Methodology & PPWR",
    },
    tariffToggle: {
      label: "Carrier Rule Time Machine",
      legacy2024: "2024 Legacy",
      current2026: "2026/12/21 Active",
      cliffNotice: "UPS 50 lb AHS floor & USPS 139 DIM divisor active",
    },
    hero: {
      eyebrow: "UPSTREAM SOURCE REDUCTION · ZERO-BACKEND 3D OPTIMIZER",
      title: "Stop shipping air, paying 13×13×13\" penalties, and failing EU PPWR.",
      description:
        "Upload historical order CSVs or replay 10,000 real Kaggle Olist orders in your browser. BoxSuite solves the exact K-box procurement set, eliminates corrugated board & LDPE void fill, and exports factory-ready 1:1 FEFCO 0201 DXF dielines.",
      presetHero: "3-Item Multi-SKU (FAIL -> PASS)",
      presetDiagonal: "15\" Elongated Tripod (30° Diagonal)",
      presetMultiDepth: "Flat Order (Multi-Depth Cut)",
      playAnimation: "Play Packing Steps",
      replayAnimation: "Replay Steps",
      toggleVoidFill: "LDPE Void Fill",
      toggleXray: "X-Ray Walls",
      baselineLabel: "Traditional 3-Box SMB Baseline",
      baselineSub: "Oversized stock carton + C-Flute ceiling-inch penalty",
      optimizedLabel: "BoxSuite Optimized Carton",
      optimizedSub: "Right-sized / DIM-Safe geometry with verified base support",
      emptySpace: "Empty Space (PPWR)",
      billedOuter: "Carrier Billed OD",
      dimWeight: "DIM / Billable Wt",
      boardArea: "FEFCO 0201 Blank",
      shippingCost: "Est. Parcel Cost",
      ppwrPass: "EU PPWR PASS (<=50%)",
      ppwrFail: "EU PPWR FAIL (>50%)",
      sippExempt: "SIPP EXEMPT (ART. 24.5)",
      diagonalBadge: "30° DIAGONAL FIT",
      multiDepthBadge: "MULTI-DEPTH CUT-DOWN",
      dragHint: "Drag to orbit · Scroll to zoom · Synced viewports",
      itemsCount: "Items",
    },
    controls: {
      title: "Optimization & Sensitivity Deck",
      subtitle: "All calculations run deterministically in your browser Web Worker.",
      suiteSizeLabel: "Target Box Suite Size (K SKUs)",
      suiteSizeHint: "Balances warehouse pallet slots against empty-space waste",
      carrierLabel: "Carrier Tariff",
      boardGradeLabel: "Corrugated Board Grade",
      bufferLabel: "Fragile Buffer Padding (Sensitivity)",
      bufferHint: "Adds per-side protective clearance around every item",
      dimSafeLabel: "DIM-Safe Golden Inset",
      dimSafeHint: "Deducts C-Flute wall thickness so OD never rounds up",
      diagonalLabel: "2D Diagonal Rotation (L/W > 3)",
      multiDepthLabel: "Multi-Depth Scored Boxes",
      multiSplitLabel: "Cost-Aware Multi-Box Split",
      sippLabel: "SIPP (Ships in Product Packaging)",
      mailerLabel: "Soft-Goods Mailer Routing",
      mailerDisabled: "Boxes Only",
      mailerPaper: "100% Curbside Paper Mailer",
      mailerPoly: "Lightweight LDPE Poly Mailer",
      annualVolumeLabel: "Annualized Merchant Volume",
      perSideUnit: "cm / side",
      board32: "32-ECT Single-Wall (C-Flute)",
      board44: "44-ECT Heavy Single-Wall (C-Flute)",
      board48: "48-ECT Double-Wall (BC-Flute)",
      uploadCsvTitle: "Upload Merchant Orders CSV",
      uploadCsvHint: "Supports cm/g (Olist) or in/lb (Shopify) columns",
      uploadCsvBtn: "Import CSV",
      resetOlistBtn: "Reset to Olist",
      datasetMixed10k: "Olist 10K Mixed",
      datasetMulti3k: "Olist 3K Multi-Item",
      customCsvActive: "Custom CSV Loaded",
      optimizing: "Solving K-box Pareto frontier in Web Worker...",
      ordersUnit: "orders/yr",
      boxesUnit: "boxes",
    },
    kpis: {
      ppwrRate: "EU PPWR Art. 24 Compliance",
      ppwrSub: "Orders meeting <=50% empty-space cap",
      physicalWaste: "Annual Physical Waste Eliminated",
      physicalWasteSub: "Corrugated board + LDPE air-pillow film",
      ghgAvoided: "Lifecycle GHG Avoided",
      ghgAvoidedSub: "US EPA WARM v16 + Scope 3 freight",
      costSaved: "Annual Shipping & Packaging Savings",
      costSavedSub: "Includes 2026/12/21 UPS/USPS DIM rules",
      baselinePrefix: "Baseline",
      conservativeBound: "Conservative contract floor",
      boardUnitLabel: "board",
    },
    trap: {
      eyebrow: "ZERO-UPLOAD INTERACTIVE AUDIT · 1:1 CAD DIELINE",
      title: "Why a standard 12×12×12\" box is actually a 13×13×13\" billing & cardboard trap in 2026.",
      description:
        "Box catalogs list Inside Dimensions (ID), but UPS, FedEx, and USPS lasers bill rounded-up Outside Dimensions (OD). C-Flute walls add +0.375\" to L/W and +0.625\" to H — pushing every whole-inch box up a full inch on all three axes.",
      presetUspsTrap: '12×12×12" (USPS Trap)',
      presetSmbStock: '12×10×8" (SMB Stock)',
      presetUlineCube: '16×16×16" (Uline Cube)',
      presetUpsAhs: '21×21×23" (UPS AHS Cliff)',
      roundUpTrapBadge: "ROUND-UP TRAP",
      boardSavedBadge: "BOARD",
      lengthIn: "Nominal Length (in)",
      widthIn: "Nominal Width (in)",
      heightIn: "Nominal Height (in)",
      actualWeightLb: "Parcel Weight (lb)",
      standardBoxTitle: "Standard Stock Box (Integer ID)",
      dimSafeBoxTitle: "BoxSuite DIM-Safe Golden ID",
      insideDims: "Inside Dimensions (ID)",
      realOuterDims: "Real C-Flute Outer (OD + tol)",
      carrierBilledDims: "Carrier Laser-Billed OD",
      billedVolume: "Billed Cubic Volume",
      billableWeight: "Billable Weight",
      fefcoBlankArea: "FEFCO 0201 Blank Sheet",
      mckeeBct: "McKee Safe Stack Load",
      estShipping: "Est. Parcel Charge",
      uspsTrapAlert: "Crosses 1,728 in³ USPS threshold — loses actual-weight billing!",
      upsAhsAlert: "Triggers 10,368 in³ AHS cliff + 50 lb minimum billable weight!",
      dimSafeWin: "Stays inside integer laser ceiling — zero rounding penalty.",
      dielineTitle: "Live 1:1 FEFCO 0201 Structural Dieline",
      dielineSub: "Export ASCII .dxf with separate CUT (solid) and CREASE (dashed) CAD layers for instant carton-factory tooling.",
      cutLayer: "CUT Layer (Solid)",
      creaseLayer: "CREASE Layer (Dashed)",
      downloadDxf: "Download 1:1 Factory .DXF",
      downloadDxfHint: "AutoCAD R12 (AC1009) · Exact Inches",
    },
    benchmark: {
      eyebrow: "REPRODUCIBLE OPEN-DATA BENCHMARK · KAGGLE OLIST",
      title: "Pareto Frontier & Audited Box-Suite Procurement Plan",
      description:
        "Deterministic replay across real e-commerce orders comparing a standard 3-box SMB baseline against BoxSuite's Simulated Annealing K-box selection.",
      paretoTitle: "Pareto Tradeoff: Box SKU Count (K) vs. Waste Eliminated & PPWR Compliance",
      paretoSub: "Each point represents an independently optimized K-box suite",
      paretoXAxis: "Number of Box SKUs (K)",
      paretoWasteAxis: "Physical Waste Saved (kg/yr)",
      paretoPpwrAxis: "PPWR Compliance (%)",
      recommendedSuiteTitle: "Optimized K-Box Procurement Specification",
      recommendedSuiteSub: "Ready to order from Uline or send to custom corrugated converter via .DXF",
      colBoxId: "Box SKU",
      colInnerDims: "Inner ID (in)",
      colOuterBilled: "Billed OD (in)",
      colUsage: "Order Share",
      colBlankArea: "Blank Area",
      colDxf: "CAD",
      downloadDxfShort: ".DXF",
      ghgBreakdownTitle: "Annual GHG Reduction Breakdown (MTCO₂e / yr)",
      corrugatedSource: "Corrugated Board Source Reduction (EPA WARM v16)",
      ldpeSource: "LDPE Void-Fill Film Eliminated (EPA WARM v16)",
      freightScope3: "Linehaul Trailer Trips Avoided (EPA Scope 3)",
      trailerCubeLabel: "53-ft trailer cube volume",
      splitFootnote:
        "* Order shares may sum slightly above 100% when Cost-Aware Multi-Box Splitting assigns 2 cartons to an oversized order.",
      exportPassportJson: "Export EU PPWR Compliance Passport (.JSON)",
      exportPackingSlip: "Print Warehouse 3D Packing Guide (.PDF)",
      zeroBoxSummary: "Engine Optimization Breakdown",
      sippOrders: "SIPP Zero-Box",
      mailerOrders: "Paper/Poly Mailers",
      splitOrders: "Cost-Aware Splits",
      diagonalOrders: "Diagonal Rotations",
      multiDepthOrders: "Multi-Depth Cuts",
      ahsAvoided: "AHS Cliffs Avoided",
    },
    methodology: {
      eyebrow: "AUDIT TRAIL · FORMULAS & HONEST BOUNDARIES",
      title: "Transparent Methodology, Official Factors & Model Boundaries",
      description:
        "Every metric in BoxSuite is computed deterministically from public physical formulas, US EPA WARM v16 factors, and Regulation (EU) 2025/40 Art. 24.",
      formulasTitle: "Core Physical & Regulatory Formulas",
      datasetAuditTitle: "Kaggle Olist Dataset Cleaning Audit",
      ppwrTimelineTitle: "EU PPWR Regulation (EU) 2025/40 Milestones",
      limitationsTitle: "Honest Boundary Disclosures & Real-World Pilot Protocol",
      limitation1Title: "1. Unlabeled Fragility in Public Olist Data",
      limitation1Body:
        "The public Kaggle Olist dataset records product dimensions and mass but does not tag fragile glass/ceramic SKUs. Use the Fragile Buffer Padding slider (0–2 cm) in the Control Deck to inspect strict cushioning sensitivity bounds.",
      limitation2Title: "2. Negotiated Carrier Contract Variance",
      limitation2Body:
        "Actual parcel savings depend on each merchant's UPS/FedEx/USPS contract discount tier and zone mix. BoxSuite displays both standard SMB commercial savings and a conservative 65% lower-bound floor.",
      pilotTitle: "Real-World 30-Day Merchant Pilot Validation",
      pilotBody:
        "For production deployment, merchants audit 30 days pre- and post-adoption across three auditable invoices: carrier DIM-weight billing statements, corrugated carton purchase tonnage, and void-fill roll consumption per 1,000 shipped orders.",
      rawProducts: "Raw Olist Products",
      validProducts: "Valid Products Retained",
      rawRows: "Raw Order-Item Rows",
      validOrders: "Valid Unique Orders",
      multiItemOrders: "Multi-Item (2+ SKU) Orders",
      citationsTitle: "Primary Regulatory, Academic & Industry Sources",
    },
    footer: {
      tagline: "BoxSuite (AirZero) — Open-source 3D box-suite optimization for upstream waste elimination.",
      builtFor: "Built for Arbiter Hacks V1 — Theme Track: Rethinking Waste",
      zeroBackend: "100% Browser-Native · Zero Backend · Deterministic Web Worker Engine",
    },
  },
  "zh-TW": {
    brand: {
      name: "BoxSuite",
      subtitle: "AirZero 3D 裝箱套件與歐盟 PPWR 合規引擎",
      badge: "歐盟 PPWR 2026 ＋ UPS 12/21 新制就緒",
    },
    nav: {
      workbench: "3D 剖面工作台",
      trapDxf: "12×12×12 陷阱與刀模",
      benchmark: "Olist 萬單基準",
      methodology: "方法學與法規",
    },
    tariffToggle: {
      label: "承運商規則時光機",
      legacy2024: "2024 舊制",
      current2026: "2026/12/21 現行新制",
      cliffNotice: "已啟用 UPS 50 磅 AHS 保底重與 USPS 139 除數",
    },
    hero: {
      eyebrow: "上游源頭減廢 · 零後端純瀏覽器 3D 最佳化引擎",
      title: "終結寄送空氣、13×13×13\" 隱形運費陷阱，以及歐盟 PPWR 違規。",
      description:
        "上傳歷史訂單 CSV，或於瀏覽器一鍵重現 10,000 筆真實 Kaggle Olist 電商訂單。BoxSuite 自動反推最該採購的 K 種紙箱組合，源頭砍掉瓦楞紙板與 LDPE 氣泡袋，並輸出紙箱廠 1:1 FEFCO 0201 .DXF 刀模檔。",
      presetHero: "3 件多品項訂單（違規 → 合規）",
      presetDiagonal: "15\" 長條腳架（30° 對角斜放）",
      presetMultiDepth: "扁平訂單（多深度裁切壓低）",
      playAnimation: "播放逐件裝箱",
      replayAnimation: "重播裝箱動畫",
      toggleVoidFill: "LDPE 氣泡袋顯影",
      toggleXray: "外箱 X 光透視",
      baselineLabel: "傳統中小電商 3 箱基準組",
      baselineSub: "過大標準庫存箱 ＋ C 浪紙牆無條件進位懲罰",
      optimizedLabel: "BoxSuite 最佳化合規紙箱",
      optimizedSub: "貼合內徑／DIM-Safe 黃金尺寸，100% 通過底面支撐驗證",
      emptySpace: "空箱率（PPWR）",
      billedOuter: "承運商進位外徑",
      dimWeight: "材積重／計費重",
      boardArea: "FEFCO 0201 展開面積",
      shippingCost: "預估單箱運費",
      ppwrPass: "歐盟 PPWR 合規（≤50%）",
      ppwrFail: "歐盟 PPWR 違規（>50%）",
      sippExempt: "SIPP 原箱豁免（第 24.5 條）",
      diagonalBadge: "30° 對角線貼合",
      multiDepthBadge: "多深度折線裁切",
      dragHint: "拖曳旋轉視角 · 滾輪縮放 · 左右雙視窗同步聯動",
      itemsCount: "件商品",
    },
    controls: {
      title: "最佳化參數與敏感度控制台",
      subtitle: "所有運算皆於瀏覽器端 Web Worker 確定性執行，零後端延遲。",
      suiteSizeLabel: "目標箱型採購數（K 種 SKU）",
      suiteSizeHint: "權衡倉庫棧板儲位數量與空箱減廢幅度",
      carrierLabel: "承運商費率規則",
      boardGradeLabel: "瓦楞紙板規格等級",
      bufferLabel: "易碎品緩衝間距（敏感度測試）",
      bufferHint: "於每件商品四周增加安全防撞緩衝餘裕",
      dimSafeLabel: "DIM-Safe 防進位內縮",
      dimSafeHint: "預扣 C 浪紙牆與公差，確保雷射量測不跳級",
      diagonalLabel: "長條物 2D 對角線旋轉（長寬比 > 3）",
      multiDepthLabel: "多深度預壓折線箱（Multi-Depth）",
      multiSplitLabel: "成本感知多箱拆單",
      sippLabel: "SIPP 原箱直寄（免外箱）",
      mailerLabel: "輕量柔軟品袋裝路由",
      mailerDisabled: "僅使用瓦楞紙箱",
      mailerPaper: "100% 家庭可回收無塑紙袋",
      mailerPoly: "輕量化 LDPE 塑膠郵寄袋",
      annualVolumeLabel: "商家年度出貨規模推估",
      perSideUnit: "cm／每側",
      board32: "32-ECT 單瓦楞（C 浪）",
      board44: "44-ECT 重載單瓦楞（C 浪）",
      board48: "48-ECT 雙瓦楞（BC 浪）",
      uploadCsvTitle: "上傳自訂訂單 CSV",
      uploadCsvHint: "自動辨識公制（cm/g）或英制（in/lb）欄位",
      uploadCsvBtn: "匯入 CSV",
      resetOlistBtn: "切回 Olist 資料",
      datasetMixed10k: "Olist 10K 混合集",
      datasetMulti3k: "Olist 3K 多品項集",
      customCsvActive: "已載入自訂 CSV",
      optimizing: "Web Worker 正在求解 K 箱帕累托最佳組合…",
      ordersUnit: "單／年",
      boxesUnit: "種箱型",
    },
    kpis: {
      ppwrRate: "歐盟 PPWR 第 24 條合規率",
      ppwrSub: "符合 ≤50% 空箱率上限之訂單佔比",
      physicalWaste: "年度消除實體包裝廢棄物",
      physicalWasteSub: "瓦楞紙板減量 ＋ LDPE 氣泡緩衝膜減量",
      ghgAvoided: "年度避免溫室氣體排放",
      ghgAvoidedSub: "依 US EPA WARM v16 與 Scope 3 貨運核算",
      costSaved: "年度節省運費與包材成本",
      costSavedSub: "含 2026/12/21 UPS／USPS 材積新規",
      baselinePrefix: "傳統基準",
      conservativeBound: "保守合約折數下限",
      boardUnitLabel: "瓦楞紙板",
    },
    trap: {
      eyebrow: "免上傳互動體檢 · 1:1 工業級 CAD 刀模",
      title: "為什麼標準 12×12×12\" 紙箱在 2026 年其實是 13×13×13\" 的運費與廢紙陷阱？",
      description:
        "紙箱目錄標示的都是「內徑（ID）」，但 UPS、FedEx 與 USPS 輸送帶雷射掃描計費的是「無條件進位後的外徑（OD）」。單瓦楞 C 浪紙牆會讓長寬各增 +0.375\"、高度增 +0.625\"，導致所有整數吋紙箱三邊全面跳升 1 吋。",
      presetUspsTrap: '12×12×12"（USPS 陷阱）',
      presetSmbStock: '12×10×8"（常見中箱）',
      presetUlineCube: '16×16×16"（大型方箱）',
      presetUpsAhs: '21×21×23"（UPS AHS 懸崖）',
      roundUpTrapBadge: "進位加價陷阱",
      boardSavedBadge: "省紙板",
      lengthIn: "標稱長度（吋）",
      widthIn: "標稱寬度（吋）",
      heightIn: "標稱高度（吋）",
      actualWeightLb: "包裹實重（磅）",
      standardBoxTitle: "市售標準整數箱（ID）",
      dimSafeBoxTitle: "BoxSuite DIM-Safe 黃金內徑",
      insideDims: "紙箱內徑（ID）",
      realOuterDims: "真實 C 浪外徑（含公差）",
      carrierBilledDims: "承運商雷射進位計費外徑",
      billedVolume: "計費立方體積",
      billableWeight: "最終計費重量",
      fefcoBlankArea: "FEFCO 0201 紙板展開面積",
      mckeeBct: "McKee 安全堆疊承重",
      estShipping: "預估單箱運費",
      uspsTrapAlert: "突破 USPS 1,728 in³ 門檻，喪失實重計費資格！",
      upsAhsAlert: "觸發 10,368 in³ AHS 懸崖 ＋ 50 磅最低計費重懲罰！",
      dimSafeWin: "精準卡死整數雷射上限，徹底消除無條件進位空氣稅。",
      dielineTitle: "即時 1:1 FEFCO 0201 結構刀模展開圖",
      dielineSub: "純瀏覽器輸出含獨立 CUT（實線切割）與 CREASE（虛線壓痕）圖層之 ASCII .dxf，明天即可寄給紙箱廠打樣。",
      cutLayer: "CUT 切割層（實線）",
      creaseLayer: "CREASE 壓痕層（虛線）",
      downloadDxf: "下載 1:1 工廠 .DXF 刀模檔",
      downloadDxfHint: "AutoCAD R12（AC1009）· 精確英吋座標",
    },
    benchmark: {
      eyebrow: "公開真實大數據可重現基準 · KAGGLE OLIST",
      title: "帕累托最佳化曲線與可稽核紙箱採購清單",
      description:
        "以真實電商訂單進行確定性回放，客觀對照傳統 3 箱中小賣家基準組與 BoxSuite 模擬退火最佳 K 箱套件。",
      paretoTitle: "帕累托權衡曲線：箱型數量（K）vs. 年度減廢量與 PPWR 合規率",
      paretoSub: "每個節點皆為獨立求解之最佳 K 箱組合",
      paretoXAxis: "紙箱 SKU 數量（K）",
      paretoWasteAxis: "年度減少實體廢棄物（kg）",
      paretoPpwrAxis: "PPWR 合規率（%）",
      recommendedSuiteTitle: "最佳化 K 箱採購規格表",
      recommendedSuiteSub: "可直接向包材商採購或下載 .DXF 送紙箱廠客製打樣",
      colBoxId: "箱型代號",
      colInnerDims: "內徑 ID（吋）",
      colOuterBilled: "進位計費 OD（吋）",
      colUsage: "訂單覆蓋率",
      colBlankArea: "紙板展開面積",
      colDxf: "刀模",
      downloadDxfShort: "下載 .DXF",
      ghgBreakdownTitle: "年度溫室氣體減排來源拆解（MTCO₂e／年）",
      corrugatedSource: "瓦楞紙板源頭減量（US EPA WARM v16）",
      ldpeSource: "LDPE 氣泡緩衝膜減量（US EPA WARM v16）",
      freightScope3: "減少貨運拖車趟次（EPA Scope 3）",
      trailerCubeLabel: "53 尺貨運拖車裝載體積",
      splitFootnote:
        "＊當「成本感知多箱拆單」將超大訂單拆為 2 只小箱時，各箱型訂單覆蓋率加總可能略高於 100%。",
      exportPassportJson: "匯出歐盟 PPWR 合規護照（.JSON）",
      exportPackingSlip: "列印倉庫 3D 打包指引卡（.PDF）",
      zeroBoxSummary: "引擎最佳化分流統計",
      sippOrders: "SIPP 原箱直寄",
      mailerOrders: "無塑／輕量郵寄袋",
      splitOrders: "成本感知拆單",
      diagonalOrders: "對角線旋轉貼合",
      multiDepthOrders: "多深度裁切壓低",
      ahsAvoided: "閃避 AHS 重罰單數",
    },
    methodology: {
      eyebrow: "可稽核計算軌跡 · 公開公式與邊界揭露",
      title: "透明方法學、官方環境係數與模型邊界聲明",
      description:
        "BoxSuite 所有指標皆由公開物理公式、美國 EPA WARM v16 環境因子與歐盟 Regulation (EU) 2025/40 第 24 條確定性計算產出。",
      formulasTitle: "核心物理與法規計算公式",
      datasetAuditTitle: "Kaggle Olist 資料集清洗稽核紀錄",
      ppwrTimelineTitle: "歐盟 PPWR（Regulation (EU) 2025/40）強制時程",
      limitationsTitle: "誠實邊界限制揭露與真實商家驗證協議",
      limitation1Title: "1. 公開 Olist 資料集未標註易碎品屬性",
      limitation1Body:
        "Kaggle Olist 公開資料包含商品真實長寬高與克重，但未標記玻璃或陶瓷等易碎品需求。評審可於上方控制台拖動「易碎品緩衝間距（0–2 cm）」滑桿，即時檢視嚴格防撞條件下的敏感度區間。",
      limitation2Title: "2. 承運商合約折數與費率區間差異",
      limitation2Body:
        "真實運費節省會依各商家與 UPS／FedEx／USPS 簽訂的合約折數與配送區域而異。系統同時揭露標準商業費率與保守 65% 下限區間，避免高估現金效益。",
      pilotTitle: "30 天真實商家落地前後對照驗證（Pilot Protocol）",
      pilotBody:
        "導入實務上，商家可針對採用前後各 30 天之三份客觀帳單進行核對：承運商材積重運單帳單、每千單瓦楞紙箱採購噸數、以及每千單氣泡緩衝捲材消耗量。",
      rawProducts: "原始 Olist 商品數",
      validProducts: "清洗後有效商品數",
      rawRows: "原始訂單明細列數",
      validOrders: "有效獨立訂單總數",
      multiItemOrders: "多品項（2+ 件）訂單數",
      citationsTitle: "一級法規、學術論文與產業標竿來源",
    },
    footer: {
      tagline: "BoxSuite（AirZero）— 面向中小電商的開源 3D 裝箱套件與源頭減廢引擎。",
      builtFor: "專為 Arbiter Hacks V1 — Theme Track（Rethinking Waste）打造",
      zeroBackend: "100% 純瀏覽器運算 · 零後端依賴 · Web Worker 確定性求解",
    },
  },
};
