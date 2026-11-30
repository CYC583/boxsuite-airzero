"use client";

import React from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, Edges, ContactShadows } from "@react-three/drei";
import { DimensionsIn } from "@/engine/types";

interface FoldingBox3DProps {
  dims: DimensionsIn;
  /** 0 = completely flat 2D sheet, 1 = completely folded 3D box */
  foldProgress: number;
}

function FoldingCartonAssembly({ dims, foldProgress }: FoldingBox3DProps) {
  const { l, w, h } = dims;
  const maxD = Math.max(l, w, h, 10);
  const scale = 5.2 / maxD;
  const t = 0.14;

  // Phase 1 (0 -> 0.65): 4 vertical side walls fold up 90 degrees
  const wallT = Math.min(1, foldProgress / 0.65);
  const wallAngle = wallT * (Math.PI / 2);

  // Phase 2 (0.6 -> 1.0): top flaps fold inward 90 degrees
  const flapT = Math.max(0, (foldProgress - 0.6) / 0.4);
  const flapAngle = flapT * (Math.PI / 2);
  const flapD = w * 0.49;

  return (
    <group scale={[scale, scale, scale]} position={[0, 0.1, 0]}>
      {/* Bottom Base Panel (fixed flat on studio floor) */}
      <mesh position={[0, 0, 0]} receiveShadow>
        <boxGeometry args={[l, t, w]} />
        <meshStandardMaterial color="#C89B6B" roughness={0.86} />
        <Edges color="#2563EB" threshold={15} />
      </mesh>

      {/* Front Wall (folds up around +Z edge) */}
      <group position={[0, 0, w / 2]} rotation={[-wallAngle, 0, 0]}>
        <mesh position={[0, 0, h / 2]} castShadow>
          <boxGeometry args={[l, t, h]} />
          <meshStandardMaterial color="#D4A676" roughness={0.84} />
          <Edges color="#E11D48" threshold={15} />
        </mesh>
        {/* Front Top Flap */}
        <group position={[0, 0, h]} rotation={[-flapAngle, 0, 0]}>
          <mesh position={[0, 0, flapD / 2]} castShadow>
            <boxGeometry args={[l - 0.15, t, flapD]} />
            <meshStandardMaterial color="#DCB184" roughness={0.82} />
            <Edges color="#2563EB" threshold={15} />
          </mesh>
        </group>
      </group>

      {/* Back Wall (folds up around -Z edge) */}
      <group position={[0, 0, -w / 2]} rotation={[wallAngle, 0, 0]}>
        <mesh position={[0, 0, -h / 2]} castShadow>
          <boxGeometry args={[l, t, h]} />
          <meshStandardMaterial color="#D4A676" roughness={0.84} />
          <Edges color="#E11D48" threshold={15} />
        </mesh>
        {/* Back Top Flap */}
        <group position={[0, 0, -h]} rotation={[flapAngle, 0, 0]}>
          <mesh position={[0, 0, -flapD / 2]} castShadow>
            <boxGeometry args={[l - 0.15, t, flapD]} />
            <meshStandardMaterial color="#DCB184" roughness={0.82} />
            <Edges color="#2563EB" threshold={15} />
          </mesh>
        </group>
      </group>

      {/* Left Wall (folds up around -X edge) */}
      <group position={[-l / 2, 0, 0]} rotation={[0, 0, -wallAngle]}>
        <mesh position={[-h / 2, 0, 0]} castShadow>
          <boxGeometry args={[h, t, w]} />
          <meshStandardMaterial color="#CCA070" roughness={0.86} />
          <Edges color="#E11D48" threshold={15} />
        </mesh>
      </group>

      {/* Right Wall (folds up around +X edge) */}
      <group position={[l / 2, 0, 0]} rotation={[0, 0, wallAngle]}>
        <mesh position={[h / 2, 0, 0]} castShadow>
          <boxGeometry args={[h, t, w]} />
          <meshStandardMaterial color="#CCA070" roughness={0.86} />
          <Edges color="#E11D48" threshold={15} />
        </mesh>
      </group>
    </group>
  );
}

export function FoldingBox3D({ dims, foldProgress }: FoldingBox3DProps) {
  return (
    <div className="h-[200px] w-full overflow-hidden rounded-xl border border-hairline bg-stage">
      <Canvas
        shadows
        camera={{ position: [9.5, 9.5, 11.5], fov: 34 }}
        dpr={[1, 2]}
      >
        <color attach="background" args={["#EEF1F5"]} />
        <ambientLight intensity={0.78} />
        <directionalLight position={[10, 16, 10]} intensity={1.0} castShadow />
        <ContactShadows
          position={[0, -0.05, 0]}
          opacity={0.32}
          scale={18}
          blur={2}
        />
        <FoldingCartonAssembly dims={dims} foldProgress={foldProgress} />
        <OrbitControls
          enablePan={false}
          minDistance={6}
          maxDistance={22}
          maxPolarAngle={Math.PI / 2 - 0.05}
          target={[0, 1.4, 0]}
        />
      </Canvas>
    </div>
  );
}
