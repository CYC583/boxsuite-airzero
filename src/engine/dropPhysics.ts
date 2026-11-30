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
  t: number; // seconds [0 .. 2.2]
  cartonY: number; // carton elevation above studio floor (inches)
  cartonTiltX: number; // radians
  cartonTiltZ: number; // radians
  impactFlash: number; // 0..1 intensity of floor/internal collision shockwave
  items: ItemDropKeyframe[];
}

export interface DropTestResult {
  dropHeightIn: number;
  impactVelocityMs: number;
  peakGForce: number;
  maxInternalTravelIn: number;
  internalImpactCount: number;
  breakageRiskPct: number;
  verdict: "SAFE" | "CAUTION" | "CRUSH_RISK";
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
 * Deterministic ISTA-3A 36-inch (91.4 cm) Rigid-Body Drop & Cavity Shock Simulator.
 *
 * Models carton free-fall, corner/flat floor impact rebound, and internal rigid-body
 * item travel inside the carton cavity. Larger empty-space cavities allow higher
 * internal acceleration, secondary wall/item collisions, and higher peak G-forces.
 */
export function simulateIstaDropTest(
  carton: PackedCarton,
  options?: { dropHeightIn?: number; airPillowsActive?: boolean }
): DropTestResult {
  const dropHeightIn = options?.dropHeightIn ?? 36; // ISTA-3A standard 3ft (91.4 cm)
  const dropHeightM = dropHeightIn * 0.0254;
  const gMs2 = 9.80665;
  const impactVelocityMs = Math.sqrt(2 * gMs2 * dropHeightM); // ~4.23 m/s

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

  let cartonY = 14.0; // Visual drop elevation in scaled inches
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

    // Integrate internal item rigid bodies inside carton cavity bounds
    const itemKeyframes: ItemDropKeyframe[] = bodies.map((b) => {
      // Internal gravity pulls items back down toward carton floor
      b.vz -= gInS2 * 0.35 * dt;
      b.dx += b.vx * dt;
      b.dy += b.vy * dt;
      b.dz += b.vz * dt;
      b.rx += b.vrx * dt;
      b.ry += b.vry * dt;
      b.rz += b.vrz * dt;

      let localG = 1.0;

      // Wall collision X
      if (b.dx > b.freeXPos) {
        const dv = Math.abs(b.vx);
        b.dx = b.freeXPos;
        b.vx = -b.vx * 0.48 * damping;
        if (dv > 3) {
          localG += dv * 0.42;
          internalImpactCount++;
          impactFlash = Math.max(impactFlash, 0.55);
        }
      } else if (b.dx < -b.freeXNeg) {
        const dv = Math.abs(b.vx);
        b.dx = -b.freeXNeg;
        b.vx = -b.vx * 0.48 * damping;
        if (dv > 3) {
          localG += dv * 0.42;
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
          localG += dv * 0.38;
          internalImpactCount++;
        }
      } else if (b.dy < -b.freeYNeg) {
        const dv = Math.abs(b.vy);
        b.dy = -b.freeYNeg;
        b.vy = -b.vy * 0.48 * damping;
        if (dv > 3) {
          localG += dv * 0.38;
          internalImpactCount++;
        }
      }

      // Ceiling & floor collision Z
      if (b.dz > b.freeZPos) {
        const dv = Math.abs(b.vz);
        b.dz = b.freeZPos;
        b.vz = -b.vz * 0.45 * damping;
        if (dv > 3) {
          localG += dv * 0.48;
          internalImpactCount++;
          impactFlash = Math.max(impactFlash, 0.65);
        }
      } else if (b.dz < 0) {
        const dv = Math.abs(b.vz);
        b.dz = 0;
        b.vz = -b.vz * 0.36 * damping;
        b.vx *= 0.78;
        b.vy *= 0.78;
        b.rx *= 0.74;
        b.rz *= 0.74;
        b.vrx *= 0.65;
        b.vrz *= 0.65;
        if (dv > 4) {
          localG += dv * 0.52;
          internalImpactCount++;
        }
      }

      // Air drag & angular friction
      b.vx *= 0.96;
      b.vy *= 0.96;
      b.vrx *= 0.9;
      b.vry *= 0.9;
      b.vrz *= 0.9;

      // Clamp tilt when tightly constrained
      const maxTilt = Math.min(0.45, emptyRatio * 0.58);
      b.rx = Math.max(-maxTilt, Math.min(maxTilt, b.rx));
      b.rz = Math.max(-maxTilt, Math.min(maxTilt, b.rz));

      const travel = Math.hypot(b.dx, b.dy, b.dz);
      if (travel > maxInternalTravelIn) maxInternalTravelIn = travel;

      // Baseline floor deceleration shock + secondary cavity slap
      const baseShockG =
        bounceCount === 1 && impactFlash > 0.4
          ? 5.5 + Math.pow(emptyRatio, 1.65) * 48 * damping
          : 0;
      const totalG = localG + baseShockG;
      if (totalG > peakGForce) peakGForce = totalG;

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

    frames.push({
      t: Number(t.toFixed(3)),
      cartonY: Number(cartonY.toFixed(3)),
      cartonTiltX: Number(cartonTiltX.toFixed(3)),
      cartonTiltZ: Number(cartonTiltZ.toFixed(3)),
      impactFlash: Number(impactFlash.toFixed(2)),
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

  return {
    dropHeightIn,
    impactVelocityMs: Number(impactVelocityMs.toFixed(2)),
    peakGForce: Number(peakGForce.toFixed(1)),
    maxInternalTravelIn: Number(maxInternalTravelIn.toFixed(2)),
    internalImpactCount,
    breakageRiskPct,
    verdict,
    frames,
  };
}
