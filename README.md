<div align="center">

<img src="src/app/icon.svg" alt="BoxSuite logo" width="88" height="88" />

# BoxSuite

**Right-size your boxes from real orders — and stop filling them with plastic.**

Browser-native 3D box-set optimizer for small online shops · Arbiter Hacks V1 — Theme Track: *Rethinking Waste*

**[▶ Live Demo](https://boxsuite-airzero.vercel.app)** · **[Methodology & full results](docs/RESULTS_DETAIL.md)** · **[Devpost Writeup](docs/DEVPOST_SUBMISSION.md)**

[![CI](https://github.com/CYC583/boxsuite-airzero/actions/workflows/ci.yml/badge.svg)](https://github.com/CYC583/boxsuite-airzero/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-0F766E.svg)](./LICENSE)
[![EU PPWR Art. 24](https://img.shields.io/badge/EU%20PPWR-Art.%2024%20empty--space%20ratio-2563EB.svg)](https://eur-lex.europa.eu/eli/reg/2025/40/oj)
[![Engine](https://img.shields.io/badge/Engine-Three.js%20%2B%20Web%20Workers%20%2B%20Web%20Crypto-EA580C.svg)](#core-engineering)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-Vercel-000000.svg)](https://boxsuite-airzero.vercel.app)

</div>

---

Shops that stock a few standard boxes ship mostly air and fill it with plastic air pillows. BoxSuite replays a shop's real orders (public Olist data, any CSV, or a **Shopify export**), picks the box sizes that waste the least cardboard and plastic, estimates missing product sizes with a small ML model, and exports factory-ready `.DXF` dielines. **Everything runs in the browser** — no backend, no database, no paid API, no data leaves the device.

![Step 2: packaging per 1,000 orders on 10,000 real orders](docs/screenshots/step2-per-1000-orders.png)

## Measured result

10,000 real mixed orders sampled from the 95,762 cleaned orders of the public [Olist dataset](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce) (9,887 that both box sets can pack), UPS Ground, 0.5 cm padding, 6 BoxSuite sizes vs. a 4-box stock set:

| Per 1,000 orders | 4 stock boxes | BoxSuite | Change |
|---|---|---|---|
| Void to fill (any material) | 44,584 L | 21,842 L | −51% |
| Corrugated board | 660.4 kg | 584.8 kg | −11.5% |
| LDPE air-pillow film (derived: 1.5 g/L of void, if filled with pillows) | 66.9 kg | 32.6 kg | −51% |
| **Total packaging** | **727.3 kg** | **617.4 kg** | **−15.1%** vs. this assumed set |
| Orders with ≤50% empty space (EU PPWR Art. 24 cap, from 2030) | 5.3% | 25.4% | ×4.8 |

- **This is a simulation** on real order data; there is no live shop pilot yet.
- **US mode like-for-like: −6.6% to −13.5%** (−15.1% vs. our assumed 4-box set; 4 sizes vs. 4: −3.1%). The saving depends on the shop's current boxes; like-for-like means the stock sets get the same packing features: vs. 4 stock sizes −13.5%, vs. 6 −8.2%, vs. 10 −6.6%.
- **Robust:** out of sample (designed on half the orders, scored on the other half) −15.2%; plain off-the-shelf sizes only −13.0%; 1 cm padding −11.2%.
- **EU mode** (metric sizes, no carrier, like-for-like vs. 4 metric stock sizes): plastic −44%, within the cap 7.2% → 30.3%, total mass −7.2% (≈0% vs. 10 stock sizes) — [details](docs/RESULTS_DETAIL.md#eu-mode).
- **Honest about what's left:** 74.6% of orders are still over the cap — 90% are single items, where a fixed box set has a ceiling.
- **CO₂e (materials, US EPA WARM v16):** ≈13.6 t per 50,000 orders a year if every avoided box would have been recycled (≈14.1 t at the US 96.5% box recycling rate). EU mode uses European factors instead (FEFCO corrugated cradle-to-grave, Plastics Europe LDPE resin): ≈4.1 t on its own box set; sources in [`docs/RESULTS_DETAIL.md`](docs/RESULTS_DETAIL.md#co2e-and-scale).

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
    C4["Empty-space ratio report<br/>+ SHA-256 checksum"]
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
| Box-set optimizer | [`suiteOptimizer.ts`](src/engine/suiteOptimizer.ts), [`solverArena.ts`](src/engine/solverArena.ts) | Seeded (Mulberry32) greedy + simulated annealing over K = 3…12 sizes; compares both box sets only on orders both can pack; side-by-side with greedy and K-medoids | Deterministic; out-of-sample −15.2% vs. in-sample −15.9% |
| ML size estimator | [`dimensionPredictor.ts`](src/engine/dimensionPredictor.ts), [`dimModelEval.ts`](src/engine/dimModelEval.ts) | Category-conditioned k-NN on log weight + listing features (name / description length, photo count) for SKUs without dimensions (e.g. Shopify) | Group-split held-out volume error ×1.54 (weight only ×1.64, category median ×1.98); box set from estimates keeps 91.9% of the waste saving (CI 85.5–98.4%, 25 folds) vs. 46.2% for the category median |
| Dieline generator | [`dxfGenerator.ts`](src/engine/dxfGenerator.ts), [`corrugatedPhysics.ts`](src/engine/corrugatedPhysics.ts) | 1:1 FEFCO 0201 AutoCAD R12 `.DXF` with CUT, CREASE and multi-depth SCORE layers; C-flute dims and McKee compression check | Layer table and score lines unit-tested |
| Drop illustration | [`dropPhysics.ts`](src/engine/dropPhysics.ts) | Rigid-body drop from 46/76/91/122 cm: v₀ = √(2gh), kinetic energy, pairwise AABB separation, moving center of gravity | 0 item overlaps across all 90 frames (unit test); illustrative — no cushioning or breakage model |
| A4 scanner (experimental) | [`homography.ts`](src/engine/homography.ts) | 3×3 homography from the 4 corners of an A4 sheet (8×8 Gaussian elimination) to estimate an item's footprint; height entered by hand | <0.01 mm corner error on a noise-free synthetic perspective test; real photos are less accurate |
| Integrity checksum | [`cryptoAudit.ts`](src/engine/cryptoAudit.ts) | Web Crypto SHA-256 over canonical JSON of the exported report | Detects a 1-digit edit (unit test); no key, so it is a checksum, not a signature |

## Screenshots

| Step 1 — see the waste | Step 3 — dieline, `.DXF`, checksum |
|---|---|
| ![Step 1: stock box vs. right-sized box in 3D](docs/screenshots/step1-3d-studio.png) | ![Step 3: 3D fold preview, DXF download and SHA-256 check](docs/screenshots/step3-dieline-dxf.png) |
| **Shopify import — type mapping, "measure these first"** | **ML size estimator — held-out results** |
| ![Shopify import](docs/screenshots/shopify-import.png) | ![ML size estimator](docs/screenshots/ml-size-estimator.png) |

## Your own orders

Upload a CSV with `order_id`, dimensions (`length_cm`/`width_cm`/`height_cm` or `_in`) and optionally `weight_g`/`weight_lb`, `quantity`, `sku`, `category`, plus two optional merchant flags (yes/no):

- `ships_in_own_packaging` — the item can ship in its sales packaging, no shipper box (turn on *ship sturdy items in own packaging* in Advanced options; it applies to the baseline too). Once the column exists, unflagged items are "no".
- `fragile` — at least 2 cm of cushioning per side, never a mailer or own-packaging shipment.

Shopify: select the orders export and the products export together; product tags `ships-in-own-packaging` and `fragile` work the same way. **EU mode** (Step 2 → Market) picks from metric FEFCO sizes in mm on materials and the 50% cap only (same box set whichever carrier) and hides the US dollar figures and carrier settings. A metric sample CSV (cm/g) is offered in EU mode. **Sample Shopify Store** (Step 2) loads the 200-order Shopify sample in one click.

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
```

CI runs lint → typecheck → tests → build → end-to-end tests on every push to `main`.

## Contributing & license

See [CONTRIBUTING.md](CONTRIBUTING.md). Released under the [MIT License](LICENSE).
