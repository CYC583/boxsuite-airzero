# Devpost Submission — BoxSuite

**Track:** Arbiter Hacks V1 — Theme Track: *Rethinking Waste*
**Live demo:** https://boxsuite-airzero.vercel.app · **Code:** https://github.com/CYC583/boxsuite-airzero
**Tagline:** Pick the right box sizes from your real orders — and stop filling boxes with plastic.

**TL;DR** — *A simulation on 10,000 real orders from a public dataset; no live shop pilot yet.* BoxSuite picks box sizes from a shop's own orders, in a **US mode** and an **EU mode**:
- **US mode — headline: packaging mass −13.5%.** Baseline: the same orders in 4 stock box sizes packed with the same paper mailers and diagonal placement (only the sizes and multi-depth differ). On that same baseline the empty space to fill drops **−50%** and orders within the EU 2030 50% empty-space cap go **7% → 25%**. Most of the gain comes from stocking two more, better-chosen sizes: 4 sizes vs. 4 saves only 3.2%; against 10 stock sizes the saving is 6.6%.
- **EU mode — headline: plastic void fill −44%** (metric sizes, no carrier rates). Baseline: 4 metric stock sizes, same packing features. On that baseline orders within the cap go **7% → 30%**; total packaging mass changes little (−7.2%, about 0% against 10 stock sizes).

Most orders are still over the cap; we show why.

**Which baseline each number uses** (10,000 Olist orders; BoxSuite always 6 sizes):

| Number | Mode | Compared against | Result |
|---|---|---|---|
| **Packaging mass (headline)** | US | 4 stock sizes, same packing features | **−13.5%** (713.6 → 617.6 kg / 1,000 orders) |
| Empty space to fill · plastic film | US | same | −50% · 65.5 → 32.7 kg / 1,000 |
| Orders within the 50% cap | US | same | 7.2% → 25.4% |
| Per 50,000 orders / yr | US | same | ≈4.8 t packaging · ≈11.8 t CO₂e (materials, US EPA WARM) |
| **Plastic void fill (headline)** | EU | 4 metric stock sizes, same packing features | **−44%** (65.1 → 36.5 kg / 1,000) |
| Orders within the cap · packaging mass | EU | same | 7.2% → 30.3% · −7.2% |
| Per 50,000 orders / yr | EU | same | ≈2.6 t packaging · ≈3.6 t CO₂e (European factors: FEFCO board, Plastics Europe LDPE) |
| Range of baselines | US | 6 / 10 stock sizes, same features · 4 sizes vs. 4 | −8.2% / −6.6% · −3.2% |
| Status quo | US | 4 stock sizes, boxes only (no mailers, no diagonal placement) | −15.1%, cap 5.3% → 25.4% |

**Who it's for:** small online shops (e.g. Shopify) that pack their own parcels, in the US or the EU. Art. 24(1) puts the 50% cap on the economic operator that *fills* the e-commerce packaging — the shop, or its fulfilment partner. Olist's Brazilian orders are a public stand-in for their order mix. **US mode** chooses sizes on shipping cost + packaging (a US UPS Ground rate model) and shows dollar figures. **EU mode** chooses from metric FEFCO stock sizes in mm on materials and the 50% cap only, hides every dollar figure and carrier setting, and gives the same box set whichever carrier is selected (a unit test checks this). EU-mode CO₂e uses European factors instead of US EPA WARM (corrugated: FEFCO, cradle-to-grave; LDPE: Plastics Europe resin, cradle-to-gate): ≈3.6 t per 50,000 orders/yr on the headline baseline.

---

## Theme Track paragraph: the waste problem and how we measure it

Shops that stock a few standard boxes ship mostly air and fill it with plastic air pillows: replaying 10,000 real orders from the public Olist dataset through a 4-box stock set (with paper mailers and diagonal placement available), the average box is **75% empty** and only **7%** of orders are within the EU Packaging Regulation's 50% empty-space cap (Reg. (EU) 2025/40, Art. 24 — all void fill counts as empty space; applies from 1 January 2030, or 36 months after the Commission's calculation-method act if later). BoxSuite cuts **corrugated board and LDPE void fill at the source** by choosing box sizes from a shop's own orders. We measure **kg of cardboard and plastic per 1,000 orders** and the **share of orders within the 50% cap**, comparing the shop's current boxes with BoxSuite's on the *same* orders. We compute each order's empty-space ratio with Art. 24(3)'s definition (box volume minus the items' own packaging volume, over box volume, on the inner volume), because it is the strictest quantitative waste yardstick in law; the Commission's official calculation method is due by 12 February 2028 and may differ in detail. In a deployment we would run a 30-day before/after pilot tracking board purchased (kg), void-fill rolls used, and the share of measured parcels within the cap, per 1,000 shipped orders.

