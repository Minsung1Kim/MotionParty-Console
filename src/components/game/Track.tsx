'use client';

import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { useDriftRuntime } from '@/game/drift/RuntimeContext';
import { QualityTier } from '@/lib/mapFramework';
import { MODEL_PATHS } from '@/lib/assetLoader';
import { DriftingSkyClouds } from './environment/EnvironmentKit';
import { TrackGeometry } from '@/game/drift/TrackGeometry';


function ItemBoxesMesh() {
  const { ITEM_BOXES } = useDriftRuntime();
  const gltf = useGLTF(MODEL_PATHS.ITEMS.MYSTERY_BOX);
  const groupRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (!groupRef.current) return;
    const t = state.clock.getElapsedTime();
    groupRef.current.children.forEach((child, idx) => {
      const box = ITEM_BOXES[idx];
      if (box) {
        child.visible = box.active;
        if (box.active) {

          // Smooth 3D spin of the mystery block
          const modelGroup = child.children[0] as THREE.Group;
          if (modelGroup) {
            modelGroup.position.y = Math.sin(t * 3.2 + idx * 0.8) * 0.2;
            modelGroup.rotation.y = t * 2.0 + idx * 0.5;
          }
        }
      }
    });
  });

  return (
    <group ref={groupRef}>
      {ITEM_BOXES.map((box) => (
        <group key={box.id} position={[box.x, box.y, box.z]}>
          {/* Floating prize capsule */}
          <primitive object={SkeletonUtils.clone(gltf.scene)} />

          {/* Asphalt Ground Shadow Decal Ring */}
          <mesh position={[0, -0.86, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.2, 0.9, 24]} />
            <meshBasicMaterial color="#141619" transparent opacity={0.45} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function BoostPadsMesh() {
  const { BOOST_PADS } = useDriftRuntime();
  const gltf = useGLTF(MODEL_PATHS.ITEMS.BOOST_PAD);

  return (
    <group>
      {BOOST_PADS.map((pad, idx) => (
        <group
          key={idx}
          position={[pad.position.x, pad.position.y + 0.02, pad.position.z]}
          rotation={[0, pad.rotation - Math.PI, 0]}
        >
          <primitive object={SkeletonUtils.clone(gltf.scene)} />
        </group>
      ))}
    </group>
  );
}

function BananaHazardsMesh() {
  const { activeBananaHazards } = useDriftRuntime();
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    group.current?.children.forEach((child, i) => {
      const banana = activeBananaHazards[i];
      child.visible = !!banana?.active;
      if (banana) child.position.set(banana.x, banana.y + 0.2, banana.z);
    });
  });
  return <group ref={group}>{Array.from({length:64},(_,i)=><mesh key={i} visible={false}><coneGeometry args={[0.5,0.7,5]} /><meshToonMaterial color="#FFD600" /></mesh>)}</group>;
}

const SKY_CLOUDS = [
  { x: -75, y: 48, z: -60, scale: 1.4 },
  { x: 80, y: 55, z: -80, scale: 1.7 },
  { x: -90, y: 52, z: 70, scale: 1.5 },
  { x: 85, y: 46, z: 75, scale: 1.6 },
];

function CoastalScenery({ path }: { path: string }) {
  const gltf = useGLTF(path);

  const sceneryScene = React.useMemo(() => {
    if (!gltf.scene) return null;
    const cloned = SkeletonUtils.clone(gltf.scene);
    cloned.traverse((child) => {
      // Hide the legacy road mesh so our continuous, snag-free TrackGeometry renders
      if (['DriftTrack_Road', 'OLD_LEGACY_ROAD_HIDDEN', 'NEW_TRACK_1_CENTERLINE'].includes(child.name)) {
        child.visible = false;
      } else if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (mesh.material) {
          (mesh.material as THREE.Material).needsUpdate = true;
        }
      }
    });
    return cloned;
  }, [gltf.scene]);

  return sceneryScene ? <primitive object={sceneryScene} /> : null;
}

function FinishGantry() {
  const { track, spline } = useDriftRuntime();
  const frame = spline.frames[Math.floor(track.startingGrid.startT * spline.frames.length)];
  const texture = React.useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1024; canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFD600'; ctx.fillRect(0, 0, 1024, 128);
    ctx.fillStyle = '#000'; ctx.font = 'bold 58px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(track.name + ' • FINISH', 512, 64);
    const result = new THREE.CanvasTexture(canvas);
    result.colorSpace = THREE.SRGBColorSpace;
    return result;
  }, [track.name]);
  useEffect(() => () => texture.dispose(), [texture]);
  const span = track.roadWidth + 4;
  return <group position={frame.position} rotation={[0, Math.atan2(frame.tangent.x, frame.tangent.z), 0]}>
    {[-1,1].map(side => <mesh key={side} position={[side * span / 2, 3.5, 0]}><boxGeometry args={[0.8,7,0.8]} /><meshToonMaterial color="#FF4D00" /></mesh>)}
    <mesh position={[0,7,0]}><boxGeometry args={[span+1,2.4,0.6]} /><meshToonMaterial color="#000" /></mesh>
    {[0,Math.PI].map((rotation,i)=><mesh key={i} position={[0,7,i ? -0.32 : 0.32]} rotation={[0,rotation,0]}><planeGeometry args={[span,2]} /><meshBasicMaterial map={texture} /></mesh>)}
  </group>;
}

