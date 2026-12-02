# BoxSuite — detailed results

Everything here is printed by `npm run benchmark` / `npm run train:dims`. The short version is in [`DEVPOST_SUBMISSION.md`](DEVPOST_SUBMISSION.md).

## Attribution

**Where the saving comes from** (cumulative, same orders):

| Step | Total packaging | LDPE kg / 1,000 | Within cap |
|---|---|---|---|
| 1. Right-sized boxes only | −13.1% | 50.2 | 14.1% |
| 2. + multi-depth boxes (pre-scored; cut to the item height) | −12.3% | 32.7 | 25.8% |
| 3. + paper mailers for soft goods | −15.0% | 32.7 | 25.4% |
| 4. + diagonal placement of long items | −15.1% | 32.6 | 25.4% |

Choosing sizes does most of the board saving; **multi-depth boxes cut the remaining plastic by about a third (50.2 → 32.7 kg) and roughly double the share within the cap**. Step 2 trades board for plastic: the re-optimized set uses about 23 kg more board per 1,000 orders while LDPE falls by 17.5 kg, so total mass moves from −13.1% to −12.3%. Step 3 trades a little cap compliance (−0.4 pp) for less board: the box set is re-optimized with much lighter paper mailers available, and a soft item in a mailer can still be more than half empty space. Multi-depth boxes are a standard commercial box type: the packer cuts the four corners down to a pre-scored line and folds. That happens on **569 of every 1,000 orders**; at an assumed 20 s per cut-down, about **3.2 labour hours per 1,000 orders**, not included in any cost figure. The pilot would time it.

## Robustness

- **Standard stock sizes only** (5 of the 6 default sizes are custom "DIM-safe" insets that need a supplier quote): −13.9%, within cap 5.3% → 22.4% — this still uses pre-scored multi-depth versions, which not every supplier stocks. Plain stock sizes, no multi-depth: **−13.0%**, 11.5%.
- **Like-for-like** (the stock boxes also get mailers and diagonal placement): 6 vs. 4 sizes −13.5%; same number of sizes (4 vs. 4) −3.1%.
- **Out of sample** (box set designed on half the orders, scored on the other half): −15.2%, vs. −15.9% in sample — no overfitting.
- **Void-fill assumption:** LDPE = 1.5 g per liter of void, *assuming the void is fully filled with air pillows* (from Pregis 200×130 mm air-pillow film specs, ≈1.2–1.6 g/L). At 60% fill: LDPE 40.1 → 19.6 kg, total −13.7%. A shop that fills with kraft paper has no LDPE to save, but the void volume (−51%) and the board saving still apply.
- **Thicker cushioning for fragile goods** (box set re-optimized at each padding, `npm run benchmark`): 1 cm per side −11.2% (cap 3.8% → 18.3%); 2 cm −5.7% (1.4% → 6.3%). The in-app padding table instead re-packs the *same* box set at each padding, so its rows differ (e.g. 1 cm: 16.3% within cap). Less padding than needed would trade packaging for breakage, which costs far more than the box; fragile SKUs should keep their padding, and the pilot would track damage claims.
- **Multi-item orders only** (3,000): −9.3%, within cap 7.3% → 34.7%.

## Size estimator (ML) details

- **Features.** Log weight, plus log(1 + name length), log(1 + description length) and log(1 + photo count), standardised on the training SKUs (`npm run prepare:features` builds them from the public Olist products table). Price is left out: it is in BRL on Olist and in an unknown currency in a Shopify export, so it would not transfer. A query's unknown features are left out of its distance, so with weight alone the model behaves like weight-only k-NN.
- **Protocol.** Test = 20% of *product groups* by hash (category + weight + sorted dims), scored once — grouping keeps Olist's identical variant listings on one side; splitting by SKU id let 16% of test SKUs have an identical twin in training and inflated earlier results. On a separate validation split (1,326 SKUs) we searched k ∈ {5, 9, 15, 25, 40, 60} × cube-root scaling on/off × listing-feature weight ∈ {0, 0.05, 0.1, 0.15, 0.25, 0.4}: k = 9, scaling off, weight 0.25 won (validation error ×1.55 vs. ×1.61 for the best weight-only setting, k = 25). Empty or zero feature values are treated as unknown, and standardised features are clamped to ±3 sd.
- **Test SKUs:** volume error ×1.54 (weight only ×1.64, category median ×1.98); same smallest stock box 21.4% (14.1%, 8.2%); box too small 48.2% (54.6%, 58.8%).
- **Decision level, all orders** (25 random folds × 400 held-out orders; their SKUs and any identical twins removed from training): waste saving kept 103.4% (CI 100.6–106.3%); weight-only 100.6%; category median 52.7% (CI 45.5–59.9%). Paired difference vs. category median +50.7 pp (CI +43.6 to +57.8, significant); vs. weight-only +2.9 pp (CI −1.6 to +7.3, not significant). Cost saving kept 99.2%. Above 100% means no measurable loss — the comparison box set is itself a simulated-annealing heuristic, not a proven optimum.
- **Decision level, multi-item orders only** (7 folds — only 3,000 such orders): kept 82.4% (CI 71.5–93.3%); weight-only 80.5%; category median 73.7%. Difference vs. category median +8.7 pp (CI −6.7 to +24.2): not significant.
- **What we can't claim yet.** Hyper-parameters are chosen on SKU-level validation data that can overlap the decision-level folds; the folds share most of their training data, so all intervals are somewhat optimistic. Single-item box choice from an estimate is still unreliable (48.2% pick a box that is too small; covering 90% of items needs every side ×2.00, test coverage 91.1%, after which 24.9% exceed every stock box), so estimates only *plan* the box set.
- **In the product.** The Shopify import shows how each product type was mapped and lists the SKUs to measure first (unknown type or few similar products, then most units shipped).
- Code: `dimensionPredictor.ts`, `dimModelEval.ts`; `npm run train:dims` retrains deterministically and a test asserts the published metrics equal what the code produces.

## Data caveat

Olist sizes are seller-declared *package* dimensions, not bare products: 99.7% of the 6,638 SKUs in the 10,000-order set have a longest side ≥16 cm and a second side ≥11 cm, which looks like a carrier minimum-size floor (our inference). Small items are therefore already partly padded in the data, and the size estimator learned from it will tend to overestimate small Shopify products. Olist product names and descriptions are Portuguese, so name and description lengths from an English-language Shopify store are a further domain shift.
