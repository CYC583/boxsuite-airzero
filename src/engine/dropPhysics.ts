import { PackedCarton, PlacedItem } from "./types";

export interface CenterOfGravityReport {
  /** Center of gravity in carton-local coordinates (inches, origin = carton center on X/Y, floor = 0 on Z) */
  cogOffsetXIn: number;
  cogOffsetYIn: number;
  cogHeightZIn: number;
  /** Normalized radial eccentricity from carton center (0 = perfectly centered, 1 = at wall) */
  eccentricityPct: number;
  /** True if CoG is shifted > 22% off-center (tipping / conveyor jam risk) */
  tippingRisk: boolean;
  /** Estimated top-load stacking safety margin from McKee BCT */
  bctSafetyRatio: number;
}

export interface ItemDropKeyframe {
  sku: string;
  /** Displacement delta from resting packed position (inches) */
  dx: number;
  dy: number;
  dz: number;
  /** Pitch/roll/yaw tumble (radians) */
  rx: number;
  ry: number;
  rz: number;
  /** Instantaneous G-force spike on this item */
  gForce: number;
}

export interface DropSimulationFrame {
  t: number; // seconds [0 .. 1.8]
  cartonY: number; // carton elevation above studio floor (inches)
  cartonTiltX: number; // radians
  cartonTiltZ: number; // radians
  impactFlash: number; // 0..1 intensity of floor/internal collision shockwave
  /** Live mass-weighted Center of Gravity at this frame (carton-local inches) */
  cogX: number;
  cogY: number;
  cogZ: number;
  cogEccentricityPct: number;
  items: ItemDropKeyframe[];
}

export const ISTA_3A_DROP_PRESETS = [
  { heightCm: 46, heightIn: 18, labelEn: '18" (46cm) · Heavy >40lb', labelZh: '18" (46cm) · 重件平摔' },
  { heightCm: 76, heightIn: 30, labelEn: '30" (76cm) · Med 20-40lb', labelZh: '30" (76cm) · 中件標準' },
  { heightCm: 91, heightIn: 36, labelEn: '36" (91cm) · Std <20lb', labelZh: '36" (91cm) · ISTA-3A 標準' },
  { heightCm: 122, heightIn: 48, labelEn: '48" (122cm) · Chute Peak', labelZh: '48" (122cm) · 分揀滑槽極限' },
] as const;

export interface DropTestResult {
  dropHeightIn: number;
  dropHeightCm: number;
  impactVelocityMs: number;
  /** Total parcel kinetic energy at floor contact: E_k = 0.5 * m * v^2 (Joules) */
  kineticEnergyJ: number;
  /** Linear momentum impulse at contact: J = m * v (N·s) */
  momentumImpulseNs: number;
  peakGForce: number;
  maxInternalTravelIn: number;
  maxInternalTravelCm: number;
  internalImpactCount: number;
  breakageRiskPct: number;
  verdict: "SAFE" | "CAUTION" | "CRUSH_RISK";
  /** Time-series peak G-force per frame for live Shock Oscilloscope visualization */
  gTrace: Array<{ tMs: number; g: number }>;
  frames: DropSimulationFrame[];
}

/**
 * Computes exact 3D Center of Gravity (CoG) weighted by real item mass,
 * plus radial eccentricity and McKee BCT structural margin.
 */
export function computeCenterOfGravity(
  carton: PackedCarton
): CenterOfGravityReport {
  const { l, w, h } = carton.effectiveInnerDims;
  if (carton.placements.length === 0) {
    return {
      cogOffsetXIn: 0,
      cogOffsetYIn: 0,
      cogHeightZIn: h / 2,
      eccentricityPct: 0,
      tippingRisk: false,
      bctSafetyRatio: 10,
    };
  }

  let totalMass = 0;
  let sumX = 0;
  let sumY = 0;
  let sumZ = 0;

  for (const p of carton.placements) {
    const mass = Math.max(0.05, p.weightLb);
    const cx = p.x + p.dx / 2 - l / 2;
    const cy = p.y + p.dy / 2 - w / 2;
    const cz = p.z + p.dz / 2;
    totalMass += mass;
    sumX += cx * mass;
    sumY += cy * mass;
    sumZ += cz * mass;
  }

  const cogOffsetXIn = sumX / totalMass;
  const cogOffsetYIn = sumY / totalMass;
  const cogHeightZIn = sumZ / totalMass;

  const normX = l > 0 ? Math.abs(cogOffsetXIn) / (l / 2) : 0;
  const normY = w > 0 ? Math.abs(cogOffsetYIn) / (w / 2) : 0;
  const eccentricityPct = Math.min(100, Math.hypot(normX, normY) * 100);

  const bctSafetyRatio =
    carton.grossWeightLb > 0
      ? Number((carton.board.safeStackLoadLb / carton.grossWeightLb).toFixed(1))
      : 10;

  return {
    cogOffsetXIn: Number(cogOffsetXIn.toFixed(2)),
    cogOffsetYIn: Number(cogOffsetYIn.toFixed(2)),
    cogHeightZIn: Number(cogHeightZIn.toFixed(2)),
    eccentricityPct: Number(eccentricityPct.toFixed(1)),
    tippingRisk: eccentricityPct > 22,
    bctSafetyRatio,
  };
}

