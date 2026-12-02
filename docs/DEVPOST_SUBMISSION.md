# Devpost Submission — BoxSuite

**Track:** Arbiter Hacks V1 — Theme Track: *Rethinking Waste*
**Live demo:** https://boxsuite-airzero.vercel.app · **Code:** https://github.com/CYC583/boxsuite-airzero
**Tagline:** Pick the right box sizes from your real orders — and stop filling boxes with plastic.

**TL;DR** — On 10,000 real orders, BoxSuite's box sizes cut **total packaging by about 7–13.5% like-for-like** (15% against our assumed 4-box set), cut **the empty space that needs filling by 51%**, and lift **orders within the EU 2030 50% empty-space cap from 5% to 25%**. Most orders are still over the cap; we show why.

**Who it's for:** small online shops (e.g. Shopify) that pack e-commerce parcels for EU customers. Art. 24(1) puts the 50% cap on the economic operator that *fills* the e-commerce packaging — the shop, or its fulfilment partner. Olist's Brazilian orders are a public stand-in for their order mix. Shipping costs use a US model (UPS Ground), so the dollar figures apply to US shipping only — the app's **EU mode** chooses box sizes on materials and the 50% cap only (no carrier rates, no US inch-rounded sizes) and hides the dollar figures: −15.1% packaging with UPS selected, −15.2% with DHL, 20.5% of orders within the cap, so the box set no longer depends on the carrier.

---

## Theme Track paragraph: the waste problem and how we measure it

Shops that stock a few standard boxes ship mostly air and fill it with plastic air pillows: replaying 10,000 real orders from the public Olist dataset through a 4-box stock set, the average box is **76% empty** and only **5%** of orders are within the EU Packaging Regulation's 50% empty-space cap (Reg. (EU) 2025/40, Art. 24 — all void fill counts as empty space; applies from 1 January 2030, or 36 months after the Commission's calculation-method act if later). BoxSuite cuts **corrugated board and LDPE void fill at the source** by choosing box sizes from a shop's own orders. We measure **kg of cardboard and plastic per 1,000 orders** and the **share of orders within the 50% cap**, comparing the shop's current boxes with BoxSuite's on the *same* orders. We compute each order's empty-space ratio with Art. 24(3)'s definition (box volume minus the items' own packaging volume, over box volume, on the inner volume), because it is the strictest quantitative waste yardstick in law; the Commission's official calculation method is due by 12 February 2028 and may differ in detail. In a deployment we would run a 30-day before/after pilot tracking board purchased (kg), void-fill rolls used, and the share of measured parcels within the cap, per 1,000 shipped orders.

## Measured results

Reproduce every number with `npm run benchmark`; the headline, like-for-like and out-of-sample figures are locked by `tests/slow/headlineSnapshot.test.ts`.

**Setup:** 10,000 real mixed Olist orders (90.3% single-item; 9,887 that both box sets can pack) · UPS Ground · 0.5 cm padding · 6 BoxSuite sizes vs. a 4-box stock set (12×10×8, 16×12×10, 22×18×14, 30×24×18 in — one small, medium, large and XL box, our assumption of a typical small shop).

| Per 1,000 orders | 4 stock boxes | BoxSuite | Change |
|---|---|---|---|
| Void to fill (any material) | 44,584 L | 21,842 L | **−51%** |
| Corrugated board | 660.4 kg | 584.8 kg | −11.5% |
| LDPE air-pillow film (derived from the void: 1.5 g/L, if fully filled with pillows) | 66.9 kg | 32.6 kg | −51% |
| **Total packaging (board + film)** | **727.3 kg** | **617.4 kg** | **−15.1%** |
| Orders within the 2030 50% cap | 5.3% | 25.4% | ×4.8 |

**How much is the extra two sizes?** The 4-box set is our assumption of a typical small shop, not a measured one, and the saving depends on it. Like-for-like (the stock sets also get paper mailers and diagonal placement; stock boxes have no pre-scored heights, so multi-depth stays BoxSuite-only): vs. 4 stock sizes −13.5%, vs. 6 −8.2%, vs. 10 common stock sizes −6.6%; with the same number of sizes (4 vs. 4) −3.1%. Without those features on the stock side: vs. 6 −9.6%, vs. 10 −8.0%.

**Where it comes from:** choosing sizes does most of the board saving (−13.1% alone); multi-depth boxes (pre-scored, cut down to the item height at the packing bench) cut the remaining plastic by about a third and roughly double the share within the cap; paper mailers for soft goods save a little more board. Multi-depth cut-downs happen on **569 of every 1,000 orders** — at an assumed 20 s each, ≈3.2 labour hours per 1,000 orders, not in any cost figure.

