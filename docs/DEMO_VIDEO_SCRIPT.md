# BoxSuite — Demo Video Script (EN voiceover + 繁中字幕)

**Length:** 2:40 (Arbiter Hacks limit is 2–3 minutes) · **Recording:** 1920×1080, 60 fps, clean browser window, live demo URL in the address bar.
**One storyline only:** the plastic and cardboard we waste → how BoxSuite cuts it on real orders → what is still unsolved → how a shop actually uses it. Shipping cost is mentioned once, as the reason a shop would adopt it. Every number below comes from `npm run benchmark` / `npm run train:dims`.

---

## 1 · 0:00–0:20 — The waste

**Visual:** Step 1 3D studio. Orbit the two cartons: stock box full of blue air pillows (left) vs. right-sized box (right). Toggle **Air Pillows** off and on.

**EN:**
> "We replayed ten thousand real online orders through a four-box stock set, our assumption of a typical small shop. The average box was seventy-five percent air. Filled with plastic air pillows, that's sixty-five kilos of plastic film per thousand orders — on top of six hundred fifty kilos of cardboard."

**繁中：**
> 「我們把一萬筆真實網購訂單丟進四款庫存箱（我們假設的小店常見配置），平均每箱 75% 是空氣。若用塑膠氣泡袋填滿，每一千單就是 65 公斤塑膠膜，外加 650 公斤紙板。」

---

## 2 · 0:20–1:15 — Measured on real orders

**Visual:** Click **02 Optimize Suite** (default: **10,000 Real Store Orders**). Hold on the green **"Per 1,000 orders shipped"** strip, then point at its footnote. Slide **How many box sizes** from 6 to 12 and back. Briefly show the **padding stress test** table.

**EN:**
> "BoxSuite picks six right-sized, height-adjustable box sizes for these orders. Against the same four stock boxes with the same mailers, total packaging drops by thirteen and a half percent, and orders within the EU's 2030 fifty-percent empty-space cap go from seven percent to twenty-five. Plastic film drops by half, mostly because these boxes are pre-scored to cut down to each item's height. A shop that already stocks ten sizes saves less — about seven percent. Switch to EU mode — metric sizes, no carrier rates — and packaging drops seven percent, with thirty percent of orders within the cap. Most orders are still over the cap — and the tool says so."

**繁中：**
> 「BoxSuite 為這些訂單挑出六種合身、可調高度的箱子。和同樣打包方式的四款現貨箱相比，塑膠膜少一半、包材總重少 13.5%，空箱率在歐盟 2030 年 50% 上限以內的訂單從 7% 提升到 25%。已經備有十種尺寸的店家省得較少，約 7%。切到歐盟模式（公制尺寸、不看運費），同樣的比較方式下包材總重少 7.2%、塑膠緩衝少 44%。多數訂單仍然超標——工具會直接標出來。」

---

## 3 · 1:15–1:50 — ML: "Never measured your products?"

**Visual:** Step 2 → click **Sample Shopify Store (200 orders, sizes by ML)** (loads the bundled orders + products exports, 200 synthetic orders): the sidebar shows the order count, "SKU sizes estimated by ML", the cancelled/refunded orders excluded, the type mapping and "Measure these first", and the dashboard re-computes. Cut to **How We Calculate** → the Machine Learning card (hold 3 s).

**EN:**
> "A Shopify export has weights and product types, but no sizes. A nearest-neighbour model trained on eighty-five hundred real products estimates them from weight, product type, and simple listing counts — how long the title and description are and how many photos — so a shop can import its order history as-is. Box sets designed from these estimates keep about ninety percent of the waste saving on orders the model never saw. It plans the box set, and tells you which products to measure first."

**繁中：**
> 「Shopify 匯出檔有重量和商品類型，但沒有尺寸。用 8,500 筆真實商品訓練的最近鄰模型，從重量、商品類型和簡單的商品頁數量（標題與描述有多長、有幾張照片）來預估，店家的訂單紀錄可以直接匯入；用預估值設計的箱組，在模型沒看過的訂單上仍保有約九成的減廢效果。預估值用來規劃箱組，並列出哪些商品該先實測。」

---

## 4 · 1:50–2:25 — From plan to boxes

**Visual:** Step 2 → **Export Spec .CSV** (procurement list with quantities per 1,000 orders). Step 3 → drag the **3D fold preview** slider, click **Download 1:1 Factory .DXF**. Flash a terminal: `npm run benchmark` output, then `npm test` → **73 passed**.

**EN:**
> "The output is something a shop can act on Monday: which box sizes to order and how many per thousand orders — plain off-the-shelf sizes are an option too — plus 1:1 DXF cut files for the box maker. And in our rate model, smaller boxes also make the median order cheaper to ship — that's why a shop would actually switch."

**繁中：**
> 「產出的是店家週一就能用的東西：該訂哪些箱型、每千單要幾個——也可以只選一般現成尺寸——再加上工廠可直接用的刀模檔。而且在我們的運費模型裡，箱子變小也讓訂單運費中位數下降——這正是店家願意換的理由。」

---

## 5 · 2:25–2:40 — Close

**Visual:** Return to the Step 2 per-1,000-orders strip; end card with the live URL (boxsuite-airzero.vercel.app) and GitHub repo (github.com/CYC583/boxsuite-airzero).

**EN:**
> "BoxSuite: measured on real orders, honest about what's left, and free in any browser. Less plastic, less cardboard — starting with the next order."

**繁中：**
> 「BoxSuite：用真實訂單量測、誠實面對還沒解決的部分，打開瀏覽器就能免費用。少塑膠、少紙板，從下一張訂單開始。」
