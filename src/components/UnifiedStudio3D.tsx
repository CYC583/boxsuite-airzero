"use client";

import React, { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import {
  OrbitControls,
  Edges,
  ContactShadows,
  Environment,
  Html,
  Line,
} from "@react-three/drei";
import * as THREE from "three";
import { PackedCarton, PlacedItem } from "@/engine/types";

interface UnifiedStudio3DProps {
  baselineCarton: PackedCarton;
  optimizedCarton: PackedCarton;
  showVoidFill: boolean;
  xrayMode: boolean;
  flapsOpen: boolean;
  animSeed: number;
  visibleStepCount: number;
  highlightedIndex: number | null;
  isZh: boolean;
}

export const STUDIO_ITEM_PALETTE = [
  "#2563EB", // Cobalt
  "#1E293B", // Deep Slate
  "#059669", // Emerald
  "#D97706", // Ochre
  "#4F46E5", // Indigo
  "#0891B2", // Cyan
];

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
}: {
  l: number;
  w: number;
  h: number;
  accentHex: string;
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
      <Html
        position={[l / 2 + pad + 0.5, h / 2, w / 2]}
        center
        distanceFactor={19}
        style={{ pointerEvents: "none" }}
      >
        <div className="rounded bg-sheet/90 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate shadow-xs">
          {l}×{w}×{h}&quot;
        </div>
      </Html>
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
}: {
  item: PlacedItem;
  index: number;
  boxL: number;
  boxW: number;
  boxH: number;
  animSeed: number;
  isHighlighted: boolean;
  isDimmed: boolean;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const startRef = useRef<number | null>(null);
  const seedRef = useRef<number>(animSeed);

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
    const rawT = Math.max(0, Math.min(1, (elapsed - delay) / 0.52));
    const ease = 1 - Math.pow(1 - rawT, 3);
    const drop = (1 - ease) * (boxH * 0.9 + 3.2);

    groupRef.current.position.set(targetX, targetY + drop, targetZ);
    groupRef.current.rotation.set(0, rotY * ease, 0);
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
          />
        </mesh>
      </group>
    </group>
  );
}

function AirPillowsLayer({
  l,
  w,
  h,
  maxZ,
  emptyRatio,
}: {
  l: number;
  w: number;
  h: number;
  maxZ: number;
  emptyRatio: number;
}) {
  const pillows = useMemo(() => {
    if (emptyRatio < 0.16) return [];
    const list: Array<{
      pos: [number, number, number];
      scale: [number, number, number];
    }> = [];
    const headspace = Math.max(0, h - maxZ);
    if (headspace > 0.7) {
      const cols = Math.min(3, Math.max(1, Math.floor(l / 4)));
      const rows = Math.min(2, Math.max(1, Math.floor(w / 4.2)));
      const cellL = (l - 0.8) / cols;
      const cellW = (w - 0.8) / rows;
      const pH = Math.min(headspace * 0.72, 2.2);
      for (let ix = 0; ix < cols; ix++) {
        for (let iz = 0; iz < rows; iz++) {
          list.push({
            pos: [
              -l / 2 + 0.4 + cellL * (ix + 0.5),
              maxZ + headspace * 0.5,
              -w / 2 + 0.4 + cellW * (iz + 0.5),
            ],
            scale: [cellL * 0.44, pH * 0.44, cellW * 0.44],
          });
        }
      }
    }
    return list;
  }, [l, w, h, maxZ, emptyRatio]);

  return (
    <group>
      {pillows.map((p, i) => (
        <mesh key={i} position={p.pos} scale={p.scale}>
          <sphereGeometry args={[1, 20, 14]} />
          <meshPhysicalMaterial
            color="#93C5FD"
            transparent
            opacity={0.36}
            roughness={0.1}
            clearcoat={0.8}
            clearcoatRoughness={0.12}
          />
        </mesh>
      ))}
    </group>
  );
}

