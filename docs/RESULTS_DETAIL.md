# BoxSuite — detailed results

Everything here is printed by `npm run benchmark` / `npm run train:dims`. The short version is in [`DEVPOST_SUBMISSION.md`](DEVPOST_SUBMISSION.md).

## Headline

**Per shop, on orders it had not seen, the median shop uses 11.3% to 17.3% less packaging than with 6 stock sizes in US mode, and 15.2% to 15.5% less in EU mode.** For each of the 25 largest Olist sellers, 6 sizes are chosen from the earlier half of its orders and scored on the later half, like-for-like against 6 stock sizes. The range is the two ways those 6 stock sizes were chosen: a rule fixed before we saw results (−17.3% US, 25 of 25 shops lighter; −15.5% EU, 25 of 25) and the sizes a reviewer picked afterwards (−11.3% US, 21 of 25; −15.2% EU, 24 of 25). Details and the 10-size ladders are in [Stock ladders of 6 and 10 sizes](#stock-ladders-of-6-and-10-sizes) and [Per shop](#per-shop-the-25-largest-olist-sellers).

Shop size: the 25 shops have 499 to 1,823 orders each. Split at the middle, the 12 smaller shops (499 to 735 orders) have a median of −15.3% (rule ladder, 12 of 12 lighter) and −10.2% (reviewer's ladder, 9 of 12) in US mode, and −17.3% and −18.5% in EU mode; the 13 larger ones −18.9% and −14.3% (US), −15.5% and −9.4% (EU). So the gain is not confined to the largest shops, but shops with fewer than about 500 orders are untested (computed from `perShop` in [`charts/stock-ladder.json`](charts/stock-ladder.json)).

Why per shop: the tool is used by one shop on its own orders. The pooled benchmark below mixes about 3,000 sellers; it is what the app shows when it opens, and its 4-box baseline is probably more wasteful than a real shop's.

## Baselines

The pooled benchmark uses **one metric, total packaging mass (board + plastic film), against one like-for-like baseline**: the shop's 4 stock box sizes get the same paper mailers and diagonal placement as BoxSuite, so only the sizes and BoxSuite's pre-scored multi-depth heights differ. How the plastic cut splits between pre-scoring and size choice depends on which is applied first. Pre-scoring first: pre-scored versions of the same 4 stock boxes use 40.4 kg (US) / 36.0 kg (EU) of film per 1,000 orders ([Search vs. simple rules](#search-vs-simple-rules)), which is 25.1 of the 32.9 kg cut in US mode and 29.1 of 33.3 kg in EU mode. Sizes first ([Attribution](#attribution), US, against the status-quo baseline): right-sized boxes alone take film from 66.9 to 50.2 kg (16.7 kg) and pre-scoring them takes it to 33.1 kg (17.1 kg), about half each. In both orders the board saving comes from the size choice: pre-scored stock boxes use as much board as plain ones (649.9 vs. 648.1 kg US, 642.1 vs. 642.4 kg EU). Every pooled figure — mass, plastic, empty space, the 50% cap, yearly kg and CO₂e — comes from that one comparison.

| | US mode | EU mode |
|---|---|---|
| Baseline | 4 stock sizes (12×10×8 … 30×24×18 in), same mailers and diagonal placement, not pre-scored | 4 metric stock sizes (300×250×200 … 800×600×450 mm), same mailers and diagonal placement, not pre-scored |
| **Total packaging / 1,000 orders (pooled benchmark)** | 713.6 → 617.6 kg (**−13.5%**) | 707.5 → 629.2 kg (**−11.1%**) |
| Board / 1,000 orders | 648.1 → 584.9 kg (−9.7%) | 642.4 → 597.4 kg (−7.0%) |
| LDPE film / 1,000 orders | 65.5 → 32.6 kg (−50%) | 65.1 → 31.8 kg (−51%) |
| Void to fill / 1,000 orders | 43,757 → 21,850 L (−50%) | 43,471 → 21,313 L (−51%) |
| Average empty space per order | 75.1% → 59.7% | 74.7% → 60.5% |
| Orders within the 50% cap | 7.2% → 25.4% (74.6% still over) | 7.2% → 27.3% (72.7% still over) |
| Per 50,000 orders / yr | ≈4.8 t packaging · ≈11.8 t CO₂e | ≈3.9 t packaging · ≈4.7 t CO₂e (European factors) |

**Out of sample** (box set designed on the even-numbered half of the orders, scored on the odd half, against the same baseline): −13.2% (US) and −11.3% (EU), vs. −13.7% / −10.8% designed and scored on the even half; within the cap on the held-out half 7.1% → 25.7% (US) and 7.1% → 27.7% (EU).

Other baselines, all on the same orders: US vs. 6 stock sizes −8.2%, vs. 10 −6.6%; with as many BoxSuite sizes as stock sizes (equal shelf space), 4 vs. 4 −3.7%, 6 vs. 6 −8.2%, 10 vs. 10 −12.2% (661.1 → 580.3 kg, within cap 14.3% → 34.5%). Those 6- and 10-size stock sets are the ones we picked by hand; two other stock ladders give −10.7% to −4.5% at 6 vs. 6, −9.7% to −4.8% at 10 vs. 10 and −3.9% to +1.3% (heavier) for 6 sizes vs. 10 stock sizes ([Stock ladders of 6 and 10 sizes](#stock-ladders-of-6-and-10-sizes)). **Status quo** (4 stock sizes, boxes only — no mailers, no diagonal placement) −15.1%, cap 5.3% → 25.4%. The attribution, stock-size-only, out-of-sample, padding and void-fill checks below are against that status quo, because they switch packing features on one at a time.

## Attribution

**Where the saving comes from** (cumulative, same orders, vs. the status-quo 4-box set):

| Step | Total packaging | LDPE kg / 1,000 | Within cap |
|---|---|---|---|
| 1. Right-sized boxes only | −13.1% | 50.2 | 14.1% |
| 2. + multi-depth boxes (pre-scored; cut to the item height) | −13.9% | 33.1 | 23.8% |
| 3. + paper mailers for soft goods | −15.0% | 32.7 | 25.4% |
| 4. + diagonal placement of long items | −15.1% | 32.6 | 25.4% |

Step 4 is the same box set as the pooled benchmark. Its plastic is 32.65 kg per 1,000 orders, right on a rounding boundary, so the benchmark prints 32.6 on some lines and 32.7 on others; these docs and the app show 32.6.

Choosing sizes does most of the board saving; **multi-depth boxes cut the remaining plastic by about a third (50.2 → 33.1 kg) and raise the share within the cap from 14.1% to 23.8%**. Step 2 trades some board for plastic: the re-optimized set uses about 11 kg more board per 1,000 orders while LDPE falls by 17.1 kg, so total mass moves from −13.1% to −13.9%. Step 3 re-optimizes the box set with much lighter paper mailers available, which saves board and lifts the cap share to 25.4%. Multi-depth boxes are a standard commercial box type: the packer cuts the four corners down to a pre-scored line and folds. That happens on **569 of every 1,000 orders**; at an assumed 20 s per cut-down, about **3.2 labour hours per 1,000 orders**, not in the rate model; [Switching costs (US)](#switching-costs-us) prices it at the BLS packer wage. The pilot would time it.

## Search vs. simple rules

Does the box-set search add anything a shop could not get with a simple rule? Three rules a shop could follow without BoxSuite, plus two checks, on the same 10,000 orders with the same candidate sizes and packing features (`src/engine/simpleRules.ts`; printed by `npm run benchmark`, locked by `tests/slow/headlineSnapshot.test.ts`; each comparison counts only orders every set in it can pack):

- **Most-used sizes (vote count):** every order votes for the smallest candidate box it fits in on its own; stock the K − 1 most-voted sizes plus the same fallback box the search keeps. Like the search, the rule sees all 10,000 orders.
- **Most-used sizes by board mass (added after review):** the same vote, but each order's vote counts the board mass in kg of one box of the size it votes for, so a size's score is the cardboard that would ship in it. A large box used by few orders can then outrank a small box used by many. Still one pass over the orders and one sort, no search.
- **Volume quantiles:** sum each order's item volume, take the K − 1 quantiles at 1/K, 2/K, …, and stock the candidate box closest to 1.45× each (headroom for shape), plus the fallback box.
- **Multi-depth stock boxes:** keep the 4 stock sizes but buy them pre-scored (US: 12×10×8 at 4/6 in, 16×12×10 at 6/8 in, …; metric: 50 mm steps).
- **Same search, plain objectives:** BoxSuite's search (below), but scoring a box set only by the inner volume of the boxes the orders land in ("smallest boxes") or only by packaging mass, board + film ("least kg"). This tests whether BoxSuite's own objective is what makes it lighter. That objective weights film more than board (8 : 5 per kg), adds a penalty for every order over the 50% cap and, in US mode, the shipping cost.

![Packaging per 1,000 orders vs. number of box sizes: BoxSuite search, the two most-used-sizes rules, and the 4 stock sizes with and without multi-depth](charts/search-vs-rules.png)

![At 6 sizes: packaging mass against the share of orders within the 50% cap, for every box set in the table below](charts/mass-vs-cap.png)

At K = 6 (the app default), kg per 1,000 orders:

| Box set | US total | US plastic | US within cap | EU total | EU plastic | EU within cap |
|---|---|---|---|---|---|---|
| 4 stock sizes (pooled baseline) | 713.6 | 65.5 | 7.2% | 707.5 | 65.1 | 7.2% |
| 4 stock sizes, multi-depth | 690.3 | 40.4 | 13.7% | 678.1 | 36.0 | 16.7% |
| 6 most-used sizes (rule) | 643.6 | 34.0 | 26.2% | 822.2 | 49.5 | 25.1% |
| 6 most-used sizes by board mass (rule) | 625.4 | 32.4 | 25.0% | 670.1 | 35.7 | 23.2% |
| 6 volume-quantile sizes (rule) | 827.7 | 55.4 | 13.7% | 830.9 | 51.4 | 15.9% |
| **BoxSuite 6 (search, default objective)** | **617.6** | 32.6 | 25.4% | **629.2** | 31.8 | 27.3% |
| Same search, smallest boxes | 609.1 | 33.6 | 26.2% | 626.2 | 32.5 | 23.5% |
| Same search, least kg | 609.1 | 33.6 | 26.2% | 625.6 | 32.2 | 26.0% |

Search vs. the two most-used rules and vs. the best simple rule at every K (total packaging, lower is better):

| K | 3 | 4 | 6 | 8 | 10 | 12 |
|---|---|---|---|---|---|---|
| US vs. most-used (vote count) | −35.1% | −16.2% | −4.0% | −0.2% | −2.6% | −2.4% |
| US vs. most-used by board mass | +0.5% (heavier) | −9.1% | −1.3% | −2.7% | −0.5% | −0.9% |
| **US vs. the best simple rule** | +0.5% (heavier) | −9.1% | −1.3% | −0.2% | −0.5% | −0.9% |
| EU vs. most-used (vote count) | −13.3% | −16.6% | −23.5% | −11.4% | −11.8% | −4.6% |
| **EU vs. most-used by board mass (the best simple rule at every K)** | −9.0% | −11.6% | −6.1% | −1.0% | −1.5% | −0.6% |

The best simple rule is the board-mass rule everywhere except US mode at K = 8, where the vote-count rule is lighter. Against the volume-quantile rule the search is 13.1–30.2% lighter (US) and 9.3–40.7% (EU) at every K.

**What the search is, and an ablation.** Every order is packed in 3D alone in every candidate box (31 US / 28 EU sizes plus the fallback); greedy forward selection then adds the size that lowers the total cost the most, K − 1 times, and a swap local search exchanges one chosen size for another until no swap lowers the cost. For sets of up to 4 sizes (K ≤ 4) the search then checks every combination of K − 1 candidate sizes (`exactBoxSet` in `suiteOptimizer.ts`; 4,495 sets in US mode and 3,276 in EU mode at K = 4) and returns the optimum of the objective if it is cheaper. From 5 sizes up there are too many combinations to check in the browser, so the app keeps greedy + swaps. Every step is deterministic and runs on every order (up to 10,000). Kg per 1,000 orders with greedy alone (`localSearch: false`), with the swaps, and as the app returns it:

| K | 3 | 4 | 6 | 8 | 10 | 12 |
|---|---|---|---|---|---|---|
| US greedy only | 786.5 | 691.1 | 617.6 | 595.8 | 580.3 | 573.7 |
| US greedy + swaps | 802.7 | 687.3 | 617.6 | 595.8 | 580.3 | 573.7 |
| US as the app returns it (exact at K ≤ 4) | 802.7 | 687.3 | 617.6 | 595.8 | 580.3 | 573.7 |
| EU greedy only | 768.2 | 707.2 | 629.2 | 613.6 | 596.1 | 586.6 |
| EU greedy + swaps | 751.7 | 707.2 | 629.2 | 613.6 | 596.1 | 586.6 |
| EU as the app returns it (exact at K ≤ 4) | 751.7 | **695.2** | 629.2 | 613.6 | 596.1 | 586.6 |

From 6 sizes up, greedy alone already finds the set the swaps keep, in both modes. The swaps lower the weighted objective at 3–4 sizes, except in EU mode at K = 4, where no single swap improves the greedy set and only the check of every combination finds the better one (1.7% lighter, 19.6% of orders within the cap instead of 16.6%). In US mode at K = 3 the objective includes shipping cost, so the swapped set is cheaper to ship but 2.1% heavier. The value is in scoring every candidate by actually packing the orders in 3D, on all of them: an earlier version designed on a 350-order sample, which gave the same US set at 6 sizes but a heavier EU set (656.3 kg, −7.2%, instead of 629.2 kg, −11.1%).

**Is greedy + swaps optimal? Every combination checked.** For K = 3 to 6, `npm run benchmark` scores every set of K − 1 candidate sizes on the same cost table (`searchOptimalityGap`; written to [`charts/search-optimality.json`](charts/search-optimality.json), locked by the headline snapshot test). Cost of each method above the optimum of the objective:

| | K = 3 | K = 4 | K = 5 | K = 6 |
|---|---|---|---|---|
| US: sets checked | 465 | 4,495 | 31,465 | 169,911 |
| US greedy only | +4.89% | +0.58% | 0 | 0 |
| US greedy + swaps (= what the app returns) | 0 | 0 | 0 | 0 |
| EU: sets checked | 378 | 3,276 | 20,475 | 98,280 |
| EU greedy only | +1.13% | +1.90% | +0.19% | 0 |
| EU greedy + swaps | 0 | +1.90% | +0.19% | 0 |
| EU as the app returns it | 0 | 0 | +0.19% | 0 |

At the default 6 sizes, greedy + swaps is the global optimum of the objective in both modes (169,911 sets checked in US mode, 98,280 in EU mode). It is also the optimum in US mode at K = 3, 4 and 5 and in EU mode at K = 3. In EU mode at K = 4 it stopped 1.90% above the optimum; the exact search at K ≤ 4 was added for that, and it changed published EU numbers: 4 sizes against 4 stock sizes was "same mass (−0.0%)" and is now −1.7% (707.5 → 695.2 kg), with plastic at 39.3 kg instead of 36.4 kg and 19.6% of orders within the cap instead of 16.6%. In EU mode at K = 5 the app's set is 0.19% above the optimum; we left it as is. Two limits: the optimum is of the search objective (the cost of each order packed alone in one box), not of packaging mass, and sets of 7 or more sizes are not checked.

**Is it the objective? The same search on plain mass.** Kg per 1,000 orders, with orders within the cap and (US) the mean shipping cost per order on US rates:

| K | 3 | 4 | 6 | 8 | 10 | 12 |
|---|---|---|---|---|---|---|
| US default objective | 802.7 · 11.8% · $33.83 | 687.3 · 16.9% · $31.63 | 617.6 · 25.4% · $30.26 | 595.8 · 31.9% · $29.71 | 580.3 · 34.5% · $29.47 | 573.7 · 36.2% · $29.32 |
| US least kg | 763.0 · 12.1% · $36.09 | 684.4 · 16.8% · $31.94 | 609.1 · 26.2% · $30.63 | 588.7 · 30.5% · $30.03 | 579.8 · 32.5% · $29.70 | 572.8 · 35.2% · $29.43 |
| EU default objective | 751.7 · 13.5% | 695.2 · 19.6% | 629.2 · 27.3% | 613.6 · 37.8% | 596.1 · 43.3% | 586.6 · 44.8% |
| EU least kg | 751.7 · 13.5% | 698.6 · 18.6% | 625.6 · 26.0% | 602.4 · 34.1% | 589.5 · 38.5% | 582.4 · 39.8% |

At 6 to 12 sizes BoxSuite's default is 0.1–1.9% heavier than the least-kg search, and the smallest-boxes search lands within 1.5% of the default too. So the mass saving against stock boxes comes from choosing sizes by packing the shop's own orders in 3D, not from how the objective is weighted. What the default objective buys with that 0.1–1.9%: more orders within the 50% cap (except US at 6 sizes, 25.4% vs. 26.2%), less film (except EU at 8 sizes) and, in US mode, cheaper shipping ($0.11–0.37 per order). At 3 sizes in US mode the trade is larger: 5.2% heavier for $2.26 less shipping per order. At 4 sizes in EU mode the default set is the lighter one (695.2 vs. 698.6 kg): the plain-objective tables score each order packed alone in one box, while the kg shown re-pack every order with the full packer, so the least-kg set need not come out lightest.

**Reading it honestly:**
- **What does the work:** scoring candidate sizes by packing the shop's own orders in 3D. BoxSuite's objective does not make it lighter; at 6 to 12 sizes a plain mass objective is slightly lighter. The objective is a choice of what to trade mass for: the cap, film and shipping cost.
- **US:** against the best simple rule the search is 9.1% lighter at 4 sizes, 1.3% at 6 and 0.2–0.9% from 8 sizes up. At 3 sizes it is 0.5% heavier than the board-mass rule, because the US objective buys cheaper shipping with mass ($33.83 vs. $34.20 an order). At K = 6 the vote-count rule has slightly more orders within the cap (26.2% vs. 25.4%). Against the 4-box baseline, most of the US gain comes from stocking more, well-chosen sizes, which a simple rule also does.
- **EU:** the vote-count rule is heavier than the search at every K, by 4.6–23.5%. With metric sizes its 5 most-voted boxes are all small (180×130×100 to 450×350×250 mm), so every larger order falls to the 800×600×450 mm fallback box, and the rule ends up heavier than the 4 stock boxes. Weighting the votes by board mass brings the rule from 822.2 to 670.1 kg at 6 sizes; against the board-mass rule the search is 0.6–11.6% lighter (9.0% at 3 sizes, 11.6% at 4, 6.1% at 6, 0.6–1.5% from 8 up), with more orders within the cap at every K from 6 up (27.3% vs. 23.2% at K = 6).
- **So the search's edge is small once a shop stocks 6 or more sizes and picks them by the board-mass rule:** 1.3% (US) and 6.1% (EU) at 6 sizes. Our earlier comparison against the vote-count rule alone (4.0% and 23.5%) overstated it.
- **Multi-depth and plastic:** how much of the plastic cut is credited to pre-scoring depends on the order. Applied to the 4 stock boxes first, it takes plastic from 65.1 to 36.0 kg per 1,000 orders in EU mode (65.5 to 40.4 kg in US mode), and BoxSuite's sizes take it to 31.8 kg (32.6 kg). Applied after right-sizing ([Attribution](#attribution), US), right-sized boxes take plastic from 66.9 to 50.2 kg and pre-scoring takes it from 50.2 to 33.1 kg, about half each. What the size choice adds to pre-scored stock boxes is board (EU 642 → 597 kg), the rest of the plastic and the 50% cap (16.7% → 27.3% of orders); in all, BoxSuite is 7.2% (EU) / 10.5% (US) lighter than the pre-scored stock boxes.

## Per shop: the 25 largest Olist sellers

The 10,000-order pooled benchmark mixes orders from about 3,000 sellers, so it is not one shop. Here each of the 25 Olist sellers with the most orders is its own shop: BoxSuite picks 6 sizes from that shop's orders, against the same stock box sets with the same mailers and diagonal placement (like-for-like, as in the pooled benchmark). To test it the way a shop would use it, the sizes are chosen from the **earlier half of the shop's orders by date and measured on the later half**. Packaging mass (board + plastic film), per shop:

| 25 shops, K = 6 | US vs. 4 stock | US vs. 10 stock | EU vs. 4 metric stock | EU vs. 10 metric stock |
|---|---|---|---|---|
| **Later half — median** | **−25.7%** | **−9.9%** | **−23.3%** | **−13.6%** |
| Later half — middle half of shops | −11.7% to −41.6% | ±0% to −22.0% | −16.0% to −41.1% | −5.6% to −21.7% |
| Later half — shops lighter | 23 / 25 | 18 / 25 | 24 / 25 | 20 / 25 |
| All orders (in sample) — median | −26.9% | −12.6% | −25.2% | −14.4% |
| All orders — middle half · shops lighter | −13.7% to −42.0% · 25 | −4.2% to −22.3% · 23 | −17.6% to −42.3% · 24 | −8.0% to −23.7% · 24 |
| Plastic film, all orders — median | −64% | −45% | −66% | −49% |

![Per shop: packaging mass saved on each of 25 Olist sellers' later orders, against 4 and 10 stock sizes, US and EU mode](charts/per-seller.png)

**Reading it honestly:**
- **A single shop gains more than the pooled sample.** Most of these sellers sell one main category (watches, bedding, garden tools, phone accessories), so 6 sizes fit them closely; 6 sizes for 3,000 sellers' mixed products is the harder case. The pooled −13.5% / −11.1% is the conservative figure, and the one we lead with.
- **The 4-box baseline flatters small-item shops.** Its smallest box is 12×10×8 in; against 10 stock sizes (down to 6×4×3 in) the median falls to −9.9% (US) and −13.6% (EU). Against two other 10-size ladders it is −14.3% and −5.0% (US), −6.4% and −6.2% (EU) ([stock ladders](#stock-ladders-of-6-and-10-sizes)).
- **Not every shop gains.** Against 10 stock sizes, 7 of 25 shops are heavier on their later orders in US mode (up to +11.4%, a sports-and-drinks seller whose product mix shifted) and 5 of 25 in EU mode. A shop that already stocks 10 common sizes should run its own orders before switching.
- **The EU objective can add board.** One bedding seller is 22.9% heavier in EU mode on all orders: the search trades board for the 50% cap (its orders within the cap go from 5.1% to 56.9%, plastic −40%). In US mode the same shop is 13.2% lighter.
- **Time split, not only a random split:** sizes chosen from a shop's past orders hold on its later orders (median −25.7% vs. −26.9% in sample, US vs. 4 stock), which answers whether the design overfits a shop's history.

Data: the top 25 of 2,994 sellers, ranked by orders whose items all come from one seller (1.3% of Olist orders are split across sellers and left out), 499 to 1,823 orders each, 23,354 in all, 2016-10 to 2018-09 by shipping-limit date. Same product cleaning and 10-item cap as the 10,000-order sample. Rebuild with `npm run prepare:sellers` ([`prepare-olist-sellers.ts`](../scripts/prepare-olist-sellers.ts)); `npm run benchmark` reprints the table and writes [`charts/per-seller.json`](charts/per-seller.json); [`perSellerSnapshot.test.ts`](../tests/slow/perSellerSnapshot.test.ts) locks it.

## Stock ladders of 6 and 10 sizes

How much does the result depend on which 6 or 10 sizes the stock side is given? Three versions, all like-for-like (same mailers and diagonal placement; the stock boxes are plain, not pre-scored), printed by `npm run benchmark`, written to [`charts/stock-ladder.json`](charts/stock-ladder.json) and locked by the two snapshot tests:

- **Hand-picked (the sets published first):** the 4-box set plus smaller sizes. They leave the medium and large range as coarse as in the 4-box set.
- **Rule ladder (fixed before looking at results):** sizes from the catalog the search also picks from, at nominal dimensions (not shaved to DIM-safe insets, not pre-scored), nearest to N volumes evenly spaced in log volume between the smallest box of the hand-picked set and the fallback box (`getStockLadderSuite` in `boxCatalog.ts`). US 6 sizes: 8×6×4, 11×8×5, 12×10×8, 18×14×10, 24×18×14, 30×24×18 in.
- **Reviewer's ladder (picked after the results were known):** plain stock sizes a reviewer of the benchmark chose by hand to cover the medium and large range (`getReviewerLadderSuite`). US 6 sizes: 10×8×6, 12×10×8, 16×12×10, 20×16×12, 24×18×14, 30×24×18 in. It is the strongest stock baseline we have, not a neutral one.

Pooled 10,000 orders, total packaging per 1,000 orders:

| BoxSuite sizes vs. stock sizes | Hand-picked | Rule ladder | Reviewer's ladder |
|---|---|---|---|
| US 6 vs. 6 | 672.4 → 617.6 kg (−8.2%) | 691.7 → 617.6 kg (−10.7%) | 646.8 → 617.6 kg (−4.5%) |
| US 10 vs. 10 | 661.1 → 580.3 kg (−12.2%) | 642.6 → 580.3 kg (−9.7%) | 609.4 → 580.3 kg (−4.8%) |
| US 6 vs. 10 | 661.1 → 617.6 kg (−6.6%) | 642.6 → 617.6 kg (−3.9%) | 609.4 → 617.6 kg (+1.3%, heavier) |
| EU 6 vs. 6 | 668.2 → 629.2 kg (−5.8%) | 708.2 → 629.2 kg (−11.1%) | 662.4 → 629.2 kg (−5.0%) |
| EU 10 vs. 10 | 657.3 → 596.1 kg (−9.3%) | 627.5 → 596.1 kg (−5.0%) | 623.3 → 596.1 kg (−4.4%) |
| EU 6 vs. 10 | 657.3 → 629.2 kg (−4.3%) | 627.5 → 629.2 kg (+0.3%, heavier) | 623.3 → 629.2 kg (+0.9%, heavier) |

Per shop (the 25 sellers above, 6 BoxSuite sizes chosen from each shop's earlier orders, scored on its later orders):

| Later half of each shop's orders | US rule ladder | US reviewer's ladder | EU rule ladder | EU reviewer's ladder |
|---|---|---|---|---|
| **vs. 6 stock sizes — median** | **−17.3%** | **−11.3%** | **−15.5%** | **−15.2%** |
| vs. 6 — middle half of shops · shops lighter | −12.4% to −20.5% · 25 / 25 | −5.6% to −22.8% · 21 / 25 | −9.1% to −21.5% · 25 / 25 | −8.0% to −25.4% · 24 / 25 |
| **vs. 10 stock sizes — median** | **−14.3%** | **−5.0%** | **−6.4%** | **−6.2%** |
| vs. 10 — middle half of shops · shops lighter | −6.9% to −20.2% · 23 / 25 | +0.9% (heavier) to −12.1% · 17 / 25 | −2.4% to −10.7% · 21 / 25 | −2.1% to −12.1% · 22 / 25 |

**How sensitive is the result to the ladder?** Very. With as many sizes as the stock set, the pooled gain is roughly 4% to 12% depending on how the stock ladder is chosen (−4.4% to −12.2% across the 12 cells of the 6 vs. 6 and 10 vs. 10 rows). With only 6 BoxSuite sizes against 10 stock sizes it runs from −6.6% to slightly heavier (+1.3%): against a well-chosen 10-size ladder, 6 sizes are level or a little heavier in total mass. They still use less plastic (against the reviewer's ladder 48.2 → 32.6 kg in US mode, 52.5 → 31.8 kg in EU mode) and put more orders within the cap (17.7% → 25.4%, 20.3% → 27.3%). The reviewer's ladder is the lightest stock set at both sizes. The rule ladder is heavier than the hand-picked set at 6 sizes and lighter at 10, so the rule gives a stronger baseline only at 10 sizes. The reviewer's US 6-size ladder has the same six nominal sizes as BoxSuite's own US set, so that −4.5% is what differs between the two: BoxSuite's pre-scored heights and DIM-safe insets (our reading of the two size lists). Per shop on later orders the gain is larger and more stable: median −11.3% to −17.3% against 6 stock sizes (lighter in 21 to 25 of 25 shops) and −5.0% to −14.3% against 10 (17 to 23 shops). The worst shop is 11.3% heavier than the reviewer's 10-size ladder on its later orders.

## Robustness

- **Standard stock sizes only** (5 of the 6 default sizes are custom "DIM-safe" insets that need a supplier quote): −13.8%, within cap 5.3% → 22.4% — this still uses pre-scored multi-depth versions, which not every supplier stocks. Plain stock sizes, no multi-depth: **−13.0%**, 11.5% (against the like-for-like pooled baseline: −11.3%, cap 7.2% → 11.5%).
- **Like-for-like range** (the stock boxes also get mailers and diagonal placement): vs. 4 stock sizes −13.5% (pooled benchmark), vs. 6 −8.2%, vs. 10 common stock sizes −6.6%; same number of sizes (4 vs. 4) −3.7%, (6 vs. 6) −8.2%, (10 vs. 10) −12.2%. The 6- and 10-size figures are for the hand-picked stock sets; with the rule ladder and the reviewer's ladder they are −10.7% / −4.5% (6 vs. 6), −9.7% / −4.8% (10 vs. 10) and −3.9% / +1.3% heavier (6 vs. 10) ([stock ladders](#stock-ladders-of-6-and-10-sizes)). Without those features on the stock side: vs. 6 −9.6%, vs. 10 −8.0%.
- **Phased adoption:** plain stock sizes −13.0% (cap 11.5%) → + pre-scored multi-depth −13.8% (cap 22.4%) → + custom DIM-safe sizes (US) −15.1% (cap 25.4%).
- **Out of sample** (box set designed on the even-numbered half of the orders, scored on the odd half): −14.7%, vs. −15.5% when designed and scored on the same even half. Both are on 5,000-order halves, so neither equals the full-set −15.1%.
- **Void-fill assumption:** LDPE = 1.5 g per liter of void, *assuming the void is fully filled with air pillows* (from Pregis 200×130 mm air-pillow film specs, ≈1.2–1.6 g/L). At 60% fill: LDPE 40.1 → 19.6 kg, total −13.7%. A shop that fills with kraft paper has no LDPE to save, but the void volume (−51%) and the board saving still apply.
- **Thicker cushioning for fragile goods** (box set re-optimized at each padding, `npm run benchmark`): 1 cm per side −13.2% (cap 3.8% → 16.3%); 2 cm −7.1% (1.4% → 6.3%). The in-app padding table instead re-packs the *same* box set at each padding, so its rows can differ. Less padding than needed would trade packaging for breakage, which costs far more than the box; fragile SKUs should keep their padding, and the pilot would track damage claims.
- **Multi-item orders only** (3,000): −9.3%, within cap 7.3% → 34.7%.
- **Still over the 2030 cap:** 74.6% of orders in US mode. 90% of orders are a single item, where a fixed box set has a ceiling; the main remaining lever is shipping sturdy items in their own packaging. 12 sizes → 36.2% within the cap; 12 sizes + shipping sturdy single items in their own packaging (an Art. 24 exemption) → 64.4% (upper bound: assumes every non-fragile single item qualifies). Thicker cushioning keeps the material savings but sharply lowers cap compliance — fragile goods need a different fix.
- **Switching cost:** regular slotted boxes need no cutting die or machine, so there is no up-front tooling. The remaining costs are priced in [Switching costs (US)](#switching-costs-us), plus shelf space for 2 more sizes and using up the old boxes.

<a id="switching-costs-us"></a>

## Switching costs (US)

The rate model prices every box by its board area, so it has no premium for pre-scored (multi-depth) or custom sizes and no labour. We add them from public figures (opened 8 December 2026) and recompute each order's saving on the same matched orders as the pooled benchmark (`savingAfterSwitchingCosts` in [`benchmarkHeadline.ts`](../src/engine/benchmarkHeadline.ts); printed by `npm run benchmark`, locked by the headline snapshot test):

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
- **Where the listing features help: only on near-twins (added after review).** 770 of the 1,732 test SKUs (44.5%) have a near-twin in training: a SKU of the same category with the same three dimensions, or of the same category with identical name length, description length and photo count. The same three measures on the two parts of the test set:

| Test SKUs | Method | Volume error | Same box | Box too small |
|---|---|---|---|---|
| **No near-twin in training (962)** | Category median | ×2.08 | 5.9% | 61.1% |
| | k-NN, weight only | ×1.61 | 13.1% | 57.3% |
| | k-NN + listing features | ×1.63 | 11.9% | 57.7% |
| With a near-twin (770) | Category median | ×1.79 | 11.1% | 56.0% |
| | k-NN, weight only | ×1.70 | 15.3% | 51.4% |
| | k-NN + listing features | ×1.41 | 33.0% | 36.4% |

  Without a near-twin the listing features add nothing over weight alone (slightly worse on all three measures); weight still beats the category median. The whole per-SKU gain in the first table comes from the SKUs with a near-duplicate listing in training. For a product with no near-duplicate in the training data, the weight-only error (×1.61) is the figure to expect, not ×1.54. This matches the per-shop result below, where the model is not significantly better than the category median or copying the nearest measured product.
- **Decision level, per shop: how many products must a shop measure?** For each of the 25 largest Olist sellers, its products and any identical twin listings are removed from the model's training data. A 6-size box set is designed from the earlier half of the seller's orders, with the top-N products by units shipped measured (true dims) and the rest estimated, and scored on the later half's true dims against the 4 stock sizes (US mode, like the per-shop benchmark). "Kept" = mean saving ÷ mean saving with every product measured (27.3%; median 82 products per shop).

| Products measured (median share of units) | Rest by the model | Rest one median size | Extra packaging saved with the model, percentage points, paired (95% CI) | Shops better |
|---|---|---|---|---|
| 0 | 59.4% | 2.7% | — | — |
| 1 (11%) | 89.1% | 58.9% | +8.2 pts (+2.3 to +14.1) | 20 / 25 |
| 3 (26%) | 95.7% | 78.3% | +4.7 pts (+0.5 to +9.0) | 19 / 25 |
| **5 (37%)** | **96.3%** | 77.5% | **+5.1 pts (+1.1 to +9.1)** | 17 / 25 |
| 10 (54%) | 98.7% | 87.6% | +3.0 pts (+0.4 to +5.6) | 17 / 25 |
| 20 (72%) | 99.2% | 94.3% | +1.3 pts (+0.2 to +2.4) | 15 / 25 |

**Two simpler rules with no model (added after review).** Same protocol; the rest of the products get either the median dims of their category in the training pool, or the dims of the measured product closest in weight, scaled by the cube root of the weight ratio (clamped to ×0.5–×2):

| Products measured | Rest by category median | Model minus it, pts (95% CI) | Shops better with the model | Rest copied from nearest measured | Model minus it, pts (95% CI) | Shops better with the model |
|---|---|---|---|---|---|---|
| 1 | 72.3% | +4.6 (−0.6 to +9.7) | 17 / 25 | 80.3% | +2.4 (−1.3 to +6.1) | 14 / 25 |
| 3 | 91.4% | +1.2 (−0.8 to +3.1) | 13 / 25 | 92.2% | +0.9 (−1.0 to +2.9) | 12 / 25 |
| **5** | 91.3% | +1.4 (−0.2 to +2.9) | 15 / 25 | **97.5%** | −0.3 (−1.6 to +0.9) | 9 / 25 |
| 10 | 96.1% | +0.7 (−0.4 to +1.8) | 12 / 25 | 95.7% | +0.8 (−0.8 to +2.4) | 11 / 25 |
| 20 | 98.5% | +0.2 (−0.5 to +0.9) | 9 / 25 | 98.7% | +0.1 (−0.5 to +0.8) | 12 / 25 |

The model is not significantly better than either rule at any number of measured products. What the per-shop test supports is the workflow, *measure your best sellers*: with 5 measured, any reasonable fill-in for the rest keeps 91–98% of the saving, and one median size for everything keeps 77.5%. We also tried calibrating the model per shop on its measured products (each dimension scaled by the mean log error on them, shrunk towards 1): +0.1 pts at 5 measured (CI −1.5 to +1.7), so it is not shipped.

- **Baselines.** A generic box set designed from the true dims of 7,324 pooled orders that hold none of these sellers' orders or products keeps 75.7%; top 5 measured + model beats it by +5.6 pts (CI +2.8 to +8.4, 22 of 25 shops). The model alone, nothing measured, keeps 59.4%: no better than the generic set (−4.5 pts, CI −16.1 to +7.2, better in 14 shops), so the app does not offer that. Weight-only k-NN alone keeps 60.9%: the listing features help per SKU only where a near-duplicate listing exists (tables above), and not at this level. We also tried adding the shop's measured products to the neighbour pool: +0.2 pts at 5 measured, not significant, not shipped.
- **Retracted: the pooled random-fold test.** Earlier versions reported 96.7% kept (25 random folds × 400 orders from the pooled sample; before that 92.0% and 103.4%). A review added a box set designed from other pooled orders' true dims with no estimates at all: it kept 98.1% (CI 96.1–100.2), and k-NN minus it was −1.4 pts (CI −3.3 to +0.4). Random orders from one pooled sample are one population, so almost any set designed from them does well and the test could not separate methods.
- **What we can't claim yet.** Hyper-parameters are chosen on SKU-level validation drawn from the pooled data. The intervals are t-intervals over 25 shops that vary a lot (per-shop savings from about 12% to 42% at the interquartile range). Listing features cover 1,421 of these sellers' 3,840 products; the rest are estimated from weight alone. Single-item box choice from an estimate is still unreliable (48.2% pick a box that is too small; covering 90% of items needs every side ×2.00, test coverage 91.1%, after which 24.9% exceed every stock box), so estimates only *plan* the box set.
- **In the product.** The Shopify import shows how each product type was mapped and lists the 5 best sellers by units (with their share of units, flagging an unknown type or few similar products), each with L×W×H fields. Entering them re-runs the import with those sizes; every other product keeps its estimate.
- Code: `dimensionPredictor.ts`, `dimModelEval.ts`; `npm run train:dims` retrains deterministically and a test asserts the published metrics equal what the code produces.

<a id="co2e-and-scale"></a>

## CO₂e and scale

All on the pooled (like-for-like, 4 stock sizes) baseline.

- **US mode, per 50,000 orders/yr:** ≈4.8 t packaging avoided and **≈11.8 t CO₂e from materials** (US EPA WARM v16, Exhibit 1-1). WARM scores corrugated containers at −5.58 t CO₂e per short ton for source reduction, −3.14 if recycled and +0.18 if landfilled. Avoiding a box therefore saves the gap between the two: 2.44 t per short ton if it would have been recycled, 5.76 t if it would have been landfilled. LDPE film: 1.82 t per short ton avoided. We assume every avoided box would have been recycled (range up to 23.4 t if landfilled); weighting by the US corrugated-box recycling rate (96.5% in 2018, US EPA) gives ≈12.2 t.
- **EU mode CO₂e (European factors).** Corrugated: FEFCO, *The carbon footprint of corrugated packaging 2021* (15 July 2022), **491 kg CO₂e per tonne, cradle-to-grave** (fossil 669 + biogenic 442 − removals 624 + direct land use 4; 2021 European Database for Corrugated Board Life Cycle Studies, closed-loop recycling, 88% recovered fibre). LDPE: Plastics Europe, *Eco-profile of Polyolefins* (January 2026), **2.16 kg CO₂e per kg LDPE resin, cradle-to-gate** (EF 3.1). Avoiding a kilogram avoids its modelled life cycle, so the factors apply directly. Per 50,000 orders/yr on the pooled baseline (like-for-like, 4 metric stock sizes): 2,250 kg board + 1,662 kg LDPE → **≈4.7 t CO₂e** (board 1.10 t + LDPE 3.59 t); against the 4-box status quo (boxes only) ≈5.1 t. WARM on the pooled-benchmark masses gives 9.4 t: WARM's corrugated value (2.44 t per short ton ≈ 2.69 kg/kg) is a US source-reduction-vs-recycling difference, not a European footprint, so the two should not be compared one-to-one.
  - **Not included:** LDPE film extrusion and LDPE end of life. We found no EU per-kg end-of-life factor we could open and cite (the EEA/ETC plastics GHG report did not load), so the plastic figure is likely low (our inference: incinerating fossil film adds CO₂). For context, Eurostat 2024 (ten00063): 85.7% of EU paper & cardboard packaging and 42.3% of plastic packaging is recycled, 67.1% of all packaging; env_waspac 2024: 5.12 of 16.19 Mt of plastic packaging waste (31.6%) went to energy recovery.
  - The freight side estimate in EU mode still uses the US EPA truck factor and is labelled that way in the app.
- Freight CO₂e is left out of the published figures: parcel networks do not shrink truck trips one-for-one, so our trailer estimate (≈13.3 t US) is only an upper bound.
- **Scale (hypothetical):** the US saving is ≈0.1 kg of packaging per order. If 1,000 shops of this size switched (an assumption, not a forecast), that is ≈4,800 t of packaging a year.
- For reference, against the status-quo 4-box set (boxes only) the US figures are ≈5.5 t and ≈13.6 t CO₂e.

## US shipping cost model

Money is the adoption incentive, not the goal. In our Zone-5 ground rate approximation (calibrated to the UPS 2027 $12.70 minimum, × 0.75), on the pooled baseline the median order costs $28.03 → $23.24, and the median *per-order* saving is $5.83 (IQR $2.80–$15.20 — a median of differences, so not $28.03 − $23.24); 3.5% of orders cost more (status-quo baseline: $6.74). Part of the gap is large boxes: 9.6% of orders hit the Additional Handling Surcharge in the stock set vs. 4.1%. The app leads with the per-order median and also shows the yearly sum, which those large parcels pull up.

## EU mode

EU mode chooses each order's box and the box set on board + plastic mass with a penalty above 50% empty space — no carrier rates, no inch round-up, no DIM-safe sizes — from metric FEFCO 0201 stock sizes (150×100×80 to 800×600×450 mm). Same 10,000 orders (`npm run benchmark`, locked by `tests/slow/headlineSnapshot.test.ts`):

| BoxSuite 6 sizes vs. | Total packaging | LDPE kg / 1,000 | Within the 50% cap |
|---|---|---|---|
| 4 metric stock sizes, status quo (no mailers, no diagonal) | −12.7% | 66.4 → 31.8 | 5.3% → 27.3% |
| **4 metric stock sizes, like-for-like (pooled benchmark)** | −11.1% | 65.1 → 31.8 (−51%) | 7.2% → 27.3% |
| 6 metric stock sizes, like-for-like | −5.8% | 61.2 → 31.8 | 13.3% → 27.3% |
| 10 metric stock sizes, like-for-like | −4.3% | 59.8 → 31.8 | 16.5% → 27.3% |
| 4 sizes vs. 4, like-for-like | −1.7% (707.5 → 695.2 kg) | 65.1 → 39.3 | 7.2% → 19.6% |
| 10 sizes vs. 10, like-for-like | −9.3% (657.3 → 596.1 kg) | 59.8 → 29.1 | 16.5% → 43.3% |

The metric 4-box set is 300×250×200, 400×300×250, 550×450×350 and 800×600×450 mm; the 6- and 10-size sets add smaller common sizes (from 150×100×80 mm). EU mode has no carrier input: the US carrier setting is hidden and ignored, and a unit test checks that the box set and every result stay the same whichever value is left in it. The metric 4-box set is within a few mm of the US one (12×10×8 in = 305×254×203 mm), which is why both start at 5.3% within the cap on the status-quo baseline and 7.2% like-for-like.

**Reading it honestly:** EU mode's objective weights plastic more than board and penalises orders over 50% empty. Against the like-for-like stock sets of 4, 6 or 10 sizes, total mass falls 11.1% to 4.3%, plastic 51% to 47%, and the share of orders within the cap rises ×3.8 to ×1.7; with the same number of sizes, 4 vs. 4 gives −1.7% (plastic −40%, the cap 7.2% → 19.6%), 6 vs. 6 −5.8% and 10 vs. 10 −9.3% with the cap 16.5% → 43.3%. Against the two other stock ladders, 6 vs. 6 is −11.1% and −5.0%, 10 vs. 10 −5.0% and −4.4%, and 6 sizes against 10 stock sizes +0.3% and +0.9% (heavier) ([stock ladders](#stock-ladders-of-6-and-10-sizes)). Against the 4-box status quo: −12.7%, plastic −52%, the cap ×5.2. Average empty space against the 4-box status quo: 76.0% → 60.5%. CO₂e in EU mode uses the European factors in [CO₂e and scale](#co2e-and-scale): ≈4.7 t per 50,000 orders/yr on the pooled baseline (≈5.1 t against the 4-box status quo), most of it (3.6 t) from plastic.

## Industry benchmark: is the assumed 4-box set realistic?

- **Measured empty space.** DS Smith (with Forbes Insights, 2018) ordered 498 products in 7 categories from 44 online retailers in 5 countries and measured the empty space in 190 deliveries: category averages from **18% (clothing and footwear) to 64% (glassware)**. Our assumed 4-box sets average **76%** empty on the 10,000 Olist orders (76.4% for the US inch set, 76.0% for the EU metric set), above that whole range. The excerpt we could read does not say how DS Smith measured empty space (PPWR Art. 24 counts all void fill as empty, as we do), so the figures are not strictly comparable. With mailers and diagonal placement available (the pooled baseline) the US set averages 75.1%. Our reading: the 4-box baseline is on the wasteful side, which makes the pooled −13.5% the upper end of the like-for-like range (and the status-quo −15.1% higher still); −8.2% (vs. 6 stock sizes) and −6.6% (vs. 10) are the safer figures for the hand-picked stock sets, and with as many sizes as the stock set it is −3.7% (4), −8.2% (6) and −12.2% (10). These depend on the stock ladder: across the three ladders, 6 vs. 6 is −4.5% to −10.7%, 10 vs. 10 −4.8% to −12.2%, and 6 sizes against 10 stock sizes −6.6% to +1.3% (heavier) ([stock ladders](#stock-ladders-of-6-and-10-sizes)). Per shop, against 10 stock sizes, the median is −5.0% to −14.3% (US) and −6.2% to −13.6% (EU) on later orders ([per shop](#per-shop-the-25-largest-olist-sellers)).
- **How many sizes are stocked.** DHL's carton-set study (Singh & Ardjmand, *Journal of Business Logistics*, 2020) describes a technology warehouse with **9** carton sizes, and 5–7% shipping-cost savings from re-choosing sizes across three warehouses; more sizes raise utilisation but add inventory and sourcing cost. We found no public count of sizes stocked by small shops, so "4 sizes" remains our assumption.
- **Not used:** a DHL trend report is quoted in the press as finding ~24% empty space in e-commerce parcels, but we could not open the report itself, and consumer/executive survey figures (e.g. DS Smith's) are opinions, not measurements.
- **Box prices:** public stock and multi-depth prices are in [Switching costs (US)](#switching-costs-us); for custom sizes we found only one printed-box price, so supplier quotes remain the pilot step.

Sources: [Uline 12×10×8 multi-depth](https://www.uline.com/Product/Detail/S-15034) · [Uline 16×12×12 multi-depth](https://www.uline.com/Product/Detail/S-539) · [BLS OEWS](https://www.bls.gov/oes/) · [Packwire custom boxes](https://www.packwire.com/custom-shipping-boxes) · [KK Verpackungen 300×200×150](https://www.kkverpackungen.de/detail/index/sArticle/3014) · [DS Smith / Forbes Insights 2018](https://www.dssmith.com/contentassets/e2ffc8d49a734fe48f0ff43b5814e175/dssp-livre-blanc-empty-space-fr.pdf) · [Supply Chain Dive on Singh & Ardjmand](https://www.supplychaindive.com/news/dhl-carton-utilization-set-optimization-research-warehouse-box-shipping-cost-ecommerce-order/593164/) (doi:10.1111/jbl.12255) · [FEFCO 2021 footprint](https://www.fefco.org/sites/default/files/files/The%20carbon%20footprint%20of%20corrugated%20packaging%202021.pdf) · [Plastics Europe eco-profiles](https://plasticseurope.org/?p=263) · [Eurostat ten00063](https://ec.europa.eu/eurostat/databrowser/view/ten00063/default/table) · [Eurostat env_waspac](https://ec.europa.eu/eurostat/databrowser/view/env_waspac/default/table)

## Data caveat

Olist sizes are seller-declared *package* dimensions, not bare products: 99.7% of the 6,638 SKUs in the 10,000-order set have a longest side ≥16 cm and a second side ≥11 cm, which looks like a carrier minimum-size floor (our inference). Small items are therefore already partly padded in the data, and the size estimator learned from it will tend to overestimate small Shopify products. Olist product names and descriptions are Portuguese, so name and description lengths from an English-language Shopify store are a further domain shift.
