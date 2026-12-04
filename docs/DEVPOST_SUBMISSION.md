# Devpost Submission — BoxSuite

**Track:** Arbiter Hacks V1 — Theme Track: *Rethinking Waste*
**Live demo:** https://boxsuite-airzero.vercel.app · **Code:** https://github.com/CYC583/boxsuite-airzero
**Tagline:** Pick the right box sizes from your real orders — and stop filling boxes with plastic.

**In plain terms:** for every 1,000 parcels, a small shop using BoxSuite's box sizes ships about **33 kg less plastic film and 63 kg less cardboard**, and **3–4× as many** of its parcels meet the EU's 2030 empty-space rule (simulated on 10,000 real orders).

**TL;DR** — Small online shops ship mostly air and fill it with plastic. BoxSuite reads a shop's own orders (any CSV, or a Shopify export even without product sizes) and picks the box sizes that waste the least, in the browser.
- **US mode: −13.5% packaging mass. EU mode: −44% plastic void fill.** 10,000 real orders, against the same orders in 4 stock box sizes packed the same way.
- **Orders within the EU's 2030 50% empty-space cap: 7% → 25% (US) and 30% (EU).** Most orders are still over the cap; we show why.
- *This is a simulation on public order data (Olist); there is no live shop pilot yet.* Against a shop that already stocks 6–10 sizes, the saving is smaller: −8.2% to −6.6%.

**Who it's for:** small shops (e.g. on Shopify) that pack their own parcels, in the US or the EU — PPWR Art. 24(1) puts the 50% cap on whoever *fills* the parcel. Olist's Brazilian orders stand in for their order mix. **US mode** picks sizes on shipping cost + packaging and shows dollar figures; **EU mode** picks metric FEFCO sizes on materials and the cap only, and hides every dollar figure and carrier setting.

---

## Theme Track paragraph: the waste problem and how we measure it

Replaying 10,000 real orders from the public Olist dataset through a 4-box stock set, the average box is **75% empty** and only **7%** of orders are within the 50% empty-space cap of the EU Packaging Regulation (Reg. (EU) 2025/40, Art. 24; all void fill counts as empty space; applies from 2030 at the earliest). BoxSuite cuts **corrugated board and LDPE void fill at the source** by choosing box sizes from a shop's own orders. We measure **kg of cardboard and plastic per 1,000 orders** and the **share of orders within the cap**, on the *same* orders for the shop's boxes and BoxSuite's. The empty-space ratio follows Art. 24(3)'s definition; the Commission's official calculation method is due by 12 February 2028 and may differ in detail.

## Measured results

