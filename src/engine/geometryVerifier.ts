import { Order, OrderPackingResult, PackedCarton } from "./types";
import { itemPaddingIn } from "./packer3d";

const EPS = 1e-3;
const MIN_SUPPORT_RATIO = 0.6;

export interface GeometryVerificationResult {
  valid: boolean;
  /** Flexible mailer: soft goods drape, so the rigid 60% base-support rule is not applied */
  flexiblePackaging: boolean;
  outOfBoundsErrors: string[];
  overlapErrors: string[];
  supportErrors: string[];
}

/**
 * Geometry verifier, written separately from the packer's placement search: re-checks every
 * placed item for out-of-bounds, pairwise 3D overlap, and ≥60% base support (rigid boxes).
 * It shares the packer's axis-aligned box model, so it cannot catch errors in that model
 * itself; `verifyOrderPacking` adds item conservation and size checks against the order.
 */
export function verifyCartonGeometry(
  carton: PackedCarton
): GeometryVerificationResult {
  const outOfBoundsErrors: string[] = [];
  const overlapErrors: string[] = [];
  const supportErrors: string[] = [];

  const { l, w, h } = carton.effectiveInnerDims;
  const items = carton.placements;

  // 1. Out-of-bounds check
  for (let i = 0; i < items.length; i++) {
    const p = items[i];
    if (
      p.x < -EPS ||
      p.y < -EPS ||
      p.z < -EPS ||
      p.x + p.dx > l + EPS ||
      p.y + p.dy > w + EPS ||
      p.z + p.dz > h + EPS
    ) {
      outOfBoundsErrors.push(
        `Item #${i} (${p.sku}) bounds [${p.x}..${p.x + p.dx}, ${p.y}..${p.y + p.dy}, ${p.z}..${p.z + p.dz}] exceed box [${l}, ${w}, ${h}]`
      );
    }
  }

  // 2. Pairwise 3D AABB collision check
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i];
      const b = items[j];
      const sepX = a.x + a.dx <= b.x + EPS || b.x + b.dx <= a.x + EPS;
      const sepY = a.y + a.dy <= b.y + EPS || b.y + b.dy <= a.y + EPS;
      const sepZ = a.z + a.dz <= b.z + EPS || b.z + b.dz <= a.z + EPS;
      if (!sepX && !sepY && !sepZ) {
        overlapErrors.push(
          `Item #${i} (${a.sku}) overlaps Item #${j} (${b.sku})`
        );
      }
    }
  }

  // 3. Base support integrity check (rigid cartons only; soft goods in a flexible
  //    mailer conform to the layer below, so only bounds + overlap apply to them)
  const flexiblePackaging = carton.boxSpec.id.endsWith("-MAILER");
  for (let i = 0; i < items.length && !flexiblePackaging; i++) {
    const p = items[i];
    if (p.z <= EPS) continue; // Resting on carton floor

    const footprint = p.dx * p.dy;
    let supportedArea = 0;
    for (let j = 0; j < items.length; j++) {
      if (i === j) continue;
      const q = items[j];
      if (Math.abs(q.z + q.dz - p.z) <= EPS * 5) {
        const ox = Math.max(
          0,
          Math.min(p.x + p.dx, q.x + q.dx) - Math.max(p.x, q.x)
        );
        const oy = Math.max(
          0,
          Math.min(p.y + p.dy, q.y + q.dy) - Math.max(p.y, q.y)
        );
        supportedArea += ox * oy;
      }
    }

    if (footprint > EPS && supportedArea / footprint < MIN_SUPPORT_RATIO - EPS) {
      supportErrors.push(
        `Item #${i} (${p.sku}) at z=${p.z} has insufficient base support (${((supportedArea / footprint) * 100).toFixed(1)}% < 60%)`
      );
    }
  }

  return {
    valid:
      outOfBoundsErrors.length === 0 &&
      overlapErrors.length === 0 &&
      supportErrors.length === 0,
    flexiblePackaging,
    outOfBoundsErrors,
    overlapErrors,
    supportErrors,
  };
}

export interface OrderPackingVerification {
  valid: boolean;
  /** SKUs in the order that were not placed, or placed more often than ordered */
  conservationErrors: string[];
  /** Placements whose size does not match the ordered item (+ padding) */
  sizeErrors: string[];
}

const sorted3 = (a: number, b: number, c: number) => [a, b, c].sort((x, y) => y - x);

/**
 * Checks a packing result against the order it came from: every ordered unit is placed
 * exactly once, and each rigid orthogonal placement has the item's own dimensions plus
 * `padIn` per side. (Mailer contents drape and diagonal placements report a bounding box,
 * so only their original dimensions are checked.)
 */
export function verifyOrderPacking(
  order: Order,
  result: OrderPackingResult,
  padIn: number
): OrderPackingVerification {
  const conservationErrors: string[] = [];
  const sizeErrors: string[] = [];
  if (!result.success) return { valid: true, conservationErrors, sizeErrors };

  const want = new Map<string, number>();
  for (const it of order.items) want.set(it.sku, (want.get(it.sku) ?? 0) + 1);
  const got = new Map<string, number>();
  const tol = 0.02;
  for (const c of result.cartons) {
    const flexible = c.boxSpec.id.endsWith("-MAILER");
    for (const pl of c.placements) {
      got.set(pl.sku, (got.get(pl.sku) ?? 0) + 1);
      const item = order.items.find((i) => i.sku === pl.sku);
      if (!item) continue;
      // Rigid placements record the padded size; mailer/SIPP placements the bare item.
      const orig = sorted3(pl.origLIn, pl.origWIn, pl.origHIn);
      const real = sorted3(item.lIn, item.wIn, item.hIn);
      const pad = itemPaddingIn(item, padIn);
      const padded = sorted3(item.lIn + 2 * pad, item.wIn + 2 * pad, item.hIn + 2 * pad);
      const same = (x: number[], y: number[]) => x.every((v, i) => Math.abs(v - y[i]) <= tol);
      if (!same(orig, real) && !same(orig, padded)) {
        sizeErrors.push(`${pl.sku}: recorded ${orig.join("×")} vs ordered ${real.join("×")}`);
        continue;
      }
      if (!flexible && pl.rotationDeg === 0) {
        const ext = sorted3(pl.dx, pl.dy, pl.dz);
        if (!same(ext, padded)) {
          sizeErrors.push(`${pl.sku}: placed ${ext.join("×")} vs item+padding ${padded.map((v) => v.toFixed(2)).join("×")}`);
        }
      }
    }
  }
  for (const [sku, n] of want) {
    const g = got.get(sku) ?? 0;
    if (g !== n) conservationErrors.push(`${sku}: ordered ${n}, placed ${g}`);
  }
  for (const [sku, g] of got) {
    if (!want.has(sku)) conservationErrors.push(`${sku}: placed ${g}, never ordered`);
  }
  return {
    valid: conservationErrors.length === 0 && sizeErrors.length === 0,
    conservationErrors,
    sizeErrors,
  };
}
