"""Draws docs/charts/mass-vs-cap.png from docs/charts/search-vs-rules.json.

Every box set at 6 sizes (4 for the stock sets): packaging mass against the share of orders
within the EU 50% empty-space cap. The JSON is written by `npm run benchmark`. Run from the
project root:
    python3 scripts/plot_mass_vs_cap.py
Needs matplotlib (pip install matplotlib). Not part of the app or CI.
"""
import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "docs/charts/search-vs-rules.json"
OUT = ROOT / "docs/charts/mass-vs-cap.png"

# Same palette as plot_search_vs_rules.py; every point carries a direct text label
SEARCH = "#257de0"
PLAIN = "#7aa7dc"
RULE = "#f47230"
MASS_RULE = "#00b894"
REF = "#8a8a8a"
TEXT = "#191919"
MUTED = "#666666"
GRID = "#e6e6e6"

# name in the JSON -> (label, colour, filled, marker size, label offset in points (US, EU))
POINTS = {
    "4 stock sizes": ("4 stock sizes", REF, False, 8, ((8, 0), (8, 0))),
    "4 stock sizes, multi-depth": ("Same 4, pre-scored", REF, True, 8, ((8, 0), (-8, 0))),
    "6 most-used sizes (rule)": ("Most-used sizes (rule)", RULE, True, 8, ((8, 6), (8, 0))),
    "6 most-used sizes by board mass (rule)": ("Most-used, by board\nmass (rule)", MASS_RULE, True, 8, ((-9, 23), (9, 2))),
    "6 volume-quantile sizes (rule)": ("Volume-quantile sizes (rule)", RULE, False, 8, ((8, 0), (-8, 0))),
    "Same search, box-volume objective": ("Same search, smallest boxes", PLAIN, False, 8, ((8, -6), (-8, 8))),
    "Same search, packaging-mass objective": ("Same search, least kg", PLAIN, True, 8, ((8, -10), (-8, -12))),
    "BoxSuite 6 (search)": ("BoxSuite (default)", SEARCH, True, 11, ((-10, 0), (8, 0))),
}

data = json.loads(SRC.read_text())
plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 10})
fig, axes = plt.subplots(1, 2, figsize=(11, 4.9), sharey=True, dpi=160)

for col, (ax, mode, title) in enumerate(
    [(axes[0], "US", "US mode (inch sizes)"), (axes[1], "EU", "EU mode (metric sizes)")]
):
    rows = {r["name"]: r for r in data[mode]["atDefaultK"]["rows"]}
    drawn = []
    for name, (label, colour, filled, size, offsets) in POINTS.items():
        r = rows[name]
        x, y = r["withinCapRate"] * 100, r["totalKg"]
        # Points that coincide get one combined label
        twin = next((d for d in drawn if abs(d[0] - x) < 0.05 and abs(d[1] - y) < 0.05), None)
        # A white ring under each point keeps touching points apart
        ax.plot([x], [y], marker="o", ms=size + 3.5, mfc="white", mec="white", ls="none",
                zorder=4 if colour == SEARCH else 3)
        ax.plot([x], [y], marker="o", ms=size, mfc=colour if filled else "white", mec=colour,
                mew=1.8, ls="none", zorder=4 if colour == SEARCH else 3)
        if twin:
            twin[2].set_text(twin[2].get_text().replace("smallest boxes", "smallest boxes\nor least kg (same set)"))
            continue
        dx, dy = offsets[col]
        weight = "bold" if colour == SEARCH else "normal"
        txt = ax.annotate(f"{label}\n{y:,.0f} kg, {x:.1f}%", (x, y), xytext=(dx, dy),
                          textcoords="offset points", ha="left" if dx >= 0 else "right",
                          va="center", color=TEXT, fontsize=8.5, fontweight=weight)
        drawn.append((x, y, txt))

    ax.set_title(title, loc="left", color=TEXT, fontsize=11, fontweight="bold")
    ax.set_xlim(0, 36)
    ax.set_ylim(580, 860)
    ax.set_xlabel("Orders within the 50% empty-space cap (%), higher is better", color=MUTED)
    ax.grid(color=GRID, lw=0.8)
    ax.set_axisbelow(True)
    for side in ("top", "right"):
        ax.spines[side].set_visible(False)
    for side in ("left", "bottom"):
        ax.spines[side].set_color("#bdbdbd")
    ax.tick_params(colors=MUTED)

axes[0].set_ylabel("Packaging kg per 1,000 orders, lower is better", color=MUTED)
fig.suptitle("6 box sizes: packaging mass vs. orders within the cap", x=0.06, ha="left",
             color=TEXT, fontsize=13, fontweight="bold")
fig.text(0.06, 0.885, "Same 10,000 Olist orders, candidate sizes and packing features; only orders every "
         "set can pack. Stock sets have 4 sizes.", color=MUTED, fontsize=9.5)
fig.subplots_adjust(left=0.08, right=0.97, top=0.8, bottom=0.13, wspace=0.2)
fig.savefig(OUT, facecolor="white")
print(f"wrote {OUT.relative_to(ROOT)}")