Every number is reprinted by `npm run benchmark`; the headline, like-for-like and out-of-sample figures are locked by [`tests/slow/headlineSnapshot.test.ts`](https://github.com/CYC583/boxsuite-airzero/blob/main/tests/slow/headlineSnapshot.test.ts).

All three rows use the same 10,000 Olist orders, BoxSuite's 6 sizes, and stock boxes that get the same paper mailers and diagonal placement:

| Mode | Compared against | Result per 1,000 orders |
|---|---|---|
| **US** | 4 stock sizes | **−13.5% packaging mass** (713.6 → 617.6 kg) · plastic film 65.5 → 32.6 kg · within the cap 7.2% → 25.4% |
| **EU** | 4 metric stock sizes | **−44% plastic void fill** (65.1 → 36.5 kg) · within the cap 7.2% → 30.3% · packaging mass −7.2% |
| US, safer claim | 6 / 10 stock sizes | −8.2% / −6.6% packaging mass |

- **Setup:** 4 stock boxes 12×10×8, 16×12×10, 22×18×14, 30×24×18 in (our assumption of a typical small shop), UPS Ground, 0.5 cm padding, 9,888 orders that both box sets can pack. Only multi-depth (pre-scored) boxes are BoxSuite-only. Plastic film is derived from the void at 1.5 g/L, assuming it is filled with air pillows.
- **Per 50,000 orders a year:** US ≈4.8 t packaging, ≈11.8 t CO₂e (materials, US EPA WARM); EU ≈2.6 t packaging, ≈3.6 t CO₂e (FEFCO board, Plastics Europe LDPE).
- **Where the gain comes from:** mostly from stocking two more, better-chosen sizes (4 sizes vs. 4: only −3.2%).
- **Off-the-shelf only:** a shop that buys only standard stock sizes, with no custom or pre-scored boxes, still gets **−13.0%** packaging mass and 5.3% → 11.5% within the cap, against its 4 stock boxes as packed today (no mailers, no diagonal placement).
- **Is the 4-box baseline realistic? Probably on the wasteful side.** Its 75% empty space is above every category average (18–64%) in the only measured study we found (DS Smith, 190 deliveries), so read −13.5% as the upper end and **−8.2% to −6.6%** as the safer claim.
- **EU mode** optimizes plastic and the cap, not total mass: against 10 metric stock sizes, packaging mass is unchanged (−0.1%) while plastic film still falls 59.8 → 36.5 kg.

Attribution, out-of-sample, padding, void-fill and labour checks: [RESULTS_DETAIL.md](https://github.com/CYC583/boxsuite-airzero/blob/main/docs/RESULTS_DETAIL.md).

**What it does not solve:**
- **74.6% of orders are still over the 2030 cap.** 90% are single items, where a fixed box set has a ceiling; shipping sturdy items in their own packaging is the main remaining lever ([numbers](https://github.com/CYC583/boxsuite-airzero/blob/main/docs/RESULTS_DETAIL.md#robustness)).
- CO₂e counts materials only, not freight ([factors](https://github.com/CYC583/boxsuite-airzero/blob/main/docs/RESULTS_DETAIL.md#co2e-and-scale)). **Money** is the adoption incentive, not the goal: in our US rate model the median order saves $5.83 and 3.5% of orders cost more ([details](https://github.com/CYC583/boxsuite-airzero/blob/main/docs/RESULTS_DETAIL.md#us-shipping-cost-model)).
- **All of this is simulation on real order data**, not yet a live merchant pilot.

## Machine learning: "Never measured your products?"

Shopify exports have weights, product types and listing text but **no dimensions**. BoxSuite ships a category-conditioned **k-nearest-neighbour regressor** trained on 8,525 real Olist products, using log weight plus three listing features a Shopify products export also has (**name length, description length, photo count**).

- **Result:** a box set designed from *estimated* sizes, scored on the *true* sizes of orders whose products the model never saw, keeps **92.0% of the waste saving** (95% CI 85.5–98.4%, 25 folds); a category-median baseline keeps 45.5%. Splits are by *product group*, so no variant listing has an identical twin in training.
- **Honest limits:** the box set is not measurably better than weight-only k-NN; the multi-item gain is borderline; about half of single-item estimates still pick too small a box, so estimates *plan* the box set and the app lists which products to measure first. Olist listings are Portuguese package dimensions — a domain shift for an English-language shop.
- Protocol and per-fold results: [RESULTS_DETAIL.md](https://github.com/CYC583/boxsuite-airzero/blob/main/docs/RESULTS_DETAIL.md#size-estimator-ml-details); a test asserts the published metrics.

## How it differs from existing tools

Enterprise cartonization and right-sizing (e.g. Paccurate's packing API, Packsize's on-demand box machines) target warehouses with integrations or capital equipment. BoxSuite is for a small shop deciding which boxes to *buy*: free, in the browser with no data upload, works from a Shopify export without product dimensions, reports waste and the EU cap rather than only cost, and outputs supplier-ready sizes and dielines.

**Phased adoption** ([saving per phase](https://github.com/CYC583/boxsuite-airzero/blob/main/docs/RESULTS_DETAIL.md#robustness)): 1. buy the recommended sizes off the shelf, after using up current boxes; 2. add pre-scored multi-depth versions once the pilot shows the cut-down time is acceptable; 3. (US) custom DIM-safe sizes after supplier quotes. Regular slotted boxes need no cutting die, so there is no up-front tooling.

## What it does

1. **See the waste (3D):** a real order in a stock box vs. a right-sized one, plastic void fill included.
2. **Import orders:** any CSV or a **Shopify export**; flag products as **fragile** (≥2 cm padding) or **ships in own packaging**.
3. **Find the box set:** kg per 1,000 orders, share within the cap, a K = 3…12 trade-off curve and a procurement CSV.
4. **Order the boxes:** 1:1 FEFCO 0201 `.DXF` dielines (CUT, CREASE, multi-depth SCORE).

## How we built it

- **Engine (`src/engine/`, TypeScript in a Web Worker):** extreme-point 3D packer with a geometry and item-conservation verifier (0 invalid cartons on all 10,000 orders); FEFCO 0201 board area and McKee compression; seeded greedy + simulated-annealing box-set search; carrier dimensional-weight rules; matched-order comparison so neither side benefits from dropping hard orders.
- **Frontend:** Next.js 15, React 19, Tailwind CSS v4, Three.js (react-three-fiber), Recharts; English / 繁體中文. No backend; no data leaves the browser.
- **Quality:** strict TypeScript, ESLint, Vitest unit + slow (headline and ML lock) tests, Playwright end-to-end tests (Shopify import, EU mode shows no $/inch/US-carrier text, no-WebGL fallback), GitHub Actions CI.

## What's next

- A 30-day before/after merchant pilot: board bought (kg), void-fill rolls used and parcels within the cap per 1,000 orders, plus multi-depth packing time and drop tests.
- Get real minimum order quantities and unit prices for the custom sizes.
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
- UPS 2027 rates effective Dec 21, 2026 (Additional Handling minimum billable weight 40 → 50 lb) — https://www.logisticsmgmt.com/article/ups_announces_5.9_average_rate_increase_for_2027_effective_december_21
