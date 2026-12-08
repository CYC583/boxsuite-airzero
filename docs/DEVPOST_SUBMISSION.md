# Devpost Submission — BoxSuite

**Track:** Arbiter Hacks V1 — Theme Track: *Rethinking Waste*
**Live demo:** https://boxsuite-airzero.vercel.app · **Code:** https://github.com/CYC583/boxsuite-airzero
**Tagline:** Pick the right box sizes from your real orders — and stop filling boxes with plastic.

**In plain terms:** for every 1,000 parcels, a small US shop using BoxSuite's box sizes ships about **33 kg less plastic film and 63 kg less cardboard**, and **3–4× as many** of its parcels meet the EU's 2030 empty-space rule (simulated on 10,000 real orders).

**TL;DR** — Small online shops ship mostly air and fill it with plastic. BoxSuite reads a shop's own orders (any CSV, or a Shopify export even without product sizes) and picks the box sizes that waste the least, in the browser.
- **Total packaging mass: −13.5% (US mode), −7.2% (EU mode)**, against the same 10,000 orders in 4 stock box sizes with the same paper mailers and diagonal placement. It holds on orders the design never saw (−13.7% / −7.5%), and orders within the EU's 2030 50% empty-space cap go from 7% to 25% / 30%.
- **Against pre-scored stock boxes** (the cheapest alternative, and where most of the plastic cut comes from): still −10.5% (US) / −3.2% (EU) packaging, and nearly twice the orders within the cap. Plastic film falls 50% / 44% against plain stock boxes, mostly (in EU mode, entirely) from pre-scoring.
- **Switching costs, US:** with Uline's premium for pre-scored boxes and cut-down labour at the BLS wage, the median order saves $5.32 in shipping and packaging. Custom sizes are the open cost: at the only public custom price we found, $2.06, with 32% of orders costing more. Off-the-shelf sizes only: −11.3% packaging, $4.84.
- *A simulation on public order data (Olist); no live shop pilot yet.* Against a shop that already stocks 10 sizes, the saving is −6.6% (US) and about zero (EU).

**Who it's for:** small shops (e.g. on Shopify) that pack their own parcels — PPWR Art. 24(1) puts the 50% cap on whoever *fills* the parcel. **EU mode** uses metric sizes and materials only, with no dollar figures.

---

## Theme Track paragraph: the waste problem and how we measure it

Replaying 10,000 real orders from the public Olist dataset through a 4-box stock set, the average box is **75% empty** and only **7%** of orders are within the 50% empty-space cap of the EU Packaging Regulation (Reg. (EU) 2025/40, Art. 24; all void fill counts as empty space; applies from 2030 at the earliest). BoxSuite cuts **corrugated board and LDPE void fill at the source** by choosing box sizes from a shop's own orders. We measure **kg of packaging per 1,000 orders** and the **share of orders within the cap**, on the *same* orders for the shop's boxes and BoxSuite's. The empty-space ratio follows Art. 24(3)'s definition; the Commission's official calculation method is due by 12 February 2028 and may differ in detail.

## Measured results

One metric, one baseline, both modes: **total packaging mass per 1,000 orders**, BoxSuite's 6 sizes vs. 4 stock sizes that get the same paper mailers and diagonal placement, on the orders both sets can pack. Only BoxSuite's sizes are pre-scored to cut down to the item's height, and that is where most of the plastic cut comes from (pre-scored stock boxes alone: 40.4 / 36.0 kg). Every number is reprinted by `npm run benchmark` and locked by [`tests/slow/headlineSnapshot.test.ts`](https://github.com/CYC583/boxsuite-airzero/blob/main/tests/slow/headlineSnapshot.test.ts).

| Per 1,000 orders | US mode | EU mode |
|---|---|---|
| **Total packaging (headline)** | **713.6 → 617.6 kg (−13.5%)** | **707.5 → 656.3 kg (−7.2%)** |
| Plastic film (air pillows) | 65.5 → 32.7 kg (−50%) | 65.1 → 36.5 kg (−44%) |
| Orders within the 50% cap | 7.2% → 25.4% | 7.2% → 30.3% |
| Per 50,000 orders a year | ≈4.8 t packaging, ≈11.8 t CO₂e | ≈2.6 t packaging, ≈3.6 t CO₂e |
| Against 10 stock sizes instead of 4 | −6.6% | −0.1% |

