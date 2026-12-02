'use client';

import React from 'react';
import * as THREE from 'three';
import { QualityTier } from '@/lib/mapFramework';
import { SUMO_ARENA_RADIUS } from '@/game/sumo/config';
import { StylizedWater } from './StylizedWater';

interface SkyColosseumProps {
  arenaRadius?: number;
  ringDropWarning?: boolean;
  ringWarningTimer?: number;
  sweeperAngle?: number;
  crates?: Array<{ id: string | number; x: number; z: number; active: boolean }>;
  qualityTier?: QualityTier;
}

function ArenaPlatform({ radius }: { radius: number }) {
  return (
    <group>
      <mesh position={[0, -1.53, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[radius, radius * 0.91, 2.5, 80]} />
        <meshToonMaterial color="#FF4D00" />
      </mesh>
      <mesh position={[0, -0.18, 0]} receiveShadow>
        <cylinderGeometry args={[radius, radius, 0.36, 80]} />
        <meshToonMaterial color="#FFF2CE" />
      </mesh>
      {[0.28, 0.62].map(scale => (
        <mesh key={scale} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}>
          <ringGeometry args={[radius * scale - 0.12, radius * scale, 80]} />
          <meshToonMaterial color="#00A8CA" />
        </mesh>
      ))}
    </group>
  );
}

export function SkyColosseumArena({
  arenaRadius = SUMO_ARENA_RADIUS,
  crates = [],
  qualityTier = 'desktop',
}: SkyColosseumProps) {
  return (
    <group>
      {/* 1. Animated Stylized Turquoise Ocean Ground Floor at y = -18m below the floating platform */}
      <StylizedWater size={[950, 950]} position={[0, -18.0, 0]} waveScale={1.5} />

      {/* 2. Hovering Neo-Arcade Dirigible / Blimp (Atmospheric depth in distance) */}
      {qualityTier === 'desktop' && (
        <group position={[65, 38, -95]} rotation={[0, -0.6, 0]}>
          <mesh castShadow>
            <capsuleGeometry args={[7, 18, 8, 16]} />
            <meshStandardMaterial color="#FFD600" roughness={0.35} metalness={0.3} />
          </mesh>
          {/* Tail Fins */}
          <mesh position={[0, 4, -11]}>
            <boxGeometry args={[0.8, 8, 6]} />
            <meshStandardMaterial color="#FF4D00" roughness={0.4} metalness={0.2} />
          </mesh>
          <mesh position={[0, -4, -11]}>
            <boxGeometry args={[0.8, 8, 6]} />
            <meshStandardMaterial color="#FF4D00" roughness={0.4} metalness={0.2} />
          </mesh>
          {/* Gondola Cabin */}
          <mesh position={[0, -8.5, 0]}>
            <boxGeometry args={[3.2, 2.8, 9]} />
            <meshStandardMaterial color="#111111" roughness={0.7} metalness={0.3} />
          </mesh>
        </group>
      )}

      {/* Arena surface tracks the simulation radius */}
      <ArenaPlatform radius={arenaRadius} />

      {/* 4. Subtle Outer Ring Fall-off Indicator (At r = 25.0m carved stone rim) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <ringGeometry args={[arenaRadius - 1.1, arenaRadius - 0.15, 96]} />
        <meshBasicMaterial
          color="#FFD600"
          transparent
          opacity={0.85}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}
