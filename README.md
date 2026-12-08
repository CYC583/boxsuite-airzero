<div align="center">

<img src="src/app/icon.svg" alt="BoxSuite logo" width="88" height="88" />

# BoxSuite

**Right-size your boxes from real orders — and stop filling them with plastic.**

Browser-native 3D box-set optimizer for small online shops · Arbiter Hacks V1 — Theme Track: *Rethinking Waste*

**[▶ Live Demo](https://boxsuite-airzero.vercel.app)** · **[Methodology & full results](docs/RESULTS_DETAIL.md)** · **[Devpost Writeup](docs/DEVPOST_SUBMISSION.md)**

[![CI](https://github.com/CYC583/boxsuite-airzero/actions/workflows/ci.yml/badge.svg)](https://github.com/CYC583/boxsuite-airzero/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-0F766E.svg)](./LICENSE)
[![Engine](https://img.shields.io/badge/Engine-Three.js%20%2B%20Web%20Workers-EA580C.svg)](#core-engineering)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-Vercel-000000.svg)](https://boxsuite-airzero.vercel.app)

</div>

---

Shops that stock a few standard boxes ship mostly air and fill it with plastic air pillows. BoxSuite replays a shop's real orders (public Olist data, any CSV, or a **Shopify export**), picks the box sizes that waste the least cardboard and plastic, estimates missing product sizes with a small ML model, and exports 1:1 `.DXF` dielines (cut, crease and score layers) for a box maker to check and produce. **Everything runs in the browser** — no backend, no database, no paid API, no data leaves the device.

![Step 2: packaging per 1,000 orders on 10,000 real orders](docs/screenshots/step2-per-1000-orders.png)

## Measured result

10,000 real mixed orders sampled from the 95,762 cleaned orders of the public [Olist dataset](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce). **This is a simulation** on real order data; there is no live shop pilot yet.

**One metric, one baseline, both modes:** total packaging mass (corrugated board + plastic film) per 1,000 orders, BoxSuite's 6 sizes vs. 4 stock box sizes that get the same paper mailers and diagonal placement. Only BoxSuite's sizes are pre-scored to cut down to the item's height.

| Per 1,000 orders | US mode | EU mode |
|---|---|---|
| **Total packaging (headline)** | **713.6 → 617.6 kg (−13.5%)** | **707.5 → 656.3 kg (−7.2%)** |
| Plastic air pillows (LDPE film) | 65.5 → 32.7 kg (−50%) | 65.1 → 36.5 kg (−44%) |
| Orders within the EU's 50% empty-space cap (PPWR Art. 24, from 2030) | 7.2% → 25.4% | 7.2% → 30.3% |
| Per 50,000 orders / yr | ≈4.8 t packaging · ≈11.8 t CO₂e | ≈2.6 t packaging · ≈3.6 t CO₂e |
| Against 10 stock sizes instead of 4 | −6.6% | −0.1% |

- **It holds on orders it never saw.** Designed on half the orders, scored on the other half: −13.7% (US) / −7.5% (EU). Per shop, for the 25 largest Olist sellers with sizes chosen from each shop's earlier orders, the median shop's later orders use 25.7% / 23.3% less packaging than with 4 stock sizes and 10.4% / 13.6% less than with 10 ([chart below](#per-shop)).
- **What does the work.** Against the cheapest alternative a shop could buy, the same 4 stock boxes pre-scored, BoxSuite's 6 sizes are still 10.5% (US) / 3.2% (EU) lighter and nearly double the orders within the cap (13.7% → 25.4%, 16.7% → 30.3%). Pre-scoring gives most of the plastic cut (all of it in EU mode); choosing sizes adds board and the cap. Two simple sizing rules we tried ("stock the sizes your orders use most", volume quantiles) do worse than that; the search beats the better one by 4.0% / 20.2% ([details](docs/RESULTS_DETAIL.md#search-vs-simple-rules)).
- **What it doesn't solve.** 74.6% of orders (US) are still over the 2030 cap: 90% are single items, where a fixed box set has a ceiling. A shop that already stocks 10 sizes gains little.

![Packaging per 1,000 orders vs. number of box sizes: BoxSuite search, the most-used-sizes rule, and the 4 stock sizes with and without multi-depth](docs/charts/search-vs-rules.png)

<a id="per-shop"></a>

![Per shop: packaging mass saved on each of 25 Olist sellers' later orders, against 4 and 10 stock sizes, US and EU mode](docs/charts/per-seller.png)

Every number is reprinted from the raw data by `npm run benchmark` and locked by snapshot tests. Attribution, other baselines, padding, void-fill and cost checks: [`docs/RESULTS_DETAIL.md`](docs/RESULTS_DETAIL.md).

## Architecture

```mermaid
flowchart LR
  subgraph IN["Input"]
    A1["Kaggle Olist orders<br/>(95,762 cleaned)"]
    A2["Any CSV<br/>(cm/g or in/lb)"]
    A3["Shopify orders +<br/>products export"]
    A4["A4 homography scanner<br/>(footprint, experimental)"]
  end
  subgraph ENG["Zero-backend engine (browser, Web Worker)"]
    B0["k-NN size estimator<br/>(weight + listing features)"]
    B1["Box-set search<br/>(greedy on 3D-packed cost + seeded SA)"]
    B2["Extreme-point 3D packer<br/>6 rotations · diagonal · multi-depth"]
    B3["Geometry + order verifier<br/>overlap · bounds · support · conservation"]
    B4["Empty-space ratio<br/>(Art. 24(3) definition)"]
  end
  subgraph OUT["Outputs"]
    C1["3D studio +<br/>drop illustration"]
    C2["kg per 1,000 orders ·<br/>pallet view · procurement CSV"]
    C3["1:1 FEFCO 0201 .DXF<br/>CUT / CREASE / SCORE"]
    C4["Empty-space ratio report (JSON)<br/>+ warehouse packing guide"]
  end
  A1 --> B1
  A2 --> B1
  A3 --> B0 --> B1
  A4 --> B2
  B1 <--> B2
  B2 --> B3 --> B4
  B4 --> C1
  B4 --> C2
  B4 --> C3
  B4 --> C4
```

## Core engineering

| Module | Source | What it does | Verifiable spec |
|---|---|---|---|
| 3D packer + verifier | [`packer3d.ts`](src/engine/packer3d.ts), [`geometryVerifier.ts`](src/engine/geometryVerifier.ts) | Extreme-point placement, 6 orthogonal rotations, diagonal fit for long items, multi-depth cut-down, 2-box splits, paper mailers | 0 overlaps, in bounds, ≥60% base support, every ordered unit placed once at its own size — **0 invalid on all 10,000 orders** (`npm run benchmark`) |
| Box-set optimizer | [`suiteOptimizer.ts`](src/engine/suiteOptimizer.ts), [`solverArena.ts`](src/engine/solverArena.ts) | Greedy forward selection on each order's 3D-packed cost, then a seeded (Mulberry32) simulated-annealing swap step, over K = 3…12 sizes; compares box sets only on orders all can pack | Deterministic; headline out of sample −13.7% vs. −14.0% in sample; ablation: greedy alone finds the same 6 sizes, annealing only helps at 3 sizes |
| ML size estimator | [`dimensionPredictor.ts`](src/engine/dimensionPredictor.ts), [`dimModelEval.ts`](src/engine/dimModelEval.ts) | Category-conditioned k-NN on log weight + listing features (name / description length, photo count) for SKUs without dimensions (e.g. Shopify) | Group-split held-out volume error ×1.54 (weight only ×1.64, category median ×1.98); box set from estimates keeps 92.0% of the waste saving (CI 85.5–98.4%, 25 folds); weight-only k-NN 91.0%, category median 45.5% |
| Dieline generator | [`dxfGenerator.ts`](src/engine/dxfGenerator.ts), [`corrugatedPhysics.ts`](src/engine/corrugatedPhysics.ts) | 1:1 FEFCO 0201 AutoCAD R12 `.DXF` with CUT, CREASE and multi-depth SCORE layers; C-flute dims and McKee compression check | Layer table and score lines unit-tested |
| Drop illustration | [`dropPhysics.ts`](src/engine/dropPhysics.ts) | Rigid-body drop from 46/76/91/122 cm: v₀ = √(2gh), kinetic energy, pairwise AABB separation, moving center of gravity | 0 item overlaps across all 90 frames (unit test); illustrative — no cushioning or breakage model |
| A4 scanner (experimental) | [`homography.ts`](src/engine/homography.ts) | 3×3 homography from the 4 corners of an A4 sheet (8×8 Gaussian elimination) to estimate an item's footprint; height entered by hand | <0.01 mm corner error on a noise-free synthetic perspective test; real photos are less accurate |

## Screenshots

| Step 1 — see the waste | Step 3 — dieline, `.DXF`, empty-space report |
|---|---|
| ![Step 1: stock box vs. right-sized box in 3D](docs/screenshots/step1-3d-studio.png) | ![Step 3 in EU mode: empty-space check against the 50% cap (metric stock sizes) and the 1:1 DXF cut file](docs/screenshots/step3-dieline-dxf.png) |
| **Shopify import — type mapping, "measure these first"** | **ML size estimator — held-out results** |
| ![Shopify import](docs/screenshots/shopify-import.png) | ![ML size estimator](docs/screenshots/ml-size-estimator.png) |

## Your own orders

Upload a CSV with `order_id`, dimensions (`length_cm`/`width_cm`/`height_cm` or `_in`) and optionally `weight_g`/`weight_lb`, `quantity`, `sku`, `category`, plus two optional merchant flags (yes/no):

- `ships_in_own_packaging` — the item can ship in its sales packaging, no shipper box (turn on *ship sturdy items in own packaging* in Advanced options; it applies to the baseline too). Once the column exists, unflagged items are "no".
- `fragile` — at least 2 cm of cushioning per side, never a mailer or own-packaging shipment.

Shopify: select the orders export and the products export together; product tags `ships-in-own-packaging` and `fragile` work the same way. **EU mode** (Step 2 → Market) picks from metric FEFCO sizes in mm on materials and the 50% cap only (no carrier input; the US carrier setting is ignored) and hides the US dollar figures and carrier settings. A metric sample CSV (cm/g) is offered in EU mode. **Sample Shopify Store** (Step 2) loads the 200-order Shopify sample in one click.

## Run and verify

```bash
npm install
npm run dev            # http://localhost:3000
npm run lint           # ESLint
npm run typecheck      # strict TypeScript
npm test               # all Vitest tests: npm run test:fast (unit) + npm run test:slow (headline + ML locks)
npm run build          # production build (static)
npm run test:e2e       # Playwright end-to-end tests
npm run benchmark      # reprints every published number from the raw order data
npm run train:dims     # retrains the size estimator deterministically
npm run prepare:olist  # rebuilds the order datasets from the public Olist CSVs (npx tsx scripts/prepare-olist.ts)
npm run prepare:sellers  # rebuilds data/olist-top-sellers.json, the 25 largest sellers for the per-shop benchmark
```

CI runs lint → typecheck → tests → build → end-to-end tests on every push to `main`.

## Contributing & license

See [CONTRIBUTING.md](CONTRIBUTING.md). Released under the [MIT License](LICENSE).
