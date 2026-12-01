# BoxSuite — right-size your boxes, drop the plastic

> **Arbiter Hacks V1 — Theme Track: Rethinking Waste**
> **Live demo:** https://boxsuite-airzero.vercel.app

Shops that stock a few standard boxes ship mostly air and fill it with plastic air pillows. BoxSuite replays a shop's real orders (Olist sample data, any CSV, or a **Shopify export**), picks the box sizes that waste the least cardboard and plastic, estimates missing product sizes with a small ML model, and exports factory-ready `.DXF` dielines. Everything runs in the browser — no backend, no data leaves the device.

![Step 2: waste per 1,000 orders on 10,000 real orders](docs/screenshots/step2-per-1000-orders.png)

## Measured result

10,000 real mixed orders from the public [Olist dataset](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce) (9,887 that both box sets can pack), UPS Ground, 0.5 cm padding, 6 BoxSuite sizes vs. a 4-box stock set:

| Per 1,000 orders | 4 stock boxes | BoxSuite | Change |
|---|---|---|---|
| Void to fill (any material) | 44,584 L | 21,842 L | −51% |
| Corrugated board | 660.4 kg | 584.8 kg | −11.5% |
| LDPE air-pillow film (if filled with pillows) | 66.9 kg | 32.6 kg | −51% |
| **Total packaging** | **727.3 kg** | **617.4 kg** | **−15.1%** |
| Orders within the EU 2030 50% empty-space cap | 5.3% | 25.4% | ×4.8 |

The 4-box set is an assumption; the saving depends on the shop's current boxes: 6 vs. 6 stock sizes −9.6%; vs. 10 common stock sizes −8.0% (10 tailored sizes: −13.1%). LDPE is derived from the void volume (1.5 g/L, if fully filled with air pillows).

- Right-sized boxes alone give −13.1%; multi-depth (pre-scored, cut-down) boxes halve the remaining plastic and double the share within the cap.
- Out of sample (design on half the orders, score on the other half): −15.2%. Same features on both sides: −13.5%. A 6-size stock baseline: −9.6%.
- Plain standard stock sizes only (no custom insets, no multi-depth): −13.0%, within cap 11.5%.
- 74.6% of orders are still over the cap; 12 sizes reach 36.1%, plus shipping sturdy single items in their own packaging 63.9% (upper bound).

Writeup: [`docs/DEVPOST_SUBMISSION.md`](docs/DEVPOST_SUBMISSION.md) · attribution, every robustness check and ML details: [`docs/RESULTS_DETAIL.md`](docs/RESULTS_DETAIL.md). The 50% cap is Regulation (EU) 2025/40 (PPWR) Art. 24: all void fill counts as empty space; it applies from 1 January 2030 (or 36 months after the Commission's calculation-method act, if later).

## How it works

```
orders (Olist JSON · CSV · Shopify orders + products export)
   │                      └─ no dimensions? → ML size estimator (k-NN on category + weight)
   ▼
box-set optimizer (greedy + simulated annealing, K = 3…12)   ← runs in a Web Worker
   │  packs every order with the 3D packer, both box sets, same orders
   ▼
geometry verifier (every carton) → per-1,000-order waste, share within the 50% cap, cost
   ▼
procurement CSV · FEFCO 0201 .DXF (CUT / CREASE / multi-depth SCORE) · packing guide
```

- **3D packer** (`src/engine/packer3d.ts`): extreme-point placement, 6 rotations, ≥60% base support, diagonal fit for long items, multi-depth scored boxes, 2-box splits, paper mailers for soft goods.
- **Geometry verifier** (`geometryVerifier.ts`): no overlaps, in bounds, ≥60% base support on every carton, plus every ordered unit placed once at its own size — checked on all 10,000 orders (0 invalid).
- **Box-set optimizer** (`suiteOptimizer.ts`): seeded greedy + simulated annealing; baseline and BoxSuite are compared only on orders both can pack.
- **ML size estimator** (`dimensionPredictor.ts`, `dimModelEval.ts`): k and weight scaling chosen on a validation split; on held-out SKUs the median volume error is ×1.56 (vs. ×1.92 category median); a box set designed from estimated sizes keeps 81.9% of the waste saving (95% CI 75.0–88.8%, 7 folds).
- **Shopify import** (`shopifyImport.ts`): joins the orders export with the products export (weights, types), sizes every SKU with the ML model, and shows the type mapping plus which SKUs to measure first. Try it with `public/data/sample-shopify-*.csv`.
- **Board & dieline** (`corrugatedPhysics.ts`, `dxfGenerator.ts`): C-flute inside/outside dims, FEFCO 0201 blank area, McKee compression check, AutoCAD R12 `.DXF`.

![Step 1: stock box vs. right-sized box in 3D](docs/screenshots/step1-3d-studio.png)

![Shopify import: type mapping and which SKUs to measure first](docs/screenshots/shopify-import.png)

![ML size estimator: held-out and decision-level results](docs/screenshots/ml-size-estimator.png)

## Run and verify

```bash
npm install
npm run dev            # http://localhost:3000
npm run lint           # ESLint
npm run typecheck      # strict TypeScript
npm test               # 35 Vitest tests, incl. headline snapshot, ML metrics, Shopify import
npm run benchmark      # reprints every published number from the raw order data
npm run train:dims     # retrains the size estimator and rewrites public/data/dim-model.json
npm run test:e2e       # Playwright end-to-end tests
npm run prepare:olist  # rebuilds the order datasets from the public Olist CSVs
```

Experimental extras outside the main waste workflow: an A4-sheet photo scanner (measures the footprint only), a solver comparison panel, and a SHA-256 integrity checksum for exported reports (not a signature).

## License

[MIT](LICENSE)
