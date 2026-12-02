'use client';

import {useMatureMode} from '@/components/ui/RoomContentMode';
import React, { useRef, useMemo } from 'react';
import * as THREE from 'three';
import {KartTrails} from './KartTrails';
import { useFrame } from '@react-three/fiber';
import { Billboard } from '@react-three/drei';
import { KartPhysicsState } from '@/lib/physics';
import { PlayerData } from '@/lib/types';
import { BloodCircuitSUV } from './BloodCircuitSUV';
import { AvatarMesh, PlayerNameplate } from './AvatarMesh';
import { NormalizedGLB, MODEL_PATHS } from '@/lib/assetLoader';

interface KartProps {
  player: PlayerData;
  stateRef: React.MutableRefObject<KartPhysicsState>;
  isHost?: boolean;
  variant?: 'racer' | 'sumo';
}

export function Kart({ player, stateRef, isHost = false, variant = 'racer' }: KartProps) {
  const mature=useMatureMode();
  const rootGroupRef = useRef<THREE.Group>(null);
  const chassisGroupRef = useRef<THREE.Group>(null);
  const driverGroupRef = useRef<THREE.Group>(null);

  const carModelUrl = useMemo(() => {
    if (variant === 'sumo') {
      return MODEL_PATHS.ITEMS.BUMPER_CAR;
    }
    return MODEL_PATHS.ITEMS.GO_KART;
  }, [variant]);

  const shockwaveMeshRef = useRef<THREE.Mesh>(null);
  const wrongWayRef = useRef<THREE.Group>(null);
  const recoveringRef = useRef<THREE.Group>(null);

  // 60Hz Physics & Animation Update
  useFrame(({clock},dt) => {
    const s = stateRef.current;
    if (!s || !rootGroupRef.current) return;

    // 1. Move root group to world position and sync heading/pitch
    rootGroupRef.current.position.set(s.x, s.y, s.z);
    rootGroupRef.current.rotation.y = s.heading;
    rootGroupRef.current.rotation.x = s.pitch || 0;

    // 2. Chassis tilt (body roll in turns/drift)
    if (chassisGroupRef.current) {
      chassisGroupRef.current.rotation.z = s.bodyTilt;
      chassisGroupRef.current.position.y = (mature && variant==='racer'?0:0.35) + (s.isDrifting ? Math.sin(clock.elapsedTime * 30) * 0.03 : 0);
    }

    // Driver lean into corners (roll = -steer * 0.28, yaw = -steer * 0.45)
    if (driverGroupRef.current) {
      const targetRoll = -s.steerAngle * 0.28;
      const targetYaw = -s.steerAngle * 0.45;
      driverGroupRef.current.rotation.z = THREE.MathUtils.damp(driverGroupRef.current.rotation.z, targetRoll, 17, dt);
      driverGroupRef.current.rotation.y = THREE.MathUtils.damp(driverGroupRef.current.rotation.y, targetYaw, 17, dt);
    }

    // 7. Shockwave Emergency Pulse
    if (shockwaveMeshRef.current) {
      if (s.shockwaveEffectTimer > 0) {
        shockwaveMeshRef.current.visible = true;
        const prog = 1.0 - (s.shockwaveEffectTimer / 0.6);
        const radius = 1.0 + prog * 7.5;
        shockwaveMeshRef.current.scale.set(radius, radius, 1);
        (shockwaveMeshRef.current.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1.0 - prog);
      } else {
        shockwaveMeshRef.current.visible = false;
      }
    }

    // 8. Overhead Alerts
    if (wrongWayRef.current) wrongWayRef.current.visible = s.isWrongWay;
    if (recoveringRef.current) recoveringRef.current.visible = s.isRecovering;
  });

  return (
    <group ref={rootGroupRef}>
      {/* Expanding shockwave energy ring */}
      <mesh
        ref={shockwaveMeshRef}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.15, 0]}
        visible={false}
      >
        <ringGeometry args={[0.85, 1.25, 32]} />
        <meshBasicMaterial color="#00C2FF" transparent opacity={0.8} side={THREE.DoubleSide} />
      </mesh>

      {/* Crisp, Compact Player Nameplate Tag (Height: 1.8m, distanceFactor=14) */}
      <PlayerNameplate player={player} isHost={isHost} height={mature && variant==='racer'?2.55:1.8} />

      {/* Main Chassis Assembly (tilts with bodyTilt) */}
      <group ref={chassisGroupRef} position={[0, 0.05, 0]}>
        {mature && variant==='racer' ? <BloodCircuitSUV player={player} readCombat={()=>stateRef.current.combat} readSpeed={()=>stateRef.current.speed}/> : <>
        <NormalizedGLB
          url={carModelUrl}
          targetLength={variant === 'sumo' ? 2.5 : 2.7}
          rotationYOffset={0}
          tintColor={player.color}
        />

        {/* Seated Toy-Vinyl Person Driver in Cockpit */}
        <group ref={driverGroupRef} position={[0, variant === 'sumo' ? 0.38 : 0.28, variant === 'sumo' ? 0.05 : -0.1]}>
          <AvatarMesh
            player={player}
            seated={true}
            isHost={isHost}
            steerAngle={stateRef.current?.steerAngle || 0}
          />
        </group>

        </>}
        <KartTrails driftTier={()=>stateRef.current.isDrifting?stateRef.current.driftTier:0} boosting={()=>stateRef.current.boostTimer>0}/>
      </group>
    </group>
  );
}
