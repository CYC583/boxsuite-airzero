"use client";

import { usePrefersReducedMotion } from "@/lib/motion";
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  OrbitControls,
  Edges,
  Environment,
  Line,
} from "@react-three/drei";
import * as THREE from "three";
import { PackedCarton, PlacedItem } from "@/engine/types";
import { STUDIO_ITEM_PALETTE } from "@/components/studioPalette";
import {
  computeCenterOfGravity,
  simulateDropVisualization,
  DropTestResult,
  CenterOfGravityReport,
} from "@/engine/dropPhysics";

/**
 * A DOM label pinned to a point in the 3D scene (used instead of drei's Html component). drei closes
 * the label's own React root synchronously while the page is unmounting the canvas; React then
 * flushes the page root re-entrantly and throws "removeChild: not a child" when Step 1 is left
 * for the second time. Here the label's root is closed after the commit that removed it.
 */
function StageHtml({
  position,
  children,
}: {
  position: [number, number, number];
  children: React.ReactNode;
}) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const anchor = useRef<THREE.Group>(null);
  const elRef = useRef<HTMLDivElement | null>(null);
  const rootRef = useRef<Root | null>(null);
  const last = useRef<[number, number]>([NaN, NaN]);
  const world = useMemo(() => new THREE.Vector3(), []);

  useLayoutEffect(() => {
    const target = gl.domElement.parentNode;
    if (!target) return;
    // A fresh element per mount: the previous root is closed a tick later, and React refuses a
    // second root on a container that still has one
    const el = document.createElement("div");
    const root = createRoot(el);
    elRef.current = el;
    rootRef.current = root;
    last.current = [NaN, NaN];
    // Hidden until the first frame has placed it; under the floating cards (z-10)
    el.style.cssText = "position:absolute;top:0;left:0;pointer-events:none;z-index:5;visibility:hidden;";
    target.appendChild(el);
    return () => {
      rootRef.current = null;
      elRef.current = null;
      el.remove();
      setTimeout(() => root.unmount(), 0);
    };
  }, [gl]);

  useLayoutEffect(() => {
    rootRef.current?.render(
      <div style={{ position: "absolute", transform: "translate3d(-50%,-50%,0)", pointerEvents: "none" }}>
        {children}
      </div>
    );
  });

  useFrame(() => {
    const el = elRef.current;
    if (!anchor.current || !el) return;
    anchor.current.getWorldPosition(world);
    world.project(camera);
    const x = (world.x * 0.5 + 0.5) * size.width;
    const y = (-world.y * 0.5 + 0.5) * size.height;
    // `last` starts as NaN, and NaN compares false, so the first frame is tested on its own
    if (Number.isNaN(last.current[0]) || Math.abs(x - last.current[0]) > 0.05 || Math.abs(y - last.current[1]) > 0.05) {
      el.style.transform = `translate3d(${x}px,${y}px,0)`;
      last.current = [x, y];
    }
    // z >= 1 after projection: the point is behind the camera
    el.style.visibility = world.z < 1 ? "visible" : "hidden";
  });

  return <group ref={anchor} position={position} />;
}

interface UnifiedStudio3DProps {
  /** Show per-carton shipping cost (false in EU mode; context does not cross the Canvas root) */
  showMoney?: boolean;
  baselineCarton: PackedCarton;
  optimizedCarton: PackedCarton;
  showVoidFill: boolean;
  xrayMode: boolean;
  flapsOpen: boolean;
  showCogStress?: boolean;
  dropTrigger?: number;
  dropHeightIn?: number;
  animSeed: number;
  visibleStepCount: number;
  highlightedIndex: number | null;
  isZh: boolean;
}

export { STUDIO_ITEM_PALETTE };

function useKraftTexture() {
  return useMemo(() => {
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.fillStyle = "#CFA172";
    ctx.fillRect(0, 0, 512, 512);

    for (let y = 0; y < 512; y += 6) {
      ctx.fillStyle =
        y % 12 === 0 ? "rgba(139, 90, 43, 0.06)" : "rgba(255, 255, 255, 0.04)";
      ctx.fillRect(0, y, 512, 3);
    }

    for (let i = 0; i < 650; i++) {
      const rx = (i * 197) % 512;
      const ry = (i * 353) % 512;
      ctx.fillStyle = "rgba(92, 58, 28, 0.08)";
      ctx.fillRect(rx, ry, 3, 1.5);
    }

    // Shipping barcode sticker
    ctx.fillStyle = "#F8FAFC";
    ctx.fillRect(320, 48, 150, 108);
    ctx.strokeStyle = "#CBD5E1";
    ctx.lineWidth = 2;
    ctx.strokeRect(320, 48, 150, 108);
    ctx.fillStyle = "#0F172A";
    ctx.fillRect(332, 60, 126, 12);
    for (let x = 334; x < 454; x += 6) {
      ctx.fillStyle = "#0F172A";
      ctx.fillRect(x, 86, x % 12 === 0 ? 3 : 1.5, 46);
    }

    ctx.fillStyle = "rgba(181, 134, 84, 0.42)";
    ctx.fillRect(0, 0, 512, 22);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }, []);
}

