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

# Reference palette (dataviz skill), slots 1-3, validated on all pairs: blue/orange/aqua pass the
# CVD and normal-vision checks on white; orange and aqua are under 3:1 contrast, so every line
# carries a direct text label at its right end.
SEARCH = "#257de0"
RULE = "#f47230"
MASS_RULE = "#00b894"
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
    mass_rule = [p["boardMassRule"]["totalKg"] for p in by_k]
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
    ax.plot(ks, mass_rule, color=MASS_RULE, lw=2, marker="o", ms=6, mec="white", mew=1.2, zorder=3)
    ax.plot(ks, search, color=SEARCH, lw=2, marker="o", ms=6, mec="white", mew=1.2, zorder=4)

    # Each line is named at its right end, in the margin ("Same, by board mass" = the most-used
    # rule with votes weighted by board mass; the legend has it in full). The three ends are within 30 kg of
    # each other, so the names are spread to 26 kg apart around their middle (order kept) and
    # tied to their line by a short leader in the line's colour.
    ends = sorted(
        [("Most-used rule", rule[-1], RULE), ("Same, by board mass", mass_rule[-1], MASS_RULE),
         ("BoxSuite search", search[-1], SEARCH)],
        key=lambda e: e[1],
    )
    mid = sum(e[1] for e in ends) / len(ends)
    for j, (name, y, colour) in enumerate(ends):
        y_text = mid + (j - 1) * 26
        ax.plot([12.12, 12.55], [y, y_text], color=colour, lw=1, clip_on=False, zorder=2)
        ax.text(12.7, y_text, name, color=TEXT, fontsize=8.5, va="center", ha="left",
                fontweight="bold" if colour == SEARCH else "normal")

    # The numbers at K = 6 (the app default) sit in the empty band under the lines; a faint
    # vertical guide marks K = 6
    i6 = ks.index(6)
    ax.axvline(6, color=GRID, lw=0.8, zorder=0)
    ax.text(2.7, 572, f"At K = 6: BoxSuite search {search[i6]:,.0f} kg", color=TEXT, fontsize=9,
            fontweight="bold", va="top", ha="left")
    ax.text(2.7, 551,
            f"−{(1 - search[i6] / mass_rule[i6]) * 100:.1f}% vs. most-used by board mass ({mass_rule[i6]:,.0f} kg)\n"
            f"−{(1 - search[i6] / rule[i6]) * 100:.1f}% vs. most-used rule ({rule[i6]:,.0f} kg)",
            color=TEXT, fontsize=9, va="top", ha="left", linespacing=1.35)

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
    plt.Line2D([], [], color=RULE, lw=2, marker="o", label="Most-used sizes (rule)"),
    plt.Line2D([], [], color=MASS_RULE, lw=2, marker="o", label="Most-used sizes, votes weighted by board mass (rule)"),
    plt.Line2D([], [], color=REF, lw=1.2, ls=(0, (5, 3)), label="4 stock sizes"),
    plt.Line2D([], [], color=REF, lw=1.2, ls=(0, (1, 2)), label="4 stock sizes, multi-depth"),
]
fig.legend(handles=handles, loc="lower center", ncol=5, frameon=False, fontsize=8.5, bbox_to_anchor=(0.5, 0.0),
           columnspacing=1.4, handlelength=1.8)
fig.suptitle("Packaging per 1,000 orders: lower is better", x=0.06, ha="left", color=TEXT,
             fontsize=13, fontweight="bold")
fig.text(0.06, 0.885, "Same 10,000 Olist orders, same candidate sizes and packing features; "
         "each comparison uses only orders every box set can pack.", color=MUTED, fontsize=9.5)
fig.subplots_adjust(left=0.07, right=0.87, top=0.78, bottom=0.2, wspace=0.42)
fig.savefig(OUT, facecolor="white")
print(f"wrote {OUT.relative_to(ROOT)}")
