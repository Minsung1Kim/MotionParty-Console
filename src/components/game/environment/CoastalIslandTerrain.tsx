'use client';

import React, { useMemo } from 'react';
import * as THREE from 'three';
import { QualityTier } from '@/lib/mapFramework';
import { StylizedWater } from '@/components/game/environment/StylizedWater';
import { VISUAL_THEME } from '@/theme/visualTheme';
import { getMowedTurfTextures } from '@/lib/proceduralTextures';

export function CoastalIslandTerrain({
  qualityTier = 'desktop',
}: {
  qualityTier?: QualityTier;
}) {
  const turfTex = useMemo(() => getMowedTurfTextures(16, 16), []);

  return (
    <group>
      {/* 1. Animated Stylized Turquoise Ocean Plane (Extends 950m to Horizon with Shoreline Foam) */}
      <StylizedWater
        size={[950, 950]}
        position={[0, -1.2, 0]}
        shoreRadius={120}
        waveScale={1.2}
      />

      {/* 2. Sandy Shoreline Beach Plateau (Y = -0.45m) */}
      <mesh position={[0, -0.45, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[120, 36]} />
        <meshStandardMaterial
          color={VISUAL_THEME.sandCoastal.color}
          roughness={VISUAL_THEME.sandCoastal.roughness}
          metalness={VISUAL_THEME.sandCoastal.metalness}
        />
      </mesh>
      {/* Shoreline Sand Skirt Cylinder */}
      <mesh position={[0, -0.85, 0]}>
        <cylinderGeometry args={[120, 122, 0.8, 36, 1, true]} />
        <meshStandardMaterial
          color="#D8B168"
          roughness={0.92}
          metalness={0.02}
        />
      </mesh>

      {/* 3. Main Island Grassy Bedrock Plateau (Tier 1: Y = -0.05m to Y = 0.0m) */}
      <mesh position={[0, -0.05, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[106, 36]} />
        <meshStandardMaterial
          color={VISUAL_THEME.turfEmerald.color}
          roughness={VISUAL_THEME.turfEmerald.roughness}
          metalness={VISUAL_THEME.turfEmerald.metalness}
          map={turfTex.map}
          roughnessMap={turfTex.roughnessMap}
        />
      </mesh>
      {/* Grassy Cliff Drop-Off to Beach */}
      <mesh position={[0, -0.25, 0]}>
        <cylinderGeometry args={[106, 107.5, 0.45, 36, 1, true]} />
        <meshStandardMaterial
          color={VISUAL_THEME.cliffLimestone.color}
          roughness={VISUAL_THEME.cliffLimestone.roughness}
          metalness={VISUAL_THEME.cliffLimestone.metalness}
        />
      </mesh>

      {/* 4. Terraced Green Infield Hills (Repositioned to [6, 0, 14] with r=16m to strictly clear track) */}
      <group position={[6, 0, 14]}>
        <mesh position={[0, 0.8, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <circleGeometry args={[16, 24]} />
          <meshStandardMaterial
            color={VISUAL_THEME.turfSage.color}
            roughness={VISUAL_THEME.turfSage.roughness}
            metalness={VISUAL_THEME.turfSage.metalness}
            map={turfTex.map}
            roughnessMap={turfTex.roughnessMap}
          />
        </mesh>
        <mesh position={[0, 0.4, 0]}>
          <cylinderGeometry args={[16, 17.5, 0.8, 24, 1, true]} />
          <meshStandardMaterial
            color={VISUAL_THEME.cliffLimestone.color}
            roughness={VISUAL_THEME.cliffLimestone.roughness}
            metalness={VISUAL_THEME.cliffLimestone.metalness}
          />
        </mesh>
      </group>

      {/* 6. Rocky Outer Cliff Bluff Overlooking Ocean at [82, 0, 82] (Safely >26m away from Turn 1) */}
      <group position={[82, 0, 82]}>
        {/* Tiered Rock Mountain Base */}
        <mesh position={[0, 3.5, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[12, 18, 7, 8]} />
          <meshStandardMaterial color="#6C757D" roughness={0.9} metalness={0.1} flatShading={true} />
        </mesh>
        <mesh position={[0, 8.0, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[7, 12, 4, 8]} />
          <meshStandardMaterial color="#495057" roughness={0.9} metalness={0.1} flatShading={true} />
        </mesh>
        {/* Grassy Cliff Top Cap */}
        <mesh position={[0, 10.1, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[7.2, 8]} />
          <meshStandardMaterial color="#74C660" roughness={0.75} metalness={0.05} />
        </mesh>

        {/* 7. Iconic Red & White Striped Coastal Lighthouse */}
        <group position={[0, 10.2, 0]}>
          {/* Stone Base */}
          <mesh position={[0, 1.2, 0]} castShadow>
            <cylinderGeometry args={[2.2, 2.8, 2.4, 10]} />
            <meshStandardMaterial color="#212529" roughness={0.6} metalness={0.2} />
          </mesh>
          {/* Tapered Tower Bands (Red / White Alternating) */}
          {[0, 1, 2, 3, 4].map((bandIdx) => {
            const bY = 2.4 + bandIdx * 2.2 + 1.1;
            const rTop = 2.2 - (bandIdx + 1) * 0.18;
            const rBot = 2.2 - bandIdx * 0.18;
            const color = bandIdx % 2 === 0 ? '#E63946' : '#F1FAEE';
            return (
              <mesh key={bandIdx} position={[0, bY, 0]} castShadow>
                <cylinderGeometry args={[rTop, rBot, 2.2, 10]} />
                <meshStandardMaterial color={color} roughness={0.4} metalness={0.15} />
              </mesh>
            );
          })}
          {/* Lantern Room Platform Gallery */}
          <mesh position={[0, 14.7, 0]} castShadow>
            <cylinderGeometry args={[2.0, 1.4, 0.6, 10]} />
            <meshStandardMaterial color="#212529" roughness={0.5} metalness={0.3} />
          </mesh>
          {/* Glass Lantern Housing */}
          <mesh position={[0, 16.0, 0]}>
            <cylinderGeometry args={[1.6, 1.6, 2.0, 8]} />
            <meshBasicMaterial color="#FFD600" transparent opacity={0.88} />
          </mesh>
          {/* Dome Roof & Lightning Rod */}
          <mesh position={[0, 17.5, 0]} castShadow>
            <sphereGeometry args={[1.7, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color="#E63946" roughness={0.35} metalness={0.25} />
          </mesh>
          <mesh position={[0, 19.0, 0]}>
            <cylinderGeometry args={[0.08, 0.08, 2.4, 4]} />
            <meshStandardMaterial color="#FFD600" roughness={0.3} metalness={0.6} />
          </mesh>
        </group>
      </group>

      {/* 8. Coastal Ocean Rock Breakwaters (Desktop extra scenic boulders) */}
      {qualityTier === 'desktop' && (
        <group>
          {[-70, -40, 20, 60, 95].map((bx, idx) => {
            const bz = idx % 2 === 0 ? 112 : -112;
            return (
              <group key={idx} position={[bx, -1.0, bz]} rotation={[0, idx * 1.4, 0]}>
                <mesh castShadow receiveShadow>
                  <dodecahedronGeometry args={[5.2 + (idx % 3) * 1.5, 0]} />
                  <meshStandardMaterial color="#495057" roughness={0.9} metalness={0.1} flatShading={true} />
                </mesh>
                {/* Crashing White Splash Ring */}
                <mesh position={[0, 0.3, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                  <ringGeometry args={[5.5, 7.8, 16]} />
                  <meshBasicMaterial color="#FFFFFF" transparent opacity={0.65} side={THREE.DoubleSide} />
                </mesh>
              </group>
            );
          })}
        </group>
      )}
    </group>
  );
}
