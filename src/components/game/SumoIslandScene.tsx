'use client';

import {useMatureMode} from '@/components/ui/RoomContentMode';
import {ButcherBumper} from '@/components/game/AfterHoursProps';
import { prefersReducedMotion } from '@/lib/accessibility';
import React, { useRef, useMemo, useState, useEffect } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { Billboard } from '@react-three/drei';
import {
  PlayerData,
  SensorInput,
  RacePlayerRanking,
  WorldStatePacket,
  SumoPhase,
  SumoIslandState,
  SumoKartWorldState,
  PLAYER_PALETTE,
} from '@/lib/types';
import { getSumoMap, arenaClearance, safeScale, safeTarget, routeTarget } from '@/game/sumo/maps';
import {SumoImpactRings} from './SumoImpactRings';
import { SumoArena } from './SumoArena';
import { soundEngine } from '@/lib/sound';
import { updateSumoKartPhysics, SumoKartEntity } from '@/lib/physics';
import { AvatarMesh, PlayerNameplate } from './AvatarMesh';
import { NormalizedGLB, MODEL_PATHS } from '@/lib/assetLoader';

interface SumoIslandSceneProps {
  mapId: string;
  revision: number;
  phase: SumoPhase;
  players: PlayerData[];
  inputsRef: React.MutableRefObject<Record<string, SensorInput>>;
  resetSignal: number;
  hostPlayerId?: string | null;
  onSumoFinished?: (podium: RacePlayerRanking[]) => void;
  onWorldState?: (packet: WorldStatePacket) => void;
  botsEnabled?: boolean;
}

interface SumoKartInternal extends SumoKartEntity {
  name: string;
  color: string;
  isBot: boolean;
  pitchX: number;
  eliminationRank?: number;
}

const TOTAL_ROUNDS_TIME = 60.0; // 60-second sudden death tourney

// Platform fighting surface diameter = 72m (radius = 36m)
// Elimination fall-off triggered right at the carved stone rim
export { SUMO_ARENA_RADIUS } from '@/game/sumo/config';
import { SUMO_ARENA_RADIUS } from '@/game/sumo/config';

