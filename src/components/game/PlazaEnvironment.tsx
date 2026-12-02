'use client';

import {useMatureMode} from '@/components/ui/RoomContentMode';
import React, { useMemo, useEffect } from 'react';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { QualityTier } from '@/lib/mapFramework';

// Preload the studio-grade diorama asset
useGLTF.preload('/maps/plaza_map.glb');

export const PLAZA_RADIUS = 16.0;

export type TerrainHeightSampler = (x: number, z: number, defaultY?: number) => number;

interface PlazaEnvironmentProps {
  ballMeshRef?: React.Ref<THREE.Mesh>;
  qualityTier?: QualityTier;
  onHeightSamplerReady?: (sampler: TerrainHeightSampler) => void;
}

/**
 * Hand-Crafted Studio Island Diorama ("Stylized Snowy Diorama | Low Poly Environment")
 * Scaled to 32m x 32m footprint with zero procedural clobbering.
 * Clean, unobstructed diorama landscape: all minigames are launched via top navigation or controller mode buttons.
 */
export function PlazaEnvironment({
  ballMeshRef,
  qualityTier = 'desktop',
  onHeightSamplerReady,
}: PlazaEnvironmentProps) {
  const { scene } = useGLTF('/maps/plaza_map.glb');

  // Scaled & centered diorama model with terrain collider raycasting
  const { modelGroup, sampleHeight } = useMemo(() => {
    const clone = SkeletonUtils.clone(scene) as THREE.Group;

    // 1. Calculate island bounding box excluding the infinite ocean water mesh
    const islandBox = new THREE.Box3();
    const colliders: THREE.Mesh[] = [];

    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        const name = mesh.name.toLowerCase();

        // Remove leftover procedural/purple screen overlay mesh if any
        if (name.includes('polysurface20') || name.includes('screen')) {
          mesh.visible = false;
        }

        // The infinite water plane is named 'water_water_0' (1915m wide)
        if (!name.includes('water')) {
          const b = new THREE.Box3().setFromObject(mesh);
          islandBox.union(b);
        }

        // Add walkable surfaces (floor, snow, bridges) to height sampler colliders
        if (name.includes('floor') || name.includes('snow') || name.includes('bridge')) {
          colliders.push(mesh);
        }
      }
    });

    // 2. Uniform scale so the island spans ~32m x 32m
    const size = new THREE.Vector3();
    islandBox.getSize(size);
    const maxHoriz = Math.max(size.x, size.z) || 48.0;
    const uniformScale = 32.0 / maxHoriz;

    // 3. Center horizontally at (0, 0)
    const center = new THREE.Vector3();
    islandBox.getCenter(center);
    const offsetX = -center.x * uniformScale;
    const offsetZ = -center.z * uniformScale;

    // Align walkable courtyard top to Y = 0
    clone.scale.set(uniformScale, uniformScale, uniformScale);
    clone.position.set(offsetX, 0, offsetZ);
    clone.updateMatrixWorld(true);

    // Downward Raycaster for exact terrain height sampling
    const raycaster = new THREE.Raycaster();
    const rayOrigin = new THREE.Vector3();
    const rayDown = new THREE.Vector3(0, -1, 0);

    const sampleHeight: TerrainHeightSampler = (x: number, z: number, defaultY = 0) => {
      if (!colliders.length) return defaultY;
      rayOrigin.set(x, 25.0, z);
      raycaster.set(rayOrigin, rayDown);
      const hits = raycaster.intersectObjects(colliders, false);
      if (hits.length > 0) {
        return hits[0].point.y;
      }
      return defaultY;
    };

    return { modelGroup: clone, sampleHeight };
  }, [scene]);

  // Expose height sampler to parent (PlazaScene)
  useEffect(() => {
    if (onHeightSamplerReady) {
      onHeightSamplerReady(sampleHeight);
    }
  }, [sampleHeight, onHeightSamplerReady]);

  // Generate multi-color beach ball texture with bold arcade segments
  const mature=useMatureMode();
  const beachBallTexture = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    if (mature) {
      ctx.fillStyle='#f9dfcc';ctx.fillRect(0,0,512,256);
      for(const x of [128,384]){
        ctx.strokeStyle='#a72540';ctx.lineWidth=3;
        for(let i=0;i<14;i++){
          const a=i*Math.PI/7;
          ctx.beginPath();ctx.moveTo(x+38*Math.cos(a),128+38*Math.sin(a));
          ctx.lineTo(x+70*Math.cos(a+.12),128+70*Math.sin(a+.12));ctx.lineTo(x+120*Math.cos(a),128+120*Math.sin(a));ctx.stroke();
        }
        for(const [r,col] of [[44,'#901633'],[25,'#160e1c'],[8,'#fff8ee']] as const){
          ctx.fillStyle=col;ctx.beginPath();ctx.arc(x+(r===8?-10:0),128-(r===8?10:0),r,0,Math.PI*2);ctx.fill();
        }
      }
    } else {
    const colors = ['#00C2FF', '#FFFFFF', '#FFD600', '#FFFFFF', '#FF4D00', '#FFFFFF'];
    const segWidth = canvas.width / colors.length;

    colors.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.fillRect(i * segWidth, 0, segWidth, canvas.height);
      ctx.fillStyle = '#000000';
      ctx.fillRect(i * segWidth, 0, 3, canvas.height);
    });

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, 18);
    ctx.fillRect(0, canvas.height - 18, canvas.width, 18);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 16, canvas.width, 3);
    ctx.fillRect(0, canvas.height - 19, canvas.width, 3);

    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }, [mature]);
  useEffect(()=>()=>beachBallTexture?.dispose(),[beachBallTexture]);

  return (
    <group>
      {/* 1. Calibrated Studio Lighting Rig (No Blown-Out Whites) */}
      <color attach="background" args={['#BCE3FF']} />
      <fog attach="fog" args={['#BCE3FF', 55, 160]} />
      <hemisphereLight color="#90e0ef" groundColor="#fff1bd" intensity={0.8} />
      <ambientLight color="#E6F4FF" intensity={0.4} />
      <directionalLight
        position={[35, 60, 30]}
        color="#FFF2D6"
        intensity={1.4}
        castShadow
        shadow-mapSize-width={qualityTier === 'desktop' ? 2048 : 1024}
        shadow-mapSize-height={qualityTier === 'desktop' ? 2048 : 1024}
        shadow-bias={-0.0003}
        shadow-normalBias={0.02}
        shadow-camera-near={10}
        shadow-camera-far={160}
        shadow-camera-left={-30}
        shadow-camera-right={30}
        shadow-camera-top={30}
        shadow-camera-bottom={-30}
      />

      {/* 2. Hand-Crafted Studio Island Diorama Mesh (Clean landscape, zero physical portal clutter) */}
      <primitive object={modelGroup} />

      {/* 3. Interactive Sandbox Beach Ball Toy (Radius 0.6m in open courtyard) */}
      <mesh ref={ballMeshRef} position={[3.2, 0.6, 6.2]} castShadow>
        <sphereGeometry args={[0.6, 18, 18]} />
        {beachBallTexture ? (
          <meshStandardMaterial map={beachBallTexture} roughness={0.3} metalness={0.1} />
        ) : (
          <meshStandardMaterial color="#00C2FF" roughness={0.3} metalness={0.1} />
        )}
      </mesh>
    </group>
  );
}
