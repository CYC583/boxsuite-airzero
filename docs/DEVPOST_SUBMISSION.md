# Devpost Submission — BoxSuite

**Track:** Arbiter Hacks V1 — Theme Track: *Rethinking Waste*
**Live demo:** https://boxsuite-airzero.vercel.app · **Code:** https://github.com/CYC583/boxsuite-airzero
**Tagline:** Pick the right box sizes from your real orders — and stop filling boxes with plastic.

## TL;DR

- BoxSuite picks a small shop's box sizes from its own orders. Tested shop by shop on orders it had not seen, the median shop uses **11% to 17% less packaging** than with 6 stock sizes (standard off-the-shelf boxes) packed the same way: 17% against stock sizes set by a rule beforehand, 11% against sizes a reviewer picked afterwards to be harder.
- On 10,000 pooled orders its 6 sizes use 13.5% less than 4 stock sizes. Against stock sets with as many sizes the pooled gain is about 4% to 12%, depending on how the stock sizes are chosen.
- It is a simulation on public order data, with no shop pilot yet.

![Step 2: packaging per 1,000 orders on 10,000 real orders](https://raw.githubusercontent.com/CYC583/boxsuite-airzero/main/docs/screenshots/step2-per-1000-orders.png)

## Inspiration

Replaying 10,000 real orders from the public Olist dataset through 4 stock sizes, the average box is **75% empty** and only **7%** of orders meet the 50% empty-space cap of the EU Packaging Regulation (Reg. (EU) 2025/40, Art. 24). The cap applies from 1 January 2030, or three years after the Commission's calculation method takes effect if that is later. The method is due by 12 February 2028, so our ratio follows Art. 24(3)'s definition and may differ from it in detail. Big warehouses buy cartonization software; a small shop just reorders the boxes it already has.

## What it does

BoxSuite is for small shops that pack their own parcels. It is free, runs in the browser and uploads no data.

1. **See the waste (3D):** an example order in a stock box next to a right-sized one. One click draws a real Olist order instead.
2. **Best boxes:** from a CSV or a Shopify export, kg of packaging per 1,000 orders, the share of orders within the cap, a curve for 3 to 12 sizes and a purchase list.
3. **Check & cut:** 1:1 `.DXF` cutting drawings for a box maker.

EU mode uses metric sizes and no dollar figures.

## Measured results

One metric: **total packaging mass (board + plastic film)**. Both sides get the same paper mailers and diagonal placement on the same orders. Only BoxSuite's boxes are pre-scored: fold lines let the packer cut a box down to the item's height.

The headline is per shop, because one shop is how the tool is used. For each of the 25 largest Olist sellers (499 to 1,823 orders each), 6 sizes were chosen from its earlier orders and scored on its later ones. Against 6 stock sizes, 21 to 25 of the 25 shops use less packaging.

| | US mode | EU mode |
|---|---|---|
| **Per shop, later orders: 6 sizes vs. 6 stock sizes, median of 25 shops (headline)¹** | **−11.3% to −17.3%** | **−15.2% to −15.5%** |
| 10,000 pooled orders: 6 sizes vs. 4 stock sizes, kg per 1,000 orders | 713.6 → 617.6 (−13.5%) | 707.5 → 629.2 (−11.1%) |
| 10,000 pooled orders: orders within the cap | 7.2% → 25.4% | 7.2% → 27.3% |

¹ The 6 stock sizes chosen two ways: by a rule fixed before we saw results (the larger figure), and by a reviewer after seeing them (the smaller).

- **Where the gain comes from.** Choosing sizes by packing the shop's own orders in 3D. The best simple rule gets within 1.3% (US) / 6.1% (EU) at 6 sizes, where the search is the exact optimum of its objective.
- **What it does not solve.** 74.6% of orders are still over the cap. Most are single items, where a fixed box set has a ceiling.
- **Money (US).** The median order saves $5.83 before switching costs, $5.32 after the pre-scored-box premium and cut-down labour, and $2.06 if the sizes must be bought as custom boxes.

![At 6 sizes: packaging mass against the share of orders within the cap](https://raw.githubusercontent.com/CYC583/boxsuite-airzero/main/docs/charts/mass-vs-cap.png)

Details: [RESULTS_DETAIL.md](https://github.com/CYC583/boxsuite-airzero/blob/main/docs/RESULTS_DETAIL.md).

## Machine learning

Shopify exports have weights but no dimensions. So: measure your 5 best sellers, and a k-nearest-neighbour model trained on 8,525 Olist products estimates the rest. Tested per shop on products the model never saw, that keeps 96.3% of the saving of measuring everything. Two rules with no model do about as well (91.3% and 97.5%), and the model is not significantly better than either. Its listing features only help for near-duplicate listings ([details](https://github.com/CYC583/boxsuite-airzero/blob/main/docs/RESULTS_DETAIL.md#size-estimator-ml-details)).

## How we built it

- **Engine (TypeScript, Web Worker):** a 3D packer whose every carton is checked for overlap, bounds, support and item count.
- **Search:** greedy selection plus swaps on one weighted cost per order, exact for up to 4 sizes. At 6 sizes an exhaustive check confirms the optimum.
- **Frontend and quality:** Next.js 15, React 19, Three.js; no backend. Snapshot tests lock every published number.

## Challenges we ran into

- **A fair baseline.** Early comparisons gave BoxSuite packing features the stock boxes did not get. Now both sides get them.
- **Checks that could not fail.** A random-fold ML test rated every estimate as nearly perfect, so we now test per shop on products the model never saw.

## Accomplishments that we're proud of

- One number a shop can act on, kg of packaging per 1,000 orders, reprinted from raw data by `npm run benchmark`.
- Output a supplier can use: a purchase list and 1:1 cutting drawings.

## What we learned

A simple rule gets close to the search at 6 or more sizes, and the gain depends on the stock sizes it is compared with. So we report a range.

## Honest limits

- **A simulation, not a pilot,** on Brazilian marketplace orders.
- **25 shops, none of them tiny.** They are Olist's largest sellers. The 12 smaller ones (499 to 735 orders) gain about as much as the rest; shops under about 500 orders are untested.
- **The pooled 4-box baseline is probably wasteful,** so 13.5% is an upper end. With 4 sizes against 4 the pooled gain is under 4%.
- **Against 10 stock sizes the gain shrinks.** Pooled, 6 of ours run from 6.6% lighter to slightly heavier, and 2 to 8 of the 25 shops are heavier on later orders.
- **The size estimator needs the top 5 measured.** With nothing measured it is no better than a generic box set.

Details: [RESULTS_DETAIL.md](https://github.com/CYC583/boxsuite-airzero/blob/main/docs/RESULTS_DETAIL.md).

## What's next

- A 30-day before/after pilot with a shop: board bought, fill used and parcels within the cap.
- Test the size estimator on an English-language Shopify catalog with measured dimensions.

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
