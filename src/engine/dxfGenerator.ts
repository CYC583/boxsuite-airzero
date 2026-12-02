import { DimensionsIn } from "./types";
import { GLUE_TAB_IN } from "./corrugatedPhysics";

export interface DielineSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** SCORE = multi-depth height score lines (packer cuts the corners and folds here) */
  layer: "CUT" | "CREASE" | "SCORE";
}

export interface Fefco0201Dieline {
  innerDims: DimensionsIn;
  glueTabIn: number;
  flapHeightIn: number;
  totalWidthIn: number;
  totalHeightIn: number;
  blankAreaIn2: number;
  blankAreaSqFt: number;
  verticalCreasesX: [number, number, number, number];
  horizontalCreasesY: [number, number];
  segments: DielineSegment[];
}

/**
 * Compute exact 1:1 FEFCO 0201 (Regular Slotted Container) 2D dieline geometry.
 *
 * Reference verification (11.5 x 9.5 x 7.25" DIM-Safe box, glue tab 1.25"):
 * - totalWidthIn  = 1.25 + 2*11.5 + 2*9.5 = 43.25"
 * - totalHeightIn = 7.25 + 9.5 = 16.75"
 * - blankAreaIn2  = 43.25 * 16.75 = 724.4375 in^2 (5.0308 ft^2)
 * - verticalCreasesX   = [1.25, 12.75, 22.25, 33.75]
 * - horizontalCreasesY = [4.75, 12.00]
 */
export function buildFefco0201Dieline(
  innerDims: DimensionsIn,
  glueTabIn = GLUE_TAB_IN,
  /** Multi-depth score heights (in, measured from the box floor) */
  scoreHeightsIn: number[] = []
): Fefco0201Dieline {
  const { l, w, h } = innerDims;
  const g = glueTabIn;
  const flap = round4(w / 2);

  const x1 = round4(g);
  const x2 = round4(g + l);
  const x3 = round4(g + l + w);
  const x4 = round4(g + 2 * l + w);
  const xTotal = round4(g + 2 * l + 2 * w);

  const y1 = flap;
  const y2 = round4(flap + h);
  const yTotal = round4(h + w);

  const blankAreaIn2 = round4(xTotal * yTotal);
  const blankAreaSqFt = round4(blankAreaIn2 / 144);

  const segments: DielineSegment[] = [];

  // --- CREASE LAYER (dashed fold lines) ---
  // Vertical panel creases
  segments.push({ x1, y1, x2: x1, y2, layer: "CREASE" });
  segments.push({ x1: x2, y1, x2, y2, layer: "CREASE" });
  segments.push({ x1: x3, y1, x2: x3, y2, layer: "CREASE" });
  segments.push({ x1: x4, y1, x2: x4, y2, layer: "CREASE" });

  // Horizontal flap creases across panels (x1 to xTotal)
  segments.push({ x1, y1, x2: xTotal, y2: y1, layer: "CREASE" });
  segments.push({ x1, y1: y2, x2: xTotal, y2, layer: "CREASE" });

  // --- SCORE LAYER (multi-depth): horizontal scores across the four body panels.
  // The body runs from the bottom flap crease (y1) upward, so floor height s sits at y1 + s.
  for (const s of scoreHeightsIn) {
    if (s <= 0 || s >= h) continue;
    const ys = round4(y1 + s);
    segments.push({ x1, y1: ys, x2: xTotal, y2: ys, layer: "SCORE" });
  }

  // --- CUT LAYER (outer perimeter + glue tab bevel + flap slots) ---
  const bevel = Math.min(0.5, round4(h * 0.1));

  // Glue tab outer bevel (left side)
  segments.push({ x1: x1, y1: y1, x2: 0, y2: round4(y1 + bevel), layer: "CUT" });
  segments.push({
    x1: 0,
    y1: round4(y1 + bevel),
    x2: 0,
    y2: round4(y2 - bevel),
    layer: "CUT",
  });
  segments.push({ x1: 0, y1: round4(y2 - bevel), x2: x1, y2: y2, layer: "CUT" });

  // Left vertical cut of bottom & top flaps at x1
  segments.push({ x1, y1: 0, x2: x1, y2: y1, layer: "CUT" });
  segments.push({ x1, y1: y2, x2: x1, y2: yTotal, layer: "CUT" });

  // Bottom outer edge (x1 to xTotal at y = 0)
  segments.push({ x1, y1: 0, x2: xTotal, y2: 0, layer: "CUT" });

  // Top outer edge (x1 to xTotal at y = yTotal)
  segments.push({ x1, y1: yTotal, x2: xTotal, y2: yTotal, layer: "CUT" });

  // Right outer edge (x = xTotal, y = 0 to yTotal)
  segments.push({ x1: xTotal, y1: 0, x2: xTotal, y2: yTotal, layer: "CUT" });

  // Flap slot cuts at x2, x3, x4 (bottom [0, y1] and top [y2, yTotal])
  for (const sx of [x2, x3, x4]) {
    segments.push({ x1: sx, y1: 0, x2: sx, y2: y1, layer: "CUT" });
    segments.push({ x1: sx, y1: y2, x2: sx, y2: yTotal, layer: "CUT" });
  }

  return {
    innerDims,
    glueTabIn: g,
    flapHeightIn: flap,
    totalWidthIn: xTotal,
    totalHeightIn: yTotal,
    blankAreaIn2,
    blankAreaSqFt,
    verticalCreasesX: [x1, x2, x3, x4],
    horizontalCreasesY: [y1, y2],
    segments,
  };
}