function Windmill({x,z,angle}:{x:number;z:number;angle:number}) {
  const sails=useRef<THREE.Group>(null);
  useFrame((_,dt)=>{if(sails.current)sails.current.rotation.z+=dt*.5;});
  return <group position={[x,0,z]} rotation-y={angle}>
    <mesh position-y={6}><cylinderGeometry args={[3,4.6,12,10]}/><meshToonMaterial color="#FFF3C7"/></mesh>
    <mesh position-y={13.4}><coneGeometry args={[4,3.5,10]}/><meshToonMaterial color="#EA513C"/></mesh>
    <group ref={sails} position={[0,10,4.8]}>
      {[0,1,2,3].map(i=><group key={i} rotation-z={i*Math.PI/2}>
        <mesh position={[0,3.6,0]}><boxGeometry args={[.36,7.2,.35]}/><meshToonMaterial color="#44382E"/></mesh>
        <mesh position={[.72,4.8,0]}><boxGeometry args={[1.35,4.2,.23]}/><meshToonMaterial color="#FFFDF7"/></mesh>
      </group>)}
      <mesh><sphereGeometry args={[.85,8,6]}/><meshToonMaterial color="#FFBA27"/></mesh>
    </group>
  </group>;
}

function SpeedwayScenery() {
  const { spline, track } = useDriftRuntime();
  return <group>
    <FinishGantry />
    <mesh rotation={[-Math.PI/2,0,0]} position={[0,-0.12,0]} receiveShadow><planeGeometry args={[700,700]} /><meshToonMaterial color={track.scenery.ground} /></mesh>
    {Array.from({length:20},(_,i)=> {
      const f = spline.frames[Math.floor(i/20*spline.frames.length)];
      const p = f.position.clone().addScaledVector(f.binormal, -32);
      return <group key={i} position={[p.x,0,p.z]}>
        <mesh position={[0,1,0]}><cylinderGeometry args={[1.8,2,2,10]} /><meshToonMaterial color="#FFFDF7" /></mesh>
        <mesh position={[0,4,0]} castShadow><sphereGeometry args={[3,8,6]} /><meshToonMaterial color={i%2 ? '#00A85A' : '#FFD600'} /></mesh>
      </group>;
    })}
    {track.scenery.kind==='windmill' ? <>
      <Windmill x={115} z={-49} angle={1.8}/>
      <Windmill x={54} z={45} angle={.7}/>
      <Windmill x={-68} z={-20} angle={-1.5}/>
    </> : [-35,0,35].map((x,i)=><group key={x} position={[x,0,0]}>
      <mesh position={[0,2,0]}><cylinderGeometry args={[5,6,4,12]} /><meshToonMaterial color={['#FF4D00','#00C2FF','#FF1493'][i]} /></mesh>
      <mesh position={[0,5,0]}><coneGeometry args={[7,3,12]} /><meshToonMaterial color="#FFFDF7" /></mesh>
    </group>)}
  </group>;
}

export const Track = React.memo(function Track({}: { qualityTier?: QualityTier }) {
  const { track: activeTrack, spline: activeTrackSpline } = useDriftRuntime();
  return (
    <group>
      {/* 1. Procedural Snag-Free Track Ribbon (Road, Curbs, Guardrails, Finish Line) */}
      <TrackGeometry track={activeTrack} spline={activeTrackSpline} />

      {/* 2. Visual-Only Studio Scenery (Pit Building, Terrain, Tents, Trees, Stadium Lights) */}
      {activeTrack.sceneryGlb ? <CoastalScenery path={activeTrack.sceneryGlb} /> : <SpeedwayScenery />}

      {/* 3. Authentic 3D Chevron Speed Boost Pads along Spline */}
      <BoostPadsMesh />

      {/* 4. Mystery Item Boxes along Spline */}
      <ItemBoxesMesh />

      {/* 5. Dropped Banana Hazards */}
      <BananaHazardsMesh />

      {/* 6. Drifting Low-Poly Sky Clouds */}
      <DriftingSkyClouds clouds={SKY_CLOUDS} />
    </group>
  );
});
