# BoxSuite — detailed results

Everything here is printed by `npm run benchmark` / `npm run train:dims`. The short version is in [`DEVPOST_SUBMISSION.md`](DEVPOST_SUBMISSION.md).

## Baselines

Both modes use **one headline metric, total packaging mass (board + plastic film), against one like-for-like baseline**: the shop's 4 stock box sizes get the same paper mailers and diagonal placement as BoxSuite, so only the sizes and BoxSuite's pre-scored multi-depth heights differ. Pre-scoring alone gives most of the plastic cut: pre-scored versions of the same 4 stock boxes use 40.4 kg (US) / 36.0 kg (EU) of film per 1,000 orders ([Search vs. simple rules](#search-vs-simple-rules)); what the size choice adds is board and the 50% cap. Every headline figure — mass, plastic, empty space, the 50% cap, yearly kg and CO₂e — comes from that one comparison.

| | US mode | EU mode |
|---|---|---|
| Baseline | 4 stock sizes (12×10×8 … 30×24×18 in), same mailers and diagonal placement, not pre-scored | 4 metric stock sizes (300×250×200 … 800×600×450 mm), same mailers and diagonal placement, not pre-scored |
| **Total packaging / 1,000 orders (headline)** | 713.6 → 617.6 kg (**−13.5%**) | 707.5 → 656.3 kg (**−7.2%**) |
| Board / 1,000 orders | 648.1 → 584.9 kg (−9.7%) | 642.4 → 619.8 kg (−3.5%) |
| LDPE film / 1,000 orders | 65.5 → 32.7 kg (−50%) | 65.1 → 36.5 kg (−44%) |
| Void to fill / 1,000 orders | 43,757 → 21,850 L (−50%) | 43,471 → 24,418 L (−44%) |
| Average empty space per order | 75.1% → 59.7% | 74.7% → 59.3% |
| Orders within the 50% cap | 7.2% → 25.4% (74.6% still over) | 7.2% → 30.3% (69.8% still over) |
| Per 50,000 orders / yr | ≈4.8 t packaging · ≈11.8 t CO₂e | ≈2.6 t packaging · ≈3.6 t CO₂e (European factors) |

**Out of sample** (box set designed on the even-numbered half of the orders, scored on the odd half, against the same baseline): −13.7% (US) and −7.5% (EU), vs. −14.0% / −6.9% designed and scored on the even half; within the cap on the held-out half 7.1% → 27.7% (US) and 7.1% → 30.9% (EU).

Other baselines, all on the same orders: US vs. 6 stock sizes −8.2%, vs. 10 −6.6%, 4 sizes vs. 4 −3.2%; **status quo** (4 stock sizes, boxes only — no mailers, no diagonal placement) −15.1%, cap 5.3% → 25.4%. The attribution, stock-size-only, out-of-sample, padding and void-fill checks below are against that status quo, because they switch packing features on one at a time.

## Attribution

**Where the saving comes from** (cumulative, same orders, vs. the status-quo 4-box set):

| Step | Total packaging | LDPE kg / 1,000 | Within cap |
|---|---|---|---|
| 1. Right-sized boxes only | −13.1% | 50.2 | 14.1% |
| 2. + multi-depth boxes (pre-scored; cut to the item height) | −12.3% | 32.7 | 25.8% |
| 3. + paper mailers for soft goods | −15.0% | 32.7 | 25.4% |
| 4. + diagonal placement of long items | −15.1% | 32.6 | 25.4% |

Step 4 is the same box set as the headline (32.7 kg LDPE). It shows 32.6 here because the status-quo comparison uses its own common orders: 9,887 that both box sets can pack, against 9,888 for the like-for-like headline.

Choosing sizes does most of the board saving; **multi-depth boxes cut the remaining plastic by about a third (50.2 → 32.7 kg) and roughly double the share within the cap**. Step 2 trades board for plastic: the re-optimized set uses about 23 kg more board per 1,000 orders while LDPE falls by 17.5 kg, so total mass moves from −13.1% to −12.3%. Step 3 trades a little cap compliance (−0.4 pp) for less board: the box set is re-optimized with much lighter paper mailers available, and a soft item in a mailer can still be more than half empty space. Multi-depth boxes are a standard commercial box type: the packer cuts the four corners down to a pre-scored line and folds. That happens on **569 of every 1,000 orders**; at an assumed 20 s per cut-down, about **3.2 labour hours per 1,000 orders**, not in the rate model; [Switching costs (US)](#switching-costs-us) prices it at the BLS packer wage. The pilot would time it.

## Search vs. simple rules

Does the box-set search add anything a shop could not get with a simple rule? Two rules a shop could follow without BoxSuite, on the same 10,000 orders with the same candidate sizes and packing features (`src/engine/simpleRules.ts`; printed by `npm run benchmark`, locked by `tests/slow/headlineSnapshot.test.ts`; each comparison counts only orders every set in it can pack):

- **Most-used sizes:** every order votes for the smallest candidate box it fits in on its own; stock the K − 1 most-voted sizes plus the same fallback box the search keeps. The rule sees all 10,000 orders; the search designs on a 350-order sample.
- **Volume quantiles:** sum each order's item volume, take the K − 1 quantiles at 1/K, 2/K, …, and stock the candidate box closest to 1.45× each (headroom for shape), plus the fallback box. The heuristic the in-app solver arena also runs.
- **Multi-depth stock boxes:** keep the 4 stock sizes but buy them pre-scored (US: 12×10×8 at 4/6 in, 16×12×10 at 6/8 in, …; metric: 50 mm steps).

![Packaging per 1,000 orders vs. number of box sizes: BoxSuite search, the most-used-sizes rule, and the 4 stock sizes with and without multi-depth](charts/search-vs-rules.png)

At K = 6 (the app default), kg per 1,000 orders:

| Box set | US total | US plastic | US within cap | EU total | EU plastic | EU within cap |
|---|---|---|---|---|---|---|
| 4 stock sizes (headline baseline) | 713.6 | 65.5 | 7.2% | 707.5 | 65.1 | 7.2% |
| 4 stock sizes, multi-depth | 690.3 | 40.4 | 13.7% | 678.1 | 36.0 | 16.7% |
| 6 most-used sizes (rule) | 643.6 | 34.0 | 26.2% | 822.2 | 49.5 | 25.1% |
| 6 volume-quantile sizes (rule) | 827.7 | 55.4 | 13.7% | 830.9 | 51.4 | 15.9% |
| **BoxSuite 6 (search)** | **617.6** | 32.7 | 25.4% | **656.3** | 36.5 | 30.3% |

Search vs. the most-used rule at every K (total packaging, lower is better):

| K | 3 | 4 | 6 | 8 | 10 | 12 |
|---|---|---|---|---|---|---|
| US | −35.4% | −15.7% | −4.0% | −0.2% | −2.1% | −2.2% |
| EU | −13.3% | −14.9% | −20.2% | −10.9% | −11.8% | −5.3% |

Against the volume-quantile rule the search is 12.9–29.8% lighter (US) and 9.9–40.7% (EU) at every K.

**Ablation: what the simulated-annealing step adds.** The search is greedy forward selection (add the candidate size that lowers the sampled orders' 3D-packed cost the most, K − 1 times) followed by 80 seeded simulated-annealing swaps. With the swaps switched off (`saIterations: 0`), kg per 1,000 orders:

| K | 3 | 4 | 6 | 8 | 10 | 12 |
|---|---|---|---|---|---|---|
| US greedy only | 874.1 | 691.1 | 617.6 | 595.8 | 583.2 | 574.8 |
| US with annealing | 799.1 | 691.1 | 617.6 | 595.8 | 583.2 | 574.8 |
| EU greedy only | 751.7 | 704.2 | 656.3 | 606.8 | 596.3 | 582.6 |
| EU with annealing | 751.7 | 709.4 | 656.3 | 616.8 | 596.1 | 582.6 |

At the app default (6 sizes) the greedy step alone picks the same set in both modes; annealing only pays off at K = 3 in US mode (−8.6%). In EU mode at K = 4 and 8 it ends slightly heavier, because the search objective also penalises orders over the 50% cap (K = 8: 36.2% within the cap vs. 35.1% greedy only). The value is in scoring every candidate by actually packing the orders in 3D, not in the annealing.

**Reading it honestly:**
- **US:** the search matters most when a shop stocks few sizes (K = 3–4). At K = 6 the most-used rule gets within 4% of the search and has slightly more orders within the cap (26.2% vs. 25.4%); at K = 8 the two are level. Against the 4-box baseline, most of the US gain comes from stocking more, well-chosen sizes, which the rule also does.
- **EU:** the search beats the rule at every K, by 5–20%. With metric sizes the rule's 5 most-voted boxes are all small (180×130×100 to 450×350×250 mm), so every larger order falls to the 800×600×450 mm fallback box, and the rule ends up heavier than the 4 stock boxes.
- **Multi-depth alone** removes most of the plastic: in EU mode, pre-scored versions of the 4 stock boxes use 36.0 kg of plastic per 1,000 orders vs. BoxSuite's 36.5 kg. What the size choice adds is board (642 → 620 kg) and the 50% cap (16.7% → 30.3% of orders).

## Per shop: the 25 largest Olist sellers

The 10,000-order headline mixes orders from about 3,000 sellers, so it is not one shop. Here each of the 25 Olist sellers with the most orders is its own shop: BoxSuite picks 6 sizes from that shop's orders, against the same stock box sets with the same mailers and diagonal placement (like-for-like, as in the headline). To test it the way a shop would use it, the sizes are chosen from the **earlier half of the shop's orders by date and measured on the later half**. Packaging mass (board + plastic film), per shop:

| 25 shops, K = 6 | US vs. 4 stock | US vs. 10 stock | EU vs. 4 metric stock | EU vs. 10 metric stock |
|---|---|---|---|---|
| **Later half — median** | **−25.7%** | **−10.4%** | **−23.3%** | **−13.6%** |
| Later half — middle half of shops | −11.7% to −41.6% | ±0% to −22.0% | −16.0% to −41.1% | −5.6% to −21.7% |
| Later half — shops lighter | 23 / 25 | 18 / 25 | 24 / 25 | 20 / 25 |
| All orders (in sample) — median | −28.1% | −12.6% | −25.2% | −13.5% |
| All orders — middle half · shops lighter | −13.5% to −42.0% · 25 | −4.2% to −22.3% · 21 | −17.6% to −42.3% · 24 | −8.0% to −23.7% · 24 |
| Plastic film, all orders — median | −64% | −45% | −66% | −49% |

![Per shop: packaging mass saved on each of 25 Olist sellers' later orders, against 4 and 10 stock sizes, US and EU mode](charts/per-seller.png)

**Reading it honestly:**
- **A single shop gains more than the pooled sample.** Most of these sellers sell one main category (watches, bedding, garden tools, phone accessories), so 6 sizes fit them closely; 6 sizes for 3,000 sellers' mixed products is the harder case. The pooled −13.5% / −7.2% is the conservative figure, and the one we lead with.
- **The 4-box baseline flatters small-item shops.** Its smallest box is 12×10×8 in; against 10 stock sizes (down to 6×4×3 in) the median falls to −10.4% (US) and −13.6% (EU).
- **Not every shop gains.** Against 10 stock sizes, 7 of 25 shops are heavier on their later orders in US mode (up to +11.4%, a sports-and-drinks seller whose product mix shifted) and 5 of 25 in EU mode. A shop that already stocks 10 common sizes should run its own orders before switching.
- **The EU objective can add board.** One bedding seller is 22.8% heavier in EU mode on all orders: the search trades board for the 50% cap (its orders within the cap go from 5.1% to 56.1%, plastic −40%). In US mode the same shop is 13.2% lighter.
- **Time split, not only a random split:** sizes chosen from a shop's past orders hold on its later orders (median −25.7% vs. −28.1% in sample, US vs. 4 stock), which answers whether the design overfits a shop's history.

Data: the top 25 of 2,994 sellers, ranked by orders whose items all come from one seller (1.3% of Olist orders are split across sellers and left out), 499 to 1,823 orders each, 23,354 in all, 2016-10 to 2018-09 by shipping-limit date. Same product cleaning and 10-item cap as the 10,000-order sample. Rebuild with `npm run prepare:sellers` ([`prepare-olist-sellers.ts`](../scripts/prepare-olist-sellers.ts)); `npm run benchmark` reprints the table and writes [`charts/per-seller.json`](charts/per-seller.json); [`perSellerSnapshot.test.ts`](../tests/slow/perSellerSnapshot.test.ts) locks it.

## Robustness

- **Standard stock sizes only** (5 of the 6 default sizes are custom "DIM-safe" insets that need a supplier quote): −13.8%, within cap 5.3% → 22.4% — this still uses pre-scored multi-depth versions, which not every supplier stocks. Plain stock sizes, no multi-depth: **−13.0%**, 11.5% (against the like-for-like headline baseline: −11.3%, cap 7.2% → 11.5%).
- **Like-for-like range** (the stock boxes also get mailers and diagonal placement): vs. 4 stock sizes −13.5% (headline), vs. 6 −8.2%, vs. 10 common stock sizes −6.6%; same number of sizes (4 vs. 4) −3.2%. Without those features on the stock side: vs. 6 −9.6%, vs. 10 −8.0%.
- **Phased adoption:** plain stock sizes −13.0% (cap 11.5%) → + pre-scored multi-depth −13.8% (cap 22.4%) → + custom DIM-safe sizes (US) −15.1% (cap 25.4%).
- **Out of sample** (box set designed on the even-numbered half of the orders, scored on the odd half): −15.2%, vs. −15.9% when designed and scored on the same even half — no overfitting. Both are on 5,000-order halves, so neither equals the full-set −15.1%.
- **Void-fill assumption:** LDPE = 1.5 g per liter of void, *assuming the void is fully filled with air pillows* (from Pregis 200×130 mm air-pillow film specs, ≈1.2–1.6 g/L). At 60% fill: LDPE 40.1 → 19.6 kg, total −13.7%. A shop that fills with kraft paper has no LDPE to save, but the void volume (−51%) and the board saving still apply.
- **Thicker cushioning for fragile goods** (box set re-optimized at each padding, `npm run benchmark`): 1 cm per side −11.2% (cap 3.8% → 18.3%); 2 cm −5.7% (1.4% → 6.3%). The in-app padding table instead re-packs the *same* box set at each padding, so its rows differ (e.g. 1 cm: 16.3% within cap). Less padding than needed would trade packaging for breakage, which costs far more than the box; fragile SKUs should keep their padding, and the pilot would track damage claims.
- **Multi-item orders only** (3,000): −9.3%, within cap 7.3% → 34.7%.
- **Still over the 2030 cap:** 74.6% of orders in US mode. 90% of orders are a single item, where a fixed box set has a ceiling; the main remaining lever is shipping sturdy items in their own packaging. 12 sizes → 36.1% within the cap; 12 sizes + shipping sturdy single items in their own packaging (an Art. 24 exemption) → 64.2% (upper bound: assumes every non-fragile single item qualifies). Thicker cushioning keeps the material savings but sharply lowers cap compliance — fragile goods need a different fix.
- **Switching cost:** regular slotted boxes need no cutting die or machine, so there is no up-front tooling. The remaining costs are priced in [Switching costs (US)](#switching-costs-us), plus shelf space for 2 more sizes and using up the old boxes.

<a id="switching-costs-us"></a>

## Switching costs (US)

The rate model prices every box by its board area, so it has no premium for pre-scored (multi-depth) or custom sizes and no labour. We add them from public figures (opened 8 December 2026) and recompute each order's saving on the same matched orders as the headline (`savingAfterSwitchingCosts` in [`benchmarkHeadline.ts`](../src/engine/benchmarkHeadline.ts); printed by `npm run benchmark`, locked by the headline snapshot test):

- **Pre-scored premium:** Uline multi-depth vs. a plain box of the same size at 500 units: 12×10×8 in $1.19 vs. $1.02 (+$0.17), 10×8×8 $1.14 vs. $0.76 (+$0.38), 16×12×12 $2.11 vs. $1.60 (+$0.51). We charge the highest, +$0.51, on every multi-depth carton (976 per 1,000 orders in the default set).
- **Labour:** 20 s per cut-down (our assumption; the pilot would time it) at the BLS median wage for hand packers, $17.44/h (OEWS May 2025, SOC 53-7064): $0.10 per cut, on 569 of every 1,000 orders.
- **Custom sizes:** Uline does not sell custom sizes. The only public price we found is Packwire's printed white 12×10×8 in box, $4.28 each at 500 units, +$3.26 over Uline's plain stock box; a plain kraft custom box would likely cost less (our inference), but we found no public price. 880 of every 1,000 orders ship in one of the default set's custom (DIM-safe) sizes.

| US box set, like-for-like vs. 4 stock sizes | Packaging | Saving per order, median | Orders that cost more |
|---|---|---|---|
| Phase 1: 6 off-the-shelf sizes (no custom, not pre-scored) | −11.3% | $4.84 | 31.7% |
| Phase 2: + pre-scored stock boxes (+$0.51 each, cut-down labour) | −12.2% | $4.33 | 20.3% |
| Default set, rate model only | −13.5% | $5.83 | 3.5% |
| Default set, + pre-scored premium and labour | −13.5% | $5.32 | 6.8% |
| Default set, + custom premium of +$3.26 a box | −13.5% | $2.06 | 32.1% |

- **Break-even:** with the pre-scored premium and labour included, the median order stops saving money at a custom-size premium of about $5.31 a box.
- **Reading it:** the shipping side dominates (smaller boxes bill less dimensional weight, and fewer orders hit the Additional Handling Surcharge: 9.6% → 4.1%); box premiums mostly change how many orders cost a little more. A shop that does not want custom sizes still gets −11.3% packaging with off-the-shelf boxes.
- **Caveats:** Uline was running a carton sale when we looked, so some prices may be promotional; the rate model is our Zone-5 approximation, not a carrier quote. EU mode has no money figures, and its sizes are metric stock sizes (no custom sizes); a public EU price for a 300×200×150 mm single-wall box is about €0.50–0.55 before VAT (KK Verpackungen, 225–900 units).

## Size estimator (ML) details

| Held-out test SKUs (1,717) | Volume error | Same box | Box too small |
|---|---|---|---|
| Category median | ×1.98 | 8.2% | 58.8% |
| k-NN, weight only | ×1.64 | 14.1% | 54.6% |
| **k-NN + listing features** | **×1.54** | **21.4%** | **48.2%** |

- **Features.** Log weight, plus log(1 + name length), log(1 + description length) and log(1 + photo count), standardised on the training SKUs (`npm run prepare:features` builds them from the public Olist products table). Price is left out: it is in BRL on Olist and in an unknown currency in a Shopify export, so it would not transfer. A query's unknown features are left out of its distance, so with weight alone the model behaves like weight-only k-NN.
- **Protocol.** Test = 20% of *product groups* by hash (category + weight + sorted dims), scored once — grouping keeps Olist's identical variant listings on one side; splitting by SKU id let 16% of test SKUs have an identical twin in training and inflated earlier results. On a separate validation split (1,326 SKUs) we searched k ∈ {5, 9, 15, 25, 40, 60} × cube-root scaling on/off × listing-feature weight ∈ {0, 0.05, 0.1, 0.15, 0.25, 0.4}: k = 9, scaling off, weight 0.25 won (validation error ×1.55 vs. ×1.61 for the best weight-only setting, k = 25). Empty or zero feature values are treated as unknown, and standardised features are clamped to ±3 sd.
- **Test SKUs:** volume error ×1.54 (weight only ×1.64, category median ×1.98); same smallest stock box 21.4% (14.1%, 8.2%); box too small 48.2% (54.6%, 58.8%).
- **Decision level, all orders** (25 random folds × 400 held-out orders; their SKUs and any identical twins removed from training): waste saving kept 92.0% (CI 85.5–98.4%); weight-only 91.0%; category median 45.5% (CI 38.0–52.9%). Paired difference vs. category median +46.5 pp (CI +36.7 to +56.3, significant); vs. weight-only +0.9 pp (CI −4.3 to +6.2, not significant). The design box set and the true-dims comparison set are both optimised on materials (board + plastic + >50% penalty), the quantity scored; an earlier version optimised cost and scored waste, which let the ratio exceed 100% (published then as 103.4%).
- **Decision level, multi-item orders only** (7 folds — only 3,000 such orders): kept 91.9% (CI 82.4–101.5%); weight-only 88.4%; category median 82.0%. Difference vs. category median +10.0 pp (CI +0.1 to +19.9): borderline, the lower bound is just above 0.
- **What we can't claim yet.** Hyper-parameters are chosen on SKU-level validation data that can overlap the decision-level folds; the folds share most of their training data, so all intervals are somewhat optimistic. Single-item box choice from an estimate is still unreliable (48.2% pick a box that is too small; covering 90% of items needs every side ×2.00, test coverage 91.1%, after which 24.9% exceed every stock box), so estimates only *plan* the box set.
- **In the product.** The Shopify import shows how each product type was mapped and lists the SKUs to measure first (unknown type or few similar products, then most units shipped).
- Code: `dimensionPredictor.ts`, `dimModelEval.ts`; `npm run train:dims` retrains deterministically and a test asserts the published metrics equal what the code produces.

<a id="co2e-and-scale"></a>

## CO₂e and scale

All on the headline (like-for-like, 4 stock sizes) baseline.

- **US mode, per 50,000 orders/yr:** ≈4.8 t packaging avoided and **≈11.8 t CO₂e from materials** (US EPA WARM v16, Exhibit 1-1: avoiding a box saves the gap between its end of life and source reduction, −5.58 t/short ton — 2.44 if it would have been recycled (−3.14), 5.76 if landfilled (+0.18); LDPE film 1.82). We assume every avoided box would have been recycled (range up to 23.4 t if landfilled); weighting by the US corrugated-box recycling rate (96.5% in 2018, US EPA) gives ≈12.2 t.
- **EU mode CO₂e (European factors).** Corrugated: FEFCO, *The carbon footprint of corrugated packaging 2021* (15 July 2022), **491 kg CO₂e per tonne, cradle-to-grave** (fossil 669 + biogenic 442 − removals 624 + direct land use 4; 2021 European Database for Corrugated Board Life Cycle Studies, closed-loop recycling, 88% recovered fibre). LDPE: Plastics Europe, *Eco-profile of Polyolefins* (January 2026), **2.16 kg CO₂e per kg LDPE resin, cradle-to-gate** (EF 3.1). Avoiding a kilogram avoids its modelled life cycle, so the factors apply directly. Per 50,000 orders/yr on the headline baseline (like-for-like, 4 metric stock sizes): 1,128 kg board + 1,429 kg LDPE → **≈3.6 t CO₂e** (board 0.55 t + LDPE 3.09 t); against the 4-box status quo (boxes only) ≈4.1 t. WARM on the headline masses gives 5.9 t: WARM's corrugated value (2.44 t per short ton ≈ 2.69 kg/kg) is a US source-reduction-vs-recycling difference, not a European footprint, so the two should not be compared one-to-one.
  - **Not included:** LDPE film extrusion and LDPE end of life. We found no EU per-kg end-of-life factor we could open and cite (the EEA/ETC plastics GHG report did not load), so the plastic figure is likely low (our inference: incinerating fossil film adds CO₂). For context, Eurostat 2024 (ten00063): 85.7% of EU paper & cardboard packaging and 42.3% of plastic packaging is recycled, 67.1% of all packaging; env_waspac 2024: 5.12 of 16.19 Mt of plastic packaging waste (31.6%) went to energy recovery.
  - The freight side estimate in EU mode still uses the US EPA truck factor and is labelled that way in the app.
- Freight CO₂e is left out of the headline: parcel networks do not shrink truck trips one-for-one, so our trailer estimate (≈13.3 t US) is only an upper bound.
- **Scale (hypothetical):** the US saving is ≈0.1 kg of packaging per order. If 1,000 shops of this size switched (an assumption, not a forecast), that is ≈4,800 t of packaging a year.
- For reference, against the status-quo 4-box set (boxes only) the US figures are ≈5.5 t and ≈13.6 t CO₂e.

## US shipping cost model

Money is the adoption incentive, not the goal. In our Zone-5 ground rate approximation (calibrated to the UPS 2027 $12.70 minimum, × 0.75), on the headline baseline the median order costs $28.03 → $23.24, and the median *per-order* saving is $5.83 (IQR $2.80–$15.20 — a median of differences, so not $28.03 − $23.24); 3.5% of orders cost more (status-quo baseline: $6.74). Part of the gap is large boxes: 9.6% of orders hit the Additional Handling Surcharge in the stock set vs. 4.1%. The app leads with the per-order median and also shows the yearly sum, which those large parcels pull up.

## EU mode

EU mode chooses each order's box and the box set on board + plastic mass with a penalty above 50% empty space — no carrier rates, no inch round-up, no DIM-safe sizes — from metric FEFCO 0201 stock sizes (150×100×80 to 800×600×450 mm). Same 10,000 orders (`npm run benchmark`, locked by `tests/slow/headlineSnapshot.test.ts`):

| BoxSuite 6 sizes vs. | Total packaging | LDPE kg / 1,000 | Within the 50% cap |
|---|---|---|---|
| 4 metric stock sizes, status quo (no mailers, no diagonal) | −9.0% | 66.4 → 36.5 | 5.3% → 30.3% |
| **4 metric stock sizes, like-for-like (headline)** | −7.2% | 65.1 → 36.5 (−44%) | 7.2% → 30.3% |
| 6 metric stock sizes, like-for-like | −1.8% | 61.2 → 36.5 | 13.3% → 30.3% |
| 10 metric stock sizes, like-for-like | −0.1% | 59.8 → 36.5 | 16.5% → 30.3% |
| 4 sizes vs. 4, like-for-like | +0.3% (heavier) | 65.1 → 40.2 | 7.2% → 18.7% |

The metric 4-box set is 300×250×200, 400×300×250, 550×450×350 and 800×600×450 mm; the 6- and 10-size sets add smaller common sizes (from 150×100×80 mm). EU mode has no carrier input: the US carrier setting is hidden and ignored, and a unit test checks that the box set and every result stay the same whichever value is left in it. The metric 4-box set is within a few mm of the US one (12×10×8 in = 305×254×203 mm), which is why both start at 5.3% within the cap on the status-quo baseline and 7.2% like-for-like.

**Reading it honestly:** EU mode's objective weights plastic more than board and penalises orders over 50% empty, so it trades a little board for much less plastic. Against the like-for-like stock sets of 4, 6 or 10 sizes, total mass barely moves (−7.2% to −0.1%); the gain is plastic (−39% to −44%) and the share of orders within the cap (×1.8 to ×4.2). Against the 4-box status quo, plastic −45% and the cap ×5.7. Average empty space against the 4-box status quo: 76.0% → 59.3%. CO₂e in EU mode uses the European factors in [CO₂e and scale](#co2e-and-scale): ≈3.6 t per 50,000 orders/yr on the headline baseline (≈4.1 t against the 4-box status quo), most of it (3.1 t) from plastic.

## Industry benchmark: is the assumed 4-box set realistic?

- **Measured empty space.** DS Smith (with Forbes Insights, 2018) ordered 498 products in 7 categories from 44 online retailers in 5 countries and measured the empty space in 190 deliveries: category averages from **18% (clothing and footwear) to 64% (glassware)**. Our assumed 4-box sets average **76%** empty on the 10,000 Olist orders (76.4% for the US inch set, 76.0% for the EU metric set), above that whole range. The excerpt we could read does not say how DS Smith measured empty space (PPWR Art. 24 counts all void fill as empty, as we do), so the figures are not strictly comparable. With mailers and diagonal placement available (the headline baseline) the US set averages 75.1%. Our reading: the 4-box baseline is on the wasteful side, which makes the −13.5% headline the upper end of the like-for-like range (and the status-quo −15.1% higher still); −8.2% (vs. 6 stock sizes) to −6.6% (vs. 10) are the safer figures. Per shop, against 10 stock sizes, the median is −10.4% (US) and −13.6% (EU) on later orders ([per shop](#per-shop-the-25-largest-olist-sellers)).
- **How many sizes are stocked.** DHL's carton-set study (Singh & Ardjmand, *Journal of Business Logistics*, 2020) describes a technology warehouse with **9** carton sizes, and 5–7% shipping-cost savings from re-choosing sizes across three warehouses; more sizes raise utilisation but add inventory and sourcing cost. We found no public count of sizes stocked by small shops, so "4 sizes" remains our assumption.
- **Not used:** a DHL trend report is quoted in the press as finding ~24% empty space in e-commerce parcels, but we could not open the report itself, and consumer/executive survey figures (e.g. DS Smith's) are opinions, not measurements.
- **Box prices:** public stock and multi-depth prices are in [Switching costs (US)](#switching-costs-us); for custom sizes we found only one printed-box price, so supplier quotes remain the pilot step.

Sources: [Uline 12×10×8 multi-depth](https://www.uline.com/Product/Detail/S-15034) · [Uline 16×12×12 multi-depth](https://www.uline.com/Product/Detail/S-539) · [BLS OEWS](https://www.bls.gov/oes/) · [Packwire custom boxes](https://www.packwire.com/custom-shipping-boxes) · [KK Verpackungen 300×200×150](https://www.kkverpackungen.de/detail/index/sArticle/3014) · [DS Smith / Forbes Insights 2018](https://www.dssmith.com/contentassets/e2ffc8d49a734fe48f0ff43b5814e175/dssp-livre-blanc-empty-space-fr.pdf) · [Supply Chain Dive on Singh & Ardjmand](https://www.supplychaindive.com/news/dhl-carton-utilization-set-optimization-research-warehouse-box-shipping-cost-ecommerce-order/593164/) (doi:10.1111/jbl.12255) · [FEFCO 2021 footprint](https://www.fefco.org/sites/default/files/files/The%20carbon%20footprint%20of%20corrugated%20packaging%202021.pdf) · [Plastics Europe eco-profiles](https://plasticseurope.org/?p=263) · [Eurostat ten00063](https://ec.europa.eu/eurostat/databrowser/view/ten00063/default/table) · [Eurostat env_waspac](https://ec.europa.eu/eurostat/databrowser/view/env_waspac/default/table)

## Data caveat

Olist sizes are seller-declared *package* dimensions, not bare products: 99.7% of the 6,638 SKUs in the 10,000-order set have a longest side ≥16 cm and a second side ≥11 cm, which looks like a carrier minimum-size floor (our inference). Small items are therefore already partly padded in the data, and the size estimator learned from it will tend to overestimate small Shopify products. Olist product names and descriptions are Portuguese, so name and description lengths from an English-language Shopify store are a further domain shift.