## Measured results

Reproduce every number with `npm run benchmark`; the headline, like-for-like and out-of-sample figures are locked by `tests/slow/headlineSnapshot.test.ts`.

**US mode setup:** 10,000 real mixed Olist orders (90.3% single-item; 9,888 that both box sets can pack) · UPS Ground · 0.5 cm padding · 6 BoxSuite sizes vs. a 4-box stock set (12×10×8, 16×12×10, 22×18×14, 30×24×18 in — one small, medium, large and XL box, our assumption of a typical small shop). Like-for-like: the stock boxes also get paper mailers and diagonal placement; multi-depth stays BoxSuite-only because stock boxes have no pre-scored heights.

| Per 1,000 orders | 4 stock boxes | BoxSuite | Change |
|---|---|---|---|
| Void to fill (any material) | 43,757 L | 21,850 L | **−50%** |
| Corrugated board | 648.1 kg | 584.9 kg | −9.7% |
| LDPE air-pillow film (derived from the void: 1.5 g/L, if fully filled with pillows) | 65.5 kg | 32.7 kg | −50% |
| **Total packaging (board + film)** | **713.6 kg** | **617.6 kg** | **−13.5%** |
| Orders within the 2030 50% cap | 7.2% | 25.4% | ×3.5 |

**How much is the extra two sizes?** The 4-box set is our assumption of a typical small shop, not a measured one, and the saving depends on it: vs. 6 stock sizes −8.2%, vs. 10 common stock sizes −6.6%. With the same number of sizes (4 vs. 4) the gain is only −3.2%: most of it comes from stocking more, better-chosen sizes. Against the 4 stock boxes *without* mailers or diagonal placement (boxes only, the status quo for many small shops) the saving is −15.1% (cap 5.3% → 25.4%); plain off-the-shelf sizes only, on that status-quo baseline, −13.0%.

**EU mode, same orders** (metric FEFCO stock sets also get mailers and diagonal placement):

| Per 1,000 orders, BoxSuite 6 sizes vs. | Total packaging | LDPE film | Within the 50% cap |
|---|---|---|---|
| 4 metric stock sizes | −7.2% | 65.1 → 36.5 kg | 7.2% → 30.3% |
| 10 metric stock sizes | −0.1% | 59.8 → 36.5 kg | 16.5% → 30.3% |

EU mode optimizes plastic and the cap rather than total mass, so its gain is less plastic and more orders within the cap, not lighter packaging.

**Is the 4-box baseline realistic? Probably on the wasteful side.** The only *measured* study we found — DS Smith (2018) ordered 498 products from 44 online retailers in 5 countries and measured 190 deliveries — reports average empty space from **18% (clothing and footwear) to 64% (glassware)** by category. Our assumed 4-box set averages **75–76%** empty on the Olist orders (75% with mailers and diagonal placement available), above that whole range (the excerpt we could read does not say how DS Smith measured empty space, so the two are not strictly comparable). On box counts, DHL's carton-set study (Singh & Ardjmand, *J. Business Logistics*, 2020) describes a warehouse stocking **9** sizes; we found no public figure for small shops. So read the −13.5% headline (vs. 4 stock sizes) as the upper end of the like-for-like range, and −8.2% (vs. 6) to −6.6% (vs. 10) as the safer claim.

Where the saving comes from, the labour cost of multi-depth boxes, out-of-sample, stock-size-only, padding and void-fill checks: [`docs/RESULTS_DETAIL.md`](RESULTS_DETAIL.md).

