# Devpost Submission — BoxSuite (AirZero)

**Track:** Arbiter Hacks V1 — Theme Track: *Rethinking Waste*  
**Tagline:** Stop paying to ship air. Browser-native 3D box-suite optimizer, EU PPWR 50% empty-space compliance engine, and 1:1 factory `.DXF` dieline generator.

---

## Mandatory Theme Track Paragraph: Targeted Waste Problem & Measurement Framework

**Targeted Waste Problem & Measurement Framework:**  
BoxSuite targets upstream corrugated cardboard and non-recyclable LDPE plastic void-fill waste caused by oversized e-commerce shipping cartons ("shipping air"), where up to 40% of parcel volume in certain categories is empty space and **EU Regulation (EU) 2025/40 (PPWR Art. 24)**—applicable across the EU since August 12, 2026—caps e-commerce empty space at **50% from January 1, 2030** while explicitly counting **all void fill** (air pillows, bubble wrap, kraft paper, foam) as empty space. Simultaneously, UPS, FedEx, and USPS (Postal Bulletin `pb22705`, July 2026) unified on a **139 DIM divisor + ceiling-inch rounding** on every dimension, and on **December 21, 2026**, UPS raises the Additional Handling Surcharge (AHS) minimum billable weight to **50 lb**.

We measure effectiveness across two auditable tiers:
1. **Reproducible Open-Data Benchmark:** Replaying **10,000 real mixed orders** and **3,000 real multi-item orders** cleaned from the public **Kaggle Olist Brazilian E-Commerce Dataset** (95,762 valid unique orders; full ETL audit script in `scripts/prepare-olist.ts`) to compare a standard 3-box SMB baseline (or a merchant's custom current boxes) against our deterministic Simulated Annealing $K$-box suite across four auditable metrics:
   - **EU PPWR Art. 24 compliance rate** (orders $\le 50\%$ empty space);
   - **Corrugated board mass eliminated (kg)** via exact FEFCO 0201 blank area $(2L + 2W + 1.25)(H + W)$ and 32-ECT/44-ECT/48-ECT basis weights;
   - **LDPE void-fill mass eliminated (kg)** from remaining headspace volume;
   - **Lifecycle GHG avoided (MTCO₂e)** via **US EPA WARM v16** (3.32 MTCO₂e/short ton corrugated; 1.82 MTCO₂e/short ton LDPE film) and **EPA GHG Hub 2025/2026** freight truck factors (1.309 kg CO₂e/vehicle-mile)—complete with a **4-tier fragile-padding sensitivity stress test** (`0.0 cm`, `0.5 cm`, `1.0 cm`, `2.0 cm`) proving substantial waste reduction even under heavy glass/ceramic cushioning.
2. **Real-World Merchant Pilot Protocol:** Designed around a 30-day before-and-after audit comparing carrier dimensional-weight invoices, corrugated carton procurement tonnage, and void-fill roll consumption per 1,000 shipped orders.

---

## Measured Results (reproducible: `npm test`, `npm run train:dims`)

Replaying **2,924 packable real multi-item Olist orders** against a typical 3-box SMB stock set (UPS Ground, 0 cm padding, K = 6 boxes):

| Per 1,000 orders shipped | Typical 3-box set | BoxSuite K = 6 | Change |
|---|---|---|---|
| Corrugated cardboard | 854.6 kg | 832.0 kg | −2.6% |
| LDPE air-pillow film | 75.7 kg | 43.4 kg | **−42.7%** |
| Orders within the PPWR 2030 50% empty-space cap | 17.7% | 49.4% | **×2.8** |

- Cardboard falls only modestly because right-sized boxes still need walls; the big win is the plastic void fill that the EU will count as empty space. Plastic mass uses **1.5 g LDPE per liter of void** (Pregis 19 µm, 200×130 mm air-pillow film spec; upper end of our 1.2–1.6 g/L estimate).
- Projected to a 50,000-order/yr merchant: ≈ 2.7 t packaging avoided and ≈ 20.8 t CO₂e (US EPA WARM v16; 65% of that comes from fewer freight trailer trips, our least certain factor).
- A 4-tier fragile-padding stress test (0 / 0.5 / 1 / 2 cm) runs on the same full order set; the active tier is guaranteed by a unit test to equal the headline numbers.

## Machine Learning: "Never measured your products?"

Most small sellers know each SKU's **category and shipping weight** but not its L×W×H, which blocks any cartonization tool. BoxSuite ships a **category-conditioned k-NN regressor** (log-weight space, cube-root weight scaling, k = 9) trained on 8,500 real Olist products, with a leak-free 20% SKU hold-out:

| Hold-out (1,730 SKUs) | Global median | Category median | **k-NN** | k-NN safe (P75) |
|---|---|---|---|---|
| Median volume error | ×2.38 | ×1.92 | **×1.58** | ×1.94 |
| Box too small for the real item | 68.0% | 58.8% | 52.0% | **26.1%** |

**Decision-level test:** a 6-box set designed purely from *predicted* dims for 400 held-out orders (515 never-seen SKUs), then scored on their *true* dims, keeps **86.7% of the waste saving and 98.3% of the cost saving** (category-median baseline: 80.4% / 99.9%). Honest takeaway: box-set design is robust to dimension error; k-NN's extra value is per-item packing and halving too-small boxes in safe mode. Model + metrics: `public/data/dim-model.json`, code: `src/engine/dimensionPredictor.ts`, tests: `tests/unit/dimensionPredictor.test.ts`.

## Inspiration

Enterprise giants like Amazon have invested billions to eliminate 5.4 million metric tons of packaging waste and certify 28 million SIPP SKUs. Meanwhile, millions of SMB Shopify, WooCommerce, and Amazon FBM sellers are stuck buying whole-inch stock cartons (`12×10×8"`, `12×12×12"`), stuffing them with plastic air pillows, and silently paying a **15%–50% "cardboard wall rounding tax"** because C-Flute corrugated walls (`+0.375"` L/W, `+0.625"` H) push every whole-inch box up a full inch under 2025–2026 carrier laser scanners. Existing enterprise cartonization software costs \$189–\$249+/month or requires weeks of WMS integration. We built **BoxSuite** to put industrial-grade 3D box-suite optimization directly in any browser—free, open-source, and zero-backend.

## What It Does

1. **Step 1 — Full-Bleed 3D Packaging Studio (`See the Waste`):** Side-by-side 1:1 to-scale Three.js studio rendering a merchant's oversized stock box vs. BoxSuite's right-sized carton—complete with procedural corrugated kraft texture, shipping barcode stickers, animated hinged top flaps, glossy LDPE air pillows, 3D CAD dimension rulers, step-by-step packing scrubber, custom order sandbox, 1-click random real Olist order draw, and a 3-carrier (`UPS / FedEx / USPS`) 2024 vs. 2026/12/21 Tariff Shock comparison.
2. **Step 2 — 10,000-Order Box-Suite Optimizer & 3D Pallet Simulation (`Optimize Suite`):** Runs a deterministic Greedy + Simulated Annealing solver in a browser Web Worker to find the Pareto-optimal $K$-box procurement set ($K = 3..12$), visualizes fleet-wide cube savings on a **3D 48×40" GMA wooden pallet**, displays a **4-tier fragile-padding sensitivity stress test**, lets merchants edit their own baseline boxes or upload any CSV, and allows clicking **any real audited Olist order** to jump straight into its 3D before/after view.
3. **Step 3 — 12×12×12" Hidden Fee Checkup, 3D Fold Preview & 1:1 Factory `.DXF` (`Checkup & DXF`):** Exposes why standard whole-inch boxes trigger USPS `1,728 in³` and UPS `10,368 in³` cliffs, computes **DIM-Safe Golden Inside Dimensions** (e.g., `11.5×9.5×7.25"`), previews the 2D flat FEFCO 0201 cut sheet folding into a 3D box, and exports **AutoCAD R12 (`AC1009`) 1:1 `.DXF` cut files** (`CUT` and `CREASE` layers), **EU PPWR Compliance Passports (`.JSON`)**, **Warehouse 3D Packing Slips (`.PDF`)**, and **verifiable 3D Solution `.JSON`**.

**Trust layer — why a smaller box does not mean more breakage or fake numbers:**
- **ISTA-3A Drop Test:** Replays the packed carton at the four ISTA-3A parcel drop heights (46 / 76 / 91 / 122 cm) with impact velocity, kinetic energy, pairwise 3D AABB collision (0 overlap), and a live center-of-gravity marker — so right-sizing is checked against product protection, not just volume.
- **Solver Arena:** Runs Greedy, k-Medoids, and our Simulated Annealing suite on the same orders and seed, showing cost, PPWR 2030 readiness, and the SA convergence trace side by side.
- **Scan A4:** Measures an item's footprint from a webcam/photo by using an A4 sheet as a reference (perspective homography), so merchants without a SKU dimension database can still start.
- **SHA-256 Audit Digest:** Hashes the live geometry-verifier counts, solver seed, and waste metrics; editing any reported number invalidates the digest.

## How We Built It

- **Pure Functional Computational Kernel (`src/engine/`):** Zero React/DOM dependencies, running asynchronously inside a Web Worker (`optimizer.worker.ts`) with a seeded Mulberry32 PRNG (`20261221`) for 100% deterministic reproducibility.
  - **3D Extreme-Point Packer (`packer3d.ts`):** 6-way orthogonal rotation, full base support ($\ge 60\%$ footprint), 2D horizontal diagonal rotation for elongated items (aspect ratio $> 3$), Multi-Depth scored height cut-down, cost-aware 2-box splitting, and Zero-Box routing (SIPP / sales-packaging exemption under PPWR Art. 24 + 100% curbside-recyclable paper mailers).
  - **Independent Geometry Verifier (`geometryVerifier.ts`):** Mathematically asserts 0 overlaps, 0 out-of-bounds, and 100% base support on every packed carton.
  - **Industrial Corrugated Physics (`corrugatedPhysics.ts`):** Exact C-Flute/BC-Flute ID-to-OD tolerances, FEFCO 0201 blank area, and McKee (1963) BCT stacking load checks.
- **Frontend & 3D:** Next.js 15, TypeScript, Tailwind CSS v4, Three.js (`@react-three/fiber` + `@react-three/drei`), Recharts, and 100% EN / Traditional Chinese (`zh-TW`) localization.
- **ML Dimension Predictor (`dimensionPredictor.ts`, `dimModelEval.ts`, `scripts/train-dim-model.ts`):** k-NN regressor, SKU-hash hold-out, decision-level evaluation, lazily loaded 159 KB model.
- **Automated Testing & CI:** 21 Vitest tests (engine, corrugated/drop physics, ML hold-out metrics, and a 250-order real Kaggle Olist geometric invariant regression), Playwright E2E workflow tests, and GitHub Actions CI.

## What's Next

- Direct 1-click Shopify & WooCommerce OAuth order import.
- Multi-box 3D pallet mixed-SKU palletization and 53-ft trailer load plans.
- 30-day live merchant pilot validation tracking real carrier DIM invoices and corrugated tonnage.
