"use client";

import React, { useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Edges, Grid } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import { PackedCarton, PlacedItem } from "@/engine/types";

export interface SyncedCameraState {
  position: [number, number, number];
  activeViewport: string | null;
}

interface CartonCanvas3DProps {
  viewportId: string;
  carton: PackedCarton;
  variant: "baseline" | "optimized";
  showVoidFill: boolean;
  xrayMode: boolean;
  animSeed: number;
  visibleStepCount?: number;
  highlightedIndex?: number | null;
  cameraSyncRef?: React.MutableRefObject<SyncedCameraState>;
}

export const ITEM_PALETTE = [
  "#2563EB", // Architectural Cobalt
  "#0F172A", // Deep Slate Ink
  "#059669", // Sage Green
  "#D97706", // Warm Ochre
  "#4F46E5", // Indigo
  "#64748B", // Cool Steel
];

function SyncedOrbitControls({
  viewportId,
  cameraSyncRef,
}: {
  viewportId: string;
  cameraSyncRef?: React.MutableRefObject<SyncedCameraState>;
}) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const { camera } = useThree();

  useFrame(() => {
    if (!cameraSyncRef) return;
    const sync = cameraSyncRef.current;
    if (sync.activeViewport === viewportId) {
      sync.position = [camera.position.x, camera.position.y, camera.position.z];
    } else if (sync.activeViewport !== null) {
      camera.position.set(
        sync.position[0],
        sync.position[1],
        sync.position[2]
      );
      camera.lookAt(0, 0, 0);
      controlsRef.current?.update();
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      enablePan={false}
      minDistance={8}
      maxDistance={28}
      maxPolarAngle={Math.PI / 2 - 0.04}
      onStart={() => {
        if (cameraSyncRef) {
          cameraSyncRef.current.activeViewport = viewportId;
        }
      }}
      onEnd={() => {
        if (
          cameraSyncRef &&
          cameraSyncRef.current.activeViewport === viewportId
        ) {
          cameraSyncRef.current.position = [
            camera.position.x,
            camera.position.y,
            camera.position.z,
          ];
          cameraSyncRef.current.activeViewport = null;
        }
      }}
    />
  );
}

function AnimatedItemMesh({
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
  const startTimeRef = useRef<number | null>(null);
  const lastSeedRef = useRef<number>(animSeed);

  if (lastSeedRef.current !== animSeed) {
    lastSeedRef.current = animSeed;
    startTimeRef.current = null;
  }

  const targetX = item.x + item.dx / 2 - boxL / 2;
  const targetY = item.z + item.dz / 2;
  const targetZ = item.y + item.dy / 2 - boxW / 2;

  const isDiagonal = item.rotationDeg > 0;
  const meshW = isDiagonal ? item.origLIn : item.dx;
  const meshH = isDiagonal ? item.origHIn : item.dz;
  const meshD = isDiagonal ? item.origWIn : item.dy;
  const rotY = isDiagonal ? -(item.rotationDeg * Math.PI) / 180 : 0;

  useFrame(({ clock }) => {
    if (!groupRef.current) return;
    if (startTimeRef.current === null) {
      startTimeRef.current = clock.getElapsedTime();
    }
    const elapsed = clock.getElapsedTime() - startTimeRef.current;
    const delay = index * 0.18;
    const duration = 0.48;
    const rawT = Math.max(0, Math.min(1, (elapsed - delay) / duration));
    const ease = 1 - Math.pow(1 - rawT, 3);
    const dropOffset = (1 - ease) * (boxH * 0.85 + 2.8);

    groupRef.current.position.set(targetX, targetY + dropOffset, targetZ);
    groupRef.current.rotation.set(0, rotY * ease, 0);
    const baseScale = 0.88 + 0.12 * ease;
    groupRef.current.scale.setScalar(
      isHighlighted ? baseScale * 1.03 : baseScale
    );
  });

  const color = ITEM_PALETTE[index % ITEM_PALETTE.length];

  return (
    <group ref={groupRef} position={[targetX, targetY, targetZ]}>
      <mesh castShadow receiveShadow>
        <boxGeometry
          args={[
            Math.max(0.2, meshW - 0.08),
            Math.max(0.2, meshH - 0.08),
            Math.max(0.2, meshD - 0.08),
          ]}
        />
        <meshStandardMaterial
          color={color}
          roughness={0.4}
          metalness={0.05}
          transparent={isDimmed}
          opacity={isDimmed ? 0.28 : 1}
          emissive={isHighlighted ? color : "#000000"}
          emissiveIntensity={isHighlighted ? 0.25 : 0}
        />
        <Edges color={isHighlighted ? "#0F172A" : "#FFFFFF"} threshold={15} />
      </mesh>
    </group>
  );
}

function VoidFillPillows({
  boxL,
  boxW,
  boxH,
  maxItemZ,
  emptyRatio,
}: {
  boxL: number;
  boxW: number;
  boxH: number;
  maxItemZ: number;
  emptyRatio: number;
}) {
  const pillows = useMemo(() => {
    if (emptyRatio < 0.15) return [];
    const list: Array<{
      pos: [number, number, number];
      scale: [number, number, number];
    }> = [];
    const headspace = Math.max(0, boxH - maxItemZ);
    if (headspace > 0.7) {
      const cols = Math.min(3, Math.max(1, Math.floor(boxL / 4)));
      const rows = Math.min(2, Math.max(1, Math.floor(boxW / 4.5)));
      const cellL = (boxL - 0.8) / cols;
      const cellW = (boxW - 0.8) / rows;
      const pillowH = Math.min(headspace * 0.72, 2.2);
      for (let ix = 0; ix < cols; ix++) {
        for (let iz = 0; iz < rows; iz++) {
          const px = -boxL / 2 + 0.4 + cellL * (ix + 0.5);
          const pz = -boxW / 2 + 0.4 + cellW * (iz + 0.5);
          const py = maxItemZ + headspace * 0.5;
          list.push({
            pos: [px, py, pz],
            scale: [cellL * 0.44, pillowH * 0.45, cellW * 0.44],
          });
        }
      }
    }
    return list;
  }, [boxL, boxW, boxH, maxItemZ, emptyRatio]);

  return (
    <group>
      {pillows.map((p, idx) => (
        <mesh key={idx} position={p.pos} scale={p.scale}>
          <sphereGeometry args={[1, 16, 12]} />
          <meshPhysicalMaterial
            color="#60A5FA"
            transparent
            opacity={0.34}
            roughness={0.14}
            metalness={0.02}
          />
        </mesh>
      ))}
    </group>
  );
}

function CartonScene({
  viewportId,
  carton,
  variant,
  showVoidFill,
  xrayMode,
  animSeed,
  visibleStepCount,
  highlightedIndex,
  cameraSyncRef,
}: CartonCanvas3DProps) {
  const { l, w, h } = carton.effectiveInnerDims;
  const origH = carton.boxSpec.innerDims.h;
  const scale = 9.5 / Math.max(l, w, origH, 12);

  const edgeHex = variant === "baseline" ? "#E11D48" : "#059669";
  const maxStep = visibleStepCount ?? carton.placements.length;
  const shownPlacements = carton.placements.filter(
    (p) => p.stepOrder <= maxStep
  );
  const maxItemZ = shownPlacements.reduce((m, p) => Math.max(m, p.z + p.dz), 0);

  return (
    <group position={[0, -(h * scale) / 2, 0]}>
      <Grid
        position={[0, -0.05, 0]}
        args={[26, 26]}
        cellSize={1.2}
        cellThickness={0.5}
        cellColor="#CBD5E1"
        sectionSize={4.8}
        sectionThickness={0.9}
        sectionColor="#94A3B8"
        fadeDistance={24}
        fadeStrength={1.4}
      />

      <group scale={[scale, scale, scale]}>
        {/* Corrugated Carton Shell */}
        <mesh position={[0, h / 2, 0]}>
          <boxGeometry args={[l, h, w]} />
          <meshStandardMaterial
            color="#CFA172"
            transparent
            opacity={xrayMode ? 0.16 : 0.46}
            roughness={0.86}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
          <Edges color={edgeHex} threshold={15} />
        </mesh>

        {/* Carton Floor */}
        <mesh position={[0, 0.02, 0]}>
          <boxGeometry args={[l, 0.08, w]} />
          <meshStandardMaterial color="#C29263" roughness={0.9} />
        </mesh>

        {/* Multi-Depth Cut-Down Ghost Top */}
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

        {/* Packed Products */}
        {shownPlacements.map((item, idx) => (
          <AnimatedItemMesh
            key={`${item.sku}-${idx}`}
            item={item}
            index={idx}
            boxL={l}
            boxW={w}
            boxH={h}
            animSeed={animSeed}
            isHighlighted={highlightedIndex === idx}
            isDimmed={
              highlightedIndex !== null &&
              highlightedIndex !== undefined &&
              highlightedIndex !== idx
            }
          />
        ))}

        {/* LDPE Air-Pillow Void Fill (shown when all items are in) */}
        {showVoidFill && maxStep >= carton.placements.length && (
          <VoidFillPillows
            boxL={l}
            boxW={w}
            boxH={h}
            maxItemZ={maxItemZ}
            emptyRatio={carton.voidFill.emptySpaceRatio}
          />
        )}
      </group>

      <SyncedOrbitControls
        viewportId={viewportId}
        cameraSyncRef={cameraSyncRef}
      />
    </group>
  );
}

export function CartonCanvas3D(props: CartonCanvas3DProps) {
  return (
    <div className="h-[310px] w-full bg-stage sm:h-[360px]">
      <Canvas
        camera={{ position: [12, 9, 13], fov: 36 }}
        dpr={[1, 2]}
        gl={{ antialias: true, alpha: false }}
      >
        <color attach="background" args={["#ECEFF3"]} />
        <ambientLight intensity={0.82} />
        <directionalLight position={[12, 18, 10]} intensity={0.95} />
        <directionalLight position={[-10, 8, -10]} intensity={0.35} />
        <CartonScene {...props} />
      </Canvas>
    </div>
  );
}
