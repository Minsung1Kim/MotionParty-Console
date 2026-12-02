'use client';

import React, { useRef, useMemo, useState, useCallback } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { PlayerData, PlazaAvatarState, SensorInput, WorldStatePacket } from '@/lib/types';
import { soundEngine } from '@/lib/sound';
import { AvatarMesh } from './AvatarMesh';
import { PlazaEnvironment, PLAZA_RADIUS, TerrainHeightSampler } from './PlazaEnvironment';

interface PlazaSceneProps {
  cameraMode?: 'stadium'|'flyover';
  arrivals: React.RefObject<Set<string>>;
  players: PlayerData[];
  inputsRef: React.MutableRefObject<Record<string, SensorInput>>;
  hostPlayerId?: string | null;
  onWorldState?: (packet: WorldStatePacket) => void;
}

/**
 * Dedicated 60Hz Imperative Sub-Component for TV Avatars
 * Moves position & rotation directly inside useFrame without triggering React re-renders!
 */
interface PlazaAvatarItemProps {
  player: PlayerData;
  avatarRef: React.MutableRefObject<PlazaAvatarState | undefined>;
  isHost: boolean;
}

function PlazaAvatarItem({ player, avatarRef, isHost }: PlazaAvatarItemProps) {
  const groupRef = useRef<THREE.Group>(null);

  useFrame(() => {
    const av = avatarRef.current;
    if (!av || !groupRef.current) return;
    groupRef.current.position.set(av.x, av.y, av.z);
    groupRef.current.rotation.y = av.heading;
  });

  return (
    <group ref={groupRef}>
      <AvatarMesh
        player={player}
        isHost={isHost}
        seated={false}
        stateRef={avatarRef}
      />
    </group>
  );
}