**What it does not solve:**
- **74.6% of orders are still over the 2030 cap.** 90% of orders are a single item, where a fixed box set has a ceiling; the main remaining lever is shipping sturdy items in their own packaging. 12 sizes → 36.1%; 12 sizes + shipping sturdy single items in their own packaging (an Art. 24 exemption) → 64.2% (upper bound: assumes every non-fragile single item qualifies). Thicker cushioning keeps the material savings but sharply lowers cap compliance — fragile goods need a different fix.
- Per 50,000 orders/yr, on the headline baseline: ≈4.8 t packaging avoided and ≈11.8 t CO₂e from materials in US mode (US EPA WARM v16, US end-of-life); ≈2.6 t and ≈3.6 t in EU mode with European factors (FEFCO board, Plastics Europe LDPE resin; US WARM on the same masses would give 5.9 t — the methods differ, so compare with care). Freight CO₂e is left out. Factors and ranges: [`RESULTS_DETAIL.md`](RESULTS_DETAIL.md#co2e-and-scale).
- **Money** is the adoption incentive, not the goal: in our US rate model the median order's shipping + packaging cost saving is $5.83 (headline baseline), and 3.5% of orders cost more ([details](RESULTS_DETAIL.md#us-shipping-cost-model)).
- **All of this is simulation on real order data**, not yet a live merchant pilot.

## Machine learning: "Never measured your products?"

Shopify's order and product exports have weights, product types and listing text but **no dimensions**, which blocks any box-sizing tool. BoxSuite ships a category-conditioned **k-nearest-neighbour regressor** trained on 8,525 real Olist products. Its distance uses log weight plus three currency-free listing features that a Shopify products export also has — **name length, description length and photo count** — and it sizes every SKU of an imported Shopify catalog.

**What it achieves:** a box set designed from *estimated* sizes, scored on the *true* sizes of orders whose products the model never saw, keeps **91.9% of the waste saving** (95% CI 85.5–98.4%, 25 folds), where a category-median baseline keeps 46.2%. The design and the comparison box set are both optimised on materials, the quantity scored. Test and validation are split by *product group* (category + weight + dims), so a variant listing never has an identical twin in training.

- **Honest limits:** listing features (lengths and counts, not text or image understanding) make single-item size estimates better, but the *box set* designed from them is not measurably better than weight-only k-NN. On multi-item orders the gain over the category median is only borderline (CI lower bound +0.1 pp). About half of single-item estimates still pick too small a box, so estimates only *plan* the box set; the app lists which products to measure first. Olist names and descriptions are Portuguese and its sizes are package dimensions with a size floor — domain shifts for an English-language shop.
- **In the product:** the Shopify import shows how each product type was mapped and lists the SKUs to measure first.
- Per-SKU error table, confidence intervals, protocol and per-fold results: [`docs/RESULTS_DETAIL.md`](RESULTS_DETAIL.md#size-estimator-ml-details). `npm run train:dims` retrains deterministically; a test asserts the published metrics.

## How it differs from existing tools

Enterprise cartonization and right-sizing (e.g. Paccurate's packing API, Packsize's on-demand box machines) target warehouses with integrations or capital equipment. BoxSuite is for a small shop deciding which boxes to *buy*: free, runs entirely in the browser with no data upload, reads a Shopify export even without product dimensions, reports waste and the EU empty-space cap rather than only cost, and outputs supplier-ready sizes and dielines.

**Phased adoption:**
1. **Stock sizes now** — buy the recommended sizes off the shelf (no quotes needed). Use up current boxes first.
2. **Multi-depth** — add pre-scored versions once the pilot shows the cut-down time is acceptable.
3. **Custom DIM-safe sizes** (US) — after supplier quotes (MOQ, unit price).

The saving at each phase is in [`RESULTS_DETAIL.md`](RESULTS_DETAIL.md#robustness).

**Switching cost:** regular slotted boxes need no cutting die or machine, so there is no up-front tooling. The costs are shelf space for 2 more sizes than the assumed 4-box set, using up the old boxes, the multi-depth cut-down time above, and any price premium for custom sizes — unknown until the supplier quotes, which is why they come last. For US shipping, the typical order's shipping saving in our rate model is far larger than a plausible per-box premium; the pilot would confirm it.

## What it does

1. **See the waste (3D).** A real order in a stock box vs. a right-sized one, with the plastic void fill, live geometry checks, and a drop view of how items move in the void.
2. **Import orders.** Olist sample data, any CSV with dimensions (comma, semicolon or tab; cm/g, mm/kg or in/lb), or a **Shopify orders export + products export** — sizes estimated by the ML model, with the type mapping and a "measure these first" list shown. Shops can mark products that **ship in their own packaging** or are **fragile** (CSV columns or Shopify tags); fragile wins over own packaging, and a fragile item always gets a box and ≥2 cm padding.
3. **Find the box set.** Simulated annealing picks K sizes; the dashboard shows kg of board and plastic per 1,000 orders, the share of orders within the cap, a K = 3…12 trade-off curve, a padding stress test and a procurement CSV (quantities per 1,000 orders).
4. **Order the boxes.** 1:1 FEFCO 0201 `.DXF` dielines with CUT, CREASE and multi-depth SCORE layers.
5. **Check the work.** "How We Calculate" lists formulas, the dataset cleaning log, the ML hold-out results, limitations and sources.

## How we built it

- **Engine (`src/engine/`, pure TypeScript, in a Web Worker):** extreme-point 3D packer; geometry verifier run on every carton of all 10,000 orders, plus item-conservation and size checks per order (0 invalid); FEFCO 0201 board area and McKee compression check; seeded greedy + simulated-annealing box-set search; carrier dimensional-weight rules (UPS/FedEx round every side up; USPS applies DIM above 1,728 in³); matched-order comparison so neither side benefits from dropping hard orders.
- **Frontend:** Next.js 15, React 19, Tailwind CSS v4, Three.js (react-three-fiber), Recharts; English / 繁體中文.
- **Quality:** strict TypeScript, ESLint, Vitest unit + slow (headline and ML lock) tests, Playwright end-to-end tests (incl. the Shopify import and an EU-mode check that no $, inch or US-carrier text shows), GitHub Actions CI. No backend; no data leaves the browser.

## What's next

- Run the 30-day merchant pilot above, including packing time for multi-depth boxes and physical drop tests of the new sizes.
- Quote real minimum order quantities and unit prices for the custom DIM-safe sizes.
- Validate the size estimator on a real English-language Shopify catalog with measured dimensions, and gather more multi-item orders to settle the multi-item comparison.

## Sources

- Regulation (EU) 2025/40 (PPWR), Art. 24 — https://eur-lex.europa.eu/eli/reg/2025/40/oj
- Olist Brazilian E-Commerce Public Dataset — https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce
- US EPA Waste Reduction Model (WARM) v16 — https://www.epa.gov/waste-reduction-model
- US EPA GHG Emission Factors Hub — https://www.epa.gov/climateleadership/ghg-emission-factors-hub
- FEFCO, *The carbon footprint of corrugated packaging 2021* (15 July 2022): 491 kg CO₂e per tonne, cradle-to-grave — https://www.fefco.org/sites/default/files/files/The%20carbon%20footprint%20of%20corrugated%20packaging%202021.pdf
- Plastics Europe, *Eco-profile of Polyolefins (HDPE, LDPE, LLDPE, PP)*, January 2026: LDPE 2.16 kg CO₂e/kg, cradle-to-gate — https://plasticseurope.org/?p=263 (file: https://plasticseurope.org/wp-content/uploads/2026/03/PE-and-PP.zip)
- Eurostat, recycling rates for packaging waste (ten00063, 2024 data, updated 10 Nov 2026) — https://ec.europa.eu/eurostat/databrowser/view/ten00063/default/table ; packaging waste by operation (env_waspac) — https://ec.europa.eu/eurostat/databrowser/view/env_waspac/default/table
- DS Smith & Forbes Insights, *L'économie de l'espace vide* (2018), 190 measured e-commerce deliveries — https://www.dssmith.com/contentassets/e2ffc8d49a734fe48f0ff43b5814e175/dssp-livre-blanc-empty-space-fr.pdf
- Singh & Ardjmand (2020), carton set optimization at DHL, *Journal of Business Logistics* (doi:10.1111/jbl.12255), summarised by Supply Chain Dive, 12 Jan 2021 — https://www.supplychaindive.com/news/dhl-carton-utilization-set-optimization-research-warehouse-box-shipping-cost-ecommerce-order/593164/
- Pregis PRO PAK'R 200×130 mm air-pillow film specifications — https://uk.pregis.com/globalassets/resources/eu/airspeed/pro-pakr/films/200x130-ld-2.3/pro-pakr-200x130-ld-2.3-en.pdf
- USPS Postal Bulletin 22705 (dimensional weight, July 2026) — https://about.usps.com/postal-bulletin/2026/pb22705/html/updt_001.htm
- UPS 2027 rates effective Dec 21, 2026 (Additional Handling minimum billable weight 40 → 50 lb) — https://www.logisticsmgmt.com/article/ups_announces_5.9_average_rate_increase_for_2027_effective_december_21
