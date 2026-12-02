'use client';

import React, { useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { FishTier } from '@/lib/types';
import { NormalizedGLB, MODEL_PATHS } from '@/lib/assetLoader';

interface ArticulatedFishMeshProps {
  tier: FishTier;
  scale?: number;
  tailWag?: number;
  isChasing?: boolean;
  isThrashing?: boolean;
  isBreaching?: boolean;
  showCrown?: boolean;
}

export const FISH_TIER_PALETTE: Record<
  FishTier,
  {
    primary: string;
    belly: string;
    fin: string;
    accent: string;
    name: string;
    baseScale: number;
  }
> = {
  MINNOW: {
    primary: '#00C2FF',
    belly: '#E0F7FA',
    fin: '#0096C7',
    accent: '#FFFFFF',
    name: 'SILVER MINNOW',
    baseScale: 0.28,
  },
  BASS: {
    primary: '#00E676',
    belly: '#FFFDF0',
    fin: '#2D6A4F',
    accent: '#FFD600',
    name: 'EMERALD BASS',
    baseScale: 0.50,
  },
  LUNKER: {
    primary: '#FFD600',
    belly: '#FFF3B0',
    fin: '#FF9E00',
    accent: '#FF4D00',
    name: 'GOLDEN LUNKER',
    baseScale: 0.80,
  },
  BOOT: {
    primary: '#8D6E63',
    belly: '#5D4037',
    fin: '#4E342E',
    accent: '#3E2723',
    name: 'OLD BOOT',
    baseScale: 0.42,
  },
};

/**
 * High-Performance Articulated 3D Fish Model
 * Features sculpted cel-shaded body, dorsal & pectoral fins, dark pill eyes,
 * and dynamic wagging caudal fin. Renders Golden Lunker with 3D crown aura.
 */
export function ArticulatedFishMesh({
  tier,
  scale = 1.0,
  tailWag,
  isChasing = false,
  isThrashing = false,
  showCrown,
}: ArticulatedFishMeshProps) {
  const fishGroupRef = useRef<THREE.Group>(null);
  const tailRef = useRef<THREE.Group>(null);
  const crownRef = useRef<THREE.Group>(null);
  const palette = FISH_TIER_PALETTE[tier];
  const finalScale = scale * palette.baseScale;

  useFrame((state) => {
    // 60Hz tail-wag yaw oscillation on real 3D .glb fish model
    if (fishGroupRef.current) {
      if (tailWag !== undefined) {
        fishGroupRef.current.rotation.y = tailWag;
      } else {
        const speed = isThrashing ? 26 : isChasing ? 18 : 8;
        const amp = isThrashing ? 0.35 : isChasing ? 0.22 : 0.14;
        fishGroupRef.current.rotation.y = Math.sin(state.clock.elapsedTime * speed) * amp;
      }
    }

    // Procedural fallback tail wagging
    if (tailRef.current && tailWag === undefined) {
      const speed = isThrashing ? 28 : isChasing ? 18 : 7;
      const amp = isThrashing ? 0.75 : isChasing ? 0.55 : 0.32;
      tailRef.current.rotation.y = Math.sin(state.clock.elapsedTime * speed) * amp;
    } else if (tailRef.current && tailWag !== undefined) {
      tailRef.current.rotation.y = tailWag;
    }

    if (crownRef.current) {
      crownRef.current.rotation.y = state.clock.elapsedTime * 2.2;
    }
  });

  // Handle OLD BOOT easter egg entity
  if (tier === 'BOOT') {
    return (
      <group scale={[finalScale, finalScale, finalScale]} rotation={[0, 0, 0]}>
        {/* Boot Sole */}
        <mesh position={[0, -0.22, 0.1]} castShadow>
          <boxGeometry args={[0.42, 0.12, 0.85]} />
          <meshStandardMaterial color="#2B1810" roughness={0.85} metalness={0.05} />
        </mesh>
        {/* Foot Toe */}
        <mesh position={[0, -0.08, 0.28]} castShadow>
          <boxGeometry args={[0.38, 0.22, 0.44]} />
          <meshStandardMaterial color="#5D4037" roughness={0.85} metalness={0.05} />
        </mesh>
        {/* Ankle / Shaft */}
        <mesh position={[0, 0.2, -0.05]} rotation={[-0.1, 0, 0]} castShadow>
          <cylinderGeometry args={[0.18, 0.2, 0.55, 8]} />
          <meshStandardMaterial color="#8D6E63" roughness={0.85} metalness={0.05} />
        </mesh>
        {/* Top Rim */}
        <mesh position={[0, 0.48, -0.08]} rotation={[-0.1, 0, 0]}>
          <torusGeometry args={[0.19, 0.04, 6, 12]} />
          <meshStandardMaterial color="#3E2723" roughness={0.85} metalness={0.05} />
        </mesh>
        {/* Waterlogged Patch */}
        <mesh position={[0.18, 0.12, 0.05]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[0.15, 0.15]} />
          <meshBasicMaterial color="#00E676" />
        </mesh>
      </group>
    );
  }

  const isLunker = tier === 'LUNKER' || showCrown;
  const fishModelUrl =
    tier === 'LUNKER'
      ? MODEL_PATHS.FISH.LUNKER
      : tier === 'BASS'
      ? MODEL_PATHS.FISH.BASS
      : MODEL_PATHS.FISH.MINNOW;

  const targetLength =
    tier === 'LUNKER'
      ? 2.2 * scale
      : tier === 'BASS'
      ? 1.2 * scale
      : 0.75 * scale;

  return (
    <group>
      {/* 1. Real 3D GLB Fish Model with 60fps Tail-Wag Yaw Articulation */}
      <group ref={fishGroupRef}>
        <NormalizedGLB
          url={fishModelUrl}
          targetLength={targetLength}
          rotationYOffset={0}
          fallback={
            <group scale={[finalScale, finalScale * 0.75, finalScale * 1.5]}>
              {/* Main Sculpted Torso & Head */}
              <mesh castShadow receiveShadow>
                <sphereGeometry args={[0.48, 12, 10]} />
                <meshStandardMaterial color={palette.primary} roughness={0.32} metalness={0.2} />
              </mesh>

              {/* Underbelly Accent */}
              <mesh position={[0, -0.16, 0.02]} scale={[0.82, 0.65, 0.88]}>
                <sphereGeometry args={[0.44, 10, 8]} />
                <meshStandardMaterial color={palette.belly} roughness={0.35} metalness={0.15} />
              </mesh>

              {/* Snout Cone */}
              <mesh position={[0, -0.02, 0.48]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                <coneGeometry args={[0.3, 0.35, 8]} />
                <meshStandardMaterial color={palette.primary} roughness={0.32} metalness={0.2} />
              </mesh>

              {/* Dynamic Articulated Caudal Tail Fin */}
              <group ref={tailRef} position={[0, 0, -0.45]}>
                <mesh position={[0, 0, -0.15]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                  <cylinderGeometry args={[0.14, 0.22, 0.32, 6]} />
                  <meshStandardMaterial color={palette.primary} roughness={0.32} metalness={0.2} />
                </mesh>
                <mesh position={[0, 0, -0.36]} rotation={[-Math.PI / 2, 0, 0]} castShadow>
                  <coneGeometry args={[0.34, 0.45, 3]} />
                  <meshStandardMaterial color={palette.fin} roughness={0.35} metalness={0.2} />
                </mesh>
              </group>
            </group>
          }
        />
      </group>

      {/* 2. Golden Lunker Crown & Sparkle Aura */}
      {isLunker && (
        <group ref={crownRef} position={[0, 0.6 * finalScale, 0.1]} scale={[0.65, 0.65, 0.65]}>
          {/* Gold Crown Circlet */}
          <mesh rotation={[Math.PI, 0, 0]} castShadow>
            <cylinderGeometry args={[0.35, 0.22, 0.35, 5]} />
            <meshStandardMaterial color="#FFD600" roughness={0.25} metalness={0.8} />
          </mesh>
          {/* Crown Ruby Jewels */}
          {[0, 1, 2, 3, 4].map((i) => {
            const ang = (i * Math.PI * 2) / 5;
            return (
              <mesh
                key={i}
                position={[Math.cos(ang) * 0.3, 0.1, Math.sin(ang) * 0.3]}
              >
                <sphereGeometry args={[0.06, 6, 6]} />
                <meshBasicMaterial color="#FF1493" />
              </mesh>
            );
          })}
          {/* Sparkle Pips */}
          {[0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2].map((ang, idx) => (
            <mesh
              key={`sp-${idx}`}
              position={[Math.cos(ang) * 0.55, Math.sin(idx * 2) * 0.15, Math.sin(ang) * 0.55]}
            >
              <octahedronGeometry args={[0.07]} />
              <meshBasicMaterial color="#FFFFFF" />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
}
