"""Draws docs/charts/search-vs-rules.png from docs/charts/search-vs-rules.json.

The JSON is written by `npm run benchmark`. Run from the project root:
    python3 scripts/plot_search_vs_rules.py
Needs matplotlib (pip install matplotlib). Not part of the app or CI.
"""
import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "docs/charts/search-vs-rules.json"
OUT = ROOT / "docs/charts/search-vs-rules.png"

# Reference palette (dataviz skill), validated: blue/orange pass CVD and normal-vision checks on
# white; orange is under 3:1 contrast, so every line carries a direct text label.
SEARCH = "#257de0"
RULE = "#f47230"
REF = "#8a8a8a"
TEXT = "#191919"
MUTED = "#666666"
GRID = "#e6e6e6"
Y_MAX = 900  # the US 3-size rule (1,236 kg) is drawn off the top with its value

data = json.loads(SRC.read_text())
plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 10})
fig, axes = plt.subplots(1, 2, figsize=(11, 4.9), sharey=True, dpi=160)

for ax, mode, title in [(axes[0], "US", "US mode (inch sizes)"), (axes[1], "EU", "EU mode (metric sizes)")]:
    by_k = data[mode]["byK"]
    ks = [p["k"] for p in by_k]
    rule = [p["rule"]["totalKg"] for p in by_k]
    search = [p["search"]["totalKg"] for p in by_k]
    stock = {r["name"]: r["totalKg"] for r in data[mode]["atDefaultK"]["rows"]}

    for name, short, style in [
        ("4 stock sizes", "4 stock", (0, (5, 3))),
        ("4 stock sizes, multi-depth", "multi-depth", (0, (1, 2))),
    ]:
        y = stock[name]
        ax.axhline(y, color=REF, lw=1.2, ls=style, zorder=1)
        ax.text(12.7, y, f"{short} {y:,.0f}", color=MUTED, fontsize=8.5, va="center", ha="left")

    # Points above the axis are not drawn at a false height: the line runs dashed to the top
    # edge, where an open up-arrow and the true value mark it as off scale
    on = [(k, v) for k, v in zip(ks, rule) if v <= Y_MAX]
    ax.plot([k for k, _ in on], [v for _, v in on], color=RULE, lw=2, marker="o", ms=6,
            mec="white", mew=1.2, zorder=3)
    for i, (k, v) in enumerate(zip(ks, rule)):
        if v <= Y_MAX:
            continue
        nb = i + 1 if i + 1 < len(ks) and rule[i + 1] <= Y_MAX else i - 1
        k2, v2 = ks[nb], rule[nb]
        k_edge = k2 + (k - k2) * (Y_MAX - v2) / (v - v2)  # where the true segment leaves the axis
        ax.plot([k2, k_edge], [v2, Y_MAX], color=RULE, lw=2, ls=(0, (3, 2)), zorder=3, clip_on=False)
        ax.plot([k_edge], [Y_MAX], marker="^", ms=8, mfc="white", mec=RULE, mew=1.6, zorder=5,
                clip_on=False)
        ax.annotate(f"K = {k}: {v:,.0f} kg, off scale", (k_edge, Y_MAX), xytext=(8, -9),
                    textcoords="offset points", color=TEXT, fontsize=8.5, va="center")
    ax.plot(ks, search, color=SEARCH, lw=2, marker="o", ms=6, mec="white", mew=1.2, zorder=4)

    # Direct labels at K = 6 (the app default), placed where neither line runs: the rule label
    # above-right (its line falls to the right), the search label below-left (its line comes
    # down from the upper left)
    i6 = ks.index(6)
    gap = 1 - search[i6] / rule[i6]
    ax.annotate(f"Most-used rule  {rule[i6]:,.0f} kg", (6, rule[i6]), xytext=(9, 4),
                textcoords="offset points", ha="left", va="bottom", color=TEXT, fontsize=9)
    ax.annotate(f"BoxSuite search\n{search[i6]:,.0f} kg, −{gap * 100:.1f}% vs. rule", (6, search[i6]),
                xytext=(-9, -8), textcoords="offset points", ha="right", va="top", color=TEXT,
                fontsize=9, fontweight="bold")

    ax.set_title(title, loc="left", color=TEXT, fontsize=11, fontweight="bold")
    ax.set_xticks(ks)
    ax.set_xlim(2.5, 12.5)
    ax.set_ylim(500, Y_MAX)
    ax.set_xlabel("Number of box sizes stocked (K)", color=MUTED)
    ax.grid(axis="y", color=GRID, lw=0.8)
    ax.set_axisbelow(True)
    for side in ("top", "right"):
        ax.spines[side].set_visible(False)
    for side in ("left", "bottom"):
        ax.spines[side].set_color("#bdbdbd")
    ax.tick_params(colors=MUTED)

axes[0].set_ylabel("Packaging kg per 1,000 orders (board + plastic film)", color=MUTED)
handles = [
    plt.Line2D([], [], color=SEARCH, lw=2, marker="o", label="BoxSuite search"),
    plt.Line2D([], [], color=RULE, lw=2, marker="o", label="Most-used sizes (simple rule)"),
    plt.Line2D([], [], color=REF, lw=1.2, ls=(0, (5, 3)), label="4 stock sizes"),
    plt.Line2D([], [], color=REF, lw=1.2, ls=(0, (1, 2)), label="4 stock sizes, multi-depth"),
]
fig.legend(handles=handles, loc="lower center", ncol=4, frameon=False, fontsize=9, bbox_to_anchor=(0.47, 0.0))
fig.suptitle("Packaging per 1,000 orders: lower is better", x=0.06, ha="left", color=TEXT,
             fontsize=13, fontweight="bold")
fig.text(0.06, 0.885, "Same 10,000 Olist orders, same candidate sizes and packing features; "
         "each comparison uses only orders every box set can pack.", color=MUTED, fontsize=9.5)
fig.subplots_adjust(left=0.07, right=0.9, top=0.78, bottom=0.2, wspace=0.3)
fig.savefig(OUT, facecolor="white")
print(f"wrote {OUT.relative_to(ROOT)}")
