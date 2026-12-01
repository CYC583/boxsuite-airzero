"use client";

import React, { useMemo } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, Edges, ContactShadows } from "@react-three/drei";
import { DimensionsIn } from "@/engine/types";

interface PalletCanvas3DProps {
  baselineBoxIn: DimensionsIn;
  optimizedBoxIn: DimensionsIn;
  /** Fleet-level carton cube per order (ft³), from the full evaluated order set */
  baselineFt3PerOrder?: number;
  optimizedFt3PerOrder?: number;
  isZh: boolean;
}

// 48×40" deck × 48" stack = 53.3 ft³; assume 85% cube utilisation for mixed cartons
const PALLET_USABLE_FT3 = ((48 * 40 * 48) / 1728) * 0.85;

// Standard North American GMA Pallet: 48" x 40", max safe stack height 48"
const PALLET_L = 48;
const PALLET_W = 40;
const MAX_STACK_H = 48;

function computePalletLoad(box: DimensionsIn) {
  // Try both horizontal orientations on 48x40 pallet
  const fitA =
    Math.floor(PALLET_L / Math.max(1, box.l)) *
    Math.floor(PALLET_W / Math.max(1, box.w));
  const fitB =
    Math.floor(PALLET_L / Math.max(1, box.w)) *
    Math.floor(PALLET_W / Math.max(1, box.l));

  const useB = fitB > fitA;
  const bx = useB ? box.w : box.l;
  const bz = useB ? box.l : box.w;
  const by = box.h;

  const cols = Math.max(1, Math.floor(PALLET_L / Math.max(1, bx)));
  const rows = Math.max(1, Math.floor(PALLET_W / Math.max(1, bz)));
  const layers = Math.max(1, Math.min(8, Math.floor(MAX_STACK_H / Math.max(1, by))));

  const positions: Array<[number, number, number]> = [];
  const startX = -((cols * bx) / 2) + bx / 2;
  const startZ = -((rows * bz) / 2) + bz / 2;

  for (let ly = 0; ly < layers; ly++) {
    for (let cx = 0; cx < cols; cx++) {
      for (let rz = 0; rz < rows; rz++) {
        positions.push([
          startX + cx * bx,
          5.5 + ly * by + by / 2,
          startZ + rz * bz,
        ]);
      }
    }
  }

  return {
    totalBoxes: cols * rows * layers,
    perLayer: cols * rows,
    layers,
    bx,
    by,
    bz,
    positions,
  };
}

function WoodenPalletBase() {
  return (
    <group>
      {/* Top deck boards */}
      {[-16, -8, 0, 8, 16].map((z) => (
        <mesh key={`top-${z}`} position={[0, 4.8, z]} receiveShadow>
          <boxGeometry args={[PALLET_L, 0.9, 5.5]} />
          <meshStandardMaterial color="#B5895A" roughness={0.9} />
        </mesh>
      ))}
      {/* 3 Stringers */}
      {[-21, 0, 21].map((x) => (
        <mesh key={`str-${x}`} position={[x, 2.5, 0]} castShadow>
          <boxGeometry args={[3.5, 3.8, PALLET_W]} />
          <meshStandardMaterial color="#9C7144" roughness={0.92} />
        </mesh>
      ))}
      {/* Bottom deck */}
      {[-16, 0, 16].map((z) => (
        <mesh key={`bot-${z}`} position={[0, 0.45, z]}>
          <boxGeometry args={[PALLET_L, 0.9, 5.5]} />
          <meshStandardMaterial color="#8A6138" roughness={0.95} />
        </mesh>
      ))}
    </group>
  );
}

function PalletStack({
  offsetX,
  load,
  boxColor,
  edgeColor,
}: {
  offsetX: number;
  load: ReturnType<typeof computePalletLoad>;
  boxColor: string;
  edgeColor: string;
}) {
  return (
    <group position={[offsetX, 0, 0]} scale={[0.1, 0.1, 0.1]}>
      <WoodenPalletBase />
      {load.positions.slice(0, 320).map((pos, idx) => (
        <mesh key={idx} position={pos} castShadow receiveShadow>
          <boxGeometry
            args={[
              Math.max(1, load.bx - 0.35),
              Math.max(1, load.by - 0.25),
              Math.max(1, load.bz - 0.35),
            ]}
          />
          <meshStandardMaterial color={boxColor} roughness={0.78} />
          <Edges color={edgeColor} threshold={15} />
        </mesh>
      ))}
    </group>
  );
}