// Static obstacles for avatar and beach ball collision resolution
interface BoxCollider {
  type: 'box';
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface CircleCollider {
  type: 'circle';
  x: number;
  z: number;
  radius: number;
}

type Obstacle = BoxCollider | CircleCollider;

const STATIC_OBSTACLES: Obstacle[] = [
  // 1. Center-North Cabin (House_01): center (-3.5, -4.5), footprint ~ [-5.0, -1.8] x [-6.5, -2.8]
  { type: 'box', minX: -5.0, maxX: -1.8, minZ: -6.5, maxZ: -2.8 },

  // 2. East Cabin (House_01_1): center (1.7, -5.8), footprint ~ [0.2, 3.5] x [-7.5, -4.2]
  { type: 'box', minX: 0.2, maxX: 3.5, minZ: -7.5, maxZ: -4.2 },

  // 3. West Lighthouse (Light_house): center at (-8.9, -1.2), radius ~ 2.8m
  { type: 'circle', x: -8.9, z: -1.2, radius: 2.8 },

  // 4. Exact Pine Trees from plaza_map.glb
  { type: 'circle', x: 3.2, z: 1.4, radius: 1.2 },    // tree_6 (east courtyard tree)
  { type: 'circle', x: 0.75, z: -1.56, radius: 1.0 }, // tree_4 (central courtyard tree)
  { type: 'circle', x: -4.88, z: 0.97, radius: 1.0 }, // tree_5 (west walkway tree)
  { type: 'circle', x: -3.93, z: 4.98, radius: 1.1 }, // tree_7 (south-west tree)
  { type: 'circle', x: 0.27, z: 4.33, radius: 1.1 },  // tree_8 (south tree)

  // 5. Sunken Pond Water Basin (sides of bridge)
  { type: 'box', minX: 1.8, maxX: 4.2, minZ: 2.4, maxZ: 4.5 },
];

function resolveStaticCollisions(
  pos: { x: number; z: number },
  vel?: { x: number; z: number },
  bodyRadius = 0.5,
  isBounce = false
): boolean {
  let collided = false;

  // 1. Check against static obstacles
  for (const obs of STATIC_OBSTACLES) {
    if (obs.type === 'box') {
      const cx = Math.max(obs.minX, Math.min(pos.x, obs.maxX));
      const cz = Math.max(obs.minZ, Math.min(pos.z, obs.maxZ));
      const dx = pos.x - cx;
      const dz = pos.z - cz;
      const distSq = dx * dx + dz * dz;

      if (pos.x >= obs.minX && pos.x <= obs.maxX && pos.z >= obs.minZ && pos.z <= obs.maxZ) {
        const dLeft = pos.x - obs.minX;
        const dRight = obs.maxX - pos.x;
        const dTop = pos.z - obs.minZ;
        const dBottom = obs.maxZ - pos.z;
        const minD = Math.min(dLeft, dRight, dTop, dBottom);
        if (minD === dLeft) pos.x = obs.minX - bodyRadius;
        else if (minD === dRight) pos.x = obs.maxX + bodyRadius;
        else if (minD === dTop) pos.z = obs.minZ - bodyRadius;
        else pos.z = obs.maxZ + bodyRadius;
        collided = true;
      } else if (distSq < bodyRadius * bodyRadius && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        pos.x = cx + nx * bodyRadius;
        pos.z = cz + nz * bodyRadius;
        if (vel && isBounce) {
          const dot = vel.x * nx + vel.z * nz;
          if (dot < 0) {
            vel.x = (vel.x - 2 * dot * nx) * 0.65;
            vel.z = (vel.z - 2 * dot * nz) * 0.65;
          }
        }
        collided = true;
      }
    } else if (obs.type === 'circle') {
      const dx = pos.x - obs.x;
      const dz = pos.z - obs.z;
      const distSq = dx * dx + dz * dz;
      const minDist = obs.radius + bodyRadius;
      if (distSq < minDist * minDist && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        pos.x = obs.x + nx * minDist;
        pos.z = obs.z + nz * minDist;
        if (vel && isBounce) {
          const dot = vel.x * nx + vel.z * nz;
          if (dot < 0) {
            vel.x = (vel.x - 2 * dot * nx) * 0.65;
            vel.z = (vel.z - 2 * dot * nz) * 0.65;
          }
        }
        collided = true;
      }
    }
  }

  // 2. Outer Rock Perimeter Clamp (Island diameter ~32m -> walkable boundary ~13.6m)
  const maxIslandRadius = 13.6;
  const distCenter = Math.hypot(pos.x, pos.z);
  if (distCenter > maxIslandRadius - bodyRadius) {
    const angle = Math.atan2(pos.z, pos.x);
    pos.x = Math.cos(angle) * (maxIslandRadius - bodyRadius);
    pos.z = Math.sin(angle) * (maxIslandRadius - bodyRadius);
    if (vel && isBounce) {
      vel.x *= -0.7;
      vel.z *= -0.7;
    }
    collided = true;
  }

  return collided;
}

export function PlazaScene({
  cameraMode, arrivals,
  players,
  inputsRef,
  hostPlayerId,
  onWorldState,
}: PlazaSceneProps) {
  const cameraTarget = useMemo(()=>new THREE.Vector3(),[]);
  const lookHeight = useRef(0);
  const { camera } = useThree();
  if (typeof window !== 'undefined') (window as any).__ACTIVE_SCENE__ = 'PlazaScene';

  // Terrain height sampler ref from diorama raycaster
  const terrainSamplerRef = useRef<TerrainHeightSampler>((x, z, defY = 0) => defY);
  const handleHeightSamplerReady = useCallback((sampler: TerrainHeightSampler) => {
    terrainSamplerRef.current = sampler;
  }, []);

  // 60Hz Mutable Avatar States
  const avatarsRef = useRef<Record<string, PlazaAvatarState>>({});
  const worldStateTimer = useRef<number>(0);

  // Beach Ball State (Scaled down by 50% to radius 0.6m in open front courtyard [0.0, 0.6, 7.2])
  const ballPos = useRef<THREE.Vector3>(new THREE.Vector3(0.0, 0.6, 7.2));
  const ballVel = useRef<THREE.Vector3>(new THREE.Vector3(0, 0, 0));
  const ballMeshRef = useRef<THREE.Mesh>(null);

  // Synchronize avatar state objects with connected players
  React.useLayoutEffect(()=>{
    const currentKeys = new Set(players.map((p) => p.id));
    for (const id of Object.keys(avatarsRef.current)) {
      if (!currentKeys.has(id)) {
        delete avatarsRef.current[id];
      }
    }
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      if (!avatarsRef.current[p.id]) {
        // Spawn along open front courtyard path (~ [0, Y, 7])
        const spawnX = (i % 2 === 0 ? 1 : -1) * (0.8 + Math.floor(i / 2) * 1.4);
        const spawnZ = 6.8 + (i % 2) * 1.0;
        const spawnY = terrainSamplerRef.current(spawnX, spawnZ, 0);

        const dropping = arrivals.current.delete(p.id);
        avatarsRef.current[p.id] = {
          id: p.id,
          x: spawnX,
          y: dropping ? 22 : spawnY,
          spawnX, isParachuting:dropping,
          z: spawnZ,
          heading: Math.PI, // Facing North towards the island
          speed: 0,
          vy: dropping ? -4.5 : 0,
          isGrounded: !dropping,
          isJumping: false,
          waddlePhase: 0,
          emoteTimer: 0,
          targetMoveX: 0,
          targetMoveZ: 0,
        };
        if (dropping) soundEngine?.playParachuteDeploy();
      }
    }
  },[players,arrivals]);

  // 60Hz Master Physics & Camera Loop for Plaza
  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const activeIds = Object.keys(avatarsRef.current);

