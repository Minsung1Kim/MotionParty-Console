"use client";
import React, { useLayoutEffect, useRef } from "react";
import * as THREE from "three";
import { QualityTier } from "@/lib/mapFramework";
import { NormalizedGLB, MODEL_PATHS } from "@/lib/assetLoader";
import { StylizedWater } from "./StylizedWater";
import { FISHING_WATER } from "@/game/fishing/cast";
export const PIER_Z = 0,
  POND_CENTER_Z = 19,
  POND_RADIUS_X = 21,
  POND_RADIUS_Z = 19;
export const WATER_MIN: [number, number, number] = [-21, -0.35, 0],
  WATER_MAX: [number, number, number] = [21, -0.35, 38];
export const ANGLER_SPAWNS = Array.from(
  { length: 8 },
  (_, i) => (i - 3.5) * 1.7,
);
function Reeds() {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    for (let i = 0; i < 96; i++) {
      const side = i % 2 ? -1 : 1;
      o.position.set(side * (11 + (i % 11) * 0.65), -0.2, 4 + (i % 17) * 0.33);
      o.rotation.set(0.08 * Math.sin(i), i, 0.12 * Math.cos(i));
      o.scale.set(1, 0.7 + (i % 5) * 0.2, 1);
      o.updateMatrix();
      ref.current!.setMatrixAt(i, o.matrix);
    }
    ref.current!.instanceMatrix.needsUpdate = true;
  }, []);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, 96]}>
      <cylinderGeometry args={[0.035, 0.07, 1.4, 5]} />
      <meshStandardMaterial color="#6B9F39" roughness={0.9} />
    </instancedMesh>
  );
}
export function EmeraldCoveLagoon({
  qualityTier = "desktop",
}: {
  qualityTier?: QualityTier;
}) {
  return (
    <group>
      <color attach="background" args={["#90E0EF"]} />
      <ambientLight intensity={0.9} color="#FFFDF0" />
      <hemisphereLight args={["#90E0EF", "#E9D497", 1.2]} />
      <directionalLight
        position={[20, 40, 12]}
        intensity={2}
        color="#FFFDF0"
        castShadow={qualityTier === "desktop"}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-30}
        shadow-camera-right={30}
        shadow-camera-top={45}
        shadow-camera-bottom={-15}
      />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.8, 18]}>
        <planeGeometry args={[180, 180]} />
        <meshStandardMaterial color="#8DCE74" roughness={1} />
      </mesh>
      <mesh position={[0, -1.2, 19]}>
        <boxGeometry args={[42, 1, 38]} />
        <meshStandardMaterial color="#B7D0A8" roughness={1} />
      </mesh>
      <StylizedWater
        size={[42, 38]}
        position={[0, FISHING_WATER.surfaceY, 19]}
        shallowColor="#48D6C9"
        deepColor="#145D99"
        depthRange={[7, 32]}
        waveScale={1.5}
        opacity={0.7}
      />
      <group position={[0, -0.25, -3]}>
        <mesh receiveShadow>
          <boxGeometry args={[16, 0.5, 6]} />
          <meshStandardMaterial color="#D3AF71" roughness={0.85} />
        </mesh>
        {Array.from({ length: 22 }, (_, i) => (
          <mesh key={i} position={[-7.6 + i * 0.72, 0.26, 0]}>
            <boxGeometry args={[0.035, 0.015, 6]} />
            <meshStandardMaterial color="#795A39" />
          </mesh>
        ))}
        {[-7.5, 7.5].map((x) => (
          <mesh key={x} position={[x, 0.6, -2]}>
            <cylinderGeometry args={[0.18, 0.22, 1.5, 8]} />
            <meshStandardMaterial color="#936938" />
          </mesh>
        ))}
      </group>
      <Reeds />
      {Array.from({ length: 8 }, (_, i) => (
        <mesh
          key={`rock${i}`}
          position={[-15 + (i % 4) * 3, -0.6, 13 + Math.floor(i / 4) * 6]}
          scale={[1.6, 0.6, 1.1]}
        >
          <dodecahedronGeometry args={[1, 0]} />
          <meshStandardMaterial color="#80999B" roughness={0.9} />
        </mesh>
      ))}
      {[
        [-10, 16],
        [-5, 20],
      ].map(([x, z], i) => (
        <mesh
          key={`log${i}`}
          position={[x, -0.4, z]}
          rotation={[0, 0.6, Math.PI / 2]}
        >
          <cylinderGeometry args={[0.3, 0.4, 4, 9]} />
          <meshStandardMaterial color="#886745" roughness={1} />
        </mesh>
      ))}
      {Array.from({ length: 24 }, (_, i) => (
        <group
          key={`lily${i}`}
          position={[5 + (i % 6) * 2.1, -0.16, 15 + Math.floor(i / 6) * 2.2]}
        >
          <mesh rotation={[-Math.PI / 2, 0, i]}>
            <circleGeometry args={[0.65, 14, 0.2, Math.PI * 1.8]} />
            <meshStandardMaterial
              color="#348D53"
              roughness={0.7}
              side={THREE.DoubleSide}
            />
          </mesh>
          {i % 4 === 0 && (
            <mesh position={[0, 0.12, 0]}>
              <sphereGeometry args={[0.16, 7, 5]} />
              <meshStandardMaterial color="#FF79A8" />
            </mesh>
          )}
        </group>
      ))}
      {Array.from({ length: 18 }, (_, i) => {
        const x = i < 9 ? -24 : 24,
          z = 2 + (i % 9) * 4.5;
        return (
          <group key={i} position={[x, -0.5, z]}>
            <mesh scale={[2, 1, 2]}>
              <dodecahedronGeometry args={[1.7, 0]} />
              <meshStandardMaterial color="#AFB7A0" roughness={1} />
            </mesh>
            <mesh position={[0, 2, 0]}>
              <cylinderGeometry args={[0.25, 0.4, 4, 7]} />
              <meshStandardMaterial color="#A37B4E" />
            </mesh>
            <mesh position={[0, 5, 0]}>
              <icosahedronGeometry args={[2.8, 1]} />
              <meshStandardMaterial
                color={i % 2 ? "#53B95D" : "#74C968"}
                roughness={0.9}
              />
            </mesh>
          </group>
        );
      })}
      <NormalizedGLB
        url={MODEL_PATHS.PROPS.BOAT_ROW}
        targetLength={4}
        position={[-19, -0.2, 2]}
        rotation={[0, 0.6, 0]}
      />
      <NormalizedGLB
        url={MODEL_PATHS.PROPS.BUCKET}
        targetHeight={0.7}
        position={[7, 0, -2]}
      />
    </group>
  );
}
