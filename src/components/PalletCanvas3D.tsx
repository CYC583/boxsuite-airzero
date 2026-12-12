"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, Edges, ContactShadows } from "@react-three/drei";
import { DimensionsIn } from "@/engine/types";
import { TRANSLATIONS } from "@/i18n/translations";
import { Safe3D } from "@/components/Safe3D";

interface PalletCanvas3DProps {
  baselineBoxIn: DimensionsIn;
  optimizedBoxIn: DimensionsIn;
  /** Fleet-level carton cube per order (ft³), from the full evaluated order set */
  baselineFt3PerOrder?: number;
  optimizedFt3PerOrder?: number;
  isZh: boolean;
  /** EU mode: a 1200×800 mm EUR pallet and metric labels instead of the 48×40" GMA pallet */
  metric?: boolean;
}

interface PalletSpec {
  l: number;
  w: number;
  maxStackH: number;
}

// Standard North American GMA pallet: 48" x 40", max safe stack height 48"
const GMA_PALLET: PalletSpec = { l: 48, w: 40, maxStackH: 48 };
// EUR pallet (EN 13698-1): 1200 × 800 mm, stacked to 1200 mm (in inches, the engine unit)
const EUR_PALLET: PalletSpec = { l: 1200 / 25.4, w: 800 / 25.4, maxStackH: 1200 / 25.4 };

/** Deck × stack height, 85% cube utilisation for mixed cartons */
function palletUsableFt3(p: PalletSpec): number {
  return ((p.l * p.w * p.maxStackH) / 1728) * 0.85;
}

function computePalletLoad(box: DimensionsIn, pallet: PalletSpec) {
  const PALLET_L = pallet.l;
  const PALLET_W = pallet.w;
  const MAX_STACK_H = pallet.maxStackH;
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

/** A 48×40" deck (PalletStack stretches it to the pallet in use) */
function WoodenPalletBase() {
  const PALLET_L = 48;
  const PALLET_W = 40;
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
  pallet,
}: {
  offsetX: number;
  load: ReturnType<typeof computePalletLoad>;
  boxColor: string;
  edgeColor: string;
  pallet: PalletSpec;
}) {
  return (
    <group position={[offsetX, 0, 0]} scale={[0.1, 0.1, 0.1]}>
      {/* The deck model is a 48×40" pallet: stretch it to the pallet in use */}
      <group scale={[pallet.l / 48, 1, pallet.w / 40]}>
        <WoodenPalletBase />
      </group>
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
  metric = false,
}: PalletCanvas3DProps) {
  const pallet = metric ? EUR_PALLET : GMA_PALLET;
  const usableFt3 = palletUsableFt3(pallet);
  const pallets = (ft3: number | undefined) =>
    ft3 !== undefined ? (ft3 * 1000) / usableFt3 : null;
  const basePallets = pallets(baselineFt3PerOrder);
  const optPallets = pallets(optimizedFt3PerOrder);
  const baseLoad = useMemo(() => computePalletLoad(baselineBoxIn, pallet), [baselineBoxIn, pallet]);
  const optLoad = useMemo(() => computePalletLoad(optimizedBoxIn, pallet), [optimizedBoxIn, pallet]);
  // The WebGL scene starts only when the card scrolls near the screen: it sits far down Step 2,
  // and starting it on entry costs seconds on machines without a GPU
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [nearScreen, setNearScreen] = useState(false);
  useEffect(() => {
    const el = hostRef.current;
    if (nearScreen || !el) return;
    if (!("IntersectionObserver" in window)) {
      setNearScreen(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setNearScreen(true);
      },
      { rootMargin: "300px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [nearScreen]);
  const gainPct =
    baseLoad.totalBoxes > 0
      ? Math.round(((optLoad.totalBoxes - baseLoad.totalBoxes) / baseLoad.totalBoxes) * 100)
      : 0;

  return (
    <div className="studio-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-6 py-4">
        <div>
          <h3 className="text-sm font-semibold text-ink">
            {metric
              ? isZh
                ? "3D 倉庫棧板裝載模擬（EUR 棧板 1200×800 mm）"
                : "3D Warehouse Pallet Load Simulation (EUR pallet, 1200×800 mm)"
              : isZh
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
              <span className="text-xs text-steel">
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

      <div ref={hostRef}>
      <Safe3D
        labels={TRANSLATIONS[isZh ? "zh-TW" : "en"].fallback3d}
        className="h-[290px] w-full bg-stage"
      >
        {nearScreen && (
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
            pallet={pallet}
          />
          <PalletStack
            offsetX={3.4}
            load={optLoad}
            boxColor="#CFA172"
            edgeColor="#059669"
            pallet={pallet}
          />
          <OrbitControls
            enablePan={false}
            minDistance={8}
            maxDistance={24}
            maxPolarAngle={Math.PI / 2 - 0.05}
            target={[0, 2.2, 0]}
          />
        </Canvas>
        )}
      </Safe3D>
      </div>
      {basePallets !== null && optPallets !== null && (
        <p className="border-t border-hairline px-6 py-2.5 text-xs leading-relaxed text-slate" data-testid="pallet-caption">
          {isZh
            ? `圖示：兩邊各自最常用的箱型疊滿一板（${baseLoad.totalBoxes} 箱與 ${optLoad.totalBoxes} 箱）。兩種箱子裝的訂單不同，要比較請看上方的「每 1,000 單佔用棧板」，不要直接比每板箱數。`
            : `Picture: one pallet of each side's most-used box (${baseLoad.totalBoxes} and ${optLoad.totalBoxes} boxes). The two boxes hold different orders, so compare pallets per 1,000 orders above, not boxes per pallet.`}
        </p>
      )}
    </div>
  );
}
