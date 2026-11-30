"use client";

import React, { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Edges } from "@react-three/drei";
import * as THREE from "three";
import { PackedCarton, PlacedItem } from "@/engine/types";

interface CartonCanvas3DProps {
  carton: PackedCarton;
  variant: "baseline" | "optimized";
  showVoidFill: boolean;
  xrayMode: boolean;
  animSeed: number;
}

const ITEM_PALETTE = [
  "#0F766E", // Compliance Emerald
  "#2563EB", // Technical Blueprint Blue
  "#D97706", // Industrial Amber
  "#475569", // Slate Steel
  "#0D9488", // Teal
  "#64748B", // Cool Graphite
];

function AnimatedItemMesh({
  item,
  index,
  boxL,
  boxW,
  boxH,
  animSeed,
}: {
  item: PlacedItem;
  index: number;
  boxL: number;
  boxW: number;
  boxH: number;
  animSeed: number;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const startTimeRef = useRef<number | null>(null);
  const lastSeedRef = useRef<number>(animSeed);

  if (lastSeedRef.current !== animSeed) {
    lastSeedRef.current = animSeed;
    startTimeRef.current = null;
  }

  // Box coordinate mapping: engine (x=L, y=W, z=H up) -> Three.js (x=L, y=H up, z=W)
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
    const delay = index * 0.22;
    const duration = 0.55;
    const rawT = Math.max(0, Math.min(1, (elapsed - delay) / duration));
    // Smooth ease-out cubic
    const ease = 1 - Math.pow(1 - rawT, 3);
    const dropOffset = (1 - ease) * (boxH * 0.9 + 3);

    groupRef.current.position.set(targetX, targetY + dropOffset, targetZ);
    groupRef.current.rotation.set(0, rotY * ease, 0);
    groupRef.current.scale.setScalar(0.85 + 0.15 * ease);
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
          roughness={0.42}
          metalness={0.08}
        />
        <Edges color="#18181B" threshold={15} />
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
    const list: Array<{ pos: [number, number, number]; scale: [number, number, number] }> = [];
    const headspace = Math.max(0, boxH - maxItemZ);
    if (headspace > 0.8) {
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
            color="#93C5FD"
            transparent
            opacity={0.38}
            roughness={0.18}
            transmission={0.2}
          />
        </mesh>
      ))}
    </group>
  );
}

function CartonScene({
  carton,
  variant,
  showVoidFill,
  xrayMode,
  animSeed,
}: CartonCanvas3DProps) {
  const { l, w, h } = carton.effectiveInnerDims;
  const origH = carton.boxSpec.innerDims.h;
  const scale = 10 / Math.max(l, w, origH, 12);

  const accentHex = variant === "baseline" ? "#B91C1C" : "#0F766E";
  const maxItemZ = carton.placements.reduce(
    (m, p) => Math.max(m, p.z + p.dz),
    0
  );

  return (
    <group scale={[scale, scale, scale]} position={[0, -(h * scale) / 2, 0]}>
      {/* Floor Grid Plane */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.04, 0]}
        receiveShadow
      >
        <planeGeometry args={[l + 8, w + 8]} />
        <meshStandardMaterial color="#EFEFE9" roughness={0.95} />
      </mesh>

      {/* Corrugated Outer Carton Shell */}
      <mesh position={[0, h / 2, 0]}>
        <boxGeometry args={[l, h, w]} />
        <meshStandardMaterial
          color="#C29B6F"
          transparent
          opacity={xrayMode ? 0.16 : 0.42}
          roughness={0.85}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
        <Edges color={accentHex} threshold={15} />
      </mesh>

      {/* Carton Floor Base */}
      <mesh position={[0, 0.02, 0]}>
        <boxGeometry args={[l, 0.06, w]} />
        <meshStandardMaterial color="#B58D60" roughness={0.9} />
      </mesh>

      {/* Multi-Depth Cut-Down Ghost Height Outline */}
      {carton.wasCutDown && origH > h + 0.1 && (
        <mesh position={[0, h + (origH - h) / 2, 0]}>
          <boxGeometry args={[l, origH - h, w]} />
          <meshStandardMaterial
            color="#0F766E"
            transparent
            opacity={0.05}
            depthWrite={false}
          />
          <Edges color="#71717A" threshold={15} />
        </mesh>
      )}

      {/* Packed Items */}
      {carton.placements.map((item, idx) => (
        <AnimatedItemMesh
          key={`${item.sku}-${idx}`}
          item={item}
          index={idx}
          boxL={l}
          boxW={w}
          boxH={h}
          animSeed={animSeed}
        />
      ))}

      {/* Translucent LDPE Air-Pillow Void Fill Layer */}
      {showVoidFill && (
        <VoidFillPillows
          boxL={l}
          boxW={w}
          boxH={h}
          maxItemZ={maxItemZ}
          emptyRatio={carton.voidFill.emptySpaceRatio}
        />
      )}
    </group>
  );
}

export function CartonCanvas3D(props: CartonCanvas3DProps) {
  return (
    <div className="h-[300px] w-full bg-blueprint sm:h-[340px]">
      <Canvas
        camera={{ position: [12.5, 9.5, 13.5], fov: 36 }}
        dpr={[1, 2]}
        gl={{ antialias: true, alpha: false }}
      >
        <color attach="background" args={["#EFEFE9"]} />
        <ambientLight intensity={0.78} />
        <directionalLight position={[12, 18, 10]} intensity={0.85} />
        <directionalLight position={[-10, 8, -10]} intensity={0.35} />
        <CartonScene {...props} />
        <OrbitControls
          enablePan={false}
          minDistance={8}
          maxDistance={28}
          maxPolarAngle={Math.PI / 2 - 0.04}
        />
      </Canvas>
    </div>
  );
}
