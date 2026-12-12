# BoxSuite — Launch Film Script

**Length:** 2:45 (Arbiter Hacks limit 2–3 min) · **Delivery:** 1920×1080 or 3840×2160, 24 fps for live action, 60 fps screen captures conformed to 24 · **Voice:** English VO, 繁體中文 subtitles burned in (or as an .srt track).

Every number on screen comes from `npm run benchmark` / `npm run train:dims` and matches README, Devpost and the app. If a number changes, change it here too.

---

## 0 · Creative direction (read this first)

**The idea in one line:** *one small thing, one big box.* The film opens and closes on the same table, the same item. In between, the software turns a pile of air into six boxes and a cut file. No stock footage, no globe, no "in a world where…".

**Why it won't look like an AI template**

| Template habit | What we do instead |
|---|---|
| Stock drone shots, smiling people at laptops | One real table, one real item, one real box, filmed on a phone. Practical objects beat renders. |
| Screen recording played full-screen, end to end | Screens appear only as **close-ups of one thing moving** (a slider, a curve, a cut line), cropped and pushed in. The UI is never the shot; the change is. |
| Kinetic-typography templates, every word flying in | One sentence on screen at a time, set still, then cut. Type never bounces. |
| Wall-to-wall "inspiring" music | Silence and foley for the first 30 s. Music enters at the reveal, drops out for the honest part, comes back for the close. |
| Every number at once | Four hero numbers in the whole film. Everything else lives in the README. |
| Only wins | A full beat (Section 7) on what it does **not** solve. Keynotes never do this; judges notice. |

