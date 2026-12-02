'use client';

import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { QualityTier } from '@/lib/mapFramework';
import { NormalizedGLB, MODEL_PATHS } from '@/lib/assetLoader';

interface TreeTransform {
  x: number;
  z: number;
  scale?: number;
  color?: string;
  rotationY?: number;
}

interface RockTransform {
  x: number;
  y?: number;
  z: number;
  scale?: number | [number, number, number];
  rotationY?: number;
}

// ==========================================
// 1. INSTANCED PINE TREES
// ==========================================
export function InstancedPineTrees({
  trees,
  qualityTier = 'desktop',
}: {
  trees: TreeTransform[];
  qualityTier?: QualityTier;
}) {
  const effectiveTrees = useMemo(() => {
    // Mobile renders ~60% of trees to preserve mobile fill rate
    if (qualityTier === 'mobile') {
      return trees.filter((_, idx) => idx % 3 !== 0);
    }
    return trees;
  }, [trees, qualityTier]);

  return (
    <group>
      {effectiveTrees.map((tree, idx) => {
        const s = tree.scale ?? 1.0;
        const color = tree.color ?? (idx % 2 === 0 ? '#2D6A4F' : '#1B4332');
        const rot = tree.rotationY ?? (idx * 1.37);

        return (
          <group key={idx} position={[tree.x, 0, tree.z]} scale={[s, s, s]} rotation={[0, rot, 0]}>
            {/* Trunk */}
            <mesh position={[0, 1.1, 0]} castShadow>
              <cylinderGeometry args={[0.32, 0.48, 2.2, 6]} />
              <meshStandardMaterial color="#7F4F24" roughness={0.8} metalness={0.05} />
            </mesh>
            {/* Tier 1 - Bottom Foliage Cone */}
            <mesh position={[0, 2.8, 0]} castShadow>
              <coneGeometry args={[2.1, 2.4, 7]} />
              <meshStandardMaterial color={color} roughness={0.65} metalness={0.05} />
            </mesh>
            {/* Tier 2 - Mid Foliage Cone */}
            <mesh position={[0, 4.2, 0]} castShadow>
              <coneGeometry args={[1.65, 2.1, 7]} />
              <meshStandardMaterial color={color} roughness={0.65} metalness={0.05} />
            </mesh>
            {/* Tier 3 - Top Foliage Cone */}
            <mesh position={[0, 5.4, 0]} castShadow>
              <coneGeometry args={[1.1, 1.8, 7]} />
              <meshStandardMaterial color={color} roughness={0.65} metalness={0.05} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

// ==========================================
// 2. COASTAL PALM TREES
// ==========================================
export function InstancedPalmTrees({
  palms,
  qualityTier = 'desktop',
}: {
  palms: TreeTransform[];
  qualityTier?: QualityTier;
}) {
  const effectivePalms = useMemo(() => {
    if (qualityTier === 'mobile') {
      return palms.filter((_, idx) => idx % 2 === 0);
    }
    return palms;
  }, [palms, qualityTier]);

  return (
    <group>
      {effectivePalms.map((palm, idx) => {
        const s = (palm.scale ?? 1.0) * 1.15;
        const rot = palm.rotationY ?? idx * 1.6;
        const lean = (idx % 3 === 0 ? 0.12 : idx % 3 === 1 ? -0.1 : 0.08);

        return (
          <group key={idx} position={[palm.x, 0, palm.z]} scale={[s, s, s]} rotation={[0, rot, 0]}>
            {/* Segmented Curved Palm Trunk */}
            <mesh position={[lean * 3, 2.5, 0]} rotation={[0, 0, -lean]} castShadow>
              <cylinderGeometry args={[0.26, 0.44, 5.2, 7]} />
              <meshStandardMaterial color="#A3704C" roughness={0.8} metalness={0.05} />
            </mesh>
            {/* Trunk Ring Ridges */}
            {[1.2, 2.4, 3.6].map((y, rIdx) => (
              <mesh key={rIdx} position={[lean * y * 1.2, y, 0]} rotation={[0, 0, -lean]}>
                <torusGeometry args={[0.34 - y * 0.02, 0.04, 4, 8]} />
                <meshStandardMaterial color="#5C3A21" roughness={0.9} metalness={0.05} />
              </mesh>
            ))}
            {/* Crown Base */}
            <group position={[lean * 5.2, 5.1, 0]}>
              <mesh castShadow>
                <sphereGeometry args={[0.42, 6, 6]} />
                <meshStandardMaterial color="#40916C" roughness={0.65} metalness={0.05} />
              </mesh>
              {/* 5 Layered Drooping Palm Fronds */}
              {[0, 1, 2, 3, 4].map((fIdx) => {
                const angle = (fIdx / 5) * Math.PI * 2;
                return (
                  <group key={fIdx} rotation={[0.3, angle, 0]}>
                    <mesh position={[0, 0, 1.8]} rotation={[-0.4, 0, 0]} castShadow>
                      <boxGeometry args={[0.65, 0.06, 2.8]} />
                      <meshStandardMaterial color={fIdx % 2 === 0 ? '#52B788' : '#74C69D'} roughness={0.6} metalness={0.05} />
                    </mesh>
                    <mesh position={[0, -0.6, 3.1]} rotation={[-0.8, 0, 0]} castShadow>
                      <boxGeometry args={[0.45, 0.05, 1.4]} />
                      <meshStandardMaterial color="#40916C" roughness={0.6} metalness={0.05} />
                    </mesh>
                  </group>
                );
              })}
            </group>
          </group>
        );
      })}
    </group>
  );
}

// ==========================================
// 3. LOW-POLY FACETED ROCK OUTCROPS
// ==========================================
export function LowPolyRocks({
  rocks,
}: {
  rocks: RockTransform[];
}) {
  return (
    <group>
      {rocks.map((r, idx) => {
        const s = r.scale ?? 1.0;
        const scaleVec: [number, number, number] = Array.isArray(s) ? s : [s, s * 0.85, s];
        const rotY = r.rotationY ?? idx * 1.7;
        const color = idx % 2 === 0 ? '#6C757D' : '#495057';

        return (
          <group key={idx} position={[r.x, r.y ?? 0.8, r.z]} scale={scaleVec} rotation={[0, rotY, idx * 0.2]}>
            <mesh castShadow receiveShadow>
              <dodecahedronGeometry args={[1.8, 0]} />
              <meshStandardMaterial color={color} roughness={0.88} metalness={0.08} flatShading={true} />
            </mesh>
            {/* Top highlight cap */}
            <mesh position={[0, 0.9, 0]} scale={[0.8, 0.5, 0.8]}>
              <dodecahedronGeometry args={[1.2, 0]} />
              <meshStandardMaterial color="#ADB5BD" roughness={0.85} metalness={0.08} flatShading={true} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

// ==========================================
// 4. COVERED SPECTATOR GRANDSTANDS
// ==========================================
export function SpectatorGrandstand({
  position,
  rotationY = 0,
  scale = 1,
}: {
  position: [number, number, number];
  rotationY?: number;
  scale?: number;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={[scale, scale, scale]}>
      {/* Real 3D Grandstand Model (Kenney Racing Kit) */}
      <NormalizedGLB
        url={MODEL_PATHS.PROPS.GRANDSTAND}
        targetWidth={16}
        fallback={
          <group>
            {/* Heavy Base Slab (Black Foundation) */}
            <mesh position={[0, 0.4, 0]} castShadow receiveShadow>
              <boxGeometry args={[16, 0.8, 8]} />
              <meshStandardMaterial color="#111111" roughness={0.7} metalness={0.2} />
            </mesh>
            {/* Rear Steel Wall */}
            <mesh position={[0, 3.2, 3.9]} castShadow>
              <boxGeometry args={[16, 4.8, 0.3]} />
              <meshStandardMaterial color="#212529" roughness={0.6} metalness={0.3} />
            </mesh>
            {/* Cantilever Sloped Canopy Roof */}
            <mesh position={[0, 5.8, 0.2]} rotation={[0.18, 0, 0]} castShadow receiveShadow>
              <boxGeometry args={[16.6, 0.35, 8.8]} />
              <meshStandardMaterial color="#FF4D00" roughness={0.4} metalness={0.2} />
            </mesh>
          </group>
        }
      />

      {/* Real Mini-Character Spectator Crowd Figurines */}
      {[
        { x: -4.5, y: 1.6, z: -0.2, rot: 0.1, model: MODEL_PATHS.CHARACTERS.MALE_A, color: '#FF4D00' },
        { x: -1.8, y: 1.6, z: -0.2, rot: -0.15, model: MODEL_PATHS.CHARACTERS.FEMALE_A, color: '#00C2FF' },
        { x: 1.8, y: 1.6, z: -0.2, rot: 0.05, model: MODEL_PATHS.CHARACTERS.MALE_B, color: '#FFD600' },
        { x: 4.5, y: 1.6, z: -0.2, rot: -0.1, model: MODEL_PATHS.CHARACTERS.FEMALE_B, color: '#00E676' },
        { x: -3.2, y: 2.3, z: 1.2, rot: -0.05, model: MODEL_PATHS.CHARACTERS.FEMALE_B, color: '#FF1493' },
        { x: 0.0, y: 2.3, z: 1.2, rot: 0.12, model: MODEL_PATHS.CHARACTERS.MALE_A, color: '#FFD600' },
        { x: 3.2, y: 2.3, z: 1.2, rot: -0.08, model: MODEL_PATHS.CHARACTERS.FEMALE_A, color: '#00C2FF' },
      ].map((spec, sIdx) => (
        <group key={sIdx} position={[spec.x, spec.y, spec.z]} rotation={[0, spec.rot, 0]}>
          <NormalizedGLB
            url={spec.model}
            targetHeight={0.95}
            tintColor={spec.color}
          />
        </group>
      ))}

      {/* Festive Pennant Garlands along canopy front */}
      {[-6.5, -3.2, 0, 3.2, 6.5].map((fx, idx) => (
        <mesh key={idx} position={[fx, 5.8, -3.8]} rotation={[0, 0, Math.PI]}>
          <coneGeometry args={[0.45, 0.7, 3]} />
          <meshBasicMaterial color={idx % 2 === 0 ? '#FFD600' : '#00C2FF'} />
        </mesh>
      ))}
    </group>
  );
}

// ==========================================
// 5. STADIUM FLOODLIGHT TOWER
// ==========================================
export function StadiumFloodlight({
  position,
  rotationY = 0,
}: {
  position: [number, number, number];
  rotationY?: number;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Heavy Concrete Foundation Base */}
      <mesh position={[0, 0.6, 0]} castShadow>
        <cylinderGeometry args={[0.9, 1.2, 1.2, 8]} />
        <meshStandardMaterial color="#212529" roughness={0.7} metalness={0.2} />
      </mesh>
      {/* Tall Steel Truss Mast */}
      <mesh position={[0, 7.5, 0]} castShadow>
        <cylinderGeometry args={[0.3, 0.5, 13, 8]} />
        <meshStandardMaterial color="#6C757D" roughness={0.5} metalness={0.4} />
      </mesh>
      {/* Floodlight Head Crossbar */}
      <mesh position={[0, 14.2, 0]}>
        <boxGeometry args={[3.8, 0.3, 0.4]} />
        <meshStandardMaterial color="#212529" roughness={0.5} metalness={0.4} />
      </mesh>
      {/* 4 Luminous Floodlight Lamp Housings */}
      {[-1.4, -0.45, 0.45, 1.4].map((lx, idx) => (
        <group key={idx} position={[lx, 14.5, 0.1]} rotation={[-0.35, 0, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.7, 0.6, 0.5]} />
            <meshStandardMaterial color="#FFD600" roughness={0.35} metalness={0.4} />
          </mesh>
          <mesh position={[0, 0, 0.28]}>
            <planeGeometry args={[0.6, 0.5]} />
            <meshBasicMaterial color="#FFFFFF" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

// ==========================================
// 6. DRIFTING LOW-POLY CLOUDS
// ==========================================
export function DriftingSkyClouds({
  clouds,
}: {
  clouds: Array<{ x: number; y: number; z: number; scale?: number }>;
}) {
  const groupRef = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    // Gentle horizon drift
    groupRef.current.children.forEach((c, idx) => {
      c.position.x += delta * (0.8 + (idx % 3) * 0.3);
      if (c.position.x > 220) c.position.x = -220;
    });
  });

  return (
    <group ref={groupRef}>
      {clouds.map((cloud, idx) => {
        const s = (cloud.scale ?? 1.0) * 1.3;
        return (
          <group key={idx} position={[cloud.x, cloud.y, cloud.z]} scale={[s, s * 0.7, s]}>
            {/* Center Puff */}
            <mesh position={[0, 0, 0]}>
              <sphereGeometry args={[7, 7, 7]} />
              <meshStandardMaterial color="#FFFFFF" roughness={0.9} metalness={0.0} />
            </mesh>
            {/* Left Puff */}
            <mesh position={[-5, -0.6, 0]}>
              <sphereGeometry args={[5.2, 6, 6]} />
              <meshStandardMaterial color="#FFFFFF" roughness={0.9} metalness={0.0} />
            </mesh>
            {/* Right Puff */}
            <mesh position={[5.2, -0.5, 0]}>
              <sphereGeometry args={[5.8, 6, 6]} />
              <meshStandardMaterial color="#FFFFFF" roughness={0.9} metalness={0.0} />
            </mesh>
            {/* Front Puff */}
            <mesh position={[0.8, -0.8, 3.2]}>
              <sphereGeometry args={[4.2, 6, 6]} />
              <meshStandardMaterial color="#FFFFFF" roughness={0.9} metalness={0.0} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}