export function PalletCanvas3D({
  baselineBoxIn,
  optimizedBoxIn,
  baselineFt3PerOrder,
  optimizedFt3PerOrder,
  isZh,
}: PalletCanvas3DProps) {
  const pallets = (ft3: number | undefined) =>
    ft3 !== undefined ? (ft3 * 1000) / PALLET_USABLE_FT3 : null;
  const basePallets = pallets(baselineFt3PerOrder);
  const optPallets = pallets(optimizedFt3PerOrder);
  const baseLoad = useMemo(() => computePalletLoad(baselineBoxIn), [baselineBoxIn]);
  const optLoad = useMemo(() => computePalletLoad(optimizedBoxIn), [optimizedBoxIn]);
  const gainPct =
    baseLoad.totalBoxes > 0
      ? Math.round(((optLoad.totalBoxes - baseLoad.totalBoxes) / baseLoad.totalBoxes) * 100)
      : 0;

  return (
    <div className="studio-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-6 py-4">
        <div>
          <h3 className="text-sm font-semibold text-ink">
            {isZh
              ? "3D 倉庫棧板裝載模擬（標準 48×40\" GMA 棧板）"
              : "3D Warehouse Pallet Load Simulation (48×40\" GMA Pallet)"}
          </h3>
          <p className="mt-0.5 text-xs text-slate">
            {isZh
              ? "看懂縮小紙箱如何減少棧板與貨車空間；實際卡車趟次不一定等比例下降。"
              : "See how right-sized cartons take less pallet and trailer space; real truck trips do not shrink one-for-one."}
          </p>
        </div>
        {basePallets !== null && optPallets !== null ? (
          <div className="flex flex-col items-end gap-1">
            <div className="flex items-center gap-2 font-mono text-xs">
              <span className="text-[11px] text-steel">
                {isZh ? "每 1,000 單佔用棧板" : "Pallets per 1,000 orders"}
              </span>
              <span className="rounded-full border border-coral-border bg-coral-soft px-2.5 py-1 font-semibold text-coral tabular-nums">
                {basePallets.toFixed(1)}
              </span>
              <span className="text-steel">→</span>
              <span className="rounded-full border border-sage-border bg-sage-soft px-2.5 py-1 font-semibold text-sage tabular-nums">
                {optPallets.toFixed(1)}
                {basePallets > 0
                  ? ` (${Math.round(((optPallets - basePallets) / basePallets) * 100)}%)`
                  : ""}
              </span>
            </div>
            <span className="font-mono text-[10px] text-steel">
              {isZh
                ? `下圖僅示意最常用箱型：${baseLoad.totalBoxes} → ${optLoad.totalBoxes} 箱／板（箱內商品不同，不可直接相比）`
                : `Below: most-used box only, ${baseLoad.totalBoxes} → ${optLoad.totalBoxes} per pallet (different contents, illustrative)`}
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-2 font-mono text-xs">
            <span className="rounded-full border border-coral-border bg-coral-soft px-2.5 py-1 font-semibold text-coral tabular-nums">
              {baseLoad.totalBoxes} {isZh ? "箱／板" : "boxes/pallet"}
            </span>
            <span className="text-steel">→</span>
            <span className="rounded-full border border-sage-border bg-sage-soft px-2.5 py-1 font-semibold text-sage tabular-nums">
              {optLoad.totalBoxes} {isZh ? "箱／板" : "boxes/pallet"}
              {gainPct !== 0 ? ` (${gainPct > 0 ? "+" : ""}${gainPct}%)` : ""}
            </span>
          </div>
        )}
      </div>

      <div className="h-[290px] w-full bg-stage">
        <Canvas
          shadows
          camera={{ position: [0, 8.2, 13.5], fov: 36 }}
          dpr={[1, 2]}
        >
          <color attach="background" args={["#EEF1F5"]} />
          <ambientLight intensity={0.75} />
          <directionalLight position={[10, 16, 10]} intensity={1.0} castShadow />
          <ContactShadows position={[0, -0.02, 0]} opacity={0.3} scale={22} blur={2} />
          <PalletStack
            offsetX={-3.4}
            load={baseLoad}
            boxColor="#D6A97A"
            edgeColor="#E11D48"
          />
          <PalletStack
            offsetX={3.4}
            load={optLoad}
            boxColor="#CFA172"
            edgeColor="#059669"
          />
          <OrbitControls
            enablePan={false}
            minDistance={8}
            maxDistance={24}
            maxPolarAngle={Math.PI / 2 - 0.05}
            target={[0, 2.2, 0]}
          />
        </Canvas>
      </div>
    </div>
  );
}
