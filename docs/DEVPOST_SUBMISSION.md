# Devpost Submission — BoxSuite

**Track:** Arbiter Hacks V1 — Theme Track: *Rethinking Waste*
**Live demo:** https://boxsuite-airzero.vercel.app · **Code:** https://github.com/CYC583/boxsuite-airzero
**Tagline:** Pick the right box sizes from your real orders — and stop filling boxes with plastic.

**TL;DR** — On 10,000 real orders, BoxSuite's 6 box sizes cut the empty space that gets filled with plastic by **51%** and total packaging by **15%** vs. a 4-box stock set (**−9.6%** against 6 stock sizes, **−8.0%** against 10), and raise the share of orders within the EU 2030 50% empty-space cap from **5% to 25%**. Most orders are still over the cap; we show why and what closes more of it.

**Who it's for:** small online shops (e.g. Shopify) that ship parcels into the EU and will face the 2030 empty-space cap. Olist's Brazilian orders are a public stand-in for their order mix; the carrier model is UPS Ground.

---

## Theme Track paragraph: the waste problem and how we measure it

Shops that stock a few standard boxes ship mostly air and fill it with plastic air pillows: replaying 10,000 real orders from the public Olist dataset through a 4-box stock set, the average box is **76% empty** and only **5%** of orders meet the EU Packaging Regulation's 50% empty-space cap (Reg. (EU) 2025/40, Art. 24 — all void fill counts as empty space; applies from 1 January 2030). BoxSuite cuts **corrugated board and LDPE void fill at the source** by choosing box sizes from a shop's own orders. We measure **kg of cardboard and plastic per 1,000 orders** and the **share of orders within the 50% cap**, comparing the shop's current boxes with BoxSuite's on the *same* orders. We use the EU cap as the strictest quantitative yardstick available — not as a compliance claim for these Brazilian orders. In a deployment we would run a 30-day before/after pilot tracking board purchased (kg), void-fill rolls used, and the share of measured parcels within the cap, per 1,000 shipped orders.

## Measured results

Reproduce every number with `npm run benchmark`; the headline, like-for-like and out-of-sample figures are locked by `tests/unit/headlineSnapshot.test.ts`.

**Setup:** 10,000 real mixed Olist orders (90.3% single-item; 9,887 that both box sets can pack) · UPS Ground · 0.5 cm padding · 6 BoxSuite sizes vs. a 4-box stock set (12×10×8, 16×12×10, 22×18×14, 30×24×18 in — one small, medium, large and XL box, our assumption of a typical small shop).

| Per 1,000 orders | 4 stock boxes | BoxSuite | Change |
|---|---|---|---|
| Void to fill (any material) | 44,584 L | 21,842 L | **−51%** |
| Corrugated board | 660.4 kg | 584.8 kg | −11.5% |
| LDPE air-pillow film (if the void is filled with pillows) | 66.9 kg | 32.6 kg | −51% |
| **Total packaging (board + film)** | **727.3 kg** | **617.4 kg** | **−15.1%** |
| Orders within the 2030 50% cap | 5.3% | 25.4% | ×4.8 |

**How much is the extra two sizes?** Against stock sets with the same number of sizes, the saving is smaller: 6 vs. 6 stock sizes −9.6%; 4 vs. 4 −5.0%. Against 10 common stock sizes, BoxSuite's 6 save −8.0% and 10 tailored sizes −13.1% (cap 12.6% → 33.1%). The 4-box set is our assumption of a typical small shop, not a measured one.

**Where the saving comes from** (cumulative, same orders):

| Step | Total packaging | LDPE kg / 1,000 | Within cap |
|---|---|---|---|
| 1. Right-sized boxes only | −13.1% | 50.2 | 14.1% |
| 2. + multi-depth boxes (pre-scored; cut to the item height) | −12.3% | 32.7 | 25.8% |
| 3. + paper mailers for soft goods | −15.0% | 32.7 | 25.4% |
| 4. + diagonal placement of long items | −15.1% | 32.6 | 25.4% |

Choosing sizes does most of the board saving; **multi-depth boxes halve the remaining plastic and double cap compliance**. Step 2 trades board for plastic: the re-optimized set uses about 23 kg more board per 1,000 orders while LDPE falls by 17.5 kg, so total mass moves from −13.1% to −12.3%. Step 3 trades a little cap compliance (−0.4 pp) for less board: the box set is re-optimized with much lighter paper mailers available, and a soft item in a mailer can still be more than half empty space. They are a standard commercial box type: the packer cuts the four corners down to a pre-scored line and folds. Our `.DXF` dielines include that score layer, but **packing time is not costed** — the pilot would measure it.