![Packaging per 1,000 orders vs. number of box sizes: BoxSuite search, the most-used-sizes rule, and 4 stock sizes with and without multi-depth](https://raw.githubusercontent.com/CYC583/boxsuite-airzero/main/docs/charts/search-vs-rules.png)

- **Setup:** 4 stock boxes 12×10×8 to 30×24×18 in (metric equivalents in EU mode), our assumption of a typical small shop; 0.5 cm padding; plastic film from the void at 1.5 g/L (air pillows); CO₂e from materials only.
- **Where the gain comes from, honestly:** in US mode the "most-used sizes" rule gets within 4% of the search at 6 sizes and 4 sizes vs. 4 save only 3.2%, so most of the US gain is stocking two more, well-chosen sizes; pre-scored (multi-depth) stock boxes alone cut most of the plastic. The search matters most in EU mode (5–20% lighter than the rule at every count). A second rule, sizing boxes to order-volume quantiles, is heavier than the 4 stock boxes in both modes. The strongest cheap alternative is buying the 4 stock boxes pre-scored: BoxSuite is 10.5% (US) / 3.2% (EU) lighter than that.
- **What the search is:** greedy forward selection on every candidate's 3D-packed cost does the work. Switching the simulated-annealing step off gives the same 6 sizes in both modes; it only helps at 3 sizes (US, −8.6%).
- **Is the 4-box baseline realistic? Probably wasteful:** its 75% empty space is above every category average (18–64%) in DS Smith's measured study of 190 deliveries, so −13.5% is the upper end; −8.2% to −6.6% (vs. 6 or 10 stock sizes) is the safer US claim, and per shop the median against 10 stock sizes is −10.4% (US) / −13.6% (EU).

**Per shop.** The 10,000 orders mix about 3,000 sellers, so we also treated each of the 25 largest Olist sellers (499–1,823 orders each) as its own shop: sizes chosen from its earlier orders by date, measured on its later orders. Most sell one main category, so 6 sizes fit them better than they fit the pooled mix; the pooled figure above is the conservative one. Not every shop gains: against 10 stock sizes, 7 of 25 are heavier in US mode (up to +11.4%).

![Per shop: packaging mass saved on each of 25 Olist sellers' later orders, against 4 and 10 stock sizes, US and EU mode](https://raw.githubusercontent.com/CYC583/boxsuite-airzero/main/docs/charts/per-seller.png)

Out-of-sample, off-the-shelf-only, attribution, padding, void-fill and switching-cost details: [RESULTS_DETAIL.md](https://github.com/CYC583/boxsuite-airzero/blob/main/docs/RESULTS_DETAIL.md).

**What it does not solve:**
- **74.6% of orders are still over the 2030 cap.** 90% are single items, where a fixed box set has a ceiling; shipping sturdy items in their own packaging is the main remaining lever ([numbers](https://github.com/CYC583/boxsuite-airzero/blob/main/docs/RESULTS_DETAIL.md#robustness)).
- **Money** is the adoption incentive, not the goal. In our US rate model the median order saves $5.83; with the Uline price premium for pre-scored boxes (up to +$0.51 each) and 20 s of cut-down labour at the BLS median packer wage ($17.44/h) it saves $5.32, and 6.8% of orders cost more. Custom sizes are the open cost: the only public custom price we found (a printed box, +$3.26 over stock) leaves $2.06 and 32% of orders costing more, and the median order stops saving at +$5.31 a box ([details](https://github.com/CYC583/boxsuite-airzero/blob/main/docs/RESULTS_DETAIL.md#switching-costs-us)).

## Machine learning: "Never measured your products?"

Shopify exports have weights and listing text but **no dimensions**. BoxSuite ships a category-conditioned **k-nearest-neighbour regressor** trained on 8,525 real Olist products, on log weight plus three listing features a Shopify export also has (**name length, description length, photo count**).

- **Result:** a box set designed from *estimated* sizes, scored on the *true* sizes of orders whose products the model never saw, keeps **92.0% of the waste saving** (95% CI 85.5–98.4%, 25 folds); a category-median baseline keeps 45.5%. Splits are by *product group*, so no variant listing has an identical twin in training.
- **Honest limits:** not measurably better than weight-only k-NN (91.0% kept); about half of single-item estimates still pick too small a box, so estimates *plan* the box set and the app lists which products to measure first. Olist's Portuguese listings are a domain shift for an English-language shop.
- Protocol and per-fold results: [RESULTS_DETAIL.md](https://github.com/CYC583/boxsuite-airzero/blob/main/docs/RESULTS_DETAIL.md#size-estimator-ml-details); a test asserts the published metrics.

## How it differs from existing tools

Enterprise cartonization (e.g. Paccurate's packing API, Packsize's on-demand box machines) targets warehouses with integrations or capital equipment. BoxSuite is for a small shop deciding which boxes to *buy*: free, in the browser with no data upload, works from a Shopify export without dimensions, reports waste and the EU cap rather than only cost, and outputs supplier-ready sizes and dielines. Adoption can be phased: off-the-shelf sizes first, pre-scored versions after a pilot ([saving and cost per phase](https://github.com/CYC583/boxsuite-airzero/blob/main/docs/RESULTS_DETAIL.md#switching-costs-us)); no cutting die, so no up-front tooling.

## What it does

1. **See the waste (3D):** a real order in a stock box vs. a right-sized one, plastic void fill included.
2. **Import orders:** any CSV or a **Shopify export**; flag products as **fragile** (≥2 cm padding) or **ships in own packaging**.
3. **Find the box set:** kg per 1,000 orders, share within the cap, a 3–12 size trade-off curve and a procurement CSV.
4. **Order the boxes:** 1:1 FEFCO 0201 `.DXF` dielines (CUT, CREASE, multi-depth SCORE).

## How we built it

- **Engine (TypeScript, Web Worker):** extreme-point 3D packer with a geometry and item-conservation verifier (0 invalid cartons on 10,000 orders); box-set search by greedy forward selection on each order's 3D-packed cost, plus a seeded simulated-annealing swap step (ablation: same 6 sizes without it); matched-order comparison so neither side gains by dropping hard orders.
- **Frontend:** Next.js 15, React 19, Tailwind CSS v4, Three.js (react-three-fiber); English / 繁體中文. No backend; no data leaves the browser.
- **Quality:** strict TypeScript, ESLint, Vitest unit and snapshot tests that lock every published number, Playwright end-to-end tests, GitHub Actions CI.

## What's next

- A 30-day before/after merchant pilot: board bought, void-fill rolls used and parcels within the cap per 1,000 orders, plus multi-depth packing time and drop tests.
- Validate the size estimator on an English-language Shopify catalog with measured dimensions.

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
- Uline box prices (opened 8 Dec 2026): 12×10×8 in plain $1.02 vs. multi-depth $1.19 at 500 units — https://www.uline.com/Product/Detail/S-4120 , https://www.uline.com/Product/Detail/S-15034 ; 16×12×12 in plain $1.60 vs. multi-depth $2.11 — https://www.uline.com/Product/Detail/S-4163 , https://www.uline.com/Product/Detail/S-539
- US BLS, OEWS May 2025, Packers and Packagers, Hand (53-7064): median $17.44/h — https://www.bls.gov/oes/
- Packwire custom shipping boxes (printed, 12×10×8 in, 500 units $4.28) — https://www.packwire.com/custom-shipping-boxes
- UPS 2027 rates effective Dec 21, 2026 (Additional Handling minimum billable weight 40 → 50 lb) — https://www.logisticsmgmt.com/article/ups_announces_5.9_average_rate_increase_for_2027_effective_december_21