function useItemBadgeTexture(stepNumber: number, baseColor: string) {
  return useMemo(() => {
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle packaging seam line
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, 236, 236);

    // Corner SKU index badge
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.beginPath();
    ctx.roundRect(22, 22, 64, 42, 8);
    ctx.fill();

    ctx.fillStyle = "#0F172A";
    ctx.font = "bold 24px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`#${stepNumber}`, 54, 44);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, [stepNumber, baseColor]);
}

function CadDimensionRulers({
  l,
  w,
  h,
  accentHex,
  metric = false,
}: {
  l: number;
  w: number;
  h: number;
  accentHex: string;
  /** EU mode: label in mm instead of inches */
  metric?: boolean;
}) {
  const pad = 0.65;
  return (
    <group>
      {/* Length ruler along front-bottom X */}
      <Line
        points={[
          [-l / 2, 0.06, w / 2 + pad],
          [l / 2, 0.06, w / 2 + pad],
        ]}
        color={accentHex}
        lineWidth={1.2}
        dashed
        dashSize={0.35}
        gapSize={0.22}
      />
      {/* Height ruler along right-front Y */}
      <Line
        points={[
          [l / 2 + pad, 0, w / 2],
          [l / 2 + pad, h, w / 2],
        ]}
        color={accentHex}
        lineWidth={1.2}
        dashed
        dashSize={0.35}
        gapSize={0.22}
      />
      {/* Compact Dimension Readout at Right Corner */}
      <StageHtml position={[l / 2 + pad + 0.45, h / 2, w / 2]}>
        <div className="whitespace-nowrap rounded border border-hairline/80 bg-sheet/92 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate shadow-xs">
          {metric
            ? `${Math.round(l * 25.4)}×${Math.round(w * 25.4)}×${Math.round(h * 25.4)} mm`
            : <>{Math.round(l * 100) / 100}×{Math.round(w * 100) / 100}×{Math.round(h * 100) / 100}&quot;</>}
        </div>
      </StageHtml>
    </group>
  );
}

function StudioProductBox({
  item,
  index,
  boxL,
  boxW,
  boxH,
  animSeed,
  isHighlighted,
  isDimmed,
  dropSim,
  dropElapsedRef,
  dropActiveRef,
}: {
  item: PlacedItem;
  index: number;
  boxL: number;
  boxW: number;
  boxH: number;
  animSeed: number;
  isHighlighted: boolean;
  isDimmed: boolean;
  dropSim: DropTestResult;
  dropElapsedRef: React.MutableRefObject<number>;
  dropActiveRef: React.MutableRefObject<boolean>;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const startRef = useRef<number | null>(null);
  const seedRef = useRef<number>(animSeed);
  const reducedMotion = usePrefersReducedMotion();

  if (seedRef.current !== animSeed) {
    seedRef.current = animSeed;
    startRef.current = null;
  }

  const targetX = item.x + item.dx / 2 - boxL / 2;
  const targetY = item.z + item.dz / 2;
  const targetZ = item.y + item.dy / 2 - boxW / 2;

  const isDiag = item.rotationDeg > 0;
  const meshW = isDiag ? item.origLIn : item.dx;
  const meshH = isDiag ? item.origHIn : item.dz;
  const meshD = isDiag ? item.origWIn : item.dy;
  const rotY = isDiag ? -(item.rotationDeg * Math.PI) / 180 : 0;

  useFrame(({ clock }) => {
    if (!groupRef.current) return;
    if (startRef.current === null) {
      startRef.current = clock.getElapsedTime();
    }
    const elapsed = clock.getElapsedTime() - startRef.current;
    const delay = index * 0.16;
    // Less motion requested: items start in place instead of dropping in one by one
    const rawT = reducedMotion ? 1 : Math.max(0, Math.min(1, (elapsed - delay) / 0.52));
    const ease = 1 - Math.pow(1 - rawT, 3);
    const introDrop = (1 - ease) * (boxH * 0.9 + 3.2);

    let dX = 0;
    let dY = 0;
    let dZ = 0;
    let rX = 0;
    let rY = rotY * ease;
    let rZ = 0;

    if (dropActiveRef.current && dropSim.frames.length > 0) {
      const fIdx = Math.min(
        dropSim.frames.length - 1,
        Math.floor(dropElapsedRef.current / 0.02)
      );
      const kf = dropSim.frames[fIdx]?.items[index];
      if (kf) {
        dX = kf.dx;
        dY = kf.dz; // Z in engine = Y up in Three.js
        dZ = kf.dy; // Y in engine = Z depth in Three.js
        rX = kf.rx;
        rY = rotY + kf.ry;
        rZ = kf.rz;
      }
    }

    groupRef.current.position.set(
      targetX + dX,
      targetY + introDrop + dY,
      targetZ + dZ
    );
    groupRef.current.rotation.set(rX, rY, rZ);
    const sc = 0.88 + 0.12 * ease;
    groupRef.current.scale.setScalar(isHighlighted ? sc * 1.03 : sc);
  });

  const color = STUDIO_ITEM_PALETTE[index % STUDIO_ITEM_PALETTE.length];
  const badgeTex = useItemBadgeTexture(item.stepOrder, color);

  return (
    <group ref={groupRef} position={[targetX, targetY, targetZ]}>
      <mesh castShadow receiveShadow>
        <boxGeometry
          args={[
            Math.max(0.2, meshW - 0.1),
            Math.max(0.2, meshH - 0.1),
            Math.max(0.2, meshD - 0.1),
          ]}
        />
        <meshStandardMaterial
          map={badgeTex ?? undefined}
          color={badgeTex ? "#FFFFFF" : color}
          roughness={0.32}
          metalness={0.1}
          transparent={isDimmed}
          opacity={isDimmed ? 0.22 : 1}
          emissive={isHighlighted ? color : "#000000"}
          emissiveIntensity={isHighlighted ? 0.25 : 0}
        />
        <Edges color={isHighlighted ? "#0F172A" : "#FFFFFF"} threshold={15} />
      </mesh>
    </group>
  );
}

function HingedTopFlaps({
  l,
  w,
  h,
  flapsOpen,
  kraftTex,
  xrayMode,
}: {
  l: number;
  w: number;
  h: number;
  flapsOpen: boolean;
  kraftTex: THREE.CanvasTexture | null;
  xrayMode: boolean;
}) {
  const frontFlapRef = useRef<THREE.Group>(null);
  const backFlapRef = useRef<THREE.Group>(null);
  const flapDepth = w * 0.48;
  const thick = 0.12;

  useFrame((_, delta) => {
    const targetAngle = flapsOpen ? Math.PI * 0.62 : 0;
    const speed = Math.min(1, delta * 7);
    if (frontFlapRef.current) {
      frontFlapRef.current.rotation.x +=
        (targetAngle - frontFlapRef.current.rotation.x) * speed;
    }
    if (backFlapRef.current) {
      backFlapRef.current.rotation.x +=
        (-targetAngle - backFlapRef.current.rotation.x) * speed;
    }
  });

  const matOpacity = xrayMode ? 0.22 : 0.88;

  return (
    <group>
      <group ref={frontFlapRef} position={[0, h, w / 2]}>
        <mesh position={[0, 0, -flapDepth / 2]} castShadow>
          <boxGeometry args={[l - 0.1, thick, flapDepth]} />
          <meshStandardMaterial
            map={kraftTex ?? undefined}
            color="#D2A679"
            roughness={0.85}
            transparent={xrayMode}
            opacity={matOpacity}
            depthWrite={!xrayMode}
          />
        </mesh>
      </group>
      <group ref={backFlapRef} position={[0, h, -w / 2]}>
        <mesh position={[0, 0, flapDepth / 2]} castShadow>
          <boxGeometry args={[l - 0.1, thick, flapDepth]} />
          <meshStandardMaterial
            map={kraftTex ?? undefined}
            color="#D2A679"
            roughness={0.85}
            transparent={xrayMode}
            opacity={matOpacity}
            depthWrite={!xrayMode}
          />
        </mesh>
      </group>
    </group>
  );
}

interface AirPillowSpec {
  pos: [number, number, number];
  size: [number, number, number];
  rotY: number;
}

function computeAirPillows(
  l: number,
  w: number,
  h: number,
  items: PlacedItem[],
  emptyRatio: number
): AirPillowSpec[] {
  if (emptyRatio < 0.08) return [];

  // Target realistic LDPE air pillow dimensions (~3.5" x 2.0" x 3.0")
  const cols = Math.min(4, Math.max(2, Math.round(l / 3.6)));
  const rows = Math.min(3, Math.max(2, Math.round(w / 3.4)));
  const layers = Math.min(4, Math.max(1, Math.round(h / 2.2)));

  const margin = 0.25;
  const cellL = (l - margin * 2) / cols;
  const cellW = (w - margin * 2) / rows;
  const cellH = (h - margin * 2) / layers;

  const pillows: AirPillowSpec[] = [];

  for (let iy = 0; iy < layers; iy++) {
    for (let ix = 0; ix < cols; ix++) {
      for (let iz = 0; iz < rows; iz++) {
        // Cell bounds in carton-origin coordinates: x in [0, l], y in [0, w], z in [0, h]
        const x0 = margin + ix * cellL;
        const x1 = x0 + cellL;
        const y0 = margin + iz * cellW;
        const y1 = y0 + cellW;
        const z0 = margin + iy * cellH;
        const z1 = z0 + cellH;

        const pad = 0.12;
        const collides = items.some((it) => {
          const overlapX = x0 + pad < it.x + it.dx && x1 - pad > it.x;
          const overlapY = y0 + pad < it.y + it.dy && y1 - pad > it.y;
          const overlapZ = z0 + pad < it.z + it.dz && z1 - pad > it.z;
          return overlapX && overlapY && overlapZ;
        });

        if (!collides) {
          const cx = (x0 + x1) / 2 - l / 2;
          const cy = (z0 + z1) / 2;
          const cz = (y0 + y1) / 2 - w / 2;
          const seed = (ix * 7 + iz * 13 + iy * 19) % 5;
          pillows.push({
            pos: [cx, cy, cz],
            size: [cellL * 0.45, cellH * 0.42, cellW * 0.45],
            rotY: (seed - 2) * 0.08,
          });
        }
      }
    }
  }

  // Cap for visual clarity & 60fps
  return pillows.slice(0, 32);
}

function AirPillowsLayer({
  pillows,
}: {
  pillows: AirPillowSpec[];
}) {
  const groupRef = useRef<THREE.Group>(null);
  const progressRef = useRef<number>(0);
  const reducedMotion = usePrefersReducedMotion();

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    if (progressRef.current < 1) {
      progressRef.current = reducedMotion ? 1 : Math.min(1, progressRef.current + delta * 4.5);
      const t = progressRef.current;
      // Subtle spring pop-in
      const ease = 1 - Math.pow(1 - t, 3);
      groupRef.current.scale.setScalar(0.82 + 0.18 * ease);
    }
  });

  if (pillows.length === 0) return null;

  return (
    <group ref={groupRef}>
      {pillows.map((p, i) => (
        <group key={i} position={p.pos} rotation={[0, p.rotY, 0]}>
          {/* Inflated translucent LDPE air cushion */}
          <mesh scale={p.size} renderOrder={4}>
            <sphereGeometry args={[1, 20, 14]} />
            <meshPhysicalMaterial
              color="#38BDF8"
              emissive="#0284C7"
              emissiveIntensity={0.08}
              transparent
              opacity={0.56}
              roughness={0.1}
              metalness={0.05}
              clearcoat={1}
              clearcoatRoughness={0.08}
              depthWrite={false}
            />
          </mesh>
          {/* Heat-sealed plastic seam flange around pillow waist */}
          <mesh renderOrder={5}>
            <boxGeometry
              args={[p.size[0] * 1.96, 0.04, p.size[2] * 1.96]}
            />
            <meshBasicMaterial
              color="#E0F2FE"
              transparent
              opacity={0.52}
              depthWrite={false}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function CogStressOverlay({
  cog,
  l,
  w,
  h,
  dropSim,
  dropElapsedRef,
  dropActiveRef,
  isZh,
}: {
  cog: CenterOfGravityReport;
  l: number;
  w: number;
  h: number;
  dropSim: DropTestResult;
  dropElapsedRef: React.MutableRefObject<number>;
  dropActiveRef: React.MutableRefObject<boolean>;
  isZh: boolean;
}) {
  const accent = cog.tippingRisk ? "#E11D48" : "#059669";
  const ringR = Math.min(l, w) * 0.24;

  const sphereRef = useRef<THREE.Mesh>(null);
  const plumbRef = useRef<THREE.Mesh>(null);
  const floorDotRef = useRef<THREE.Mesh>(null);

  useFrame(() => {
    let cx = cog.cogOffsetXIn;
    let cy = cog.cogOffsetYIn;
    let cz = cog.cogHeightZIn;

    if (dropActiveRef.current && dropSim.frames.length > 0) {
      const fIdx = Math.min(
        dropSim.frames.length - 1,
        Math.floor(dropElapsedRef.current / 0.02)
      );
      const fr = dropSim.frames[fIdx];
      if (fr) {
        cx = fr.cogX;
        cy = fr.cogY;
        cz = fr.cogZ;
      }
    }

    if (sphereRef.current) {
      sphereRef.current.position.set(cx, cz, cy);
    }
    if (plumbRef.current) {
      const len = Math.max(0.1, cz - 0.14);
      plumbRef.current.position.set(cx, 0.14 + len / 2, cy);
      plumbRef.current.scale.set(1, len, 1);
    }
    if (floorDotRef.current) {
      floorDotRef.current.position.set(cx, 0.17, cy);
    }
  });

  return (
    <group>
      {/* Glowing Live 3D Center-of-Gravity Sphere (moves dynamically during Drop Test!) */}
      <mesh
        ref={sphereRef}
        position={[cog.cogOffsetXIn, cog.cogHeightZIn, cog.cogOffsetYIn]}
        renderOrder={12}
      >
        <sphereGeometry args={[0.62, 20, 20]} />
        <meshStandardMaterial
          color={accent}
          emissive={accent}
          emissiveIntensity={0.7}
          roughness={0.2}
        />
      </mesh>

      {/* Live Vertical Plumb-Line Cylinder from CoG straight down to carton floor */}
      <mesh
        ref={plumbRef}
        position={[cog.cogOffsetXIn, cog.cogHeightZIn / 2, cog.cogOffsetYIn]}
        renderOrder={11}
      >
        <cylinderGeometry args={[0.07, 0.07, 1, 8]} />
        <meshBasicMaterial color={accent} transparent opacity={0.85} />
      </mesh>

      {/* Live Floor Projection Dot */}
      <mesh
        ref={floorDotRef}
        position={[cog.cogOffsetXIn, 0.17, cog.cogOffsetYIn]}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={12}
      >
        <circleGeometry args={[0.38, 20]} />
        <meshBasicMaterial color={accent} side={THREE.DoubleSide} />
      </mesh>

      {/* Floor Balance Target Ring centered at geometric center (0,0) */}
      <mesh position={[0, 0.15, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={11}>
        <ringGeometry args={[ringR * 0.82, ringR, 36]} />
        <meshBasicMaterial color={accent} transparent opacity={0.6} side={THREE.DoubleSide} />
      </mesh>

      {/* Unmistakable CoG + BCT Telemetry Pill cleanly above carton top */}
      <StageHtml position={[0, h + 1.35, 0]}>
        <div
          className={`whitespace-nowrap rounded-full border px-2.5 py-0.5 font-mono text-xs font-bold shadow-sm ${
            cog.tippingRisk
              ? "border-coral-border bg-coral-soft/95 text-coral"
              : "border-sage-border bg-sage-soft/95 text-sage"
          }`}
        >
          {isZh
            ? `${cog.tippingRisk ? "重心偏移" : "重心穩定"} ${cog.eccentricityPct.toFixed(0)}% · 抗壓 ${cog.bctSafetyRatio}×`
            : `CoG ${cog.tippingRisk ? "OFF-CENTER" : "BALANCED"} ${cog.eccentricityPct.toFixed(0)}% · BCT ${cog.bctSafetyRatio}×`}
        </div>
      </StageHtml>
    </group>
  );
}

function SingleCartonAssembly({
  carton,
  offsetX,
  offsetZ = 0,
  scale,
  variant,
  kraftTex,
  showVoidFill,
  xrayMode,
  flapsOpen,
  showCogStress,
  dropTrigger,
  dropHeightIn,
  animSeed,
  visibleStepCount,
  highlightedIndex,
  isZh,
  showMoney = true,
}: {
  showMoney?: boolean;
  carton: PackedCarton;
  offsetX: number;
  offsetZ?: number;
  scale: number;
  variant: "baseline" | "optimized";
  kraftTex: THREE.CanvasTexture | null;
  showVoidFill: boolean;
  xrayMode: boolean;
  flapsOpen: boolean;
  showCogStress: boolean;
  dropTrigger: number;
  dropHeightIn: number;
  animSeed: number;
  visibleStepCount: number;
  highlightedIndex: number | null;
  isZh: boolean;
}) {
  const { l, w, h } = carton.effectiveInnerDims;
  const origH = carton.boxSpec.innerDims.h;
  const accentHex = variant === "baseline" ? "#E11D48" : "#059669";
  const shown = carton.placements.filter((p) => p.stepOrder <= visibleStepCount);

  const pillows = useMemo(
    () =>
      computeAirPillows(l, w, h, shown, carton.voidFill.emptySpaceRatio),
    [l, w, h, shown, carton.voidFill.emptySpaceRatio]
  );

  const cog = useMemo(() => computeCenterOfGravity(carton), [carton]);
  const dropSim = useMemo(
    () =>
      simulateDropVisualization(carton, {
        dropHeightIn,
        airPillowsActive: showVoidFill,
      }),
    [carton, dropHeightIn, showVoidFill]
  );

  const assemblyRef = useRef<THREE.Group>(null);
  const shockRingRef = useRef<THREE.Mesh>(null);
  const dropElapsedRef = useRef<number>(0);
  const dropActiveRef = useRef<boolean>(false);
  const lastTriggerRef = useRef<number>(dropTrigger);

  if (lastTriggerRef.current !== dropTrigger) {
    lastTriggerRef.current = dropTrigger;
    dropElapsedRef.current = 0;
    dropActiveRef.current = dropTrigger > 0;
  }

  useFrame((_, delta) => {
    if (!assemblyRef.current) return;
    if (!dropActiveRef.current) {
      assemblyRef.current.position.set(offsetX, 0, offsetZ);
      assemblyRef.current.rotation.set(0, 0, 0);
      if (shockRingRef.current) shockRingRef.current.visible = false;
      return;
    }

    dropElapsedRef.current += Math.min(0.05, delta);
    const maxTime = (dropSim.frames.length - 1) * 0.02;
    if (dropElapsedRef.current > maxTime + 0.5) {
      dropActiveRef.current = false;
      assemblyRef.current.position.set(offsetX, 0, offsetZ);
      assemblyRef.current.rotation.set(0, 0, 0);
      if (shockRingRef.current) shockRingRef.current.visible = false;
      return;
    }

    const fIdx = Math.min(
      dropSim.frames.length - 1,
      Math.floor(dropElapsedRef.current / 0.02)
    );
    const frame = dropSim.frames[fIdx];
    assemblyRef.current.position.set(offsetX, frame.cartonY * scale, offsetZ);
    assemblyRef.current.rotation.set(frame.cartonTiltX, 0, frame.cartonTiltZ);

    if (shockRingRef.current) {
      if (frame.impactFlash > 0.15) {
        shockRingRef.current.visible = true;
        const pulse = 1 + (1 - frame.impactFlash) * 1.4;
        shockRingRef.current.scale.set(pulse, pulse, 1);
        const mat = shockRingRef.current.material as THREE.MeshBasicMaterial;
        mat.opacity = frame.impactFlash * 0.72;
      } else {
        shockRingRef.current.visible = false;
      }
    }
  });

  const shellOpacity = xrayMode || showCogStress ? 0.18 : showVoidFill ? 0.36 : 0.54;
  const shockColor =
    dropSim.verdict === "CRUSH_RISK"
      ? "#E11D48"
      : dropSim.verdict === "CAUTION"
        ? "#D97706"
        : "#059669";

  return (
    <group>
      {/* Floor Impact Shockwave Ring (visible during the drop illustration) */}
      <mesh
        ref={shockRingRef}
        position={[offsetX, 0.04, offsetZ]}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
      >
        <ringGeometry args={[2.2, 3.1, 48]} />
        <meshBasicMaterial
          color={shockColor}
          transparent
          opacity={0.65}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>

      <group ref={assemblyRef} position={[offsetX, 0, offsetZ]} scale={[scale, scale, scale]}>
        {/* Solid Carton Floor */}
        <mesh position={[0, 0.05, 0]} receiveShadow renderOrder={0}>
          <boxGeometry args={[l, 0.1, w]} />
          <meshStandardMaterial color="#B88A5A" roughness={0.92} />
        </mesh>

        {/* Carton Outer Shell (depthWrite=false so interior items & air pillows are never occluded) */}
        <mesh position={[0, h / 2, 0]} castShadow receiveShadow renderOrder={10}>
          <boxGeometry args={[l, h, w]} />
          <meshStandardMaterial
            map={kraftTex ?? undefined}
            color="#CFA172"
            transparent
            opacity={shellOpacity}
            roughness={0.86}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
          <Edges color={accentHex} threshold={15} />
        </mesh>

        {/* 3D CAD Dimension Rulers */}
        {/* showMoney is false only in EU mode, which also uses metric labels */}
        <CadDimensionRulers l={l} w={w} h={h} accentHex={accentHex} metric={!showMoney} />

        {/* Hinged Top Flaps */}
        <HingedTopFlaps
          l={l}
          w={w}
          h={h}
          flapsOpen={flapsOpen}
          kraftTex={kraftTex}
          xrayMode={xrayMode || showCogStress}
        />

        {/* Multi-Depth Cut-Down Ghost Height */}
        {carton.wasCutDown && origH > h + 0.1 && (
          <mesh position={[0, h + (origH - h) / 2, 0]}>
            <boxGeometry args={[l, origH - h, w]} />
            <meshStandardMaterial
              color="#059669"
              transparent
              opacity={0.05}
              depthWrite={false}
            />
            <Edges color="#94A3B8" threshold={15} />
          </mesh>
        )}

        {/* Packed Items with Numbered Badges + Drop Physics */}
        {shown.map((item, idx) => (
          <StudioProductBox
            key={`${item.sku}-${idx}`}
            item={item}
            index={idx}
            boxL={l}
            boxW={w}
            boxH={h}
            animSeed={animSeed}
            isHighlighted={highlightedIndex === idx}
            isDimmed={highlightedIndex !== null && highlightedIndex !== idx}
            dropSim={dropSim}
            dropElapsedRef={dropElapsedRef}
            dropActiveRef={dropActiveRef}
          />
        ))}

        {/* Air Pillows (Headspace + Side Voids) */}
        {showVoidFill && visibleStepCount >= carton.placements.length && (
          <AirPillowsLayer key={`${carton.boxSpec.id}-${pillows.length}`} pillows={pillows} />
        )}

        {/* 3D Center-of-Gravity & McKee Crush Stress Overlay */}
        {showCogStress && (
          <CogStressOverlay
            cog={cog}
            l={l}
            w={w}
            h={h}
            dropSim={dropSim}
            dropElapsedRef={dropElapsedRef}
            dropActiveRef={dropActiveRef}
            isZh={isZh}
          />
        )}

        {/* Floating Floor Callout Pill */}
        <StageHtml position={[0, -0.65, w / 2 + 1.35]}>
          <div className="whitespace-nowrap rounded-full border border-hairline bg-sheet/95 px-2.5 py-0.5 font-mono text-xs font-semibold shadow-sm backdrop-blur-xs">
            <span
              className={variant === "baseline" ? "text-coral" : "text-sage"}
            >
              {variant === "baseline"
                ? isZh
                  ? "公版箱"
                  : "CURRENT"
                : isZh
                  ? "最佳化"
                  : "BOXSUITE"}
            </span>
            <span className="mx-1 text-hairline-strong">|</span>
            <span className="text-ink">
              {(carton.voidFill.emptySpaceRatio * 100).toFixed(0)}%{" "}
              {isZh ? "空氣" : "air"}
            </span>
            {dropTrigger > 0 ? (
              <>
                <span className="mx-1 text-hairline-strong">|</span>
                <span
                  className={
                    dropSim.verdict === "CRUSH_RISK"
                      ? "text-coral"
                      : dropSim.verdict === "CAUTION"
                        ? "text-amber-600" // Tailwind palette; there is no bare "amber" token
                        : "text-sage"
                  }
                >
                  {dropSim.peakGForce}G{" "}
                  {dropSim.verdict === "CRUSH_RISK"
                    ? isZh
                      ? "易碎風險"
                      : "crush risk"
                    : dropSim.verdict === "CAUTION"
                      ? isZh
                        ? "警戒"
                        : "WARN"
                      : isZh
                        ? "安全"
                        : "SAFE"}
                </span>
              </>
            ) : (
              showVoidFill && (
                // Hidden on phones so both carton labels fit side by side
                <span className="hidden sm:inline">
                  <span className="mx-1 text-hairline-strong">|</span>
                  <span className="text-cobalt">
                    {pillows.length} {isZh ? "顆" : "pillows"}
                  </span>
                </span>
              )
            )}
            {showMoney && (
              <>
                <span className="mx-1 text-hairline-strong">|</span>
                <span className="text-ink">
                  ${carton.carrier.totalShippingUsd.toFixed(2)}
                </span>
              </>
            )}
          </div>
        </StageHtml>
      </group>
    </group>
  );
}

function ResponsiveStudioCamera({ totalSpanX, aimX }: { totalSpanX: number; aimX: number }) {
  const { camera, size } = useThree();

  useEffect(() => {
    const aspect = Math.max(0.3, size.width / Math.max(1, size.height));
    const vFovRad = (34 * Math.PI) / 180;
    const hFovHalfTan = Math.tan(vFovRad / 2) * aspect;
    // Fit both cartons plus their floor labels and dimension rulers (wider than the boxes)
    // on narrow phone screens too; wide screens keep the closer framing.
    const neededZ = (totalSpanX * 0.82) / hFovHalfTan;
    const targetZ = Math.max(21.5, Math.min(aspect < 1 ? 90 : 36, neededZ));
    const targetY = targetZ * 0.44;

    camera.position.set(aimX, targetY, targetZ);
    // On narrow screens aim a little higher so the stacked cartons sit below the floating
    // "Inspect, Rates & Edit" button instead of underneath it
    camera.lookAt(aimX, aspect < 1 ? 5 : 1.8, 0);
    camera.updateProjectionMatrix();
  }, [camera, size.width, size.height, totalSpanX, aimX]);

  return null;
}

export function UnifiedStudio3D(props: UnifiedStudio3DProps) {
  const kraftTex = useKraftTexture();

  // Phones are too narrow for two cartons side by side: place them back-to-front instead
  // (current box behind, BoxSuite box in front) so both stay large and their labels don't collide.
  const [narrow, setNarrow] = useState(false);
  // Wide screens: the story card covers the left third, so aim the camera left of center
  // and the two cartons sit in the open space to its right
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const mqWide = window.matchMedia("(min-width: 1024px)");
    const update = () => {
      setNarrow(mq.matches);
      setWide(mqWide.matches);
    };
    update();
    mq.addEventListener("change", update);
    mqWide.addEventListener("change", update);
    return () => {
      mq.removeEventListener("change", update);
      mqWide.removeEventListener("change", update);
    };
  }, []);

  const maxDim = Math.max(
    props.baselineCarton.effectiveInnerDims.l,
    props.baselineCarton.effectiveInnerDims.w,
    props.baselineCarton.effectiveInnerDims.h,
    props.optimizedCarton.effectiveInnerDims.l,
    12
  );
  const scale = 5.6 / maxDim;
  const baseHalfL = (props.baselineCarton.effectiveInnerDims.l * scale) / 2;
  const optHalfL = (props.optimizedCarton.effectiveInnerDims.l * scale) / 2;
  const gap = 2.8;
  const leftX = -(baseHalfL + gap / 2);
  const rightX = optHalfL + gap / 2;
  const sideBySideSpanX = baseHalfL * 2 + optHalfL * 2 + gap;
  const maxHalfW =
    (Math.max(
      props.baselineCarton.effectiveInnerDims.w,
      props.optimizedCarton.effectiveInnerDims.w
    ) *
      scale) /
    2;
  const stackZ = maxHalfW + 2.6;
  // Stacked: the widest thing on screen is one carton plus its floor label (~5 units)
  const totalSpanX = narrow ? Math.max(baseHalfL, optHalfL) * 2 + 3.2 : sideBySideSpanX;
  const aimX = wide && !narrow ? -sideBySideSpanX * 0.2 : 0;

  return (
    <div className="h-full w-full">
      <Canvas
        shadows
        camera={{ position: [0, 10.0, 23.0], fov: 34 }}
        dpr={[1, 2]}
        gl={{ antialias: true, alpha: false }}
      >
        <ResponsiveStudioCamera totalSpanX={totalSpanX * (wide && !narrow ? 1.35 : 1)} aimX={aimX} />
        <color attach="background" args={["#EEF1F5"]} />
        <fog attach="fog" args={["#EEF1F5", narrow ? 90 : 40, narrow ? 160 : 74]} />
        <ambientLight intensity={0.62} />
        <directionalLight
          position={[12, 18, 12]}
          intensity={1.15}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-radius={6}
          shadow-camera-left={-24}
          shadow-camera-right={24}
          shadow-camera-top={24}
          shadow-camera-bottom={-24}
        />
        <directionalLight position={[-12, 10, -8]} intensity={0.4} />
        {/* Same-origin HDR (Poly Haven "Studio Small 03", CC0) instead of drei's "studio"
            preset, which fetches the 1024×512 file (1.7 MB) from a third-party CDN at runtime.
            Box-filtered to 256×128 (107 KB): the scene blocks on this file, and a full-page
            screenshot differs from the 1k original by at most 6/255 per channel.
            No inner <Suspense> here: one around <Environment> made React throw
            "removeChild … not a child" when Step 1 unmounted (caught by the e2e smoke test). */}
        <Environment files="/hdri/studio_small_03_256.hdr" />

        {/* Invisible floor that only shows the cartons' own shadows. ContactShadows rendered its
            whole 34-unit plane as a flat grey slab across the stage. */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
          <planeGeometry args={[120, 120]} />
          <shadowMaterial transparent opacity={0.12} />
        </mesh>

        <SingleCartonAssembly
          carton={props.baselineCarton}
          offsetX={narrow ? 0 : leftX}
          offsetZ={narrow ? -stackZ : 0}
          scale={scale}
          variant="baseline"
          kraftTex={kraftTex}
          showVoidFill={props.showVoidFill}
          xrayMode={props.xrayMode}
          flapsOpen={props.flapsOpen}
          showCogStress={props.showCogStress ?? false}
          dropTrigger={props.dropTrigger ?? 0}
          dropHeightIn={props.dropHeightIn ?? 36}
          animSeed={props.animSeed}
          visibleStepCount={props.visibleStepCount}
          highlightedIndex={props.highlightedIndex}
          isZh={props.isZh}
          showMoney={props.showMoney ?? true}
        />

        <SingleCartonAssembly
          carton={props.optimizedCarton}
          offsetX={narrow ? 0 : rightX}
          offsetZ={narrow ? stackZ : 0}
          scale={scale}
          variant="optimized"
          kraftTex={kraftTex}
          showVoidFill={props.showVoidFill}
          xrayMode={props.xrayMode}
          flapsOpen={props.flapsOpen}
          showCogStress={props.showCogStress ?? false}
          dropTrigger={props.dropTrigger ?? 0}
          dropHeightIn={props.dropHeightIn ?? 36}
          animSeed={props.animSeed}
          visibleStepCount={props.visibleStepCount}
          highlightedIndex={props.highlightedIndex}
          isZh={props.isZh}
          showMoney={props.showMoney ?? true}
        />

        <OrbitControls
          enablePan={false}
          minDistance={10}
          maxDistance={100} // narrow phones need the camera further back to fit both cartons
          maxPolarAngle={Math.PI / 2 - 0.05}
          // Same aim as ResponsiveStudioCamera: higher on phones so the cartons clear the HUD
          target={[aimX, narrow ? 5 : 1.8, 0]}
        />
      </Canvas>
    </div>
  );
}