function SingleCartonAssembly({
  carton,
  offsetX,
  scale,
  variant,
  kraftTex,
  showVoidFill,
  xrayMode,
  flapsOpen,
  animSeed,
  visibleStepCount,
  highlightedIndex,
  isZh,
}: {
  carton: PackedCarton;
  offsetX: number;
  scale: number;
  variant: "baseline" | "optimized";
  kraftTex: THREE.CanvasTexture | null;
  showVoidFill: boolean;
  xrayMode: boolean;
  flapsOpen: boolean;
  animSeed: number;
  visibleStepCount: number;
  highlightedIndex: number | null;
  isZh: boolean;
}) {
  const { l, w, h } = carton.effectiveInnerDims;
  const origH = carton.boxSpec.innerDims.h;
  const accentHex = variant === "baseline" ? "#E11D48" : "#059669";
  const shown = carton.placements.filter((p) => p.stepOrder <= visibleStepCount);
  const maxZ = shown.reduce((m, p) => Math.max(m, p.z + p.dz), 0);

  return (
    <group position={[offsetX, 0, 0]} scale={[scale, scale, scale]}>
      {/* Carton Outer Shell */}
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[l, h, w]} />
        <meshStandardMaterial
          map={kraftTex ?? undefined}
          color="#CFA172"
          transparent
          opacity={xrayMode ? 0.2 : 0.72}
          roughness={0.86}
          depthWrite={!xrayMode}
          side={THREE.DoubleSide}
        />
        <Edges color={accentHex} threshold={15} />
      </mesh>

      {/* Solid Carton Floor */}
      <mesh position={[0, 0.05, 0]} receiveShadow>
        <boxGeometry args={[l, 0.1, w]} />
        <meshStandardMaterial color="#B88A5A" roughness={0.92} />
      </mesh>

      {/* 3D CAD Dimension Rulers */}
      <CadDimensionRulers l={l} w={w} h={h} accentHex={accentHex} />

      {/* Hinged Top Flaps */}
      <HingedTopFlaps
        l={l}
        w={w}
        h={h}
        flapsOpen={flapsOpen}
        kraftTex={kraftTex}
        xrayMode={xrayMode}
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

      {/* Packed Items with Numbered Badges */}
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
        />
      ))}

      {/* Air Pillows */}
      {showVoidFill && visibleStepCount >= carton.placements.length && (
        <AirPillowsLayer
          l={l}
          w={w}
          h={h}
          maxZ={maxZ}
          emptyRatio={carton.voidFill.emptySpaceRatio}
        />
      )}

      {/* Floating Floor Callout Pill */}
      <Html
        position={[0, -1.2, w / 2 + 2.2]}
        center
        distanceFactor={18}
        style={{ pointerEvents: "none" }}
      >
        <div className="whitespace-nowrap rounded-full border border-hairline bg-sheet/95 px-3 py-1 font-mono text-[11px] font-semibold shadow-sm backdrop-blur-xs">
          <span
            className={variant === "baseline" ? "text-coral" : "text-sage"}
          >
            {variant === "baseline"
              ? isZh
                ? "原本公版箱"
                : "CURRENT BOX"
              : isZh
                ? "BoxSuite 最佳化"
                : "BOXSUITE FIT"}
          </span>
          <span className="mx-1.5 text-hairline-strong">|</span>
          <span className="text-ink">
            {(carton.voidFill.emptySpaceRatio * 100).toFixed(0)}%{" "}
            {isZh ? "空氣" : "air"}
          </span>
          <span className="mx-1.5 text-hairline-strong">|</span>
          <span className="text-ink">
            ${carton.carrier.totalShippingUsd.toFixed(2)}
          </span>
        </div>
      </Html>
    </group>
  );
}

export function UnifiedStudio3D(props: UnifiedStudio3DProps) {
  const kraftTex = useKraftTexture();

  const maxDim = Math.max(
    props.baselineCarton.effectiveInnerDims.l,
    props.baselineCarton.effectiveInnerDims.w,
    props.baselineCarton.effectiveInnerDims.h,
    props.optimizedCarton.effectiveInnerDims.l,
    12
  );
  const scale = 6.0 / maxDim;
  const baseHalfL = (props.baselineCarton.effectiveInnerDims.l * scale) / 2;
  const optHalfL = (props.optimizedCarton.effectiveInnerDims.l * scale) / 2;
  const gap = 3.0;
  const leftX = -(baseHalfL + gap / 2);
  const rightX = optHalfL + gap / 2;

  return (
    <div className="h-full w-full">
      <Canvas
        shadows
        camera={{ position: [0, 8.8, 18.0], fov: 34 }}
        dpr={[1, 2]}
        gl={{ antialias: true, alpha: false }}
      >
        <color attach="background" args={["#EEF1F5"]} />
        <fog attach="fog" args={["#EEF1F5", 28, 52]} />
        <ambientLight intensity={0.62} />
        <directionalLight
          position={[12, 18, 12]}
          intensity={1.15}
          castShadow
          shadow-mapSize={[1024, 1024]}
        />
        <directionalLight position={[-12, 10, -8]} intensity={0.4} />
        <Environment preset="studio" />

        <ContactShadows
          position={[0, -0.02, 0]}
          opacity={0.38}
          scale={34}
          blur={2.2}
          far={10}
        />

        <SingleCartonAssembly
          carton={props.baselineCarton}
          offsetX={leftX}
          scale={scale}
          variant="baseline"
          kraftTex={kraftTex}
          showVoidFill={props.showVoidFill}
          xrayMode={props.xrayMode}
          flapsOpen={props.flapsOpen}
          animSeed={props.animSeed}
          visibleStepCount={props.visibleStepCount}
          highlightedIndex={props.highlightedIndex}
          isZh={props.isZh}
        />

        <SingleCartonAssembly
          carton={props.optimizedCarton}
          offsetX={rightX}
          scale={scale}
          variant="optimized"
          kraftTex={kraftTex}
          showVoidFill={props.showVoidFill}
          xrayMode={props.xrayMode}
          flapsOpen={props.flapsOpen}
          animSeed={props.animSeed}
          visibleStepCount={props.visibleStepCount}
          highlightedIndex={props.highlightedIndex}
          isZh={props.isZh}
        />

        <OrbitControls
          enablePan={false}
          minDistance={9}
          maxDistance={32}
          maxPolarAngle={Math.PI / 2 - 0.05}
          target={[0, 2.2, 0]}
        />
      </Canvas>
    </div>
  );
}
