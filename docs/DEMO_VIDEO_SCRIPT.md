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
> "BoxSuite's optimizer picks the six box sizes that fit these orders best. Per thousand orders, plastic film drops by half, total packaging by fifteen percent, and orders within the EU's 2030 fifty-percent empty-space cap go from five percent to twenty-seven. That's still not enough — seventy-three percent are over the cap, and we show it. Twelve sizes gets thirty-eight percent; letting sturdy single items ship in their own packaging gets up to sixty-six. We compare both box sets on the exact same orders, and every number reproduces with one command."

**繁中：**
> 「BoxSuite 幫這些訂單挑出最合適的六種箱子。每一千單，塑膠膜少一半、包材總重少 15%，符合歐盟 2030 年空箱 50% 上限的訂單從 5% 提升到 27%。但這還不夠——仍有 73% 超標，我們直接標出來。增加到 12 種箱型可到 38%；讓堅固的單件商品用原包裝出貨，最高可到 66%。兩組箱子比的是完全相同的訂單，每個數字都能一行指令重現。」

---

## 3 · 1:15–1:50 — ML: "Never measured your products?"

**Visual:** Back to Step 1 → **Inspect, Rates & Edit** → **Edit / Build Custom Order**. Change one item's category, click **Predict all sizes**: the items get **ML EST.** badges and the 3D cartons re-pack. Cut to **How We Calculate** → the Machine Learning card (hold 3 s).

**EN:**
> "Most small shops know a product's category and weight, but not its size. A nearest-neighbour model trained on eighty-five hundred real products estimates it. We tuned it on a validation split and tested it on products it never saw: a box set designed from estimated sizes keeps eighty-four percent of the waste saving. We also show where it falls short — guaranteeing a single item fits would need sizes doubled, so estimates plan the box set and you measure before you pack."

**繁中：**
> 「多數小店知道商品的類別和重量，卻沒量過尺寸。我們用 8,500 筆真實商品訓練最近鄰模型來預估。模型在驗證集調參、在從未見過的商品上測試：用預估尺寸設計的箱組，仍保有 84% 的減廢效果。我們也誠實標出極限——要保證單件一定裝得下，尺寸得放大一倍，所以預估值用來規劃箱組，實際打包前請實測。」

---

## 4 · 1:50–2:25 — From plan to boxes

**Visual:** Step 2 → **Export Spec .CSV** (procurement list with quantities per 1,000 orders). Step 3 → drag the **3D fold preview** slider, click **Download 1:1 Factory .DXF**. Flash a terminal: `npm run benchmark` output, then `npm test` → **24 passed**.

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
