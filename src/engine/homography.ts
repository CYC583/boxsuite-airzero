/**
 * Pure TypeScript 2D Projective Homography & A4 Sheet Calibration Engine.
 *
 * Solves the exact 8x8 Direct Linear Transform (DLT) system using Gaussian
 * Elimination with Partial Pivoting — zero external CV libraries, zero cloud APIs.
 * Maps arbitrary perspective-distorted image pixels onto real-world millimeters
 * using a standard ISO 216 A4 sheet (210mm x 297mm) as ground-truth reference.
 */

export interface Point2D {
  x: number;
  y: number;
}

/** 3x3 Projective Homography Matrix stored in row-major order [h0..h8], with h8 = 1 */
export type HomographyMatrix = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number
];

export const A4_WIDTH_MM = 210;
export const A4_HEIGHT_MM = 297;

/**
 * Solves A * x = b for an NxN linear system via Gaussian elimination with partial pivoting.
 */
function solveLinearSystem(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    // Partial pivot selection for numerical stability
    let maxRow = col;
    let maxVal = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const v = Math.abs(M[r][col]);
      if (v > maxVal) {
        maxVal = v;
        maxRow = r;
      }
    }

    if (maxVal < 1e-12) {
      throw new Error("Singular homography configuration: points are collinear.");
    }

    if (maxRow !== col) {
      const tmp = M[col];
      M[col] = M[maxRow];
      M[maxRow] = tmp;
    }

    const pivot = M[col][col];
    for (let c = col; c <= n; c++) {
      M[col][c] /= pivot;
    }

    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      if (Math.abs(factor) < 1e-15) continue;
      for (let c = col; c <= n; c++) {
        M[r][c] -= factor * M[col][c];
      }
    }
  }

  return M.map((row) => row[n]);
}

/**
 * Computes the exact 3x3 Homography Matrix H mapping 4 source points -> 4 destination points.
 * Order: [topLeft, topRight, bottomRight, bottomLeft].
 */
export function computeHomography(
  src: [Point2D, Point2D, Point2D, Point2D],
  dst: [Point2D, Point2D, Point2D, Point2D]
): HomographyMatrix {
  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const { x, y } = src[i];
    const { x: u, y: v } = dst[i];

    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);

    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }

  const h = solveLinearSystem(A, b);
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
}

/**
 * Projects a 2D point through Homography matrix H.
 */
export function applyHomography(H: HomographyMatrix, p: Point2D): Point2D {
  const w = H[6] * p.x + H[7] * p.y + H[8];
  const safeW = Math.abs(w) < 1e-9 ? 1e-9 : w;
  return {
    x: (H[0] * p.x + H[1] * p.y + H[2]) / safeW,
    y: (H[3] * p.x + H[4] * p.y + H[5]) / safeW,
  };
}

export interface MeasuredObjectFootprint {
  homography: HomographyMatrix;
  /** Real-world rectified polygon vertices in millimeters */
  rectifiedMm: [Point2D, Point2D, Point2D, Point2D];
  lengthMm: number;
  widthMm: number;
  lengthIn: number;
  widthIn: number;
  /** Reprojection residual error on the 4 A4 reference corners (mm) */
  calibrationErrorMm: number;
}

/**
 * Calibrates camera perspective from the 4 corners of an A4 reference sheet (210x297mm)
 * and measures the real-world physical footprint of any 4-corner object quad on the same plane.
 */
export function measureObjectOnA4Plane(
  a4ImageCorners: [Point2D, Point2D, Point2D, Point2D],
  objectImageCorners: [Point2D, Point2D, Point2D, Point2D],
  landscapeA4 = true
): MeasuredObjectFootprint {
  const sheetW = landscapeA4 ? A4_HEIGHT_MM : A4_WIDTH_MM;
  const sheetH = landscapeA4 ? A4_WIDTH_MM : A4_HEIGHT_MM;

  const a4World: [Point2D, Point2D, Point2D, Point2D] = [
    { x: 0, y: 0 },
    { x: sheetW, y: 0 },
    { x: sheetW, y: sheetH },
    { x: 0, y: sheetH },
  ];

  const H = computeHomography(a4ImageCorners, a4World);

  // Measure calibration reprojection residual on the 4 A4 corners
  let errSum = 0;
  for (let i = 0; i < 4; i++) {
    const mapped = applyHomography(H, a4ImageCorners[i]);
    errSum += Math.hypot(mapped.x - a4World[i].x, mapped.y - a4World[i].y);
  }
  const calibrationErrorMm = Number((errSum / 4).toFixed(4));

  const rectifiedMm = objectImageCorners.map((pt) =>
    applyHomography(H, pt)
  ) as [Point2D, Point2D, Point2D, Point2D];

  // Average opposing edges of the rectified quad for noise-robust length & width
  const topEdge = Math.hypot(
    rectifiedMm[1].x - rectifiedMm[0].x,
    rectifiedMm[1].y - rectifiedMm[0].y
  );
  const bottomEdge = Math.hypot(
    rectifiedMm[2].x - rectifiedMm[3].x,
    rectifiedMm[2].y - rectifiedMm[3].y
  );
  const leftEdge = Math.hypot(
    rectifiedMm[3].x - rectifiedMm[0].x,
    rectifiedMm[3].y - rectifiedMm[0].y
  );
  const rightEdge = Math.hypot(
    rectifiedMm[2].x - rectifiedMm[1].x,
    rectifiedMm[2].y - rectifiedMm[1].y
  );

  const dimA = (topEdge + bottomEdge) / 2;
  const dimB = (leftEdge + rightEdge) / 2;
  const lengthMm = Number(Math.max(dimA, dimB).toFixed(1));
  const widthMm = Number(Math.min(dimA, dimB).toFixed(1));

  return {
    homography: H,
    rectifiedMm,
    lengthMm,
    widthMm,
    lengthIn: Number((lengthMm / 25.4).toFixed(2)),
    widthIn: Number((widthMm / 25.4).toFixed(2)),
    calibrationErrorMm,
  };
}
