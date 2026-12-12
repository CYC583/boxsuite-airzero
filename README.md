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

Shops that stock a few standard boxes ship mostly air and fill it with plastic air pillows. BoxSuite replays a shop's real orders (public Olist data, any CSV, or a **Shopify export**), searches for the box sizes that use the least cardboard and plastic (and, in US mode, cost least to ship), estimates missing product sizes with a small ML model, and exports 1:1 `.DXF` dielines (cut, crease and score layers) for a box maker to check and produce. **Everything runs in the browser** — no backend, no database, no paid API, no data leaves the device.

![Step 2: packaging per 1,000 orders on 10,000 real orders](docs/screenshots/step2-per-1000-orders.png)

## Measured result

10,000 real mixed orders sampled from the 95,762 cleaned orders of the public [Olist dataset](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce). **This is a simulation** on real order data; there is no live shop pilot yet.

**One metric in both modes:** total packaging mass (corrugated board + plastic film). The stock boxes get the same paper mailers and diagonal placement; only BoxSuite's sizes are pre-scored to cut down to the item's height.

**Headline, per shop:** for each of the 25 largest Olist sellers, 6 sizes chosen from its earlier orders and scored on its later ones. Against 6 stock sizes the median shop uses **11.3% to 17.3% less packaging (US mode) and 15.2% to 15.5% less (EU mode)**; 21 to 25 of the 25 shops are lighter. The range is the two ways the 6 stock sizes were chosen: by a rule fixed before we saw results (the larger figure) and by a reviewer afterwards (the smaller) ([stock ladders](docs/RESULTS_DETAIL.md#stock-ladders-of-6-and-10-sizes)).

The pooled benchmark below (10,000 orders from about 3,000 sellers, 6 sizes vs. 4 stock sizes) is what the app shows when it opens:

| Per 1,000 orders, 10,000 pooled orders | US mode | EU mode |
|---|---|---|
| **Total packaging, vs. 4 stock sizes** | **713.6 → 617.6 kg (−13.5%)** | **707.5 → 629.2 kg (−11.1%)** |
| Plastic air pillows (LDPE film) | 65.5 → 32.6 kg (−50%) | 65.1 → 31.8 kg (−51%) |
| Orders within the EU's 50% empty-space cap (PPWR Art. 24, from 2030 at the earliest) | 7.2% → 25.4% | 7.2% → 27.3% |
| Per 50,000 orders / yr | ≈4.8 t packaging · ≈11.8 t CO₂e | ≈3.9 t packaging · ≈4.7 t CO₂e |
| Same number of sizes as the stock set (4 / 6 / 10) | −3.7% / −8.2% / −12.2% | −1.7% / −5.8% / −9.3% |

- **Same shelf space.** The last row gives BoxSuite exactly as many sizes as the stock set, against the 6- and 10-size stock sets we picked by hand. The result depends on that choice: with a rule fixed before looking at results, or the sizes a reviewer picked afterwards, 6 vs. 6 and 10 vs. 10 give −4.4% to −11.1%, and BoxSuite's 6 sizes against 10 stock sizes run from 6.6% lighter (our set) to 1.3% heavier (the reviewer's) ([stock ladders](docs/RESULTS_DETAIL.md#stock-ladders-of-6-and-10-sizes)). More sizes need more shelf space, so 6 is the default.
- **It holds on orders it never saw.** Per shop, for the 25 largest Olist sellers with sizes chosen from each shop's earlier orders, the median shop's later orders use 25.7% / 23.3% less packaging than with 4 stock sizes, 11.3% to 17.3% less than with 6 (two stock ladders) and 9.9% / 13.6% less than with 10 ([chart below](#per-shop)). A random half-split of the pooled orders gives −13.2% / −11.3%.
- **What does the work.** Against the simplest upgrade a shop could buy, the same 4 stock boxes pre-scored (they cost a little more than plain ones), BoxSuite's 6 sizes are still 10.5% (US) / 7.2% (EU) lighter, with more orders within the cap (13.7% → 25.4%, 16.7% → 27.3%). How the plastic cut splits between pre-scoring and size choice depends on which is applied first (US film: pre-scoring first 65.5 → 40.4 → 32.6 kg; sizes first, against the boxes-only stock set, 66.9 → 50.2 → 33.1 kg); the board saving comes from the size choice. The gain comes from choosing sizes by packing the shop's own orders in 3D, not from the objective's weights: the same search minimising mass alone is 1.4% / 0.6% lighter at 6 sizes, and BoxSuite's default trades that for less film, more orders within the cap in EU mode and cheaper US shipping. A simple rule gets close at 6 sizes: against the best one (most-used sizes, votes weighted by board mass) the search is 1.3% (US) / 6.1% (EU) lighter, and 9.1% / 11.6% lighter at 4 sizes. At 6 sizes an exhaustive check shows the search result is the exact optimum of its objective ([details](docs/RESULTS_DETAIL.md#search-vs-simple-rules)).
- **What it doesn't solve.** 74.6% of orders (US) are still over the 2030 cap: 90% are single items, where a fixed box set has a ceiling. Against 10 stock sizes, 7 of the 25 shops are heavier on their later orders in US mode.

![At 6 sizes: packaging mass against the share of orders within the 50% cap, for stock boxes, three simple rules, the same search on plain objectives and BoxSuite's default](docs/charts/mass-vs-cap.png)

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
    B1["Box-set search<br/>(greedy on 3D-packed cost + swaps;<br/>exact up to 4 sizes)"]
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
| Box-set optimizer | [`suiteOptimizer.ts`](src/engine/suiteOptimizer.ts), [`solverArena.ts`](src/engine/solverArena.ts) | Greedy forward selection on each order's 3D-packed cost, designed on every order (up to 10,000), then a swap local search, over K = 3…12 sizes; up to 4 sizes every combination is checked (exact optimum); compares box sets only on orders all can pack | Deterministic; pooled benchmark out of sample −13.2% (US) / −11.3% (EU); exhaustive check at K = 6 (169,911 sets US, 98,280 EU): greedy + swaps is the optimum of the objective in both modes; at EU K = 5 it is 0.19% above; ablation: greedy alone finds the same sets at 6–12 sizes |
| ML size estimator | [`dimensionPredictor.ts`](src/engine/dimensionPredictor.ts), [`dimModelEval.ts`](src/engine/dimModelEval.ts) | Category-conditioned k-NN on log weight + listing features (name / description length, photo count) for SKUs without dimensions (e.g. Shopify) | Group-split held-out volume error ×1.54 (weight only ×1.64, category median ×1.98); on the 55.5% of test SKUs with no near-twin in training the listing features add nothing (×1.63 vs. ×1.61 weight only); per shop (25 sellers, products unseen): measure the top 5 products, estimate the rest → 96.3% of the saving kept; one median size for the rest 77.5% (the model saves 5.1 percentage points more packaging, paired, CI +1.1 to +9.1); model alone 59.4%, below a generic set (75.7%); not significantly better than the category median (+1.4 points, CI −0.2 to +2.9) or copying the nearest measured product (−0.3, CI −1.6 to +0.9) |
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
