# Devpost Submission — BoxSuite

**Track:** Arbiter Hacks V1 — Theme Track: *Rethinking Waste*
**Live demo:** _(added at deployment)_ · **Code:** https://github.com/CYC583/boxsuite-airzero
**Tagline:** Pick the right box sizes from your real orders — and stop filling boxes with plastic.

---

## Theme Track paragraph: the waste problem and how we measure it

Online shops that stock a few standard boxes ship mostly air, and fill it with plastic air pillows. Replaying 10,000 real orders from the public Olist e-commerce dataset through a common 4-box stock set, the average box is **76% empty**, and only **5%** of orders would meet the EU's Packaging Regulation cap of 50% empty space (Regulation (EU) 2025/40, Art. 24, which counts all void fill as empty space and applies from 1 January 2030). BoxSuite targets two waste streams at the source: **corrugated board** (oversized boxes) and **LDPE void fill**. We measure it as **kilograms of cardboard and plastic per 1,000 orders** and the **share of orders within the 50% cap**, comparing the merchant's current boxes with BoxSuite's box set on the *same* orders. In a real deployment we would run a 30-day before/after pilot: board purchased (kg), void-fill rolls used, and the share of measured parcels within the cap, each per 1,000 shipped orders.

## Measured results (reproduce with `npm run benchmark`; locked by `tests/unit/headlineSnapshot.test.ts`)

10,000 real mixed Olist orders; 9,887 that both box sets can pack; UPS Ground; 0.5 cm padding; 6 BoxSuite sizes vs. a 4-box stock set (12×10×8, 16×12×10, 22×18×14, 30×24×18 in).

| Per 1,000 orders | 4 stock boxes | BoxSuite (6 sizes) | Change |
|---|---|---|---|
| Cardboard | 660.4 kg | 584.8 kg | −11.5% |
| LDPE air-pillow film | 66.9 kg | 32.6 kg | **−51.2%** |
| **Total packaging** | **727.3 kg** | **617.4 kg** | **−15.1%** |
| Orders within the 2030 50% cap | 5.3% | 27.1% | ×5.1 |
| Average empty space per order | 76.4% | 58.3% | −18.1 pp |

What this does **not** solve, stated plainly:

- **72.9% of orders are still over the 2030 cap.** The tool shows the path: 12 sizes → 37.8% within the cap; 12 sizes + shipping sturdy single items in their own packaging (an Art. 24 exemption) → 65.6% (an upper bound: it assumes every non-fragile single item qualifies).
- **Fairness checks.** With the *same* number of sizes (4 vs. 4), total packaging still falls 5.0% and the within-cap share rises 5.3% → 17.8%. On multi-item orders only (3,000 orders): −9.3% packaging, 7.3% → 35.2% within the cap. The padding stress test shows that thicker cushioning keeps the material savings but sharply lowers cap compliance — fragile goods need a different fix.
- **Assumptions.** LDPE mass = 1.5 g per liter of void (Pregis 19 µm, 200×130 mm air-pillow film specs give ≈1.2–1.6 g/L; we use the top). Per 50,000 orders/yr: ≈5.5 t packaging avoided; CO₂e ≈17.3 t from materials (US EPA WARM v16, conservative recycling-based factor) + ≈13.9 t from fewer freight trailers — the freight part is our least certain estimate, because parcel networks do not shrink truck trips one-for-one.
- **Money** is the adoption incentive, not the goal: median saving **$6.74 per order** (IQR $3.19–$15.94) at published UPS rates × 0.75; 3.5% of orders cost more. Deeper negotiated contracts shrink this.
- **All of the above is simulation on real order data**, not yet a live merchant pilot.

## Machine learning: "Never measured your products?"

Small sellers know each product's **category and shipping weight** but rarely its L×W×H, which blocks any box-sizing tool. BoxSuite ships a category-conditioned **k-nearest-neighbour regressor** (log-weight space, cube-root weight scaling) trained on 8,525 real Olist products.