**Robustness checks:**
- **Standard stock sizes only** (5 of the 6 default sizes are custom "DIM-safe" insets that need a supplier quote): −13.9%, within cap 5.3% → 22.4% — this still uses pre-scored multi-depth versions, which not every supplier stocks. Plain stock sizes, no multi-depth: **−13.0%**, 11.5%.
- **Like-for-like** (the stock boxes also get mailers and diagonal placement): 6 vs. 4 sizes −13.5%; same number of sizes (4 vs. 4) −3.1%.
- **Out of sample** (box set designed on half the orders, scored on the other half): −15.2%, vs. −15.9% in sample — no overfitting.
- **Different baseline** (6 stock sizes incl. 8×6×4 and 10×8×6): −9.6%, within cap 10.3% → 25.4%.
- **Void-fill assumption:** LDPE = 1.5 g per liter of void, *assuming the void is fully filled with air pillows* (Pregis 19 µm, 200×130 mm film specs give ≈1.2–1.6 g/L). At 60% fill: LDPE 40.1 → 19.6 kg, total −13.7%. A shop that fills with kraft paper has no LDPE to save, but the void volume (−51%) and the board saving still apply.
- **Thicker cushioning for fragile goods:** 1 cm per side −11.2% (cap 3.8% → 18.3%); 2 cm −5.7% (1.4% → 6.3%). Less padding than needed would trade packaging for breakage, which costs far more than the box; fragile SKUs should keep their padding, and the pilot would track damage claims.
- **Multi-item orders only** (3,000): −9.3%, within cap 7.3% → 34.7%.

