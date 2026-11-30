# BoxSuite — Demo Video Script (EN voiceover + 繁中字幕)

**Length:** 2:40 (Arbiter Hacks limit is 2–3 minutes) · **Recording:** 1920×1080, 60 fps, clean browser window, live demo URL in the address bar.
**One storyline only:** the plastic and cardboard we waste → how BoxSuite cuts it on real orders → what is still unsolved → how a shop actually uses it. Shipping cost is mentioned once, as the reason a shop would adopt it. Every number below comes from `npm run benchmark` / `npm run train:dims`.

---

## 1 · 0:00–0:20 — The waste

**Visual:** Step 1 3D studio. Orbit the two cartons: stock box full of blue air pillows (left) vs. right-sized box (right). Toggle **Plastic Bubbles** off and on.

**EN:**
> "We replayed ten thousand real online orders through a typical four-box stock set. The average box was seventy-six percent air — filled with plastic pillows. Per thousand orders, that's sixty-seven kilos of plastic film and six hundred sixty kilos of cardboard."

**繁中：**
> 「我們把一萬筆真實網購訂單丟進常見的四款庫存箱，平均每箱 76% 是空氣，塞滿塑膠氣泡袋。每一千單就是 67 公斤塑膠膜、660 公斤紙板。」

---

## 2 · 0:20–1:15 — Measured on real orders

**Visual:** Click **02 Optimize Suite** (default: **10,000 Real Store Orders**). Hold on the green **"Per 1,000 orders shipped"** strip, then point at its footnote. Slide **How many box sizes** from 6 to 12 and back. Briefly show the **padding stress test** table.

**EN:**
> "BoxSuite picks six right-sized, height-adjustable box sizes for these orders. Per thousand orders, plastic film drops by half and total packaging by fifteen percent, and orders within the EU's 2030 fifty-percent empty-space cap go from five percent to twenty-five. Most orders are still over the cap — the tool shows that too, and what would close the gap. The numbers hold on orders the optimizer never saw, and every one reproduces with a single command."

**繁中：**
> 「BoxSuite 為這些訂單挑出六種合身、可調高度的箱子。每一千單，塑膠膜少一半、包材總重少 15%，符合歐盟 2030 年空箱 50% 上限的訂單從 5% 提升到 25%。多數訂單仍然超標——工具會直接標出來，也告訴你怎麼補足。這些數字在優化器沒看過的訂單上一樣成立，而且每個都能一行指令重現。」

---

## 3 · 1:15–1:50 — ML: "Never measured your products?"

**Visual:** Step 2 → **Upload Your CSV** → select the two sample Shopify files (`sample-shopify-orders.csv` + `sample-shopify-products.csv`): the sidebar shows "Shopify · 4 orders · 6 SKU sizes estimated by ML" and the dashboard re-computes. Then Step 1 → **Edit / Build Custom Order** → **Predict all sizes** (items get **ML EST.** badges). Cut to **How We Calculate** → the Machine Learning card (hold 3 s).

**EN:**
> "A Shopify export has weights and product types, but no sizes. So a nearest-neighbour model trained on eighty-five hundred real products estimates them, and a shop can import its order history as-is. On orders it never saw, a box set designed from estimated sizes keeps about eighty percent of the waste saving. It beats a simple per-category guess, though not yet by a statistically significant margin — and guaranteeing a single item fits would need sizes doubled, so you measure before you pack."

**繁中：**
> 「Shopify 匯出檔有重量和商品類型，但沒有尺寸。我們用 8,500 筆真實商品訓練的最近鄰模型來預估，店家的訂單紀錄可以直接匯入。在沒看過的訂單上，用預估尺寸設計的箱組仍保有約八成減廢效果。它優於單純的類別平均，但差距還沒達到統計顯著；而且要保證單件一定裝得下，尺寸得放大一倍，所以打包前請實測。」

---

## 4 · 1:50–2:25 — From plan to boxes

**Visual:** Step 2 → **Export Spec .CSV** (procurement list with quantities per 1,000 orders). Step 3 → drag the **3D fold preview** slider, click **Download 1:1 Factory .DXF**. Flash a terminal: `npm run benchmark` output, then `npm test` → **29 passed**.

**EN:**
> "The output is something a shop can act on Monday: which box sizes to order and how many per thousand orders, plus factory-ready cut files. And because boxes now fit, the median order also ships almost seven dollars cheaper — that's why a shop would actually switch."

**繁中：**
> 「產出的是店家週一就能用的東西：該訂哪些箱型、每千單要幾個，加上工廠可直接用的刀模檔。而且因為箱子合身了，訂單運費中位數也省將近 7 美元——這正是店家願意換的理由。」

---

## 5 · 2:25–2:40 — Close

**Visual:** Return to the Step 2 per-1,000-orders strip; end card with the live URL and GitHub repo.

**EN:**
> "BoxSuite: measured on real orders, honest about what's left, and free in any browser. Less plastic, less cardboard — starting with the next order."

**繁中：**
> 「BoxSuite：用真實訂單量測、誠實面對還沒解決的部分，打開瀏覽器就能免費用。少塑膠、少紙板，從下一張訂單開始。」