    // 1. Ingest inputs & update individual avatar movement
    for (const id of activeIds) {
      const av = avatarsRef.current[id];
      const inp = inputsRef.current[id];

      let mx = 0;
      let mz = 0;
      let doJump = false;
      let doEmote = false;

      if (inp) {
        mx = inp.moveX ?? 0;
        mz = inp.moveZ ?? 0;
        doJump = !!inp.jump;
        inp.jump = false;
        doEmote = !!inp.emote;
        inp.emote = false;
      }

      if (av.isParachuting) {
        av.parachuteSway = Math.sin(state.clock.elapsedTime*3.5);
        av.x = (av.spawnX ?? 0)+av.parachuteSway*.45;
        av.y += av.vy*dt;
        const ground = terrainSamplerRef.current(av.x,av.z,0);
        if (av.y <= ground) {
          av.y=ground; av.isParachuting=false; av.vy=2.4; av.isJumping=true;
          soundEngine?.playTactileThump('medium');
        }
        continue;
      }

      // Handle Emote trigger
      if (doEmote && av.emoteTimer <= 0) {
        av.emoteTimer = 0.9;
        soundEngine?.playEmoteSound();
      }
      if (av.emoteTimer > 0) {
        av.emoteTimer -= dt;
      }

      // Movement vector (Absolute Compass: mx along X, mz along Z)
      const inputMagnitude = Math.sqrt(mx * mx + mz * mz);
      const walkSpeed = 9.5; // m/s snappy arcade run

      if (inputMagnitude > 0.12) {
        const clampedMag = Math.min(1.0, inputMagnitude);
        const normX = mx / inputMagnitude;
        const normZ = mz / inputMagnitude;

        const targetHeading = Math.atan2(normX, normZ);
        let headingDiff = targetHeading - av.heading;
        while (headingDiff < -Math.PI) headingDiff += Math.PI * 2;
        while (headingDiff > Math.PI) headingDiff -= Math.PI * 2;
        av.heading += headingDiff * Math.min(1.0, dt * 16.0);

        av.speed = THREE.MathUtils.lerp(av.speed, walkSpeed * clampedMag, dt * 14.0);
        av.waddlePhase += dt * (av.speed * 0.9);
      } else {
        av.speed = THREE.MathUtils.lerp(av.speed, 0, dt * 14.0);
      }

      // Jump / Shove action (One-shot hop)
      if (doJump && av.isGrounded) {
        av.vy = 8.0;
        av.isGrounded = false;
        av.isJumping = true;
        av.speed = Math.min(av.speed + 3.0, walkSpeed * 1.25);
      }

      // Sample terrain height directly beneath avatar via raycaster
      const groundY = terrainSamplerRef.current(av.x, av.z, 0);

      // Vertical gravity & terrain surface following
      av.vy -= 24.0 * dt;
      av.y += av.vy * dt;

      if (av.y <= groundY) {
        av.y = groundY;
        av.vy = 0;
        av.isGrounded = true;
        av.isJumping = false;
      }

      // Step forward along heading
      av.x += Math.sin(av.heading) * av.speed * dt;
      av.z += Math.cos(av.heading) * av.speed * dt;

      // Obstacle collision resolution (buildings, trees, rocks)
      resolveStaticCollisions(av, undefined, 0.5, false);
    }

