# SITE.md — BoxSuite (AirZero 3D Packaging & EU PPWR Engine)

## 1. Core Identity
- **Project Name**: BoxSuite (Subtitle: AirZero — 3D Packaging & EU PPWR Compliance Engine)
- **Stitch Project ID**: `[Local Stitch-First Workflow — No Remote Project ID]`
- **Mission**: Eliminate upstream corrugated cardboard and LDPE plastic void-fill waste in e-commerce shipping by giving SMB merchants and 3PLs a zero-backend, browser-native 3D box-suite optimizer, EU PPWR Art. 24 (50% empty-space cap) compliance auditor, and 1:1 FEFCO 0201 DXF dieline generator.
- **Target Audience**:
  1. Hackathon Judges (engineering, cloud, e-commerce, and management consulting leaders evaluating Impact, Technical Execution, Feasibility, and Demo Clarity).
  2. SMB E-commerce Merchants & 3PL Operations Managers (Shopify, WooCommerce, Amazon FBM sellers shipping 5,000–500,000 parcels/year).
  3. Sustainability & Packaging Engineers auditing EU Regulation (EU) 2025/40 (PPWR Art. 24) and 2025–2026 UPS/FedEx/USPS dimensional weight rules.
- **Voice**: Authoritative, industrial-precision, auditable, honest about model bounds, zero marketing fluff. 100% bilingual in English (default for judges) and Traditional Chinese (`zh-TW`).

## 2. Visual Language
- **Vibe (Adjectives)**:
  - **Primary**: Swiss Industrial Precision
  - **Secondary**: Auditable Engineering Studio
  - **Tertiary**: Tactile Sustainable Craft

## 3. Architecture & File Structure
- **Framework**: Next.js (App Router, TypeScript, static/Vercel-ready, 100% client-side computation via Web Workers — zero backend latency or cold-start risk).
- **Directory Layout**:
  - `.stitch/`: `SITE.md` (Project Constitution) & `DESIGN.md` (Semantic Design System)
  - `src/engine/`: Pure functional TypeScript computational kernel (zero React/DOM dependencies):
    - `types.ts`: Canonical data types (Inner/Outer dimensions, Solution JSON, PPWR Audit, Carrier Rules)
    - `corrugatedPhysics.ts`: C-Flute/Double-Wall ID-to-OD rounding trap, FEFCO 0201 blank area, 32-ECT/44-ECT/48-ECT basis weight, McKee BCT stacking verification
    - `carrierRates.ts`: 2024 Legacy vs. 2026/12/21 UPS 50 lb AHS / FedEx / USPS 139-divisor & ceiling-inch rules
    - `packer3d.ts`: Deterministic 3D Extreme-Point Bin Packing (6-way orthogonal rotation, 2D diagonal rotation for elongated items, full base support, fragile buffer padding, cost-aware multi-box splitting)
    - `geometryVerifier.ts`: Independent mathematical verifier (zero overlap, zero out-of-bounds, full support integrity)
    - `suiteOptimizer.ts`: Outer-layer Box-Suite K-Medoids + Simulated Annealing Pareto optimizer + Zero-Box routing (SIPP / Plastic-Free Mailer) + Multi-Depth scored box solver
    - `impactCalculator.ts`: EU PPWR Art. 24 empty space ratio, US EPA WARM v16 corrugated & LDPE GHG factors, EPA GHG Hub 2025/2026 Scope 3 freight factors
    - `dxfGenerator.ts`: Pure TypeScript 1:1 ASCII DXF generator (`CUT` and `CREASE` layers) + 2D SVG dieline preview
    - `workers/optimizer.worker.ts`: Non-blocking Web Worker wrapper for 10,000-order replay & suite search
  - `src/i18n/`: Type-safe `en` and `zh-TW` translation dictionaries & React context
  - `src/components/`:
    - `HeaderBar.tsx`: Brand mark, Tariff Shock Time Machine toggle (`2024 Legacy` vs. `2026/12/21 Rules`), `EN / 繁體中文` switch, section navigation
    - `DualViewport3D.tsx`: Synced side-by-side Three.js (`@react-three/fiber`) 3D X-Ray comparison (Baseline oversized red box with translucent LDPE void fill vs. BoxSuite optimized/DIM-Safe green box with step-by-step packing & diagonal rotation animation)
    - `ControlDeck.tsx`: K-box count slider (`K = 3..12`), DIM-Safe mode, Zero-Box SIPP/Mailer toggle, fragile buffer sensitivity slider (`0..2 cm`), CSV uploader
    - `TrapCalculatorCard.tsx`: Zero-upload viral interactive widget ("Why a 12x12x12" box is a 13x13x13" billing & cardboard trap in 2026") + live 2D FEFCO 0201 SVG dieline + 1-click `.dxf` download
    - `BenchmarkDashboard.tsx`: Reproducible Kaggle Olist 10K Mixed / 3K Multi-Item replay dashboard, Pareto curve (Recharts), and 4 auditable KPI counters
    - `ComplianceAndExports.tsx`: EU PPWR Art. 24 Compliance Passport (JSON / printable PDF), Warehouse 3D Packing Slip Card, and 2026–2032 PPWR Timeline
    - `MethodologyView.tsx`: Transparent formulas, EPA WARM v16 citations, Olist cleaning audit log, sensitivity bounds, and honest boundary disclosures
  - `public/data/`: Pre-cleaned static compressed Kaggle Olist benchmarks (`olist-10k-mixed.json`, `olist-3k-multi.json`, `olist-cleaning-report.json`)
  - `scripts/`: `prepare-olist.ts` reproducible dataset preprocessing pipeline
  - `tests/`: Vitest unit & geometry invariant test suite + Playwright E2E tests
