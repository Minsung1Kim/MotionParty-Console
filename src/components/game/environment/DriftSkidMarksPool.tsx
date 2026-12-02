'use client';

import React, { useRef, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { KartPhysicsState } from '@/lib/physics';

const MAX_SKID_MARKS = 160;

interface DriftSkidMarksPoolProps {
  kartStatesRef: React.MutableRefObject<Record<string, KartPhysicsState>>;
  activePlayerIds: string[];
}

/**
 * Zero-GC Pre-allocated InstancedMesh Pool for Drift GP Tire Skid Marks
 * Stamps dark rubber tire decals onto the asphalt at 60fps behind rear wheels
 * when karts are drifting at speed.
 */
export function DriftSkidMarksPool({
  kartStatesRef,
  activePlayerIds,
}: DriftSkidMarksPoolProps) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const headIdxRef = useRef(0);
  const tickCounterRef = useRef(0);

  const dummy = useMemo(() => new THREE.Object3D(), []);

  // Initialize all instances below ground so they are invisible
  useFrame(() => {
    if (!meshRef.current) return;

    // First frame initialization
    if (headIdxRef.current === 0 && tickCounterRef.current === 0) {
      dummy.position.set(0, -999, 0);
      dummy.scale.set(0, 0, 0);
      dummy.updateMatrix();
      for (let i = 0; i < MAX_SKID_MARKS; i++) {
        meshRef.current.setMatrixAt(i, dummy.matrix);
      }
      meshRef.current.instanceMatrix.needsUpdate = true;
    }

    tickCounterRef.current++;
    // Throttle stamping to every 2 frames for smooth continuous skid ribbons without density overlap
    if (tickCounterRef.current % 2 !== 0) return;

    let stamped = false;
    const karts = kartStatesRef.current;

    for (let pIdx = 0; pIdx < activePlayerIds.length; pIdx++) {
      const id = activePlayerIds[pIdx];
      const k = karts[id];
      if (!k || !k.isDrifting || Math.abs(k.speed) < 3.0) continue;

      const cosH = Math.cos(k.heading);
      const sinH = Math.sin(k.heading);

      // Left rear tire offset [-0.68, 0, -0.95]
      // Right rear tire offset [0.68, 0, -0.95]
      const rearZOffset = -0.95;
      const wheelWidth = 0.68;

      const leftX = k.x + (cosH * -wheelWidth + sinH * -rearZOffset);
      const leftZ = k.z + (-sinH * -wheelWidth + cosH * -rearZOffset);

      const rightX = k.x + (cosH * wheelWidth + sinH * -rearZOffset);
      const rightZ = k.z + (-sinH * wheelWidth + cosH * -rearZOffset);

      // Stamp Left Tire Skid Mark
      let idx = headIdxRef.current;
      dummy.position.set(leftX, 0.055, leftZ);
      dummy.rotation.set(-Math.PI / 2, 0, -k.heading);
      dummy.scale.set(1.0, 1.0, 1.0);
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(idx, dummy.matrix);

      // Stamp Right Tire Skid Mark
      idx = (idx + 1) % MAX_SKID_MARKS;
      dummy.position.set(rightX, 0.055, rightZ);
      dummy.rotation.set(-Math.PI / 2, 0, -k.heading);
      dummy.scale.set(1.0, 1.0, 1.0);
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(idx, dummy.matrix);

      headIdxRef.current = (idx + 1) % MAX_SKID_MARKS;
      stamped = true;
    }

    if (stamped) {
      meshRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, MAX_SKID_MARKS]}
      frustumCulled={false}
    >
      <planeGeometry args={[0.26, 0.52]} />
      <meshBasicMaterial
        color="#15171C"
        transparent
        opacity={0.48}
        depthWrite={false}
        side={THREE.DoubleSide}
      />
    </instancedMesh>
  );
}
