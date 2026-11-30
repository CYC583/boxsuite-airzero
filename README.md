# BoxSuite — AirZero 3D Packaging & EU PPWR Compliance Engine

> **Arbiter Hacks V1 — Theme Track: Rethinking Waste**  
> Browser-native 3D box-suite optimization, EU Regulation (EU) 2025/40 (PPWR Art. 24) empty-space compliance auditing, 2026/12/21 UPS/USPS dimensional-weight auditing, and 1:1 industrial FEFCO 0201 `.DXF` dieline generation — **100% client-side, zero backend, deterministic Web Worker engine**.

## Why BoxSuite Exists

E-commerce parcels routinely ship **30–77% air** stuffed with non-recyclable LDPE air pillows. Two mandatory forces converged in 2026:

1. **EU PPWR (`Regulation (EU) 2025/40`, Art. 24)** — Applicable across the EU since August 12, 2026; its Art. 24 caps e-commerce empty space at **50% from January 1, 2030** (or 36 months after the Commission's calculation-method act, if later) and explicitly counting **all void fill** (air pillows, bubble wrap, kraft paper, foam) as empty space.
2. **2025–2026 Carrier Dimensional-Weight Cliffs** — UPS, FedEx, and USPS (Postal Bulletin `pb22705`, July 2026) unified on a **139 DIM divisor + ceiling-inch rounding** on every dimension, and on **December 21, 2026** UPS raises the AHS minimum billable weight to **50 lb**. Because C-Flute corrugated walls add `+0.375"` to L/W and `+0.625"` to H, a standard `12×12×12"` stock box is laser-billed as **`13×13×13"` (2,197 in³)** — breaking the USPS 1,728 in³ threshold and inflating corrugated waste.

## Core Engineering Highlights

- **Pure Functional Computational Kernel (`src/engine/`)**: Zero React/DOM dependencies, running in a dedicated browser Web Worker.
  - **3D Extreme-Point Bin Packing** (`packer3d.ts`): 6-way orthogonal rotation, full base support ($\ge 60\%$ footprint), fragile buffer padding sensitivity (`0–2 cm`), 2D horizontal diagonal rotation for elongated SKUs (aspect ratio $> 3$), Multi-Depth scored box height cut-down, and cost-aware multi-box splitting.
  - **Independent Mathematical Geometry Verifier** (`geometryVerifier.ts`): Verifies 0 out-of-bounds, 0 pairwise 3D AABB overlaps, and full base support on every packed carton.
  - **Corrugated Industrial Physics** (`corrugatedPhysics.ts`): Exact C-Flute / BC-Flute ID-to-OD model, **DIM-Safe Golden Inset** sizing, FEFCO 0201 blank area $(2L + 2W + 1.25)(H + W)$, and **McKee (1963) BCT** stacking verification.
  - **Box-Suite Pareto Optimizer** (`suiteOptimizer.ts`): Seeded deterministic Greedy + Simulated Annealing search across $K = 3..12$ box SKUs with material shadow pricing and Zero-Box routing (SIPP / sales-packaging exemption under PPWR Art. 24 + 100% curbside-recyclable paper mailer option).
  - **1:1 Industrial `.DXF` Generator** (`dxfGenerator.ts`): Pure TypeScript AutoCAD R12 (`AC1009`) ASCII DXF output with separated `CUT` (solid) and `CREASE` (dashed) CAD layers.
- **ML SKU Dimension Predictor** (`dimensionPredictor.ts`): Category-conditioned k-NN that estimates L×W×H from category + shipping weight for merchants who never measured their products. Leak-free SKU hold-out: median volume error ×1.58 (vs ×1.92 category median); a box set designed from predicted dims keeps 86.7% of the waste saving on 400 held-out orders. Retrain with `npm run train:dims`.
- **Reproducible Real Open-Data Benchmark**: Includes `scripts/prepare-olist.ts` to download and audit the official Kaggle/Olist Brazilian E-Commerce Dataset (95,762 valid unique orders) into deterministic `olist-10k-mixed.json` and `olist-3k-multi.json` benchmarks.
- **Bilingual Studio UI (`EN` / `繁體中文`)**: Synced dual-viewport Three.js 3D X-Ray split-screen, Tariff Time Machine (`2024 Legacy` vs. `2026/12/21 Active`), interactive `12×12×12"` Trap & DXF exporter, and EU PPWR Compliance Passport (`.JSON`) / Warehouse 3D Packing Guide (`.PDF`).

## Quick Start & Verification

```bash
npm install
npm run typecheck   # Strict TypeScript check
npm test            # 21 Vitest tests (engine, physics, ML hold-out, 250-order Olist geometric invariants)
npm run dev         # Launch local workbench at http://localhost:3000
```

## Measured Result (3,000 real multi-item Olist orders, per 1,000 orders)

| | Typical 3-box set | BoxSuite K = 6 |
|---|---|---|
| Cardboard | 854.6 kg | 832.0 kg |
| LDPE air-pillow film (1.5 g/L of void) | 75.7 kg | 43.4 kg |
| Orders within PPWR 2030 50% cap | 17.7% | 49.4% |

To regenerate the Olist benchmark datasets from the official public CSVs:

```bash
npm run prepare:olist
```

## License

MIT
