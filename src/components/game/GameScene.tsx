'use client';

import {useMatureMode} from '@/components/ui/RoomContentMode';
import { prefersReducedMotion } from '@/lib/accessibility';
import React, { useRef, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, ContactShadows, useGLTF } from '@react-three/drei';
import { Track } from './Track';
import { Kart } from './Kart';
import { QualityTier } from '@/lib/mapFramework';
import { NormalizedGLB, MODEL_PATHS } from '@/lib/assetLoader';
import { DriftSkidMarksPool } from '@/components/game/environment/DriftSkidMarksPool';
import {
  PlayerData,
  RaceState,
  RacePlayerRanking,
  TOTAL_LAPS,
  SensorInput,
  WorldStatePacket,
  TrackItemEntity,
  ItemBoxEntity,
  CameraDirectorMode,
  CameraDirectorState,
} from '@/lib/types';
import { KartPhysicsState } from '@/lib/physics';
import { useDriftRuntime } from '@/game/drift/RuntimeContext';
import { fireBurst, tickCombat, freshCombat } from '@/game/drift/combat';
import { driveBot } from '@/game/drift/bots';
import { soundEngine } from '@/lib/sound';

export const BOT_PROFILES = [
  { id: 'bot_1', name: 'BOT DASH', color: '#FF1493', colorName: 'Hot Pink' },
  { id: 'bot_2', name: 'BOT BLITZ', color: '#FFD600', colorName: 'Trophy Yellow' },
  { id: 'bot_3', name: 'BOT COMET', color: '#9D00FF', colorName: 'Electric Purple' },
];

interface GameSceneProps {
  trackRevision: number;
  players: PlayerData[];
  inputsRef: React.MutableRefObject<Record<string, SensorInput>>;
  raceState: RaceState;
  raceTimeRef: React.MutableRefObject<number>;
  resetSignal: number;
  hostPlayerId?: string | null;
  onRankingsCalculated: (rankings: RacePlayerRanking[], mercyTimer?: number) => void;
  onAllFinished: (podium: RacePlayerRanking[]) => void;
  onWorldState?: (packet: WorldStatePacket) => void;
  botsEnabled?: boolean;
  countdownStep?: number | null;
  cameraDirectorMode?: CameraDirectorMode;
  onDirectorStateChange?: (state: CameraDirectorState) => void;
}

export function TrackEnvironment({ qualityTier = 'desktop' }: { qualityTier?: QualityTier }) {
  const { track } = useDriftRuntime();
  const scene = useThree(state => state.scene);
  useEffect(() => {
    const previous = scene.background;
    scene.background = new THREE.Color(track.scenery.sky);
    return () => { scene.background = previous; };
  }, [scene, track]);
  return (
    <>
      <ambientLight color={track.lighting.ambient} intensity={1.1} />
      <hemisphereLight args={['#FFFDF0', track.scenery.ground, 1.3]} />
      <directionalLight color={track.lighting.sun} intensity={track.lighting.intensity} position={track.lighting.position}
        castShadow={qualityTier === 'desktop'} shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-145} shadow-camera-right={145} shadow-camera-top={110} shadow-camera-bottom={-110} shadow-camera-far={250} shadow-bias={-0.001} />
      <Track qualityTier={qualityTier} />
    </>
  );
}