/**
 * Pure TypeScript 1:1 Industrial ASCII DXF (AutoCAD R12 / AC1009 compatible)
 * with explicit `CUT` (solid, color 1 red), `CREASE` (dashed, color 3 green) and, for
 * multi-depth boxes, `SCORE` (dashed, color 5 blue) layers. Units are inches ($INSUNITS = 1),
 * or millimetres ($INSUNITS = 4) with `units: "mm"` (EU mode).
 */
export function generateFefco0201Dxf(
  innerDims: DimensionsIn,
  glueTabIn = GLUE_TAB_IN,
  scoreHeightsIn: number[] = [],
  units: "in" | "mm" = "in"
): string {
  const dieline = buildFefco0201Dieline(innerDims, glueTabIn, scoreHeightsIn);
  const k = units === "mm" ? 25.4 : 1;
  const lines: string[] = [];

  const push = (code: number, value: string | number) => {
    lines.push(String(code));
    lines.push(String(value));
  };

  // HEADER section
  push(0, "SECTION");
  push(2, "HEADER");
  push(9, "$ACADVER");
  push(1, "AC1009");
  push(9, "$INSUNITS");
  push(70, units === "mm" ? 4 : 1); // 1 = inches, 4 = millimetres
  push(9, "$EXTMIN");
  push(10, 0);
  push(20, 0);
  push(30, 0);
  push(9, "$EXTMAX");
  push(10, round4(dieline.totalWidthIn * k));
  push(20, round4(dieline.totalHeightIn * k));
  push(30, 0);
  push(0, "ENDSEC");

  // TABLES section (LTYPE + LAYER)
  push(0, "SECTION");
  push(2, "TABLES");

  // Linetypes
  push(0, "TABLE");
  push(2, "LTYPE");
  push(70, 2);
  push(0, "LTYPE");
  push(2, "CONTINUOUS");
  push(70, 0);
  push(3, "Solid line");
  push(72, 65);
  push(73, 0);
  push(40, 0.0);

  push(0, "LTYPE");
  push(2, "DASHED");
  push(70, 0);
  push(3, "Dashed crease line");
  push(72, 65);
  push(73, 2);
  push(40, 0.5 * k);
  push(49, 0.3 * k);
  push(49, -0.2 * k);
  push(0, "ENDTAB");

  // Layers
  push(0, "TABLE");
  push(2, "LAYER");
  push(70, 3);

  push(0, "LAYER");
  push(2, "CUT");
  push(70, 0);
  push(62, 1); // Red
  push(6, "CONTINUOUS");

  push(0, "LAYER");
  push(2, "CREASE");
  push(70, 0);
  push(62, 3); // Green
  push(6, "DASHED");

  push(0, "LAYER");
  push(2, "SCORE");
  push(70, 0);
  push(62, 5); // Blue: multi-depth height scores
  push(6, "DASHED");

  push(0, "ENDTAB");
  push(0, "ENDSEC");

  // ENTITIES section
  push(0, "SECTION");
  push(2, "ENTITIES");

  for (const seg of dieline.segments) {
    push(0, "LINE");
    push(8, seg.layer);
    push(6, seg.layer === "CUT" ? "CONTINUOUS" : "DASHED");
    push(10, (seg.x1 * k).toFixed(4));
    push(20, (seg.y1 * k).toFixed(4));
    push(30, "0.0000");
    push(11, (seg.x2 * k).toFixed(4));
    push(21, (seg.y2 * k).toFixed(4));
    push(31, "0.0000");
  }

  push(0, "ENDSEC");
  push(0, "EOF");

  return lines.join("\n") + "\n";
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}