export function SumoIslandScene({
  mapId, revision, phase,
  players,
  inputsRef,
  resetSignal,
  hostPlayerId,
  onSumoFinished,
  onWorldState,
  botsEnabled = true,
}: SumoIslandSceneProps) {
  const map = getSumoMap(mapId);
  const scaleRef = useRef(1);
  const elapsedRef = useRef(0);
  const impactSerial = useRef<Record<string,number>>({});
  const collisionTimes = useRef(new Map<string,number>());
  const { camera, gl } = useThree();

  // Preserve glowing cyan rune emissive with ACESFilmicToneMapping (exposure = 0.92)
  useEffect(() => {
    const prevTone = gl.toneMapping;
    const prevExposure = gl.toneMappingExposure;
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 0.92;
    return () => {
      gl.toneMapping = prevTone;
      gl.toneMappingExposure = prevExposure;
    };
  }, [gl]);

  const phaseRef = useRef<SumoPhase>('lobby');
  const timerRef = useRef<number>(TOTAL_ROUNDS_TIME);
  const arenaRadiusRef = useRef(SUMO_ARENA_RADIUS);
  const countdownStepRef = useRef<number | null>(3);
  const countdownTimerRef = useRef<number>(0);
  const kartsRef = useRef<Record<string, SumoKartInternal>>({});
  const worldStateTimerRef = useRef<number>(0);
  const hudTimerRef = useRef(0);
  const kartMeshesRef = useRef<Record<string, THREE.Group | null>>({});

  // Dynamic Arena Shockwaves
  const shockwavesRef = useRef<Array<{ id: string; x: number; z: number; progress: number; color: string }>>([]);
  const cratesRef = useRef<Array<{ id: number; x: number; z: number; active: boolean; respawnTimer: number }>>([]);

  // Dynamic Centroid Stadium Camera framed for 50m Runic Platform
  const camPosRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 62, 72));
  const camLookRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 0.5, 0));
  const cameraTraumaTimerRef = useRef(0);

  const mature=useMatureMode();
  // Ocean splash rings when eliminated karts hit the water at y = -17.5m
  const splashesRef = useRef<Array<{ x: number; z: number; age: number; maxRadius: number }>>([]);

  // 60fps Metallic Impact Sparks
  const sparksRef = useRef<Array<{ x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; color: string }>>([]);
  const sparkPointsRef = useRef<THREE.Points>(null);
  const [sparkPositions, sparkColors] = useMemo(() => {
    return [new Float32Array(48 * 3), new Float32Array(48 * 3)];
  }, []);

  // React state for HUD
  const [hudState, setHudState] = useState<{
    timeLeft: number;
    aliveCount: number;
    arenaRadius: number;
    countdown: number | null;
  }>({
    timeLeft: TOTAL_ROUNDS_TIME,
    aliveCount: players.length,
    arenaRadius: SUMO_ARENA_RADIUS,
    countdown: 3,
  });

  // Initialize competitors bound to SUMO_SPAWN_* positions
  useMemo(() => {
    const karts: Record<string, SumoKartInternal> = {};
    const totalSlots = Math.max(4, Math.min(6, Math.max(players.length, botsEnabled ? 4 : players.length)));
    const allCompetitors: Array<{ id: string; name: string; color: string; isBot: boolean }> = [];

    players.forEach((p) => {
      allCompetitors.push({ id: p.id, name: p.name, color: p.color, isBot: false });
    });

    if (botsEnabled && allCompetitors.length < totalSlots) {
      const botNames = ['BUMPER BOT', 'TURBO AI', 'CRUSH BOT', 'SMASH BOT'];
      let botIdx = 0;
      while (allCompetitors.length < totalSlots) {
        const paletteEntry = PLAYER_PALETTE[(allCompetitors.length + 3) % PLAYER_PALETTE.length];
        allCompetitors.push({
          id: `bot_sumo_${botIdx + 1}`,
          name: botNames[botIdx % botNames.length],
          color: paletteEntry.color,
          isBot: true,
        });
        botIdx++;
      }
    }

    const n = allCompetitors.length;
    allCompetitors.forEach((c, idx) => {
      const spawn = map.spawns[idx % map.spawns.length];
      const sx=spawn.x, sz=spawn.z, sHeading=spawn.heading;

      karts[c.id] = {
        id: c.id,
        name: c.name,
        color: c.color,
        isBot: c.isBot,
        x: sx,
        y: 0.02,
        z: sz,
        rotY: sHeading, // Facing center (0, 0, 0)
        speed: 0,
        vx: 0,
        vz: 0,
        isAlive: true,
        fallTimer: 0,
        pitchX: 0,
        isRamming: false,
        ramBoostTimer: 0,
        ramCooldown: 0,
        shockwaveCooldown: 0,
        isMegaMass: false,
        megaMassTimer: 0,
      };
    });

    kartsRef.current = karts;
    phaseRef.current = 'lobby';
    elapsedRef.current=0;scaleRef.current=1;collisionTimes.current.clear();sparksRef.current=[];
    timerRef.current = TOTAL_ROUNDS_TIME;
    arenaRadiusRef.current = SUMO_ARENA_RADIUS;
    countdownStepRef.current = 3;
    countdownTimerRef.current = 0;
    shockwavesRef.current = [];
    cratesRef.current = [];
    splashesRef.current = [];
  }, [resetSignal, mapId]);

  useEffect(()=>{
    const ids=new Set(players.map(p=>p.id));
    for(const k of Object.values(kartsRef.current))if(!k.isBot&&!ids.has(k.id)&&k.isAlive){k.isAlive=false;k.fallTimer=0.01;k.eliminationRank=Object.values(kartsRef.current).filter(k=>k.isAlive).length+1;}
  },[players]);

  useEffect(()=>{if(phase==='countdown' && phaseRef.current==='lobby')phaseRef.current='countdown';},[phase]);

  // Authoritative 60Hz Three.js Simulation Loop
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const karts = kartsRef.current;
    if(typeof window!=='undefined')(window as any).__SUMO_KARTS__=karts;
    const kartIds = Object.keys(karts);

    // 1. Countdown Phase (3 - 2 - 1 - BRAWL!)
    if (phaseRef.current === 'countdown') {
      countdownTimerRef.current += dt;
      if (countdownTimerRef.current < 1.0) {
        countdownStepRef.current = 3;
      } else if (countdownTimerRef.current < 2.0) {
        if (countdownStepRef.current === 3) soundEngine?.playCountdownTone(false);
        countdownStepRef.current = 2;
      } else if (countdownTimerRef.current < 3.0) {
        if (countdownStepRef.current === 2) soundEngine?.playCountdownTone(false);
        countdownStepRef.current = 1;
      } else {
        if (countdownStepRef.current === 1) soundEngine?.playCountdownTone(true);
        countdownStepRef.current = 0; // GO!
        phaseRef.current = 'brawling';
        setTimeout(() => {
          countdownStepRef.current = null;
        }, 800);
      }
    }

    // Keep snapshots flowing on the podium for late joiners and spectator cameras.

    // 2. Advance Game Timer
    if (phaseRef.current === 'brawling') { timerRef.current = Math.max(0, timerRef.current - dt); elapsedRef.current += dt; }

    // Sudden death gradually removes escape space; never pick a winner by roster order.
    scaleRef.current = safeScale(map, elapsedRef.current);
    arenaRadiusRef.current = SUMO_ARENA_RADIUS * scaleRef.current;
    const falling = Object.values(karts).filter(k=>k.isAlive && (scaleRef.current===0 || arenaClearance(map,k.x,k.z,scaleRef.current)<0));
    const survivorCount=Object.values(karts).filter(k=>k.isAlive).length-falling.length;
    falling.forEach(k=>{k.isAlive=false;k.fallTimer=0.01;k.eliminationRank=survivorCount+1;});

    // 3. Process Kart Inputs & Physics
    for (const id of kartIds) {
      const k = karts[id];
      if (phaseRef.current !== 'brawling') continue;
      if (!k.isAlive && k.fallTimer > 1.8) continue;

      // Handle falling off the stone rim into the ocean below
      if (k.fallTimer > 0) {
        k.fallTimer += dt;
        k.y -= 14.0 * dt;
        k.pitchX = Math.min(Math.PI / 2.2, k.fallTimer * 2.5);
        k.x += k.vx * dt * 0.45;
        k.z += k.vz * dt * 0.45;

        if (k.y <= -17.0 && k.y + 14.0 * dt > -17.0) {
          soundEngine?.playWaterSplashSound();
          splashesRef.current.push({ x: k.x, z: k.z, age: 0, maxRadius: 5.5 });
        }

        if (k.fallTimer > 1.8) {
          k.isAlive = false;
        }
        continue;
      }

      let steerInput = 0;
      let throttleInput = 0;
      let isDrifting = false;



      if (!k.isBot) {
        const inp = inputsRef.current[id] || { steer: 0, throttle: 0, drift: false };
        steerInput = inp.steer !== undefined ? inp.steer : 0;
        throttleInput = inp.throttle !== undefined ? inp.throttle : 0;
        isDrifting = !!inp.drift;


        inp.ramBoost=false;inp.shockwave=false;inp.useItem=false;
      } else {
        // AI Bot Behavior
        // Edge avoidance: steer hard back toward center if approaching rim
        if (arenaClearance(map,k.x,k.z,scaleRef.current) < 9) {
          const target=safeTarget(map,k.x,k.z,scaleRef.current);
          const targetHeading = Math.atan2(target.x-k.x, target.z-k.z);
          let dH = targetHeading - k.rotY;
          while (dH < -Math.PI) dH += Math.PI * 2;
          while (dH > Math.PI) dH -= Math.PI * 2;
          steerInput = THREE.MathUtils.clamp(-dH * 2.5, -1.0, 1.0);
          throttleInput = Math.abs(dH) > 1.0 ? (k.speed > 1 ? -0.8 : 0) : 0.65;
        } else {
          // Hunt closest live enemy
          let closestDist = Infinity;
          let targetKart: SumoKartInternal | null = null;
          for (const otherId of kartIds) {
            if (otherId === id) continue;
            const other = karts[otherId];
            if (!other.isAlive || other.fallTimer > 0) continue;
            const d = Math.hypot(other.x - k.x, other.z - k.z);
            if (d < closestDist) {
              closestDist = d;
              targetKart = other;
            }
          }

          if (targetKart) {
            const target=routeTarget(map,k.x,k.z,targetKart.x,targetKart.z,scaleRef.current);
            const targetHeading = Math.atan2(target.x-k.x,target.z-k.z);
            let dH = targetHeading - k.rotY;
            while (dH < -Math.PI) dH += Math.PI * 2;
            while (dH > Math.PI) dH -= Math.PI * 2;
            steerInput = THREE.MathUtils.clamp(-dH * 2.5, -1.0, 1.0);
            throttleInput = Math.abs(dH) > 0.9 ? 0.35 : 1.0;


          } else {
            throttleInput = 0.5;
          }
        }
      }

      // 60Hz Arcade Car Physics Drivetrain
      updateSumoKartPhysics(
        k,
        {
          steer: steerInput,
          throttle: throttleInput,
          drift: isDrifting,
          ramBoost: false,
        },
        dt
      );

      for (const obstacle of map.obstacles) {
        if(arenaClearance(map,obstacle.x,obstacle.z,scaleRef.current)<obstacle.radius)continue;
        const dx=k.x-obstacle.x,dz=k.z-obstacle.z,d=Math.hypot(dx,dz),min=obstacle.radius+1.7;
        if(d<min){const nx=d>0.01?dx/d:1,nz=d>0.01?dz/d:0;k.x=obstacle.x+nx*min;k.z=obstacle.z+nz*min;k.speed*=0.4;k.vx+=nx*2;k.vz+=nz*2;}
      }

    }

    // 4. Pairwise Kart-to-Kart Bumper Impulse Collisions
    for (let i = 0; i < kartIds.length; i++) {
      for (let j = i + 1; j < kartIds.length; j++) {
        const a = karts[kartIds[i]];
        const b = karts[kartIds[j]];

        if (!a.isAlive || !b.isAlive || a.fallTimer > 0 || b.fallTimer > 0) continue;

        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const distSq = dx * dx + dz * dz;
        const minDist = (a.isMegaMass ? 2.7 : 2.05) + (b.isMegaMass ? 2.7 : 2.05);

        if (distSq < minDist * minDist && distSq > 0.001) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const nz = dz / dist;
          const overlap = (minDist - dist) * 0.5;

          a.x -= nx * overlap;
          a.z -= nz * overlap;
          b.x += nx * overlap;
          b.z += nz * overlap;

          const pair=[a.id,b.id].sort().join(':');
          if(elapsedRef.current-(collisionTimes.current.get(pair)??-1)<0.18)continue;
          collisionTimes.current.set(pair,elapsedRef.current);
          const massA = a.isMegaMass ? 3.0 : 1.0;
          const massB = b.isMegaMass ? 3.0 : 1.0;
          const ramMultA = a.isRamming ? 1.5 : 1.0;
          const ramMultB = b.isRamming ? 1.5 : 1.0;

          const relVx = b.vx - a.vx;
          const relVz = b.vz - a.vz;
          

          const closingSpeed = -(relVx * nx + relVz * nz)
            + (Math.sin(a.rotY) * a.speed - Math.sin(b.rotY) * b.speed) * nx
            + (Math.cos(a.rotY) * a.speed - Math.cos(b.rotY) * b.speed) * nz;
          if (closingSpeed <= 0) continue;
          const impulseBase = Math.min(25, closingSpeed * 1.05 + 2.0);
          const impulseA = (impulseBase * massB * ramMultB) / massA;
          const impulseB = (impulseBase * massA * ramMultA) / massB;

          impactSerial.current[a.id]=(impactSerial.current[a.id]??0)+1;impactSerial.current[b.id]=(impactSerial.current[b.id]??0)+1;
          soundEngine?.playMetalCrashSound();
          soundEngine?.playTactileThump(a.isRamming || b.isRamming ? 'heavy' : 'medium');
          cameraTraumaTimerRef.current = a.isRamming || b.isRamming ? 0.22 : 0.12;

          const contactX = (a.x + b.x) * 0.5;
          const contactZ = (a.z + b.z) * 0.5;

          shockwavesRef.current.push({
            id: 'coll-' + Math.random(),
            x: contactX,
            z: contactZ,
            progress: 0,
            color: a.isRamming || b.isRamming ? '#FF1493' : '#00E5FF',
          });

          for (let s = 0; s < 16; s++) {
            if (sparksRef.current.length >= 48) sparksRef.current.shift();
            const spd = 6.0 + Math.random() * 12.0;
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.random() * Math.PI * 0.5;
            sparksRef.current.push({
              x: contactX,
              y: 0.35,
              z: contactZ,
              vx: Math.cos(theta) * Math.cos(phi) * spd,
              vy: Math.sin(phi) * spd + 2.0,
              vz: Math.sin(theta) * Math.cos(phi) * spd,
              life: 0.4 + Math.random() * 0.35,
              color: Math.random() > 0.5 ? '#00E5FF' : '#FFD600',
            });
          }

          a.vx -= nx * impulseA;
          a.vz -= nz * impulseA;
          b.vx += nx * impulseB;
          b.vz += nz * impulseB;

          a.speed *= 0.5;
          b.speed *= 0.5;
        }
      }
    }

    // 5. Update Shockwaves & Splashes
    shockwavesRef.current.forEach((sw) => {
      sw.progress += dt * 2.2;
    });
    shockwavesRef.current = shockwavesRef.current.filter((sw) => sw.progress < 1.0);

    splashesRef.current.forEach((s) => {
      s.age += dt;
    });
    splashesRef.current = splashesRef.current.filter((s) => s.age < 1.0);

    // 6. Check Win Condition / Survivors
    const aliveKarts = Object.values(karts).filter((k) => k.isAlive && k.fallTimer <= 0);
    const aliveCount = aliveKarts.length;

    if (phaseRef.current === 'brawling' && aliveCount <= 1) {
      phaseRef.current = 'podium';
      worldStateTimerRef.current = 0.05;

      const sortedKarts = Object.values(karts).sort((a, b) => {
        if (a.isAlive && !b.isAlive) return -1;
        if (!a.isAlive && b.isAlive) return 1;
        return (a.eliminationRank || 99) - (b.eliminationRank || 99);
      });

      const finalRankings: RacePlayerRanking[] = sortedKarts.map((k, idx) => ({
        playerId: k.id,
        playerNumber: idx + 1,
        name: k.name, impactSerial:impactSerial.current[k.id]??0,
        color: k.color,
        colorName: k.name,
        rank: k.isAlive ? 1 : (k.eliminationRank || idx+1),
        lap: 1,
        totalLaps: 1,
        finished: true,
        finishTime: elapsedRef.current,
        progressScore: (k.isAlive ? 1 : k.eliminationRank) === 1 ? 10 : k.eliminationRank === 2 ? 7 : k.eliminationRank === 3 ? 5 : 2,
        heldItem: null,
        isWrongWay: false,
        isStuck: false,
        isRecovering: false,
      }));

      soundEngine?.playPodiumFanfare();
      onSumoFinished?.(finalRankings);
    }

    // 7. Authoritative 20Hz World State Broadcast
    worldStateTimerRef.current += dt;
    hudTimerRef.current += dt;
    if (worldStateTimerRef.current >= 0.05) {
      worldStateTimerRef.current = 0;

      const sumoKartsSnapshot: Record<string, SumoKartWorldState> = {};
      for (const [id, k] of Object.entries(karts)) {
        sumoKartsSnapshot[id] = {
          id,
          name: k.name, impactSerial:impactSerial.current[k.id]??0,
          color: k.color,
          x: Math.round(k.x * 100) / 100,
          y: Math.round(k.y * 100) / 100,
          z: Math.round(k.z * 100) / 100,
          rotY: Math.round(k.rotY * 100) / 100,
          speed: Math.round(k.speed * 10) / 10,
          isAlive: k.isAlive && k.fallTimer <= 0,
          fallTimer: Math.round(k.fallTimer * 100) / 100,
          isRamming: k.isRamming,
          ramCharge: Math.round((1.0 - k.ramCooldown / 2.5) * 100) / 100,
          isBot: k.isBot,
          shockwaveCooldown: Math.max(0, Math.round((k.shockwaveCooldown || 0) * 10) / 10),
          isMegaMass: !!k.isMegaMass,
          megaMassTimer: k.megaMassTimer ? Math.round(k.megaMassTimer * 10) / 10 : 0,
        };
      }

      const sumoState: SumoIslandState = {
        mapId, revision, safeScale:scaleRef.current,
        phase: phaseRef.current,
        timeLeft: Math.round(timerRef.current * 10) / 10,
        arenaRadius: arenaRadiusRef.current,
        ringDropWarning: timerRef.current <= 10,
        ringWarningTimer: timerRef.current,
        aliveCount,
        totalCount: kartIds.length,
        karts: sumoKartsSnapshot,
        winnerId: aliveCount === 1 ? aliveKarts[0].id : undefined,
        crates: cratesRef.current.map((c) => ({
          id: c.id,
          x: Math.round(c.x * 10) / 10,
          z: Math.round(c.z * 10) / 10,
          active: c.active,
        })),
        splashes: splashesRef.current.map(splash=>({...splash})),
        shockwaves: shockwavesRef.current.map((sw) => ({
          id: sw.id,
          x: Math.round(sw.x * 10) / 10,
          z: Math.round(sw.z * 10) / 10,
          progress: Math.round(sw.progress * 100) / 100,
          color: sw.color,
        })),
      };

      onWorldState?.({
        activeGame: 'SUMO_ISLAND',
        raceState: phaseRef.current === 'lobby' ? 'lobby' : phaseRef.current === 'brawling' ? 'racing' : phaseRef.current === 'podium' ? 'podium' : 'countdown',
        players: [],
        sumoState,
      });

      if (hudTimerRef.current >= 0.1) {
        hudTimerRef.current = 0;
        setHudState({
        timeLeft: Math.round(timerRef.current),
        aliveCount,
        arenaRadius: arenaRadiusRef.current,
        countdown: countdownStepRef.current,
      });
      }
    }

    // 8. Dynamic Centroid Stadium Battle Camera for 28m Runic Platform
    let sumX = 0, sumZ = 0, camAliveCount = 0, maxSpread = 0;
    for (const k of Object.values(karts)) {
      if (k.isAlive && k.fallTimer <= 0) {
        sumX += k.x;
        sumZ += k.z;
        camAliveCount++;
      }
    }
    const cX = camAliveCount > 0 ? sumX / camAliveCount : 0;
    const cZ = camAliveCount > 0 ? sumZ / camAliveCount : 0;
    for (const k of Object.values(karts)) {
      if (k.isAlive && k.fallTimer <= 0) {
        const d = Math.hypot(k.x - cX, k.z - cZ);
        if (d > maxSpread) maxSpread = d;
      }
    }

    const cameraScale = Math.max(0.3, arenaRadiusRef.current / SUMO_ARENA_RADIUS);
    const targetCamY = map.camera[1] * cameraScale + Math.min(14.0, maxSpread * 0.45);
    const targetCamZ = cZ * 0.35 + map.camera[2] * cameraScale + Math.min(10.0, maxSpread * 0.35);
    const targetCamX = cX * 0.35;

    camPosRef.current.x = THREE.MathUtils.lerp(camPosRef.current.x, targetCamX, dt * 3.5);
    camPosRef.current.y = THREE.MathUtils.lerp(camPosRef.current.y, targetCamY, dt * 3.5);
    camPosRef.current.z = THREE.MathUtils.lerp(camPosRef.current.z, targetCamZ, dt * 3.5);

    camLookRef.current.x = THREE.MathUtils.lerp(camLookRef.current.x, cX * 0.3, dt * 5.0);
    camLookRef.current.y = THREE.MathUtils.lerp(camLookRef.current.y, 0.4, dt * 5.0);
    camLookRef.current.z = THREE.MathUtils.lerp(camLookRef.current.z, cZ * 0.3, dt * 5.0);

    // Metallic Impact Sparks Simulation
    const curSparks = sparksRef.current;
    for (let i = curSparks.length - 1; i >= 0; i--) {
      const p = curSparks[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy -= 18.0 * dt;
      p.life -= dt;
      if (p.life <= 0 || p.y < 0) {
        curSparks.splice(i, 1);
      }
    }
    if (sparkPointsRef.current) {
      const posArray = sparkPointsRef.current.geometry.attributes.position.array as Float32Array;
      const colArray = sparkPointsRef.current.geometry.attributes.color.array as Float32Array;
      for (let i = 0; i < 48; i++) {
        if (i < curSparks.length) {
          const sp = curSparks[i];
          posArray[i * 3 + 0] = sp.x;
          posArray[i * 3 + 1] = sp.y;
          posArray[i * 3 + 2] = sp.z;
          const isYellow = sp.color === '#FFD600';
          colArray[i * 3 + 0] = isYellow ? 1.0 : 0.0;
          colArray[i * 3 + 1] = isYellow ? 0.84 : 0.9;
          colArray[i * 3 + 2] = isYellow ? 0.0 : 1.0;
        } else {
          posArray[i * 3 + 1] = -999;
        }
      }
      sparkPointsRef.current.geometry.attributes.position.needsUpdate = true;
      sparkPointsRef.current.geometry.attributes.color.needsUpdate = true;
    }

    // Mesh motion runs at display cadence, independent of network/HUD updates.
    for (const k of Object.values(karts)) {
      const mesh = kartMeshesRef.current[k.id];
      if (!mesh) continue;
      mesh.position.set(k.x, k.y, k.z);
      mesh.rotation.set(k.pitchX, k.rotY, 0);
      mesh.scale.setScalar(k.isMegaMass ? 1.5 : 1);
    }
    camera.position.copy(camPosRef.current);
    if (cameraTraumaTimerRef.current > 0 && !prefersReducedMotion()) {
      cameraTraumaTimerRef.current = Math.max(0, cameraTraumaTimerRef.current - dt);
      const shakeMag = (cameraTraumaTimerRef.current / 0.22) * 0.65;
      camera.position.x += (Math.random() - 0.5) * shakeMag;
      camera.position.y += (Math.random() - 0.5) * shakeMag;
      camera.position.z += (Math.random() - 0.5) * shakeMag;
    }
    camera.lookAt(camLookRef.current);
    if ('fov' in camera && (camera as THREE.PerspectiveCamera).fov !== 48) {
      (camera as THREE.PerspectiveCamera).fov = 48;
      (camera as THREE.PerspectiveCamera).updateProjectionMatrix();
    }
  });

  return (
    <group>
      <SumoArena mapId={mapId} scaleRef={scaleRef} />

      <SumoImpactRings read={()=>({shockwaves:shockwavesRef.current,splashes:splashesRef.current})}/>
      {/* 4. Armored Sumo Karts */}
      {Object.values(kartsRef.current).map((k) => (
        <group
          key={k.id}
          ref={(mesh) => { kartMeshesRef.current[k.id] = mesh; }}
          position={[k.x, k.y, k.z]}
          rotation={[k.pitchX, k.rotY, 0]}
          scale={k.isMegaMass ? [1.5, 1.5, 1.5] : [1, 1, 1]}
        >
          {mature && <ButcherBumper/>}
          {/* Authentic 3D Amusement Park Bumper Car */}
          <NormalizedGLB
            url={MODEL_PATHS.ITEMS.BUMPER_CAR}
            targetLength={2.5}
            tintColor={k.color}
          />

          {/* Seated Avatar Driver in Bumper Car Cockpit */}
          <group position={[0, 0.42, 0.05]}>
            <AvatarMesh
              player={{
                id: k.id,
                name: k.name, profile:players.find(p=>p.id===k.id)?.profile,
                color: k.color,
                number: 1,
                colorName: k.name,
                connected: true,
              }}
              isHost={k.id === hostPlayerId}
              seated={true}
            />
          </group>

          {/* Ram Boost Energy Shield & Exhaust Flames */}
          {k.isRamming && (
            <group>
              <mesh position={[0, 0.45, 1.55]}>
                <boxGeometry args={[2.0, 0.65, 0.15]} />
                <meshBasicMaterial color="#00E5FF" transparent opacity={0.85} />
              </mesh>
              <mesh position={[-0.45, 0.3, -1.5]} rotation={[Math.PI / 2, 0, 0]}>
                <coneGeometry args={[0.22, 0.8, 8]} />
                <meshBasicMaterial color="#FF1493" />
              </mesh>
              <mesh position={[0.45, 0.3, -1.5]} rotation={[Math.PI / 2, 0, 0]}>
                <coneGeometry args={[0.22, 0.8, 8]} />
                <meshBasicMaterial color="#FF1493" />
              </mesh>
            </group>
          )}

          {/* Player Nameplate Tag */}
          <PlayerNameplate
            player={{ name: k.name, color: k.color, number: 1 }}
            isHost={k.id === hostPlayerId}
            height={1.8}
          />
        </group>
      ))}

      {/* 60fps Metallic Impact Spark Particles */}
      <points ref={sparkPointsRef}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[sparkPositions, 3]} />
          <bufferAttribute attach="attributes-color" args={[sparkColors, 3]} />
        </bufferGeometry>
        <pointsMaterial size={0.38} vertexColors transparent opacity={0.95} />
      </points>


    </group>
  );
}