**Look**
- **Palette (from the app):** ink `#0f172a` background, kraft `#cfa172` for anything physical (cardboard, the dieline), cobalt `#2563eb` for BoxSuite's result, coral `#e11d48` only for waste and the cap line, white text. Nothing else.
- **Type:** Space Grotesk (the app's display font, bundled in `src/fonts`) for words, JetBrains Mono for numbers and units. Hero numbers at 180–240 px on 1080p, tracking −2%. Subtitles in Noto Sans TC, 40 px, lower third, white at 90% on a 40% ink bar.
- **Motion:** cuts, not transitions. Allowed moves: slow push-in (100% → 108% over the shot), hard cut on a sound, and one match cut per act. No spins, no glitches, no light leaks.
- **Screen captures:** record at 2× the delivery size (browser zoom 125–150%, 4K capture) so you can crop to a single control and push in without blur. Hide the cursor, or use a large, slow custom cursor. Use a clean browser profile, no bookmarks bar, no extensions.

**Sound**
- Foley you record yourself: the box flap, the air-pillow crinkle, tape gun, paper fold. Record close (phone 20 cm away, quiet room).
- Music: a single minimal pulse or piano piece, around 90–100 BPM, licensed (e.g. from your editor's royalty-free library). Avoid tracks tagged "corporate", "inspiring" or "epic".
- VO: your own voice, recorded close to the mic in a closet or under a blanket, slow (about 140 words a minute). A real voice with a slight accent beats a synthetic one. If you use text-to-speech, say so in the Devpost.

---

## 1 · Shot list at a glance

| # | Time | Act | What the viewer sees | Hero element |
|---|---|---|---|---|
| 1 | 0:00–0:14 | Cold open | A tiny item drops into a big box; air pillows pour in | **75% air** |
| 2 | 0:14–0:30 | The scale | The pillows pile up; the EU cap line appears | **65 kg** of plastic per 1,000 orders · **7%** pass |
| 3 | 0:30–0:40 | Reveal | A flat dieline folds itself into a box; the name | **BoxSuite** |
| 4 | 0:40–1:02 | It reads your orders | Orders pour in; one order packs itself in 3D | 10,000 real orders |
| 5 | 1:02–1:28 | It finds the boxes | The curve; the slider; six boxes line up | −13.5% (10,000 pooled orders) |
| 6 | 1:28–1:50 | It proves it | 25 shops drop in as dots, against 6 stock sizes | **−11% to −17% per shop** (the headline) |
| 7 | 1:50–2:10 | It hands you the boxes | The cut file draws itself; a paper model folds on the table | $5.32 a parcel |
| 8 | 2:10–2:30 | What it doesn't solve | Screen goes quiet; one honest number | 74.6% still over |
| 9 | 2:30–2:45 | Close | Same table, same item, a box that fits | URL |

---

## 2 · The script

### Shot 1 · 0:00–0:14 · Cold open — "75% air"

**Picture (live action).** Top-down, phone locked on a tripod or a stack of books, plain table, window light from one side.
1. (0:00) Black. Sound only: a cardboard flap opening.
2. (0:02) Hard cut to the empty table. A hand sets down a big box (a 12×10×8 in or 30×25×20 cm shipper).
3. (0:04) A small item drops in (a phone case, a lipstick, a paperback; something people buy online). It looks lost.
4. (0:06) Air pillows pour in from above, filling the box. Real pillows, real crinkle. Speed-ramp the pour slightly: 100% → 150% → 100%.
5. (0:11) The flaps close. Hold one beat.
6. (0:12) White text, centered, mono: **75% air.**

**VO:** *(none until 0:09)*
> "The average box we ship is mostly air."

**繁中字幕：** 「我們寄出的箱子，大多裝的是空氣。」

**Sound:** flap, thud, pillows (loud, close), flaps. No music.

**Production note:** the 75% is the average empty space of the assumed 4-box stock set on 10,000 Olist orders. Shoot 3–4 takes of the pour; the take where one pillow bounces out is usually the best one.

---

### Shot 2 · 0:14–0:30 · The scale — "65 kg"

**Picture (motion graphics over live action).**
1. (0:14) Match cut: the closed box, now as a flat kraft-colored square on ink. It multiplies into a grid of 1,000 small boxes (a 40×25 grid, built in two beats, not one at a time).
2. (0:19) The grid fades to 20%. In front of it, coral air pillows fall and pile into a heap. Counter in mono, bottom right: `65 kg`.
3. (0:24) A coral horizontal line slides in across the heap: the EU 50% cap. Label, small: `EU empty-space cap · 2030`.
4. (0:26) Of the 1,000 boxes, 72 light up white (7.2%). The rest stay dim.

**On screen:**
- 0:19 `65 kg of plastic film · every 1,000 orders`
- 0:26 `7% of orders pass`

**VO:**
> "Replay ten thousand real orders through four stock box sizes, and every thousand parcels ship sixty-five kilos of plastic film. From 2030 at the earliest, Europe caps empty space at fifty percent. Seven percent of these orders pass."

**繁中字幕：** 「把一萬筆真實訂單放進四款現貨箱重播一遍：每一千個包裹，要用掉 65 公斤塑膠膜。2030 年起，歐盟把空箱率上限定在 50%。這些訂單裡，只有 7% 合格。」

**Sound:** a low, slow pulse starts under the grid and stops dead at 0:29.

**Production note:** build the grid and heap in any motion tool (After Effects, Motion, Keynote's Magic Move, or code). The 72 lit boxes should be scattered, not clustered.

---

### Shot 3 · 0:30–0:40 · Reveal

**Picture.**
1. (0:30) Black and silent for half a second.
2. (0:30.5) A flat kraft dieline (the app's FEFCO 0201 cut pattern) lies on ink. Score lines glow cobalt one by one, then the panels fold up into a closed box. Capture this from the app's **3D fold preview** (Step 3), recolored, or rebuild it from the exported `.DXF`.
3. (0:36) The box settles. The wordmark fades in under it: **BoxSuite**.
4. (0:37.5) Subline, smaller: `Right-size every box. From your own orders.`

**VO:** *(none; let the fold breathe)*

**繁中字幕：** 「BoxSuite——用你自己的訂單，讓每個箱子剛剛好。」

**Sound:** a paper-fold foley on each fold, then the music's first full chord lands as the wordmark appears.

---

### Shot 4 · 0:40–1:02 · It reads your orders

**Picture (screen close-ups).**
1. (0:40) A CSV file icon and a Shopify export drop onto the app's import area. Crop tight on the drop zone; push in.
2. (0:44) The order count rolls up in mono: `10,000 orders`. Behind it, out of focus, the order table scrolls.
3. (0:48) Cut to the 3D studio (Step 1). One real order packs itself: the items place one by one in a right-sized box. Slow orbit, 15° over 4 s. Air pillows toggle off, then on, in the stock box beside it: the difference is visible without words.
4. (0:56) Close-up of the Shopify import: five best sellers with L×W×H fields; three numbers are typed in, the rest of the catalogue is estimated. One line of text appears on screen.

**On screen:**
- 0:56 `No sizes? Measure 5 best sellers. It estimates the rest.`

**VO:**
> "BoxSuite reads the orders a shop already has — a spreadsheet, or a Shopify export. It packs every order in 3D, item by item. No sizes in your export? Measure your five best sellers; a small model trained on eighty-five hundred real products estimates the rest, and you keep about ninety-six percent of the saving."

**繁中字幕：** 「BoxSuite 直接讀店家手上的訂單：一份試算表，或 Shopify 匯出檔。每一筆訂單都在 3D 裡逐件裝箱。匯出檔沒有尺寸？量好五個最暢銷的商品，其餘交給用 8,500 件真實商品訓練的小模型估算，仍保有約 96% 的減量效果。」

**Production note:** 96.3% is the per-shop figure (25 sellers, top 5 measured, the rest estimated by the model). Do not say the model alone keeps ninety percent: with nothing measured it keeps 59%, below a generic box set. Record the 3D orbit with the browser at 150% zoom on a 4K display.

---

### Shot 5 · 1:02–1:28 · It finds the boxes — "−13.5%"

**Picture.**
1. (1:02) Close-up: the **number of box sizes** slider in Step 2. A finger-like cursor drags it from 3 to 12 and back to 6. Only the slider and the number next to it are in frame.
2. (1:08) Cut to the packaging-vs-sizes curve (`docs/charts/search-vs-rules.png` rebuilt as an animated line, or captured from the app). The cobalt line (BoxSuite) draws left to right; the orange line (the "stock what you use most" rule) draws after it, above it.
3. (1:15) Six boxes, as kraft outlines, slide in from the right and line up by size on ink. Each one gets its size label in mono.
4. (1:19) The boxes step back. A number appears in cobalt: **−13.5%**. Under it, small: `total packaging · 10,000 pooled orders · vs. 4 stock sizes with the same mailers`. Keep it smaller than the number in Shot 6: the headline is the per-shop figure.
5. (1:24) A second, smaller line appears below: `EU mode −11.1% · orders within the cap 7% → 27%`.

**VO:**
> "Then it searches for the six sizes that waste the least — scoring every candidate by actually packing the orders. Against the same four stock boxes, with the same paper mailers, total packaging falls thirteen and a half percent. In EU mode, eleven percent, and nearly four times as many orders meet the cap."

**繁中字幕：** 「接著它找出最不浪費的六種尺寸——每個候選尺寸，都用真的把訂單裝進去來評分。和同樣四款現貨箱、同樣紙袋相比，包材總重減少 13.5%。歐盟模式下減少 11.1%，符合上限的訂單接近四倍。」

**Production note:** 7.2% → 27.3% within the cap is ×3.8; "nearly four times as many" is accurate. Do not say "plastic −50%" here: it comes from pre-scored heights and smaller boxes together, and saying it without that context overclaims.

---

### Shot 6 · 1:28–1:50 · It proves it

**Picture.**
1. (1:28) Text on ink: `25 real shops · each one's own orders`. A timeline splits in two: left half labelled `sizes chosen on`, right half `tested on`.
2. (1:33) 25 dots drop, one by one with a soft tick each, onto a horizontal axis (US mode, 6 sizes vs. 6 stock sizes, later half of each shop's orders; values in `docs/charts/stock-ladder.json`, `perShop`, the reviewer's ladder). 21 land on the "lighter" side, 4 on the "heavier" side. Do not hide the 4.
3. (1:41) The hero number fills the frame in cobalt: **−11% to −17%**. Under it, small: `packaging · median shop · vs. 6 stock sizes · on orders it had not seen`.
4. (1:46) Text: `25 real shops · 21 to 25 lighter`.

**VO:**
> "We didn't stop at one number. Shop by shop: twenty-five real sellers, each choosing sizes on its past orders and tested on its later ones, against six stock sizes. The median shop uses eleven to seventeen percent less packaging. In the harder comparison, twenty-one come out lighter. Four don't. We show those too."

**繁中字幕：** 「我們不只給一個數字。按店家拆開：25 個真實賣家，各自用過去的訂單選箱、用之後的訂單檢驗，對照 6 款現貨箱。中位數店家少用 11% 到 17% 的包材。在比較嚴格的那組對照裡，21 家變輕，4 家沒有，我們也照樣列出來。」

**Sound:** each dot is a soft wooden tick; the four heavier dots get a lower tick.

**Production note:** the per-shop numbers are US mode, 6 sizes vs. 6 stock sizes, later half of each shop's orders: median −17.3% against stock sizes set by a rule before we saw results (25 of 25 shops lighter) and −11.3% against the sizes a reviewer picked afterwards (21 of 25). The dots show the reviewer's sizes, the harder case. This is the headline of the write-up; say the range, not one end of it.

---

### Shot 7 · 1:50–2:10 · It hands you the boxes — "$5.32"

**Picture.**
1. (1:50) Close-up of the `.DXF` cut file: cut lines draw in white, crease lines in kraft, multi-depth score lines in cobalt. Capture from the Step 3 preview or open the exported file in any CAD viewer.
2. (1:55) **Live action, the signature shot:** the same dieline, printed at small scale on paper, lies on the same table as Shot 1. A hand cuts it out and folds it into a small box in one continuous take (speed it up 4×).
3. (2:02) Text over the folded paper box: `No die. No machine. Order from any box maker.`
4. (2:05) A cost card, mono, three lines building one by one:
   `box premium for pre-scored sizes   + included`
   `20 s to cut a box down            + included`
   `median parcel still saves          $5.32`

**VO:**
> "What you get is a list of boxes to order, and one-to-one cut files a box maker can use as they are. No cutting die, no machine. Add the real price of pre-scored boxes and the time to cut them down, and the median US parcel still saves five dollars thirty-two."

**繁中字幕：** 「你拿到的是一張要訂的箱型清單，和箱廠可以直接用的 1:1 刀模檔。不用刀模、不用機器。把預壓線箱的實際價差、和裁箱的人工都算進去，美國每個包裹的運費中位數仍省 5.32 美元。」

**Production note:** $5.32 uses Uline's highest multi-depth premium we found (+$0.51) and 20 s of labour at the BLS median packer wage ($17.44/h); custom-size premiums are not included (see RESULTS_DETAIL, Switching costs). Print the dieline at 25% scale on A4 or Letter card stock so it folds cleanly.

---

### Shot 8 · 2:10–2:30 · What it doesn't solve

**Picture.**
1. (2:10) Music cuts out. The frame goes to ink. Silence for one full second.
2. (2:11.5) One number, white, mono, no color: **74.6%**. Under it: `of orders are still over the 2030 cap.`
3. (2:17) Under that, smaller, one line at a time:
   `Most are single items. A fixed box set has a ceiling.`
   `This is a simulation on public data. No shop has run it yet.`
4. (2:25) Last line, cobalt: `Next: a 30-day pilot with a real shop.`

**VO:**
> "And here's what it doesn't solve. Three out of four orders are still over the cap — most are a single item, and no set of boxes fixes that alone. Everything you've seen is a simulation on public data. The next step is a thirty-day pilot in a real shop."

**繁中字幕：** 「還有，它沒解決的事：四筆訂單裡，仍有三筆超過上限——大多是單件商品，光靠換箱子解決不了。你剛剛看到的，都是用公開資料做的模擬。下一步，是在一家真的店裡試跑 30 天。」

**Sound:** room tone only. Let it feel uncomfortably quiet.

---

### Shot 9 · 2:30–2:45 · Close

**Picture.**
1. (2:30) Back to the table from Shot 1, same framing, same light. The same small item. This time a small, right-sized box. The item goes in; two or three pillows, not thirty. Flaps close. Tape-gun sound.
2. (2:37) Hold on the closed box for one beat.
3. (2:38) Cut to ink. Wordmark, then the URL in mono: `boxsuite-airzero.vercel.app`. Under it, small: `Free · runs in your browser · your orders never leave it`.
4. (2:43) GitHub line fades in: `github.com/CYC583/boxsuite-airzero`.

**VO:**
> "Less air. Less plastic. Less cardboard. Starting with the next order."

**繁中字幕：** 「少一點空氣，少一點塑膠，少一點紙板。從下一張訂單開始。」

**Sound:** the music's last chord lands on the tape gun, then fades with the URL.

---

## 3 · Capture checklist (the website keeps changing)

The script never depends on where a button sits, only on what changes on screen. Capture the screen shots **last**, after the final version is live, in this order (the most layout-sensitive first, so a late UI change costs the least):

| Shot | What to capture | Where in the app | If the UI moved |
|---|---|---|---|
| 4.1 | CSV / Shopify file dropped on the import area | Step 2, import | Any file drop that loads orders works |
| 4.2 | Order count rolling up | Step 2 after import | Re-create the counter in motion graphics |
| 4.3 | One order packing in 3D, slow orbit, pillows on/off | Step 1, 3D studio | Must be the real app (this is the proof it works) |
| 4.4 | A product with no size getting an estimate | Step 2, Shopify sample → "Measure these first" | Any ML estimate row works |
| 5.1 | Box-size slider 3 → 12 → 6 | Step 2 | Any control that changes K |
| 5.2 | The packaging-vs-sizes curve | Step 2 trade-off chart, or rebuild from `docs/charts/search-vs-rules.json` | Rebuild from the JSON |
| 3, 7.1 | Dieline folding; DXF lines drawing | Step 3, 3D fold preview and `.DXF` export | Rebuild from the exported `.DXF` |
| 6 | Hold-out split and per-shop dots | Rebuild from `docs/charts/per-seller.json` | Data-driven, not UI-dependent |

**Before recording:** freeze the deploy you record from (note the commit hash in the video description), set the browser to the same zoom for every capture, switch the app to English, and close every other tab.

**Live-action props:** one small product, one oversized box (about 30×25×20 cm), one right-sized box, a bag of real air pillows, a tape gun, the printed dieline on card stock, scissors, a plain table, a window.

---

## 4 · Full voice-over (for recording in one take)

> The average box we ship is mostly air.
>
> Replay ten thousand real orders through four stock box sizes, and every thousand parcels ship sixty-five kilos of plastic film. From 2030 at the earliest, Europe caps empty space at fifty percent. Seven percent of these orders pass.
>
> BoxSuite reads the orders a shop already has — a spreadsheet, or a Shopify export. It packs every order in 3D, item by item. No sizes in your export? Measure your five best sellers; a small model trained on eighty-five hundred real products estimates the rest, and you keep about ninety-six percent of the saving.
>
> Then it searches for the six sizes that waste the least — scoring every candidate by actually packing the orders. Against the same four stock boxes, with the same paper mailers, total packaging falls thirteen and a half percent. In EU mode, eleven percent, and nearly four times as many orders meet the cap.
>
> We didn't stop at one number. Shop by shop: twenty-five real sellers, each choosing sizes on its past orders and tested on its later ones, against six stock sizes. The median shop uses eleven to seventeen percent less packaging. In the harder comparison, twenty-one come out lighter. Four don't. We show those too.
>
> What you get is a list of boxes to order, and one-to-one cut files a box maker can use as they are. No cutting die, no machine. Add the real price of pre-scored boxes and the time to cut them down, and the median US parcel still saves five dollars thirty-two.
>
> And here's what it doesn't solve. Three out of four orders are still over the cap — most are a single item, and no set of boxes fixes that alone. Everything you've seen is a simulation on public data. The next step is a thirty-day pilot in a real shop.
>
> Less air. Less plastic. Less cardboard. Starting with the next order.

About 320 words: roughly 2:15 at 140 words a minute, which leaves room for the silences in Shots 1, 3 and 8.

## 5 · Number check

| On screen / in VO | Value | Source |
|---|---|---|
| 75% air | 75.1% average empty space, 4 stock sizes, same mailers | `npm run benchmark`, US pooled benchmark |
| 65 kg plastic film per 1,000 | 65.5 kg | same |
| 7% pass the cap | 7.2% | same |
| 8,500 products; measure 5, keep about 96% | 8,525 SKUs; 96.3% kept per shop with the top 5 measured (one median size for the rest: 77.5%) | `npm run train:dims`, `measureFirst` |
| −13.5% · −11.1% · cap 7% → 27% (×3.8) | US and EU pooled benchmark (10,000 orders, vs. 4 stock sizes) | `npm run benchmark` |
| 25 shops · median −11% to −17% · 21 to 25 lighter | US, 6 sizes vs. 6 stock sizes, later half of each shop's orders, two ways of choosing the stock sizes | `npm run benchmark`, stock ladders (`docs/charts/stock-ladder.json`) |
| $5.32 median saving | with +$0.51 multi-depth premium and 20 s cut-down at $17.44/h | `npm run benchmark`, US switching costs |
| 74.6% still over the cap | US pooled benchmark | `npm run benchmark` |
