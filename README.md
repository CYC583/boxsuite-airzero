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

**One headline metric and one baseline in both modes:** total packaging mass (corrugated board + plastic film) per 1,000 orders, 6 BoxSuite sizes vs. 4 stock box sizes packed with the same paper mailers and diagonal placement. Only BoxSuite's sizes are pre-scored to cut down to the item's height, and that alone gives most of the plastic cut: pre-scored versions of the same 4 stock boxes use 40.4 / 36.0 kg.

- **US mode: −13.5%** (713.6 → 617.6 kg per 1,000 orders; UPS Ground, 0.5 cm padding)
- **EU mode: −7.2%** (707.5 → 656.3 kg; metric sizes, no carrier rates)

| Same baseline: 4 stock sizes, same mailers and diagonal placement | US mode | EU mode |
|---|---|---|
| **Total packaging / 1,000 orders (headline)** | **−13.5%** (713.6 → 617.6 kg) | **−7.2%** (707.5 → 656.3 kg) |
| Plastic air pillows (LDPE film) / 1,000 orders | 65.5 → 32.7 kg (−50%) | 65.1 → 36.5 kg (−44%) |
| Corrugated board / 1,000 orders | 648.1 → 584.9 kg | 642.4 → 619.8 kg |
| Orders with ≤50% empty space (EU PPWR Art. 24 cap, from 2030) | 7.2% → 25.4% | 7.2% → 30.3% |
| Per 50,000 orders / yr | ≈4.8 t packaging · ≈11.8 t CO₂e (US EPA WARM v16) | ≈2.6 t packaging · ≈3.6 t CO₂e (FEFCO board, Plastics Europe LDPE; [sources](docs/RESULTS_DETAIL.md#co2e-and-scale)) |
| Against 10 stock sizes instead of 4 | −6.6% | −0.1% |

**Per shop, not just pooled.** The 10,000 orders mix about 3,000 sellers. Treating each of the 25 largest Olist sellers as its own shop, with sizes chosen from its earlier orders and measured on its later ones, the median shop uses **25.7% (US) / 23.3% (EU) less packaging** than with 4 stock sizes, and **10.4% / 13.6% less** than with 10 stock sizes. Not every shop gains: against 10 stock sizes, 7 of 25 shops are heavier in US mode. [Details](docs/RESULTS_DETAIL.md#per-shop-the-25-largest-olist-sellers).

![Per shop: packaging mass saved on each of 25 Olist sellers' later orders, against 4 and 10 stock sizes, US and EU mode](docs/charts/per-seller.png)

**Does the search beat a simple rule?** Against "stock the K sizes your orders use most" (same candidates, same packing), the search is lighter at every K in both modes, by 4.0% (US) and 20.2% (EU) at K = 6. In US mode the rule comes close from K = 6 up, so most of the US gain comes from stocking more, well-chosen sizes. Pre-scored versions of the 4 stock boxes alone cut most of the plastic. [Details](docs/RESULTS_DETAIL.md#search-vs-simple-rules).

![Packaging per 1,000 orders vs. number of box sizes: BoxSuite search, the most-used-sizes rule, and the 4 stock sizes with and without multi-depth](docs/charts/search-vs-rules.png)

Other checks, US mode, each with its baseline named:

| Check | Compared against | Total packaging |
|---|---|---|
| Off-the-shelf sizes only (no custom, no pre-scored boxes) | 4 stock sizes, same mailers and diagonal placement | −11.3%, cap 7.2% → 11.5% |
| 6 stock sizes · 4 sizes vs. 4 | same mailers and diagonal placement | −8.2% · −3.2% |
| Status quo | 4 stock sizes, boxes only (no mailers, no diagonal) | −15.1%, cap 5.3% → 25.4% |
| Out of sample | status quo; designed on half the orders, scored on the other half | −15.2% (in sample −15.9%) |

- **Honest about what's left:** 74.6% of orders are still over the cap in US mode (69.8% in EU mode) — 90% are single items, where a fixed box set has a ceiling.
- Details: [`docs/RESULTS_DETAIL.md`](docs/RESULTS_DETAIL.md) ([EU mode](docs/RESULTS_DETAIL.md#eu-mode)).

Every number is reprinted from the raw data by `npm run benchmark`, and the headline is locked by a snapshot test.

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
    B1["Simulated-annealing<br/>box-set search (seeded)"]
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
| Box-set optimizer | [`suiteOptimizer.ts`](src/engine/suiteOptimizer.ts), [`solverArena.ts`](src/engine/solverArena.ts) | Seeded (Mulberry32) greedy + simulated annealing over K = 3…12 sizes; compares both box sets only on orders both can pack; side-by-side with two simple baselines (evenly spaced sizes, volume-quantile sizing) | Deterministic; out-of-sample −15.2% vs. in-sample −15.9% |
| ML size estimator | [`dimensionPredictor.ts`](src/engine/dimensionPredictor.ts), [`dimModelEval.ts`](src/engine/dimModelEval.ts) | Category-conditioned k-NN on log weight + listing features (name / description length, photo count) for SKUs without dimensions (e.g. Shopify) | Group-split held-out volume error ×1.54 (weight only ×1.64, category median ×1.98); box set from estimates keeps 92.0% of the waste saving (CI 85.5–98.4%, 25 folds) vs. 45.5% for the category median |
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