**What it does not solve:**
- **74.6% of orders are still over the 2030 cap.** 90% of orders are a single item, where a fixed box set has a ceiling; the main remaining lever is shipping sturdy items in their own packaging. 12 sizes → 36.1%; 12 sizes + shipping sturdy single items in their own packaging (an Art. 24 exemption) → 63.9% (upper bound: assumes every non-fragile single item qualifies). Thicker cushioning keeps the material savings but sharply lowers cap compliance — fragile goods need a different fix.
- Per 50,000 orders/yr: ≈5.5 t packaging avoided and **≈17–27 t CO₂e from materials** (US EPA WARM v16: 17.3 t using the corrugated recycling-vs-landfill difference, 3.32 t/short ton; 26.7 t using WARM's corrugated source-reduction factor, 5.58). Freight CO₂e is left out: parcel networks do not shrink truck trips one-for-one, so our ≈13.9 t trailer estimate is only an upper bound.
- **Money** is the adoption incentive, not the goal: in our Zone-5 ground rate approximation (calibrated to the UPS 2027 $12.70 minimum, × 0.75), the median order costs $28.04 → $23.24 and the median saving is $6.74 (IQR $3.19–$15.94); 3.5% of orders cost more. Part of the gap is large boxes: 9.6% of orders hit the Additional Handling Surcharge in the stock set vs. 4.1%. Averages are pulled up by those parcels, so we quote medians.
- **All of this is simulation on real order data**, not yet a live merchant pilot.

## Machine learning: "Never measured your products?"

Shopify's order and product exports have weights and product types but **no dimensions**, which blocks any box-sizing tool. BoxSuite ships a category-conditioned **k-nearest-neighbour regressor** (log weight, cube-root weight scaling) trained on 8,525 real Olist products, and uses it to size every SKU of an imported Shopify catalog.

**Headline:** a box set designed from *estimated* sizes, scored on the *true* sizes of orders the model never saw, keeps **81.9% of the waste saving** (95% CI 75.0–88.8%).

| Held-out evaluation | k-NN | Category median |
|---|---|---|
| Median volume error, test SKUs (lower is better) | ×1.56 | ×1.92 |
| Waste saving kept by the designed box set | 81.9% | 68.2% |

- **Protocol.** 20% of SKUs held out by hash and scored once; k = 25 and cube-root weight scaling chosen on a separate validation split. Decision-level test: 7 random folds × 400 held-out orders, their SKUs removed from training.
- **What we can't claim yet.** The gain over the category median (+13.7 pp) is not statistically significant (CI −5.9 to +33.3 pp), and the folds share most of their training data, so the intervals are somewhat optimistic. Single-item box choice from an estimate is unreliable (53.6% of estimates pick a box that is too small; covering 90% of items needs every side ×2.04), so estimates only *plan* the box set.
- **In the product.** The Shopify import shows how each product type was mapped and lists the SKUs to measure first (unknown type or few similar products, then most units shipped).
- Code: `dimensionPredictor.ts`, `dimModelEval.ts`; `npm run train:dims` retrains deterministically and a test asserts the published metrics equal what the code produces.

## How it differs from existing tools

Enterprise cartonization and right-sizing (e.g. Paccurate's packing API, Packsize's on-demand box machines) target warehouses with integrations or capital equipment. BoxSuite is for a small shop deciding which boxes to *buy*: free, runs entirely in the browser with no data upload, reads a Shopify export even without product dimensions, reports waste and the EU empty-space cap rather than only cost, and outputs supplier-ready sizes and dielines.

**Switching plan:** use up current stock first; switch the two sizes that cover the most orders first; add multi-depth scoring only where the pilot shows the cut-down time is acceptable.

## What it does

1. **See the waste (3D).** A real order in a stock box vs. a right-sized one, with the plastic void fill, live geometry checks, and an illustrative drop view of how items move in the void.
2. **Import orders.** Olist sample data, any CSV with dimensions, or a **Shopify orders export + products export** — sizes estimated by the ML model, with the type mapping and a "measure these first" list shown.
3. **Find the box set.** Simulated annealing picks K sizes; the dashboard shows kg of board and plastic per 1,000 orders, cap compliance, a K = 3…12 trade-off curve, a padding stress test and a procurement CSV (quantities per 1,000 orders).
4. **Order the boxes.** 1:1 FEFCO 0201 `.DXF` dielines with CUT, CREASE and multi-depth SCORE layers.
5. **Check the work.** "How We Calculate" lists formulas, the dataset cleaning log, the ML hold-out results, limitations and sources.

## How we built it

- **Engine (`src/engine/`, pure TypeScript, in a Web Worker):** extreme-point 3D packer; geometry verifier run on every carton of all 10,000 orders, plus item-conservation and size checks per order (0 invalid); FEFCO 0201 board area and McKee compression check; seeded greedy + simulated-annealing box-set search; carrier dimensional-weight rules (UPS/FedEx round every side up; USPS applies DIM above 1,728 in³); matched-order comparison so neither side benefits from dropping hard orders.
- **Frontend:** Next.js 15, React 19, Tailwind CSS v4, Three.js (react-three-fiber), Recharts; English / 繁體中文.
- **Quality:** strict TypeScript, ESLint, 33 Vitest tests, 2 Playwright end-to-end tests (incl. the Shopify import), GitHub Actions CI. No backend; no data leaves the browser.

## What's next

- Run the 30-day merchant pilot above, including packing time for multi-depth boxes and physical drop tests (the in-app drop view is illustrative, not a certified ISTA test).
- Quote real minimum order quantities and unit prices for the custom DIM-safe sizes.
- More ML features (product name, description and photo count from Olist) and more folds to settle the comparison with the category-median baseline.

## Sources

- Regulation (EU) 2025/40 (PPWR), Art. 24 — https://eur-lex.europa.eu/eli/reg/2025/40/oj
- Olist Brazilian E-Commerce Public Dataset — https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce
- US EPA Waste Reduction Model (WARM) v16 — https://www.epa.gov/waste-reduction-model
- US EPA GHG Emission Factors Hub — https://www.epa.gov/climateleadership/ghg-emission-factors-hub
- Pregis PRO PAK'R 200×130 mm air-pillow film specifications — https://uk.pregis.com/globalassets/resources/eu/airspeed/pro-pakr/films/200x130-ld-2.3/pro-pakr-200x130-ld-2.3-en.pdf
- USPS Postal Bulletin 22705 (dimensional weight, July 2026) — https://about.usps.com/postal-bulletin/2026/pb22705/html/updt_001.htm
- UPS 2027 rates effective Dec 21, 2026 (Additional Handling minimum billable weight 40 → 50 lb) — https://www.logisticsmgmt.com/article/ups_announces_5.9_average_rate_increase_for_2027_effective_december_21