- **Navigation Strategy**: Clean sticky single-row studio header with direct anchor/tab switching (`Workbench`, `12×12×12 Trap & DXF`, `Olist 10K Benchmark`, `Methodology & PPWR`) + persistent Tariff Time Machine and Language switch.

## 4. Live Sitemap
- `[ ]` `/` — Main Interactive Workbench (Above-the-fold Synced 3D X-Ray Split-Screen, Control Deck, Impact KPIs, 12×12×12 Trap & DXF Generator, Olist 10K Benchmark & Pareto Explorer, EU PPWR Compliance Passport & Packing Slip Export, Methodology & Citations)

## 5. The Roadmap (Backlog)
- **High Priority (P0 — Core Engine & Benchmark)**:
  - Initialize Next.js + TypeScript + Vitest + Playwright + GitHub Actions CI.
  - Build reproducible Olist dataset pipeline & static benchmark JSONs (10K Mixed + 3K Multi-Item).
  - Implement pure-function 3D Extreme-Point packer, geometry verifier, corrugated physics (ID/OD C-Flute, FEFCO 0201, McKee BCT), 2026/12/21 carrier rules, Box-Suite SA optimizer, EPA WARM v16 impact calculator, and 1:1 ASCII DXF generator.
  - Achieve 100% green unit & geometric invariant tests (`npm test`).
- **Medium Priority (P1 — 3-Second WOW UI, Bilingual & First Deployment)**:
  - Build synced Dual-Viewport Three.js 3D X-Ray comparison with translucent LDPE air-pillow layer & step-by-step packing animation.
  - Build Tariff Shock Time Machine toggle (`2024` vs `2026/12/21`) and interactive `12×12×12` Trap + 2D SVG / `.dxf` Dieline Exporter.
  - Build Zero-Box routing (SIPP exemption + 100% curbside-recyclable paper mailer toggle) and custom CSV order uploader.
  - Complete 100% `en` / `zh-TW` localization with zero untranslated strings or layout shift.
  - Deploy live demo and conduct Round 1 three-role testing (Judge / SMB Merchant / Non-tech Consumer).
- **Low Priority (P2 — Differentiators, Polish & Submission)**:
  - Add 2D diagonal rotation for elongated SKUs (aspect ratio > 3) with 3D angled slide-in animation.
  - Add Multi-Depth scored box solver with 3D height cut-down fold animation.
  - Add EU PPWR Art. 24 Compliance Passport (JSON/PDF) & Warehouse 3D Packing Slip PDF export.
  - Conduct Round 2 three-role testing, finalize Playwright E2E, record 2:45 bilingual-subtitled English demo video, and submit early on Devpost.

## 6. Creative Freedom Guidelines
- Never fake numbers or invent runtime metrics: every displayed KPI must be deterministically computed by `src/engine/` from either the loaded Olist benchmark or the user's uploaded CSV.
- Keep the 3D canvas lightweight and hardware-accelerated (clean matte corrugated kraft textures, crisp wireframe edges, translucent void-fill meshes, smooth OrbitControls) so it loads cleanly on any judge's laptop without WebGL stutter.
- Preserve visual restraint: high-contrast typography, generous breathing room, and tactile controls over cluttered SaaS chrome.