export function GameScene({
  trackRevision,
  players,
  inputsRef,
  raceState,
  raceTimeRef,
  resetSignal,
  hostPlayerId,
  onRankingsCalculated,
  onAllFinished,
  onWorldState,
  botsEnabled = true,
  countdownStep = null,
  cameraDirectorMode = 'smart',
  onDirectorStateChange,
}: GameSceneProps) {
  const runtime = useDriftRuntime();
  const { createInitialKartState,
  resetKartToGrid,
  updateKartPhysics,
  resolveKartCollisions,
  updateItemBoxes,
  updateBananaHazards,
  ITEM_BOXES,
  activeBananaHazards,
  activeShellHazards,
  updateShellHazards,
  activeShockwaveHazards,
  updateShockwaveHazards,
  updateDraftingAndSlipstream,
  solveSpringArmChaseCamera,
  track, spline: activeTrackSpline } = runtime;
  const { camera, gl, size, scene } = useThree();
  const overview = useMemo(() => {
    const b = track.radarBounds;
    const center = new THREE.Vector3((b.minX + b.maxX) / 2, 0, (b.minZ + b.maxZ) / 2);
    const span = Math.max(b.maxX - b.minX, b.maxZ - b.minZ);
    return { center, position: center.clone().add(new THREE.Vector3(0, span * 0.8, span * 0.55)), span };
  }, [track]);
  if (typeof window !== 'undefined') (window as any).__ACTIVE_SCENE__ = 'GameScene';

  // Guarantee clean WebGL scissor & viewport restoration when unmounting
  useEffect(() => {
    if (typeof window !== 'undefined') (window as any).__GAMESCENE_MOUNTED__ = true;
    const prevTone = gl.toneMapping;
    const prevExposure = gl.toneMappingExposure;
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 0.95;
    return () => {
      gl.setScissorTest(false);
      gl.setViewport(0, 0, size.width, size.height);
      gl.toneMapping = prevTone;
      gl.toneMappingExposure = prevExposure;
    };
  }, [gl, size]);

  // Compute effective players roster (fills up to 4 racers with CPU bots if enabled)
  const effectivePlayers = React.useMemo(() => {
    if (botsEnabled === false) return players;
    const countNeeded = Math.max(0, 4 - players.length);
    const botsToAdd: PlayerData[] = BOT_PROFILES.slice(0, countNeeded).map((b, idx) => ({
      id: b.id,
      number: players.length + idx + 1,
      name: b.name,
      color: b.color,
      colorName: b.colorName,
      connected: true,
    }));
    return [...players, ...botsToAdd];
  }, [players, botsEnabled]);

  // Mutable map of all active karts' 60Hz physics states
  const mature=useMatureMode();
  const previousMature=useRef(mature);
  const kartStatesRef = useRef<Record<string, KartPhysicsState>>({});
  const rankingThrottleCounter = useRef<number>(0);
  const finishTriggeredRef = useRef<boolean>(false);
  const worldStateTimer = useRef<number>(0);

  // Screen shake timer & intensity
  const impactSerial=useRef<Record<string,number>>({});
  const impactTime=useRef<Record<string,number>>({});
  const screenShakeTimer = useRef<number>(0);

  // 10-Second Finish Mercy Timer (starts when 1st place finishes)
  const mercyTimerRef = useRef<number | null>(null);

  // Rocket Start & False Start Burnout Detection
  const earlyThrottleRef = useRef<Record<string, boolean>>({});
  const sweetSpotThrottleRef = useRef<Record<string, boolean>>({});
  const prevRaceStateRef = useRef<RaceState>(raceState);
  const playerIds = React.useMemo(() => effectivePlayers.map((p) => p.id), [effectivePlayers]);

  // Sync physics states with active players list
  useEffect(() => {
    const currentKeys = new Set(effectivePlayers.map((p) => p.id));

    // Remove disconnected
    for (const id of Object.keys(kartStatesRef.current)) {
      if (!currentKeys.has(id)) {
        delete kartStatesRef.current[id];
      }
    }

    // Add newly connected (or bot)
    effectivePlayers.forEach((player, idx) => {
      if (!kartStatesRef.current[player.id]) {
        const kart = createInitialKartState(player.id, idx);
        kart.isBot = player.id.startsWith('bot_');
        kartStatesRef.current[player.id] = kart;
      }
    });
  }, [effectivePlayers]);

  // Reset karts when resetSignal increments
  useEffect(() => {
    finishTriggeredRef.current = false;
    mercyTimerRef.current = null;
    screenShakeTimer.current = 0;impactTime.current={};impactSerial.current={};
    earlyThrottleRef.current = {};
    sweetSpotThrottleRef.current = {};
    runtime.resetRaceObjects();
    effectivePlayers.forEach((player, idx) => {
      if (kartStatesRef.current[player.id]) {
        resetKartToGrid(kartStatesRef.current[player.id], idx);
        kartStatesRef.current[player.id].isBot = player.id.startsWith('bot_');
      }
    });
  }, [resetSignal, runtime]);

  // Lock or unlock karts based on raceState
  useEffect(() => {
    if (raceState === 'lobby') {
      finishTriggeredRef.current = false;
      mercyTimerRef.current = null;
      screenShakeTimer.current = 0;
      earlyThrottleRef.current = {};
      sweetSpotThrottleRef.current = {};
      // Unscored free driving while controllers calibrate and confirm readiness.
      effectivePlayers.forEach((player) => {
        const kart = kartStatesRef.current[player.id];
        if (kart) {
          kart.locked = false;
        }
      });
    } else if (raceState === 'countdown') {
      finishTriggeredRef.current = false;
      mercyTimerRef.current = null;
      screenShakeTimer.current = 0;
      earlyThrottleRef.current = {};
      sweetSpotThrottleRef.current = {};
      runtime.resetRaceObjects();
      // WARP TO GRID: Reset all karts smoothly to their starting grid slots
      effectivePlayers.forEach((player, idx) => {
        const kart = kartStatesRef.current[player.id];
        if (kart) {
          resetKartToGrid(kart, idx);
          kart.isBot = player.id.startsWith('bot_');
          kart.locked = true;
          kart.lap = 1;
        }
      });
    } else if (raceState === 'racing') {
      effectivePlayers.forEach((player) => {
        const kart = kartStatesRef.current[player.id];
        if (kart) {
          kart.locked = false;
        }
      });
    }
  }, [raceState, effectivePlayers]);

  const cameraOccluders = useMemo(() => [] as THREE.Mesh[], [runtime]);
  useEffect(() => {
    const building = scene.getObjectByName('DriftTrack_Building');
    if (building && track.scenery.kind === 'coastal') cameraOccluders.push(building as THREE.Mesh);
    return () => { cameraOccluders.length = 0; };
  }, [scene, runtime, cameraOccluders, track]);

  const camRaycaster = useMemo(() => new THREE.Raycaster(), []);
  const _camOrigin = useMemo(() => new THREE.Vector3(), []);
  const _camDir = useMemo(() => new THREE.Vector3(), []);

  // Camera state belongs to this selected track and is recreated for every race.
  const currentCamPos = useRef(new THREE.Vector3(...track.broadcastCameras[0].pos as [number, number, number]));
  const currentLookAt = useRef(track.startingGrid.startPosition.clone());

  // Smart TV Broadcast Director refs
  const directorTimerRef = useRef<number>(0);
  const directorShotTypeRef = useRef<'leader' | 'battle' | 'trackside'>('leader');
  const directorTracksideIdxRef = useRef<number>(0);
  const directorLabelRef = useRef<string>('LIVE: LEADER CHASE');
  const splitCamRef = useRef<THREE.PerspectiveCamera>(new THREE.PerspectiveCamera(46, 1, 0.5, 500));

  // 60Hz Master Physics & Camera Loop
  useFrame((state, delta) => {
    if (typeof window !== 'undefined') {
      (window as any).__GAMESCENE_FRAMES__ = ((window as any).__GAMESCENE_FRAMES__ || 0) + 1;
      (window as any).__GAMESCENE_DELTA__ = delta;
    }
    const dt = Math.min(delta, 0.05);
    const activePlayerIds = Object.keys(kartStatesRef.current);
    const activeKarts = activePlayerIds.map((id) => kartStatesRef.current[id]);
    if (typeof window !== 'undefined') {
      (window as any).__KART_STATES__ = kartStatesRef.current;

    }

    // 0. Update Item Boxes & Banana Hazards Lifecycles
    updateItemBoxes(dt);
    updateBananaHazards(dt);

    // 0.1 Handle transition from countdown -> racing for Rocket Start & Burnout
    if (prevRaceStateRef.current === 'countdown' && raceState === 'racing') {
      for (const id of activePlayerIds) {
        const kart = kartStatesRef.current[id];
        if (!kart) continue;

        if (earlyThrottleRef.current[id]) {
          // False start from 3: Burnout stall for 0.6s
          kart.burnoutTimer = 0.6;
          kart.speed = 0;
          soundEngine?.playAlertBeep();
        } else if (sweetSpotThrottleRef.current[id] || (inputsRef.current[id]?.throttle || 0) > 0.7) {
          // Perfectly timed on 1 -> GO: Rocket Start boost!
          kart.speed = 36;
          kart.boostTimer = 1.8;
          kart.rocketStartActive = true;
          soundEngine?.playBoostSound();
        }
      }
    }
    prevRaceStateRef.current = raceState;

    // Track throttle during countdown
    if (raceState === 'countdown') {
      for (const id of activePlayerIds) {
        const inp = inputsRef.current[id];
        if (!inp) continue;
        if (countdownStep === 3 || countdownStep === 2) {
          if (inp.throttle > 0.8) {
            earlyThrottleRef.current[id] = true;
          }
        } else if (countdownStep === 1) {
          if (inp.throttle > 0.8 && !earlyThrottleRef.current[id]) {
            sweetSpotThrottleRef.current[id] = true;
          }
        }
      }
    }

    if (previousMature.current!==mature) {
      for (const k of activeKarts) k.combat=freshCombat();
      previousMature.current=mature;
    }
    if (mature && raceState==='racing') {
      for (const kart of activeKarts) tickCombat(kart,dt);
      for (const kart of activeKarts) {
        if ((kart.isBot || inputsRef.current[kart.id]?.fire) && fireBurst(kart,activeKarts)) soundEngine?.playSnapSound();
      }
    }
    const movingKarts=activeKarts.filter(kart=>!kart.combat.wreckTime);
    // 1. Ingest inputs & update individual kart physics
    for (const id of activePlayerIds) {
      const kart = kartStatesRef.current[id];
      const input = inputsRef.current[id];

      if (kart.combat.wreckTime) continue;
      if (kart.isBot && (raceState === 'racing' || raceState === 'lobby')) {
        driveBot(kart, BOT_PROFILES.findIndex(b => b.id === id), activeTrackSpline);
      } else if (input) {
        kart.targetSteer = input.steer;
        kart.throttle = input.throttle;
        kart.driftPressed = input.drift;
        kart.useItemPressed = !!input.useItem;
        input.useItem = false;
      }

      if(raceState==='lobby'){kart.locked=false;kart.finished=false;kart.lap=1;kart.finishTime=0;}
      updateKartPhysics(kart, dt, raceTimeRef.current, {
        onShockwaveTrigger: (senderId, sx, sz) => {
          // Trigger radial knockback on nearby rival karts
          for (const otherId of activePlayerIds) {
            if (otherId === senderId) continue;
            const rival = kartStatesRef.current[otherId];
            const dx = rival.x - sx;
            const dz = rival.z - sz;
            const distSq = dx * dx + dz * dz;
            if (distSq < 100.0 && distSq > 0.01) { // radius 10 units
              const dist = Math.sqrt(distSq);
              const nx = dx / dist;
              const nz = dz / dist;
              const blastForce = (1.0 - dist / 10.0) * 8.0;
              rival.x += nx * blastForce;
              rival.z += nz * blastForce;
              rival.speed = Math.max(0, rival.speed * 0.4);
              rival.bodyTilt = -0.3;
              screenShakeTimer.current = 0.15;
            }
          }
        },
        onRocketFired: (senderId, sx, sz, sheading) => {
          const kartsSorted = Object.values(kartStatesRef.current).sort((a, b) => b.progressScore - a.progressScore);
          const senderIdx = kartsSorted.findIndex((k) => k.id === senderId);
          const targetIdx = senderIdx > 0 ? senderIdx - 1 : 0;
          const targetKart = kartsSorted[targetIdx] || kartsSorted[0];

          activeShellHazards.push({
            id: Math.random().toString(36).substring(2, 9),
            x: sx + Math.sin(sheading) * 2.2,
            y: activeTrackSpline.getSurfaceAt(sx,sz).surfaceY + 0.45,
            z: sz + Math.cos(sheading) * 2.2,
            heading: sheading,
            firedBy: senderId,
            targetId: targetKart.id,
            speed: 38,
            active: true,
            age: 0,
          });
        },
      });
    }

    // 1.5 Update Slipstream / Drafting, Homing Shells, Shockwaves, Bananas & Item Boxes
    for (const kart of movingKarts) {
      updateDraftingAndSlipstream(kart, movingKarts, dt);
    }
    updateShellHazards(dt, movingKarts, () => {
      screenShakeTimer.current = 0.35;
    });
    updateShockwaveHazards(dt);
    updateBananaHazards(dt);
    updateItemBoxes(dt);

    // 2. Kart-to-Kart Bump Physics (Circle Collisions)
    if (activeKarts.length > 1) {
      const collisions = resolveKartCollisions(movingKarts);
      for(const collision of collisions) for(const id of collision.playerIds??[]){
        if(raceTimeRef.current-(impactTime.current[id]??-1)>.3){impactTime.current[id]=raceTimeRef.current;impactSerial.current[id]=(impactSerial.current[id]??0)+1;}
      }
      if (collisions.length > 0) {
        screenShakeTimer.current = 0.15; // trigger camera screen shake
      }
    }

    // 3. Advance race time if in 'racing' state
    if (raceState === 'racing') {
      raceTimeRef.current += dt;

      // Handle 10-Second Finish Mercy Timer
      if (mercyTimerRef.current !== null) {
        mercyTimerRef.current = Math.max(0, mercyTimerRef.current - dt);
      }
    }

    // 4. Compute live rankings (throttled to ~8 frames / ~130ms)
    rankingThrottleCounter.current++;
    if (rankingThrottleCounter.current >= 8 && activePlayerIds.length > 0) {
      rankingThrottleCounter.current = 0;

      const rankings: RacePlayerRanking[] = effectivePlayers.map((p) => {
        const k = kartStatesRef.current[p.id];
        return {
          playerId: p.id,
          playerNumber: p.number,
          wrecks:k?.combat.wrecks, defeats:k?.combat.defeats,
          combatCall:k?.combat.eventTime ? (k.combat.payback?'PAYBACK! ':'WRECK! ')+p.name+' → '+(effectivePlayers.find(v=>v.id===k.combat.lastVictim)?.name??'RIVAL') : undefined,
          name: p.name,
          color: p.color,
          colorName: p.colorName,
          rank: 1,
          lap: k ? k.lap : 1,
          totalLaps: TOTAL_LAPS,
          finished: k ? k.finished : false,
          finishTime: k ? k.finishTime : 0,
          progressScore: k ? k.progressScore : 0,
          heldItem: k ? k.heldItem : null,
          isWrongWay: k ? k.isWrongWay : false,
          isStuck: k ? k.isStuck : false,
          isRecovering: k ? k.isRecovering : false,
          x: k ? k.x : 0,
          z: k ? k.z : 0,
          heading: k ? k.heading : 0,
        };
      });

      // Sort descending by progressScore
      rankings.sort((a, b) => b.progressScore - a.progressScore);
      rankings.forEach((r, idx) => {
        r.rank = idx + 1;
      });

      // Start 10-Second Mercy Timer when 1st place crosses the finish line
      if (raceState === 'racing' && rankings.length > 0 && rankings[0].finished && mercyTimerRef.current === null) {
        mercyTimerRef.current = 10.0;
      }

      const mercySecs = mercyTimerRef.current !== null ? Math.ceil(mercyTimerRef.current) : undefined;
      onRankingsCalculated(rankings, mercySecs);

      // Check if all racers are finished OR mercy timer expired
      const allFinished = rankings.length > 0 && rankings.every((r) => r.finished);
      const mercyExpired = mercyTimerRef.current !== null && mercyTimerRef.current <= 0;

      if (raceState === 'racing' && !finishTriggeredRef.current && (allFinished || (mercyExpired && activeKarts.filter(k => k.isBot).every(k => k.finished)))) {
        finishTriggeredRef.current = true;
        onAllFinished(rankings);
      }
    }

    // Authoritative 30Hz World State Broadcast to all phones during DRIFT_GP
    worldStateTimer.current += dt;
    if (worldStateTimer.current >= 0.05) {
      worldStateTimer.current = 0;
      const playerMap = new Map(effectivePlayers.map((p) => [p.id, p]));
      const kartsSorted = Object.values(kartStatesRef.current).sort((a, b) => b.progressScore - a.progressScore);
      const rankMap = new Map(kartsSorted.map((k, idx) => [k.id, idx + 1]));

      const playerSnapshots = Object.values(kartStatesRef.current).map((k) => {
        const p = playerMap.get(k.id);
        return {
          id: k.id,
          nickname: p?.name || k.id, number:p?.number,
          combat:mature?{health:k.combat.health,shots:k.combat.shots,wreckTime:k.combat.wreckTime,shieldTime:k.combat.shieldTime}:undefined,
          rival:k.combat.rival,
          color: p?.color || '#FF4D00',
          x: Math.round(k.x * 100) / 100,
          y: Math.round(k.y * 100) / 100,
          z: Math.round(k.z * 100) / 100,
          rotY: Math.round(k.heading * 100) / 100,
          speed: Math.round(k.speed * 10) / 10,
          isHost: k.id === hostPlayerId,
          lap: k.lap,
          rank: rankMap.get(k.id) || 1,
          heldItem: k.heldItem,
          drifting: k.isDrifting,
          driftCharge: (k.driftTier === 2 ? 2 : k.driftTier === 1 ? 1 : 0) as 0 | 1 | 2,
          steer: Math.round(k.steerAngle * 100) / 100,
          isBot: !!k.isBot,
          drafting: k.isDrafting,
          rocketBoost: k.rocketStartActive,
          impactSerial:impactSerial.current[k.id]??0,
          burnout: k.burnoutTimer > 0, boosting:k.boostTimer>0, impact:k.spinOutTimer>0, finished:k.finished,
        };
      });

      // Compile track items (active bananas and shockwaves)
      const trackItems: TrackItemEntity[] = [
        ...activeBananaHazards.filter((b) => b.active).map((b) => ({
          id: b.id,
          type: 'BANANA' as const,
          x: Math.round(b.x * 100) / 100,
          y: Math.round(b.y * 100) / 100,
          z: Math.round(b.z * 100) / 100,
          rotY: 0,
          ownerId: b.droppedBy,
          age: Math.round(b.age * 100) / 100,
        })),
        ...activeShockwaveHazards.map((sw) => ({
          id: sw.id,
          type: 'SHOCKWAVE' as const,
          x: Math.round(sw.x * 100) / 100,
          y: activeTrackSpline.getSurfaceAt(sw.x,sw.z).surfaceY + 0.2,
          z: Math.round(sw.z * 100) / 100,
          rotY: 0,
          ownerId: sw.firedBy,
          age: Math.round(sw.age * 100) / 100,
          radius: Math.round(sw.radius * 10) / 10,
        })),
      ];

      const itemBoxes: ItemBoxEntity[] = ITEM_BOXES.map((box) => ({
        id: box.id,
        x: Math.round(box.x * 100) / 100,
        z: Math.round(box.z * 100) / 100,
        active: box.active,
      }));

      onWorldState?.({
        activeGame: 'DRIFT_GP',
        selectedTrackId: track.id, trackRevision,
        raceState,
        players: playerSnapshots,
        shells: activeShellHazards.map((s) => ({
          id: s.id,
          x: Math.round(s.x * 100) / 100,
          y: Math.round(s.y * 100) / 100,
          z: Math.round(s.z * 100) / 100,
          heading: Math.round(s.heading * 100) / 100,
          targetId: s.targetId,
        })),
        trackItems,
        itemBoxes,
      });
    }

    // 5. Dynamic Camera Direction with Screen Shake, Smart Director & Split-Screen
    if (raceState === 'countdown') {
      const targetCamX = track.broadcastCameras[0].pos[0];
      const targetCamY = track.broadcastCameras[0].pos[1];
      const targetCamZ = track.broadcastCameras[0].pos[2];

      currentCamPos.current.x = THREE.MathUtils.lerp(currentCamPos.current.x, targetCamX, dt * 5);
      currentCamPos.current.y = THREE.MathUtils.lerp(currentCamPos.current.y, targetCamY, dt * 5);
      currentCamPos.current.z = THREE.MathUtils.lerp(currentCamPos.current.z, targetCamZ, dt * 5);

      currentLookAt.current.x = THREE.MathUtils.lerp(currentLookAt.current.x, track.startingGrid.startPosition.x, dt * 6);
      currentLookAt.current.y = THREE.MathUtils.lerp(currentLookAt.current.y, 1.2, dt * 6);
      currentLookAt.current.z = THREE.MathUtils.lerp(currentLookAt.current.z, track.startingGrid.startPosition.z, dt * 6);

      camera.position.copy(currentCamPos.current);
      camera.lookAt(currentLookAt.current);
      soundEngine?.updateAudio(0, false, 0);

      state.gl.setViewport(0, 0, state.size.width, state.size.height);
      state.gl.setScissorTest(false);
      state.gl.render(state.scene, camera);
    } else if (raceState === 'podium') {
      const time = state.clock.getElapsedTime();
      const radius = 22;
      const camX = track.startingGrid.startPosition.x + Math.cos(time * 0.25) * radius;
      const camZ = track.startingGrid.startPosition.z + Math.sin(time * 0.25) * radius;
      const camY = 8;

      camera.position.set(camX, camY, camZ);
      camera.lookAt(track.startingGrid.startPosition.x, 2, track.startingGrid.startPosition.z);
      soundEngine?.updateAudio(0, false, 0);

      state.gl.setViewport(0, 0, state.size.width, state.size.height);
      state.gl.setScissorTest(false);
      state.gl.render(state.scene, camera);
    } else if (activePlayerIds.length > 0) {
      // Find current leader & close battles
      let leaderId = activePlayerIds[0];
      let maxScore = -Infinity;
      for (const id of activePlayerIds) {
        const k = kartStatesRef.current[id];
        if (k && k.progressScore > maxScore) {
          maxScore = k.progressScore;
          leaderId = id;
        }
      }

      // Check for closest battle (two karts within 6.0m of each other)
      let battlePair: [string, string] | null = null;
      let minBattleDist = 6.0;
      for (let i = 0; i < activePlayerIds.length; i++) {
        for (let j = i + 1; j < activePlayerIds.length; j++) {
          const kA = kartStatesRef.current[activePlayerIds[i]];
          const kB = kartStatesRef.current[activePlayerIds[j]];
          if (kA && kB) {
            const d = Math.hypot(kA.x - kB.x, kA.z - kB.z);
            if (d < minBattleDist) {
              minBattleDist = d;
              battlePair = [kA.id, kB.id];
            }
          }
        }
      }

      // Trackside camera waypoints at key racing corners with clear elevated sightlines
      const TRACKSIDE_CAMS = track.broadcastCameras;

      // Smart TV Director evaluation timer
      directorTimerRef.current += dt;
      if (directorTimerRef.current >= 4.5) {
        directorTimerRef.current = 0;
        const roll = Math.random();

        // Check if leader is near any trackside apex camera
        const leader = activeKarts.find((k) => k.id === leaderId);
        let nearbyCornerIdx = -1;
        if (leader) {
          nearbyCornerIdx = TRACKSIDE_CAMS.findIndex((corner) => {
            const d = Math.hypot(leader.x - corner.look[0], leader.z - corner.look[2]);
            return d < 28.0;
          });
        }

        if (battlePair && roll < 0.40) {
          directorShotTypeRef.current = 'battle';
          const p1 = effectivePlayers.find((p) => p.id === battlePair![0]);
          const p2 = effectivePlayers.find((p) => p.id === battlePair![1]);
          directorLabelRef.current = `LIVE: ${p1?.name || 'P1'} vs ${p2?.name || 'P2'} BATTLE!`;
          soundEngine?.playDirectorSwitchChime();
        } else if (nearbyCornerIdx >= 0 && roll < 0.65) {
          directorShotTypeRef.current = 'trackside';
          directorTracksideIdxRef.current = nearbyCornerIdx;
          const corner = TRACKSIDE_CAMS[nearbyCornerIdx];
          directorLabelRef.current = `TRACKSIDE APEX: ${corner.name}`;
          soundEngine?.playDirectorSwitchChime();
        } else {
          directorShotTypeRef.current = 'leader';
          const pLeader = effectivePlayers.find((p) => p.id === leaderId);
          directorLabelRef.current = `LIVE: ${pLeader?.name || 'LEADER'} PACING THE PACK`;
          soundEngine?.playDirectorSwitchChime();
        }

        onDirectorStateChange?.({
          mode: cameraDirectorMode,
          label: directorLabelRef.current,
          targetKartId: leaderId,
          battleKartIds: battlePair || undefined,
        });
      }

      const leaderKart = kartStatesRef.current[leaderId];
      if (leaderKart) {
        soundEngine?.updateAudio(
          leaderKart.speed / 26.0,
          leaderKart.isDrifting,
          leaderKart.driftCharge
        );
      }

      // Check mode execution
      if (cameraDirectorMode === 'splitscreen' && activePlayerIds.length >= 2) {
        // MARIO KART MULTI-VIEWPORT SCISSORING
        state.gl.setScissorTest(true);
        state.gl.clear();

        const numScreens = Math.min(4, activePlayerIds.length);
        for (let i = 0; i < numScreens; i++) {
          const kId = activePlayerIds[i];
          const k = kartStatesRef.current[kId];
          if (!k) continue;

          let vx = 0, vy = 0, vw = state.size.width, vh = state.size.height;
          if (numScreens === 2) {
            vw = state.size.width / 2;
            vx = i * vw;
          } else {
            vw = state.size.width / 2;
            vh = state.size.height / 2;
            const col = i % 2;
            const row = Math.floor(i / 2);
            vx = col * vw;
            vy = (1 - row) * vh;
          }

          state.gl.setViewport(vx, vy, vw, vh);
          state.gl.setScissor(vx, vy, vw, vh);

          // Spring-Arm Camera Collision Solver for all split-screen quadrants
          let { camX, camY, camZ } = solveSpringArmChaseCamera(
            k.x,
            k.y,
            k.z,
            k.heading,
            5.6,
            2.5
          );

          // Raycast camera collision push-in against building occluders
          if (cameraOccluders.length > 0) {
            _camOrigin.set(k.x, k.y + 1.2, k.z);
            _camDir.set(camX - _camOrigin.x, camY - _camOrigin.y, camZ - _camOrigin.z);
            const camDist = _camDir.length();
            if (camDist > 0.1) {
              _camDir.normalize();
              camRaycaster.set(_camOrigin, _camDir);
              camRaycaster.far = camDist;
              const camHits = camRaycaster.intersectObjects(cameraOccluders, false);
              if (camHits.length > 0) {
                const safeDist = Math.max(1.8, camHits[0].distance - 0.4);
                camX = _camOrigin.x + _camDir.x * safeDist;
                camY = _camOrigin.y + _camDir.y * safeDist + 0.25;
                camZ = _camOrigin.z + _camDir.z * safeDist;
              }
            }
          }
          camY = Math.max(camY, (k.groundY || k.y) + 1.6);

          splitCamRef.current.position.set(camX, camY, camZ);
          splitCamRef.current.lookAt(k.x + Math.sin(k.heading) * 3.5, (k.groundY || k.y) + 1.1, k.z + Math.cos(k.heading) * 3.5);
          splitCamRef.current.aspect = vw / vh;
          splitCamRef.current.updateProjectionMatrix();

          state.gl.render(state.scene, splitCamRef.current);
        }
        // With three racers, keep the spare quadrant live rather than leaving
        // the previous lobby frame frozen beneath the circuit radar.
        if (numScreens === 3) {
          const vw = state.size.width / 2;
          const vh = state.size.height / 2;
          state.gl.setViewport(vw, 0, vw, vh);
          state.gl.setScissor(vw, 0, vw, vh);
          splitCamRef.current.position.copy(overview.position);
          splitCamRef.current.lookAt(overview.center);
          splitCamRef.current.aspect = vw / vh;
          splitCamRef.current.updateProjectionMatrix();
          state.gl.render(state.scene, splitCamRef.current);
        }
        state.gl.setScissorTest(false);
        state.gl.setViewport(0, 0, state.size.width, state.size.height);
      } else {
        // SINGLE BROADCAST CAMERA (SMART DIRECTOR OR STADIUM OVERVIEW)
        state.gl.setViewport(0, 0, state.size.width, state.size.height);
        state.gl.setScissorTest(false);

        if (cameraDirectorMode === 'stadium') {
          currentCamPos.current.copy(overview.position);
          currentLookAt.current.copy(overview.center);
        } else if (directorShotTypeRef.current === 'trackside') {
          const corner = TRACKSIDE_CAMS[directorTracksideIdxRef.current];
          currentCamPos.current.x = THREE.MathUtils.damp(currentCamPos.current.x, corner.pos[0], 12, dt);
          currentCamPos.current.y = THREE.MathUtils.damp(currentCamPos.current.y, corner.pos[1], 12, dt);
          currentCamPos.current.z = THREE.MathUtils.damp(currentCamPos.current.z, corner.pos[2], 12, dt);

          currentLookAt.current.x = THREE.MathUtils.damp(currentLookAt.current.x, corner.look[0], 16, dt);
          currentLookAt.current.y = THREE.MathUtils.damp(currentLookAt.current.y, corner.look[1], 16, dt);
          currentLookAt.current.z = THREE.MathUtils.damp(currentLookAt.current.z, corner.look[2], 16, dt);
        } else if (directorShotTypeRef.current === 'battle' && battlePair) {
          const kA = kartStatesRef.current[battlePair[0]];
          const kB = kartStatesRef.current[battlePair[1]];
          if (kA && kB) {
            const midX = (kA.x + kB.x) * 0.5;
            const midZ = (kA.z + kB.z) * 0.5;
            const avgY = Math.max(kA.groundY || kA.y, kB.groundY || kB.y);
            const avgHeading = (kA.heading + kB.heading) * 0.5;
            const chaseDist = 10.0;
            const targetCamX = midX - Math.sin(avgHeading) * chaseDist;
            const targetCamY = avgY + 3.8;
            const targetCamZ = midZ - Math.cos(avgHeading) * chaseDist;

            currentCamPos.current.x = THREE.MathUtils.damp(currentCamPos.current.x, targetCamX, 16, dt);
            currentCamPos.current.y = THREE.MathUtils.damp(currentCamPos.current.y, targetCamY, 16, dt);
            currentCamPos.current.z = THREE.MathUtils.damp(currentCamPos.current.z, targetCamZ, 16, dt);

            currentLookAt.current.x = THREE.MathUtils.damp(currentLookAt.current.x, midX, 20, dt);
            currentLookAt.current.y = THREE.MathUtils.damp(currentLookAt.current.y, avgY + 1.2, 20, dt);
            currentLookAt.current.z = THREE.MathUtils.damp(currentLookAt.current.z, midZ, 20, dt);
          }
        } else if (leaderKart) {
          // Classic Leader Chase Cam with Spring-Arm Collision Solver
          let { camX, camY, camZ } = solveSpringArmChaseCamera(
            leaderKart.x,
            leaderKart.y,
            leaderKart.z,
            leaderKart.heading,
            6.0,
            2.7
          );

          if (cameraOccluders.length > 0) {
            _camOrigin.set(leaderKart.x, leaderKart.y + 1.2, leaderKart.z);
            _camDir.set(camX - _camOrigin.x, camY - _camOrigin.y, camZ - _camOrigin.z);
            const camDist = _camDir.length();
            if (camDist > 0.1) {
              _camDir.normalize();
              camRaycaster.set(_camOrigin, _camDir);
              camRaycaster.far = camDist;
              const camHits = camRaycaster.intersectObjects(cameraOccluders, false);
              if (camHits.length > 0) {
                const safeDist = Math.max(2.0, camHits[0].distance - 0.4);
                camX = _camOrigin.x + _camDir.x * safeDist;
                camY = _camOrigin.y + _camDir.y * safeDist + 0.25;
                camZ = _camOrigin.z + _camDir.z * safeDist;
              }
            }
          }
          camY = Math.max(camY, (leaderKart.groundY || leaderKart.y) + 1.6);

          currentCamPos.current.x = THREE.MathUtils.damp(currentCamPos.current.x, camX, 16, dt);
          currentCamPos.current.y = THREE.MathUtils.damp(currentCamPos.current.y, camY, 16, dt);
          currentCamPos.current.z = THREE.MathUtils.damp(currentCamPos.current.z, camZ, 16, dt);

          const lookAheadDistance = 4.0;
          const targetLookX = leaderKart.x + Math.sin(leaderKart.heading) * lookAheadDistance;
          const targetLookZ = leaderKart.z + Math.cos(leaderKart.heading) * lookAheadDistance;
          const targetLookY = (leaderKart.groundY || leaderKart.y) + 1.2;

          currentLookAt.current.x = THREE.MathUtils.damp(currentLookAt.current.x, targetLookX, 20, dt);
          currentLookAt.current.y = THREE.MathUtils.damp(currentLookAt.current.y, targetLookY, 20, dt);
          currentLookAt.current.z = THREE.MathUtils.damp(currentLookAt.current.z, targetLookZ, 20, dt);
        }

        camera.position.copy(currentCamPos.current);
        if (screenShakeTimer.current > 0 && !prefersReducedMotion()) {
          screenShakeTimer.current = Math.max(0, screenShakeTimer.current - dt);
          const shakeMag = (screenShakeTimer.current / 0.15) * 0.35;
          camera.position.x += (Math.random() - 0.5) * shakeMag;
          camera.position.y += (Math.random() - 0.5) * shakeMag;
          camera.position.z += (Math.random() - 0.5) * shakeMag;
        }

        camera.lookAt(currentLookAt.current);
        state.gl.render(state.scene, camera);
      }
    } else {
      const time = state.clock.getElapsedTime();
      const radius = overview.span * 0.55;
      const camX = overview.center.x + Math.cos(time * 0.12) * radius;
      const camZ = overview.center.z + Math.sin(time * 0.12) * radius;
      const camY = overview.span * 0.6;

      camera.position.set(camX, camY, camZ);
      camera.lookAt(overview.center);
      soundEngine?.updateAudio(0, false, 0);

      state.gl.setViewport(0, 0, state.size.width, state.size.height);
      state.gl.setScissorTest(false);
      state.gl.render(state.scene, camera);
    }
  }, 1);

  return (
    <>
      <TrackEnvironment qualityTier="desktop" />

      {/* 60fps Instanced Tire Skid Marks Pool */}
      <DriftSkidMarksPool kartStatesRef={kartStatesRef} activePlayerIds={playerIds} />

      {/* 3D Homing Turtle Shell Projectiles on Circuit */}
      {activeShellHazards.map((shell) => (
        <group key={shell.id} position={[shell.x, shell.y, shell.z]} rotation={[0, shell.heading, 0]}>
          <NormalizedGLB
            url={MODEL_PATHS.ITEMS.TURTLE_SHELL}
            targetWidth={0.85}
          />
        </group>
      ))}

      {effectivePlayers.map((player) => {
        const stateRefWrapper = {
          get current() {
            return (
              kartStatesRef.current[player.id] ||
              createInitialKartState(player.id, player.number - 1)
            );
          },
          set current(v: KartPhysicsState) {
            kartStatesRef.current[player.id] = v;
          },
        };

        return (
          <Kart
            key={player.id}
            player={player}
            stateRef={stateRefWrapper}
            isHost={player.id === hostPlayerId}
          />
        );
      })}
    </>
  );
}