**Robustness at a glance** (full list in [`docs/RESULTS_DETAIL.md`](RESULTS_DETAIL.md)): out of sample (designed on half the orders, scored on the other half) −15.2%; plain off-the-shelf sizes only −13.0%; 1 cm padding −11.2%; void filled only 60% −13.7%.

**What it does not solve:**
- **74.6% of orders are still over the 2030 cap.** 90% of orders are a single item, where a fixed box set has a ceiling; the main remaining lever is shipping sturdy items in their own packaging. 12 sizes → 36.1%; 12 sizes + shipping sturdy single items in their own packaging (an Art. 24 exemption) → 64.2% (upper bound: assumes every non-fragile single item qualifies). Thicker cushioning keeps the material savings but sharply lowers cap compliance — fragile goods need a different fix.
- Per 50,000 orders/yr: ≈5.5 t packaging avoided and **≈13.6 t CO₂e from materials** (US EPA WARM v16, Exhibit 1-1: avoiding a box saves the gap between its end of life and source reduction, −5.58 t/short ton — 2.44 if it would have been recycled (−3.14), 5.76 if landfilled (+0.18); LDPE film 1.82). We assume every avoided box would have been recycled; weighting by the US corrugated-box recycling rate (96.5% in 2018, US EPA) gives ≈14.1 t. These are US end-of-life factors; EU figures would differ and we have not computed them. Freight CO₂e is left out: parcel networks do not shrink truck trips one-for-one, so our ≈13.9 t trailer estimate is only an upper bound.
- **Scale (hypothetical):** the saving is ≈0.11 kg of packaging per order. If 1,000 shops of this size switched (an assumption, not a forecast), that is ≈5,500 t of packaging a year.
- **Money** is the adoption incentive, not the goal: in our Zone-5 ground rate approximation (calibrated to the UPS 2027 $12.70 minimum, × 0.75), the median order costs $28.04 → $23.24, and the median *per-order* saving is $6.74 (IQR $3.19–$15.94 — a median of differences, so not $28.04 − $23.24); 3.5% of orders cost more. Part of the gap is large boxes: 9.6% of orders hit the Additional Handling Surcharge in the stock set vs. 4.1%. We lead with the per-order median; the app also shows the yearly sum, which those large parcels pull up.
- **All of this is simulation on real order data**, not yet a live merchant pilot.

## Machine learning: "Never measured your products?"

Shopify's order and product exports have weights, product types and listing text but **no dimensions**, which blocks any box-sizing tool. BoxSuite ships a category-conditioned **k-nearest-neighbour regressor** trained on 8,525 real Olist products. Its distance uses log weight plus three currency-free listing features that a Shopify products export also has — **name length, description length and photo count** — and it sizes every SKU of an imported Shopify catalog.

**Headline:** a box set designed from *estimated* sizes, scored on the *true* sizes of orders whose products the model never saw, keeps **103.4% of the waste saving** (95% CI 100.6–106.3%, 25 folds) — i.e. no measurable loss — vs. 52.7% for a category-median baseline: a **significant +50.7 pp** (CI +43.6 to +57.8). Test and validation are split by *product group* (category + weight + dims), so a variant listing never has an identical twin in training.

| Held-out test SKUs (1,717) | Volume error | Same box | Box too small |
|---|---|---|---|
| Category median | ×1.98 | 8.2% | 58.8% |
| k-NN, weight only | ×1.64 | 14.1% | 54.6% |
| **k-NN + listing features** | **×1.54** | **21.4%** | **48.2%** |

- **Honest limits:** listing features (lengths and counts, not text or image understanding) make single-item box choice better, but the *box set* designed from them is not measurably better than weight-only k-NN (+2.9 pp, CI −1.6 to +7.3). On multi-item orders only it keeps 82.4% (CI 71.5–93.3%), and the gain over the category median (+8.7 pp, CI −6.7 to +24.2) is not significant. 48% of single-item estimates still pick too small a box, so estimates only *plan* the box set. Olist names and descriptions are Portuguese and its sizes are package dimensions with a size floor — domain shifts for an English-language shop.
- **In the product:** the Shopify import shows how each product type was mapped and lists the SKUs to measure first.
- Protocol, conformal calibration and per-fold results: [`docs/RESULTS_DETAIL.md`](RESULTS_DETAIL.md). `npm run train:dims` retrains deterministically; a test asserts the published metrics.

## How it differs from existing tools

