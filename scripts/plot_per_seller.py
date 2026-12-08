"""Draws docs/charts/per-seller.png from docs/charts/per-seller.json.

The JSON is written by `npm run benchmark`. Run from the project root:
    python3 scripts/plot_per_seller.py
Needs matplotlib (pip install matplotlib). Not part of the app or CI.

One dot per shop (the 25 largest Olist sellers): packaging mass saved on the shop's later
half of orders, with the box set designed on its earlier half. Bar = middle half of shops,
tick = median.
"""
import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import matplotlib.ticker  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "docs/charts/per-seller.json"
OUT = ROOT / "docs/charts/per-seller.png"

# Reference palette (dataviz skill): one series, so one hue; text stays in text inks
DOT = "#257de0"
BAND = "#d6e6f8"
TEXT = "#191919"
MUTED = "#666666"
GRID = "#e6e6e6"

ROWS = [
    ("US vs 4 stock", "US mode\nvs. 4 stock sizes"),
    ("US vs 10 stock", "US mode\nvs. 10 stock sizes"),
    ("EU vs 4 metric stock", "EU mode\nvs. 4 metric stock sizes"),
    ("EU vs 10 metric stock", "EU mode\nvs. 10 metric stock sizes"),
]

data = json.loads(SRC.read_text())
plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 10})
fig, ax = plt.subplots(figsize=(11, 4.9), dpi=160)

for row, (key, label) in enumerate(ROWS):
    y = len(ROWS) - 1 - row
    vals = sorted(r["laterHalfMassReduction"] * 100 for r in data[key]["results"])
    s = data[key]["laterHalfMass"]
    ax.add_patch(plt.Rectangle((s["p25"] * 100, y - 0.17), (s["p75"] - s["p25"]) * 100, 0.34,
                               color=BAND, lw=0, zorder=1))
    # Deterministic vertical spread so close values stay visible
    for i, v in enumerate(vals):
        ax.plot(v, y + ((i % 5) - 2) * 0.055, "o", ms=6, color=DOT, mec="white", mew=1, zorder=3)
    ax.plot([s["median"] * 100] * 2, [y - 0.27, y + 0.27], color=TEXT, lw=2.2, zorder=4)
    ax.annotate(f"median {s['median'] * 100:.1f}% lighter  ·  {s['positive']} of {s['n']} shops lighter",
                (s["median"] * 100, y + 0.27), xytext=(0, 3), textcoords="offset points",
                ha="center", va="bottom", fontsize=9, color=TEXT, fontweight="bold")

ax.axvline(0, color="#9a9a9a", lw=1, zorder=2)
ax.text(-1, -0.72, "← heavier", ha="right", va="center", color=MUTED, fontsize=8.5)
ax.text(1, -0.72, "lighter →", ha="left", va="center", color=MUTED, fontsize=8.5)
ax.set_yticks(range(len(ROWS)))
ax.set_yticklabels([label for _, label in reversed(ROWS)], color=TEXT)
ax.set_ylim(-0.85, len(ROWS) - 0.4)
ax.set_xlim(-20, 75)
ax.xaxis.set_major_formatter(matplotlib.ticker.FuncFormatter(lambda v, _: f"{v:.0f}%"))
ax.set_xlabel("Packaging mass saved per shop, % (board + plastic film)", color=MUTED)
ax.grid(axis="x", color=GRID, lw=0.8)
ax.set_axisbelow(True)
for side in ("top", "right", "left"):
    ax.spines[side].set_visible(False)
ax.spines["bottom"].set_color("#bdbdbd")
ax.tick_params(colors=MUTED)
ax.tick_params(axis="y", length=0)

fig.suptitle("Per shop: 25 largest Olist sellers, each designing its own 6 box sizes",
             x=0.03, ha="left", color=TEXT, fontsize=13, fontweight="bold")
fig.text(0.03, 0.835, "Sizes chosen from each shop's earlier orders, measured on its later orders; the stock boxes get "
         "the same mailers and diagonal placement.\nDot = one shop, shaded bar = middle half of shops, black line = median.",
         color=MUTED, fontsize=9.5, linespacing=1.5)
fig.subplots_adjust(left=0.17, right=0.98, top=0.76, bottom=0.13)
fig.savefig(OUT, facecolor="white")
print(f"wrote {OUT.relative_to(ROOT)}")
