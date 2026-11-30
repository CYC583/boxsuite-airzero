"use client";

import React, { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Edges, Grid } from "@react-three/drei";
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
  "#F97316", // Safety Orange
  "#38BDF8", // Blueprint Cyan
  "#A3E635", // Industrial Lime
  "#EAB308", // Caution Amber
  "#FB7185", // Coral
  "#94A3B8", // Brushed Steel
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
    const delay = index * 0.2;
    const duration = 0.5;
    const rawT = Math.max(0, Math.min(1, (elapsed - delay) / duration));
    const ease = 1 - Math.pow(1 - rawT, 3);
    const dropOffset = (1 - ease) * (boxH * 0.9 + 3);

    groupRef.current.position.set(targetX, targetY + dropOffset, targetZ);
    groupRef.current.rotation.set(0, rotY * ease, 0);
    groupRef.current.scale.setScalar(0.86 + 0.14 * ease);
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
          roughness={0.35}
          metalness={0.12}
        />
        <Edges color="#0E1013" threshold={15} />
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
            roughness={0.12}
            metalness={0.05}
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
  const scale = 9.5 / Math.max(l, w, origH, 12);

  const edgeHex = variant === "baseline" ? "#EF4444" : "#10B981";
  const maxItemZ = carton.placements.reduce(
    (m, p) => Math.max(m, p.z + p.dz),
    0
  );

  return (
    <group position={[0, -(h * scale) / 2, 0]}>
      <Grid
        position={[0, -0.05, 0]}
        args={[26, 26]}
        cellSize={1.2}
        cellThickness={0.5}
        cellColor="#232833"
        sectionSize={4.8}
        sectionThickness={0.9}
        sectionColor="#333A48"
        fadeDistance={24}
        fadeStrength={1.2}
      />

      <group scale={[scale, scale, scale]}>
        {/* Corrugated Carton Shell */}
        <mesh position={[0, h / 2, 0]}>
          <boxGeometry args={[l, h, w]} />
          <meshStandardMaterial
            color="#D4A373"
            transparent
            opacity={xrayMode ? 0.16 : 0.45}
            roughness={0.82}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
          <Edges color={edgeHex} threshold={15} />
        </mesh>

        {/* Carton Floor */}
        <mesh position={[0, 0.02, 0]}>
          <boxGeometry args={[l, 0.08, w]} />
          <meshStandardMaterial color="#B5835A" roughness={0.88} />
        </mesh>

        {/* Multi-Depth Cut-Down Ghost Top */}
        {carton.wasCutDown && origH > h + 0.1 && (
          <mesh position={[0, h + (origH - h) / 2, 0]}>
            <boxGeometry args={[l, origH - h, w]} />
            <meshStandardMaterial
              color="#10B981"
              transparent
              opacity={0.05}
              depthWrite={false}
            />
            <Edges color="#6B7280" threshold={15} />
          </mesh>
        )}

        {/* Packed Products */}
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

        {/* LDPE Air-Pillow Void Fill */}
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
    </group>
  );
}

export function CartonCanvas3D(props: CartonCanvas3DProps) {
  return (
    <div className="h-[310px] w-full bg-obsidian sm:h-[360px]">
      <Canvas
        camera={{ position: [12, 9, 13], fov: 36 }}
        dpr={[1, 2]}
        gl={{ antialias: true, alpha: false }}
      >
        <color attach="background" args={["#0E1013"]} />
        <ambientLight intensity={0.65} />
        <directionalLight position={[12, 18, 10]} intensity={1.1} />
        <directionalLight position={[-10, 8, -10]} intensity={0.45} color="#93C5FD" />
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
