# BoxSuite — right-size your boxes, drop the plastic

> **Arbiter Hacks V1 — Theme Track: Rethinking Waste**
> **Live demo:** _(added at deployment)_

Shops that stock a few standard boxes ship mostly air and fill it with plastic air pillows. BoxSuite replays a merchant's real orders, picks the box sizes that waste the least cardboard and plastic, estimates missing product sizes with a small ML model, and exports factory-ready `.DXF` dielines. Everything runs in the browser — no backend, no data leaves the device.

## Measured result

10,000 real mixed orders from the public [Olist dataset](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce) (9,887 that both box sets can pack), UPS Ground, 0.5 cm padding, 6 BoxSuite sizes vs. a 4-box stock set:

| Per 1,000 orders | 4 stock boxes | BoxSuite | Change |
|---|---|---|---|
| Cardboard | 660.4 kg | 584.8 kg | −11.5% |
| LDPE air-pillow film | 66.9 kg | 32.6 kg | −51.2% |
| **Total packaging** | **727.3 kg** | **617.4 kg** | **−15.1%** |
| Orders within the EU 2030 50% empty-space cap | 5.3% | 27.1% | ×5.1 |

72.9% of orders are still over the cap; 12 sizes reach 37.8%, and 12 sizes plus shipping sturdy single items in their own packaging reach 65.6% (upper bound). Full results, fairness checks (4 vs. 4 sizes, multi-item only), assumptions and sources: [`docs/DEVPOST_SUBMISSION.md`](docs/DEVPOST_SUBMISSION.md).

The 50% cap is Regulation (EU) 2025/40 (PPWR) Art. 24: it counts all void fill as empty space and applies from 1 January 2030 (or 36 months after the Commission's calculation-method act, if later).

## How it works

- **3D packer** (`src/engine/packer3d.ts`): extreme-point placement, 6 rotations, ≥60% base support, diagonal fit for long items, multi-depth scored boxes, 2-box splits.
- **Geometry verifier** (`geometryVerifier.ts`): no overlaps, in bounds, supported — checked on every carton of all 10,000 orders (0 invalid).
- **Box-set optimizer** (`suiteOptimizer.ts`): seeded greedy + simulated annealing over K = 3…12 sizes; baseline and BoxSuite are compared only on orders both can pack.
- **ML size estimator** (`dimensionPredictor.ts`, `dimModelEval.ts`): category + weight → L×W×H with a k-NN regressor. k chosen on a validation split; on held-out SKUs the median volume error is ×1.56 (vs. ×1.92 for the category median); a box set designed from estimated sizes keeps 83.8% of the waste saving (95% CI 78.1–89.6%, 5 folds).
- **Board & dieline** (`corrugatedPhysics.ts`, `dxfGenerator.ts`): C-flute inside/outside dims, FEFCO 0201 blank area, McKee compression check, AutoCAD R12 `.DXF` with CUT / CREASE layers.

## Run and verify

```bash
npm install
npm run dev          # http://localhost:3000
npm run lint         # ESLint
npm run typecheck    # strict TypeScript
npm test             # 24 Vitest tests, incl. the headline snapshot and ML metrics
npm run benchmark    # reprints every published number from the raw order data
npm run train:dims   # retrains the size estimator and rewrites public/data/dim-model.json
npm run test:e2e     # Playwright end-to-end test
npm run prepare:olist  # rebuilds the order datasets from the public Olist CSVs
```

## License

[MIT](LICENSE)