    // 2. Pairwise Avatar-to-Avatar Shove / Bump Collisions
    for (let i = 0; i < activeIds.length; i++) {
      for (let j = i + 1; j < activeIds.length; j++) {
        const a = avatarsRef.current[activeIds[i]];
        const b = avatarsRef.current[activeIds[j]];

        if (a.isParachuting || b.isParachuting) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const distSq = dx * dx + dz * dz;
        const minDist = 1.15;

        if (distSq < minDist * minDist && distSq > 0.001) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const nz = dz / dist;
          const overlap = (minDist - dist) * 0.5;

          a.x -= nx * overlap;
          a.z -= nz * overlap;
          b.x += nx * overlap;
          b.z += nz * overlap;

          const shoveForce = 4.5;
          if (a.isJumping) {
            b.x += nx * shoveForce * dt;
            b.z += nz * shoveForce * dt;
            soundEngine?.playPlazaBumpSound();
          } else if (b.isJumping) {
            a.x -= nx * shoveForce * dt;
            a.z -= nz * shoveForce * dt;
            soundEngine?.playPlazaBumpSound();
          }
        }
      }
    }

    // 3. Beach Ball Physics & Terrain Bouncing (Radius 0.6m)
    const bp = ballPos.current;
    const bv = ballVel.current;

    bv.y -= 18.0 * dt;
    bp.x += bv.x * dt;
    bp.y += bv.y * dt;
    bp.z += bv.z * dt;

    // Ground surface collision via raycast (radius 0.6m)
    const ballGroundY = terrainSamplerRef.current(bp.x, bp.z, 0) + 0.6;
    if (bp.y <= ballGroundY) {
      bp.y = ballGroundY;
      bv.y = Math.abs(bv.y) > 0.8 ? -bv.y * 0.65 : 0;
      bv.x *= 0.96;
      bv.z *= 0.96;
    }

    // Obstacle collision resolution for beach ball (radius 0.6m)
    const ballPos2D = { x: bp.x, z: bp.z };
    const ballVel2D = { x: bv.x, z: bv.z };
    if (resolveStaticCollisions(ballPos2D, ballVel2D, 0.6, true)) {
      bp.x = ballPos2D.x;
      bp.z = ballPos2D.z;
      bv.x = ballVel2D.x;
      bv.z = ballVel2D.z;
      soundEngine?.playPlazaBumpSound();
    }

    // Avatar vs Beach Ball collision
    for (const id of activeIds) {
      const av = avatarsRef.current[id];
      if (av.isParachuting) continue;
      const dx = bp.x - av.x;
      const dz = bp.z - av.z;
      const distSq = dx * dx + dz * dz;
      const hitDist = 1.15;

      if (distSq < hitDist * hitDist && distSq > 0.001) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;

        const kickStrength = Math.max(5.0, av.speed * 1.5 + (av.isJumping ? 6.0 : 0));
        bv.x = nx * kickStrength;
        bv.z = nz * kickStrength;
        bv.y = 5.0;

        soundEngine?.playPlazaBumpSound();
      }
    }

    if (ballMeshRef.current) {
      ballMeshRef.current.position.copy(bp);
      ballMeshRef.current.rotation.x += bv.z * dt * 0.5;
      ballMeshRef.current.rotation.z -= bv.x * dt * 0.5;
    }

    // 4. Authoritative 20Hz World State Broadcast to all phones
    worldStateTimer.current += dt;
    if (worldStateTimer.current >= 0.05) {
      worldStateTimer.current %= .05;
      const playerMap = new Map(players.map((p) => [p.id, p]));
      const playerSnapshots = activeIds.map((id) => {
        const av = avatarsRef.current[id];
        const p = playerMap.get(id);
        return {
          id,
          nickname: p?.name || id,
          color: p?.color || '#FF4D00',
          x: Math.round(av.x * 100) / 100,
          y: Math.round(av.y * 100) / 100,
          z: Math.round(av.z * 100) / 100,
          rotY: Math.round(av.heading * 100) / 100,
          speed: Math.round(av.speed * 10) / 10,
          isHost: id === hostPlayerId,
          airPose:av.isJumping?(av.vy>0?'jump' as const:'fall' as const):undefined,
          emoted: av.emoteTimer > 0, isParachuting:av.isParachuting,
        };
      });

      onWorldState?.({
        activeGame: null,
        raceState: 'lobby',
        players: playerSnapshots,
        ball: {
          x: Math.round(bp.x * 100) / 100,
          y: Math.round(bp.y * 100) / 100,
          z: Math.round(bp.z * 100) / 100,
        },
      });
    }

    const t=state.clock.elapsedTime;
    if(cameraMode==='flyover') {
      camera.position.set(Math.sin(t*.12)*32,16.5+Math.sin(t*.35)*2.5,Math.cos(t*.12)*32);
      lookHeight.current=1.8;
    } else {
      const blend=1-Math.exp(-6*delta);
      camera.position.lerp(cameraTarget.set(0,26,28),blend);
      lookHeight.current*=1-blend;
    }
    camera.lookAt(0,lookHeight.current,0);
    if ('fov' in camera && (camera as THREE.PerspectiveCamera).fov !== 42) {
      (camera as THREE.PerspectiveCamera).fov = 42;
      (camera as THREE.PerspectiveCamera).updateProjectionMatrix();
    }
  });

  return (
    <group>
      {/* 1. Studio Island Diorama Environment (Clean, unobstructed 3D landscape) */}
      <PlazaEnvironment
        ballMeshRef={ballMeshRef}
        onHeightSamplerReady={handleHeightSamplerReady}
      />

      {/* 2. Active Avatars in Plaza (Imperative 60Hz Three.js Sub-Components) */}
      {players.map((p) => {
        const stateRefWrapper = {
          get current() {
            return avatarsRef.current[p.id];
          },
          set current(v: PlazaAvatarState | undefined) {
            if (v) avatarsRef.current[p.id] = v;
          },
        };

        return (
          <PlazaAvatarItem
            key={p.id}
            player={p}
            avatarRef={stateRefWrapper}
            isHost={p.id === hostPlayerId}
          />
        );
      })}
    </group>
  );
}