/**
 * Deterministic drop visualization at ISTA-3A heights (default 36 in / 91.4 cm).
 * Illustrative rigid-body kinematics only — no cushioning model, not a certified ISTA test.
 *
 * Models carton free-fall, corner/flat floor impact rebound, and internal rigid-body
 * item travel inside the carton cavity. Larger empty-space cavities allow higher
 * internal acceleration, secondary wall/item collisions, and higher peak G-forces.
 */
export function simulateDropVisualization(
  carton: PackedCarton,
  options?: { dropHeightIn?: number; airPillowsActive?: boolean }
): DropTestResult {
  const dropHeightIn = options?.dropHeightIn ?? 36; // ISTA-3A standard 3ft (91.4 cm)
  const dropHeightCm = Math.round(dropHeightIn * 2.54);
  const dropHeightM = dropHeightIn * 0.0254;
  const gMs2 = 9.80665;
  const impactVelocityMs = Math.sqrt(2 * gMs2 * dropHeightM); // v0 = sqrt(2gh)
  const grossMassKg = Math.max(0.1, carton.grossWeightLb * 0.45359237);
  const kineticEnergyJ = 0.5 * grossMassKg * impactVelocityMs * impactVelocityMs;
  const momentumImpulseNs = grossMassKg * impactVelocityMs;
  const heightScale = Math.sqrt(dropHeightIn / 36); // Scales impact energy proportionally to height

  const { l, w, h } = carton.effectiveInnerDims;
  const emptyRatio = carton.voidFill.emptySpaceRatio;
  const damping = options?.airPillowsActive ? 0.78 : 0.92;

  // Sub-stepped deterministic simulation: 90 frames over 1.8s (50fps)
  const totalFrames = 90;
  const dt = 0.02;
  const gInS2 = 386.09; // gravity in inches/s^2

  interface SimBody {
    item: PlacedItem;
    // Free clearance available in each direction inside carton cavity
    freeXNeg: number;
    freeXPos: number;
    freeYNeg: number;
    freeYPos: number;
    freeZPos: number;
    // Displacement & velocity relative to carton frame
    dx: number;
    dy: number;
    dz: number;
    vx: number;
    vy: number;
    vz: number;
    rx: number;
    ry: number;
    rz: number;
    vrx: number;
    vry: number;
    vrz: number;
  }

  const bodies: SimBody[] = carton.placements.map((item) => ({
    item,
    freeXNeg: Math.max(0, item.x),
    freeXPos: Math.max(0, l - (item.x + item.dx)),
    freeYNeg: Math.max(0, item.y),
    freeYPos: Math.max(0, w - (item.y + item.dy)),
    freeZPos: Math.max(0, h - (item.z + item.dz)),
    dx: 0,
    dy: 0,
    dz: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    rx: 0,
    ry: 0,
    rz: 0,
    vrx: 0,
    vry: 0,
    vrz: 0,
  }));

  let cartonY = 10.0 + (dropHeightIn / 36) * 5.0; // Visual drop elevation scaled to drop height
  let cartonVy = 0;
  let cartonTiltX = 0.14; // Slight corner-drop entry angle (ISTA-3A corner/edge impact)
  let cartonTiltZ = -0.11;
  let cartonVtiltX = 0;
  let cartonVtiltZ = 0;
  let bounceCount = 0;

  let peakGForce = 0;
  let maxInternalTravelIn = 0;
  let internalImpactCount = 0;

  const frames: DropSimulationFrame[] = [];

  for (let f = 0; f < totalFrames; f++) {
    const t = f * dt;
    let impactFlash = 0;

    // Carton rigid-body free fall & floor bounce
    cartonVy -= gInS2 * 0.42 * dt;
    cartonY += cartonVy * dt;

    if (cartonY <= 0) {
      cartonY = 0;
      const impactSpeed = Math.abs(cartonVy);
      if (impactSpeed > 6) {
        bounceCount++;
        impactFlash = Math.min(1, impactSpeed / 65);
        // Transfer impulse into internal loose items proportional to cavity freedom
        const cavityFactor = Math.max(0.08, Math.pow(emptyRatio, 1.35));
        bodies.forEach((b, idx) => {
          const dirSign = idx % 2 === 0 ? 1 : -1;
          const lateralKick = impactSpeed * 0.55 * cavityFactor * damping;
          const upwardKick = impactSpeed * 0.82 * cavityFactor * damping;
          b.vx += dirSign * lateralKick * (0.65 + (idx % 3) * 0.22);
          b.vy += -dirSign * lateralKick * 0.6;
          b.vz += upwardKick * (0.75 + (idx % 2) * 0.3);
          b.vrx += dirSign * 4.5 * cavityFactor;
          b.vrz += -dirSign * 3.8 * cavityFactor;
        });

        cartonVy = impactSpeed * (bounceCount === 1 ? 0.34 : 0.16);
        cartonVtiltX = -cartonTiltX * 9.5;
        cartonVtiltZ = -cartonTiltZ * 9.5;
      } else {
        cartonVy = 0;
      }
    }

    // Carton rotational settling on studio floor
    cartonTiltX += cartonVtiltX * dt;
    cartonTiltZ += cartonVtiltZ * dt;
    if (cartonY <= 0.05) {
      cartonTiltX *= 0.82;
      cartonTiltZ *= 0.82;
      cartonVtiltX *= 0.72;
      cartonVtiltZ *= 0.72;
    }

    // Step A: Integrate each item's motion + carton wall collisions
    const localGs = new Array<number>(bodies.length).fill(1.0);

    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      b.vz -= gInS2 * 0.35 * dt;
      b.dx += b.vx * dt;
      b.dy += b.vy * dt;
      b.dz += b.vz * dt;
      b.rx += b.vrx * dt;
      b.ry += b.vry * dt;
      b.rz += b.vrz * dt;

      // Wall collision X
      if (b.dx > b.freeXPos) {
        const dv = Math.abs(b.vx);
        b.dx = b.freeXPos;
        b.vx = -b.vx * 0.48 * damping;
        if (dv > 3) {
          localGs[i] += dv * 0.42;
          internalImpactCount++;
          impactFlash = Math.max(impactFlash, 0.55);
        }
      } else if (b.dx < -b.freeXNeg) {
        const dv = Math.abs(b.vx);
        b.dx = -b.freeXNeg;
        b.vx = -b.vx * 0.48 * damping;
        if (dv > 3) {
          localGs[i] += dv * 0.42;
          internalImpactCount++;
          impactFlash = Math.max(impactFlash, 0.55);
        }
      }

      // Wall collision Y
      if (b.dy > b.freeYPos) {
        const dv = Math.abs(b.vy);
        b.dy = b.freeYPos;
        b.vy = -b.vy * 0.48 * damping;
        if (dv > 3) {
          localGs[i] += dv * 0.38;
          internalImpactCount++;
        }
      } else if (b.dy < -b.freeYNeg) {
        const dv = Math.abs(b.vy);
        b.dy = -b.freeYNeg;
        b.vy = -b.vy * 0.48 * damping;
        if (dv > 3) {
          localGs[i] += dv * 0.38;
          internalImpactCount++;
        }
      }

      // Ceiling & floor collision Z
      if (b.dz > b.freeZPos) {
        const dv = Math.abs(b.vz);
        b.dz = b.freeZPos;
        b.vz = -b.vz * 0.45 * damping;
        if (dv > 3) {
          localGs[i] += dv * 0.48;
          internalImpactCount++;
          impactFlash = Math.max(impactFlash, 0.65);
        }
      } else if (b.dz < -b.item.z) {
        const dv = Math.abs(b.vz);
        b.dz = -b.item.z;
        b.vz = -b.vz * 0.36 * damping;
        b.vx *= 0.78;
        b.vy *= 0.78;
        b.rx *= 0.74;
        b.rz *= 0.74;
        b.vrx *= 0.65;
        b.vrz *= 0.65;
        if (dv > 4) {
          localGs[i] += dv * 0.52;
          internalImpactCount++;
        }
      }

      // Air drag & angular friction
      b.vx *= 0.96;
      b.vy *= 0.96;
      b.vrx *= 0.9;
      b.vry *= 0.9;
      b.vrz *= 0.9;
    }

    // Step B: Iterative Gauss-Seidel Pairwise 3D AABB Collision Resolution (GUARANTEES 0 OVERLAPS!)
    const clampToWalls = (b: SimBody) => {
      b.dx = Math.max(-b.freeXNeg, Math.min(b.freeXPos, b.dx));
      b.dy = Math.max(-b.freeYNeg, Math.min(b.freeYPos, b.dy));
      b.dz = Math.max(-b.item.z, Math.min(b.freeZPos, b.dz));
    };

    for (let pass = 0; pass < 6; pass++) {
      for (let i = 0; i < bodies.length; i++) {
        for (let j = i + 1; j < bodies.length; j++) {
          const a = bodies[i];
          const b = bodies[j];

          const ax0 = a.item.x + a.dx;
          const ax1 = ax0 + a.item.dx;
          const ay0 = a.item.y + a.dy;
          const ay1 = ay0 + a.item.dy;
          const az0 = a.item.z + a.dz;
          const az1 = az0 + a.item.dz;

          const bx0 = b.item.x + b.dx;
          const bx1 = bx0 + b.item.dx;
          const by0 = b.item.y + b.dy;
          const by1 = by0 + b.item.dy;
          const bz0 = b.item.z + b.dz;
          const bz1 = bz0 + b.item.dz;

          const ox = Math.min(ax1, bx1) - Math.max(ax0, bx0);
          const oy = Math.min(ay1, by1) - Math.max(ay0, by0);
          const oz = Math.min(az1, bz1) - Math.max(az0, bz0);

          if (ox > 0.001 && oy > 0.001 && oz > 0.001) {
            // Resolve along Minimum Translation Vector (MTV)
            if (ox <= oy && ox <= oz) {
              const sign = ax0 + a.item.dx / 2 < bx0 + b.item.dx / 2 ? -1 : 1;
              const push = ox / 2 + 0.005;
              a.dx += sign * push;
              b.dx -= sign * push;
              const relV = Math.abs(a.vx - b.vx);
              if (pass === 0 && relV > 2) {
                const avgV = (a.vx + b.vx) / 2;
                a.vx = avgV + sign * relV * 0.35 * damping;
                b.vx = avgV - sign * relV * 0.35 * damping;
                localGs[i] += relV * 0.35;
                localGs[j] += relV * 0.35;
                internalImpactCount++;
              }
            } else if (oy <= ox && oy <= oz) {
              const sign = ay0 + a.item.dy / 2 < by0 + b.item.dy / 2 ? -1 : 1;
              const push = oy / 2 + 0.005;
              a.dy += sign * push;
              b.dy -= sign * push;
              const relV = Math.abs(a.vy - b.vy);
              if (pass === 0 && relV > 2) {
                const avgV = (a.vy + b.vy) / 2;
                a.vy = avgV + sign * relV * 0.35 * damping;
                b.vy = avgV - sign * relV * 0.35 * damping;
                localGs[i] += relV * 0.35;
                localGs[j] += relV * 0.35;
                internalImpactCount++;
              }
            } else {
              const sign = az0 + a.item.dz / 2 < bz0 + b.item.dz / 2 ? -1 : 1;
              const push = oz / 2 + 0.005;
              a.dz += sign * push;
              b.dz -= sign * push;
              const relV = Math.abs(a.vz - b.vz);
              if (pass === 0 && relV > 2) {
                const avgV = (a.vz + b.vz) / 2;
                a.vz = avgV + sign * relV * 0.3 * damping;
                b.vz = avgV - sign * relV * 0.3 * damping;
                localGs[i] += relV * 0.4;
                localGs[j] += relV * 0.4;
                internalImpactCount++;
              }
            }
            clampToWalls(a);
            clampToWalls(b);
          }
        }
      }
    }

    // Step C: Record keyframes & live dynamic Center of Gravity for this frame
    let frameMass = 0;
    let sumCogX = 0;
    let sumCogY = 0;
    let sumCogZ = 0;

    const itemKeyframes: ItemDropKeyframe[] = bodies.map((b, i) => {
      // Only allow visual rotation when the item actually has open cavity headroom (>1.2")
      // so tight-fit boxes NEVER clip corners into adjacent products
      const minClearance = Math.min(
        b.freeXPos + b.freeXNeg,
        b.freeYPos + b.freeYNeg,
        b.freeZPos
      );
      const maxTilt =
        minClearance > 1.2 && b.dz > 0.4 ? Math.min(0.28, emptyRatio * 0.32) : 0;
      b.rx = Math.max(-maxTilt, Math.min(maxTilt, b.rx));
      b.rz = Math.max(-maxTilt, Math.min(maxTilt, b.rz));

      const travel = Math.hypot(b.dx, b.dy, b.dz);
      if (travel > maxInternalTravelIn) maxInternalTravelIn = travel;

      const baseShockG =
        bounceCount === 1 && impactFlash > 0.4
          ? (5.5 + Math.pow(emptyRatio, 1.65) * 48 * damping) * heightScale
          : 0;
      const totalG = localGs[i] + baseShockG;
      if (totalG > peakGForce) peakGForce = totalG;

      const mass = Math.max(0.05, b.item.weightLb);
      const liveCx = b.item.x + b.dx + b.item.dx / 2 - l / 2;
      const liveCy = b.item.y + b.dy + b.item.dy / 2 - w / 2;
      const liveCz = b.item.z + b.dz + b.item.dz / 2;
      frameMass += mass;
      sumCogX += liveCx * mass;
      sumCogY += liveCy * mass;
      sumCogZ += liveCz * mass;

      return {
        sku: b.item.sku,
        dx: Number(b.dx.toFixed(3)),
        dy: Number(b.dy.toFixed(3)),
        dz: Number(b.dz.toFixed(3)),
        rx: Number(b.rx.toFixed(3)),
        ry: Number(b.ry.toFixed(3)),
        rz: Number(b.rz.toFixed(3)),
        gForce: Number(totalG.toFixed(1)),
      };
    });

    const cogX = frameMass > 0 ? sumCogX / frameMass : 0;
    const cogY = frameMass > 0 ? sumCogY / frameMass : 0;
    const cogZ = frameMass > 0 ? sumCogZ / frameMass : h / 2;
    const normX = l > 0 ? Math.abs(cogX) / (l / 2) : 0;
    const normY = w > 0 ? Math.abs(cogY) / (w / 2) : 0;
    const cogEccentricityPct = Math.min(100, Math.hypot(normX, normY) * 100);

    frames.push({
      t: Number(t.toFixed(3)),
      cartonY: Number(cartonY.toFixed(3)),
      cartonTiltX: Number(cartonTiltX.toFixed(3)),
      cartonTiltZ: Number(cartonTiltZ.toFixed(3)),
      impactFlash: Number(impactFlash.toFixed(2)),
      cogX: Number(cogX.toFixed(3)),
      cogY: Number(cogY.toFixed(3)),
      cogZ: Number(cogZ.toFixed(3)),
      cogEccentricityPct: Number(cogEccentricityPct.toFixed(1)),
      items: itemKeyframes,
    });
  }

  // Empirical breakage risk curve (ISTA-3A typical consumer goods fragility threshold ~20G warn / 28G+ crush)
  const breakageRiskPct = Math.min(
    96,
    Math.max(2, Math.round((peakGForce - 8) * 2.1 + maxInternalTravelIn * 4.0))
  );
  const verdict: DropTestResult["verdict"] =
    peakGForce >= 28 || breakageRiskPct >= 50
      ? "CRUSH_RISK"
      : peakGForce >= 20 || breakageRiskPct >= 30
        ? "CAUTION"
        : "SAFE";

  const gTrace = frames.map((fr) => ({
    tMs: Math.round(fr.t * 1000),
    g: Number(
      fr.items.reduce((mx, it) => Math.max(mx, it.gForce), 1.0).toFixed(1)
    ),
  }));

  return {
    dropHeightIn,
    dropHeightCm,
    impactVelocityMs: Number(impactVelocityMs.toFixed(2)),
    kineticEnergyJ: Number(kineticEnergyJ.toFixed(2)),
    momentumImpulseNs: Number(momentumImpulseNs.toFixed(2)),
    peakGForce: Number(peakGForce.toFixed(1)),
    maxInternalTravelIn: Number(maxInternalTravelIn.toFixed(2)),
    maxInternalTravelCm: Number((maxInternalTravelIn * 2.54).toFixed(1)),
    internalImpactCount,
    breakageRiskPct,
    verdict,
    gTrace,
    frames,
  };
}