- **Leak-free protocol.** Test = 20% of SKUs by hash, scored once. k (5/9/15/25) is chosen on a separate validation split; k = 25 won.
- **Accuracy on 1,730 test SKUs:** median volume error ×1.56 vs. ×1.92 (category median) and ×2.38 (global median); picks the exact smallest stock box 17.5% of the time (vs. 9.2%); predicted box too small 53.6% (vs. 58.8%). Single-SKU box choice from category + weight is genuinely hard — Olist dims are seller-declared package dims.
- **Split-conformal calibration (an honest negative result).** Covering 90% of real items requires scaling every side ×2.04 (observed test coverage 92.4%). So BoxSuite uses estimates only to *plan the box set*, and tells the user to measure before packing.
- **Decision-level test.** 5 disjoint random folds × 400 held-out orders (their SKUs removed from training): a 6-box set designed from *estimated* dims, scored on *true* dims, keeps **83.8% of the waste saving (95% CI 78.1–89.6%)** and 99.1% of the cost saving. The category-median baseline keeps 62.5% with a far wider CI (39.2–85.8%); the paired difference (+21.3 pp) is not yet significant with 5 folds (CI −3.9 to +46.6 pp).
- Code: `src/engine/dimensionPredictor.ts`, `src/engine/dimModelEval.ts`; retrain with `npm run train:dims`; tests in `tests/unit/dimensionPredictor.test.ts` assert the published metrics equal what the code produces.

## What it does

1. **See the waste (3D).** A real order packed in a stock box vs. a right-sized one, with the plastic void fill shown, live geometry checks, and a drop visualization of how items move in the void.
2. **Find your box set.** Upload an order CSV (or use the Olist data). A simulated-annealing optimizer picks K box sizes; the dashboard reports kg of cardboard and plastic per 1,000 orders, cap compliance, a K = 3…12 trade-off curve, a padding stress test, and a procurement CSV with quantities per 1,000 orders.
3. **Estimate unknown sizes (ML).** Category + weight → L×W×H, marked "ML EST." in the editor.
4. **Order the boxes.** 1:1 FEFCO 0201 `.DXF` dielines (separate CUT / CREASE layers) and a printable packing guide.
5. **Check the work.** "How We Calculate" lists every formula, the dataset cleaning log, the ML hold-out results, limitations and sources.

## How we built it

- **Engine (`src/engine/`, pure TypeScript, runs in a Web Worker):** extreme-point 3D packer (6 rotations, ≥60% base support, diagonal fit for long items, multi-depth scored boxes, 2-box splits); independent geometry verifier (no overlaps, in bounds, supported — run on **every** carton of all 10,000 orders: 0 invalid); FEFCO 0201 board area and McKee box-compression check; seeded greedy + simulated-annealing box-set search; carrier dimensional-weight rules (UPS/FedEx round every side up; USPS applies DIM above 1,728 in³); matched-order comparison so neither side benefits from dropping hard orders.
- **Frontend:** Next.js 15, React 19, Tailwind CSS v4, Three.js (react-three-fiber), Recharts; English / 繁體中文.
- **Quality:** strict TypeScript, ESLint, 24 Vitest tests (including the headline snapshot and ML metrics), a Playwright end-to-end test, GitHub Actions CI. No backend; no data leaves the browser.

## What's next

- Run the 30-day merchant pilot described above, including physical drop tests (the in-app drop view is illustrative, not a certified ISTA test).
- Shopify / WooCommerce order import (CSV works today).
- More ML features (product name and photo count from Olist) and more evaluation folds to settle the kNN vs. baseline comparison.

## Sources

- Regulation (EU) 2025/40 (PPWR), Art. 24 — https://eur-lex.europa.eu/eli/reg/2025/40/oj
- Olist Brazilian E-Commerce Public Dataset — https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce
- US EPA Waste Reduction Model (WARM) v16 — https://www.epa.gov/waste-reduction-model
- US EPA GHG Emission Factors Hub — https://www.epa.gov/climateleadership/ghg-emission-factors-hub
- Pregis PRO PAK'R 200×130 mm air-pillow film specifications — https://uk.pregis.com/globalassets/resources/eu/airspeed/pro-pakr/films/200x130-ld-2.3/pro-pakr-200x130-ld-2.3-en.pdf
- USPS Postal Bulletin 22705 (dimensional weight, July 2026) — https://about.usps.com/postal-bulletin/2026/pb22705/html/updt_001.htm
- UPS 2027 rates effective Dec 21, 2026 (Additional Handling minimum billable weight 40 → 50 lb) — https://www.logisticsmgmt.com/article/ups_announces_5.9_average_rate_increase_for_2027_effective_december_21