Enterprise cartonization and right-sizing (e.g. Paccurate's packing API, Packsize's on-demand box machines) target warehouses with integrations or capital equipment. BoxSuite is for a small shop deciding which boxes to *buy*: free, runs entirely in the browser with no data upload, reads a Shopify export even without product dimensions, reports waste and the EU empty-space cap rather than only cost, and outputs supplier-ready sizes and dielines.

**Phased adoption:**
1. **Stock sizes now** — buy the recommended sizes off the shelf (no quotes needed): −13.0%, cap 11.5%. Use up current boxes first.
2. **Multi-depth** — add pre-scored versions once the pilot shows the cut-down time (≈3.2 h per 1,000 orders) is acceptable: −13.9%, cap 22.4%.
3. **Custom DIM-safe sizes** — after supplier quotes (MOQ, unit price): −15.1%, cap 25.4%.

**Switching cost:** regular slotted boxes need no cutting die or machine, so there is no up-front tooling. The costs are shelf space for 2 more sizes than the assumed 4-box set, using up the old boxes, the multi-depth cut-down time above, and any price premium for custom sizes — unknown until the supplier quotes, which is why they come last. For US shipping, the typical order's shipping saving ($6.74 median in our rate model) is far larger than a plausible per-box premium; the pilot would confirm it.

## What it does

1. **See the waste (3D).** A real order in a stock box vs. a right-sized one, with the plastic void fill, live geometry checks, and a drop view of how items move in the void.
2. **Import orders.** Olist sample data, any CSV with dimensions, or a **Shopify orders export + products export** — sizes estimated by the ML model, with the type mapping and a "measure these first" list shown. Shops can mark which products **ship in their own packaging** (a `ships_in_own_packaging` CSV column or a Shopify `ships-in-own-packaging` tag) instead of relying on a size rule.
3. **Find the box set.** Simulated annealing picks K sizes; the dashboard shows kg of board and plastic per 1,000 orders, the share of orders within the cap, a K = 3…12 trade-off curve, a padding stress test and a procurement CSV (quantities per 1,000 orders).
4. **Order the boxes.** 1:1 FEFCO 0201 `.DXF` dielines with CUT, CREASE and multi-depth SCORE layers.
5. **Check the work.** "How We Calculate" lists formulas, the dataset cleaning log, the ML hold-out results, limitations and sources.

## How we built it

- **Engine (`src/engine/`, pure TypeScript, in a Web Worker):** extreme-point 3D packer; geometry verifier run on every carton of all 10,000 orders, plus item-conservation and size checks per order (0 invalid); FEFCO 0201 board area and McKee compression check; seeded greedy + simulated-annealing box-set search; carrier dimensional-weight rules (UPS/FedEx round every side up; USPS applies DIM above 1,728 in³); matched-order comparison so neither side benefits from dropping hard orders.
- **Frontend:** Next.js 15, React 19, Tailwind CSS v4, Three.js (react-three-fiber), Recharts; English / 繁體中文.
- **Quality:** strict TypeScript, ESLint, 52 Vitest tests, 2 Playwright end-to-end tests (incl. the Shopify import), GitHub Actions CI. No backend; no data leaves the browser.

## What's next

- Run the 30-day merchant pilot above, including packing time for multi-depth boxes and physical drop tests of the new sizes.
- Quote real minimum order quantities and unit prices for the custom DIM-safe sizes.
- Validate the size estimator on a real English-language Shopify catalog with measured dimensions, and gather more multi-item orders to settle the multi-item comparison.

## Sources

- Regulation (EU) 2025/40 (PPWR), Art. 24 — https://eur-lex.europa.eu/eli/reg/2025/40/oj
- Olist Brazilian E-Commerce Public Dataset — https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce
- US EPA Waste Reduction Model (WARM) v16 — https://www.epa.gov/waste-reduction-model
- US EPA GHG Emission Factors Hub — https://www.epa.gov/climateleadership/ghg-emission-factors-hub
- Pregis PRO PAK'R 200×130 mm air-pillow film specifications — https://uk.pregis.com/globalassets/resources/eu/airspeed/pro-pakr/films/200x130-ld-2.3/pro-pakr-200x130-ld-2.3-en.pdf
- USPS Postal Bulletin 22705 (dimensional weight, July 2026) — https://about.usps.com/postal-bulletin/2026/pb22705/html/updt_001.htm
- UPS 2027 rates effective Dec 21, 2026 (Additional Handling minimum billable weight 40 → 50 lb) — https://www.logisticsmgmt.com/article/ups_announces_5.9_average_rate_increase_for_2027_effective_december_21
