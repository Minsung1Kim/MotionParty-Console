'use client';

import {useMatureMode} from '@/components/ui/RoomContentMode';
import { prefersReducedMotion } from '@/lib/accessibility';
import { ArcadeIcon } from '@/components/ui/ArcadeIcon';

import { getTrack } from '@/game/drift/tracks';
import { FishingEntities, FishingRod } from './FishingEntities';
import { castLanding } from '@/game/fishing/cast';
import { SumoSession } from '@/lib/types';
import {KartTrails} from './KartTrails';
import {SumoImpactRings} from './SumoImpactRings';
import { SumoArena } from './SumoArena';
import { getSumoMap } from '@/game/sumo/maps';
import { SmashCourtScene } from './smash/SmashCourtScene';
import type { SmashSession } from '@/game/smash/types';
import { TiltGauntletScene } from './tilt/TiltGauntletScene';
import type { TiltSession } from '@/game/tilt/types';
import {ArcheryPov} from './archery/ArcheryScene';
import type {ArcherySession,ArcheryAim} from '@/game/archery/types';
import type {BowlingSession,BowlingSnapshot} from '@/game/bowling/types';
import {BowlingLane} from './bowling/BowlingLane';
import type {BowlingPreview} from './bowling/BowlingDeck';
import React, { useRef, useMemo } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Billboard } from '@react-three/drei';
import {
  PlayerData,
  PlayerRaceStatus,
  WorldStatePacket,
  PlayerWorldSnapshot,
  SumoKartWorldState,
} from '@/lib/types';
import { GAME_CARTRIDGES } from '@/lib/games';
import { ButcherBumper } from './AfterHoursProps';
import { BloodCircuitSUV } from './BloodCircuitSUV';
import { AvatarMesh } from './AvatarMesh';
import { TrackEnvironment } from './GameScene';
import { StudioLightingRig } from './environment/StudioLightingRig';
import { EmeraldCoveLagoon } from './environment/EmeraldCoveLagoon';
import { PlazaEnvironment, PLAZA_RADIUS } from './PlazaEnvironment';
import { NormalizedGLB, MODEL_PATHS, DRIFT_CORE_ASSETS, SUMO_CORE_ASSETS } from '@/lib/assetLoader';
import { DriftRuntimeProvider, SceneReady, TrackSceneBoundary, useDriftRuntime } from '@/game/drift/RuntimeContext';

interface MobilePovCanvasProps {
 smashSession:SmashSession|null;
 tiltSession:TiltSession|null;
 archerySession?:ArcherySession|null;
 archeryPreviewRef:React.MutableRefObject<ArcheryAim>;
 bowlingSession?:BowlingSession|null;
 bowlingPreviewRef:React.MutableRefObject<BowlingPreview>;
  sumoSession: SumoSession;
  onSumoReady?:()=>void;
  onSumoFailure?:()=>void;
  trackId: string;
  trackRevision: number;
  onTrackReady?: () => void;
  onTrackFailure?: () => void;
  localPlayerId: string;
  localPlayer: PlayerData;
  isHost: boolean;
  activeGame: string | null;
  worldStateRef: React.MutableRefObject<WorldStatePacket | null>;
  connectedPlayers: PlayerWorldSnapshot[];
  raceStatus?: PlayerRaceStatus;
  localSteerRef?: React.MutableRefObject<number>;
  lookBackRef?: React.MutableRefObject<boolean>;
}

const PINBALL_PILLARS = [
  { x: 14.0, z: 14.0 },
  { x: -14.0, z: 14.0 },
  { x: 14.0, z: -14.0 },
  { x: -14.0, z: -14.0 },
];

interface HistorySnapshot {
  time: number;
  players: Record<string, PlayerWorldSnapshot>;
  ball?: { x: number; y: number; z: number };
}

// Low-poly kart chassis for Drift GP mobile POV with slip-angle yaw, tire toon sparks, drafting & rocket effects
// Armored Bumper Kart with front bull-bar, side bumpers, off-road knobby tires, & ram boost fx for Sumo Island
function MobileSumoKartMesh({ player, isHost, sumoKart }: {
  player: PlayerData; isHost: boolean; sumoKart?: SumoKartWorldState; isLocal?: boolean;
}) {
  const mature=useMatureMode();
  return <group scale={sumoKart?.isMegaMass ? 1.5 : 1}>
    {mature && <ButcherBumper/>}
    <NormalizedGLB url={MODEL_PATHS.ITEMS.BUMPER_CAR} targetLength={2.5} tintColor={player.color}/>
    <group position={[0, 0.42, 0.05]}><AvatarMesh player={player} isHost={isHost} seated/></group>
    {sumoKart?.isRamming && <mesh position={[0, 0.45, 1.55]}>
      <boxGeometry args={[2, 0.65, 0.15]}/><meshBasicMaterial color="#00E5FF" transparent opacity={0.85}/>
    </mesh>}
  </group>;
}

function PovSceneContent({
  sumoMapId,
  localPlayerId,
  localPlayer,
  activeGame,
  worldStateRef,
  connectedPlayers,
  isHost,
  localSteerRef,
  lookBackRef,
}: {
  sumoMapId: string;
  localPlayerId: string;
  localPlayer: PlayerData;
  activeGame: string | null;
  worldStateRef: React.MutableRefObject<WorldStatePacket | null>;
  connectedPlayers: PlayerWorldSnapshot[];
  isHost: boolean;
  localSteerRef?: React.MutableRefObject<number>;
  lookBackRef?: React.MutableRefObject<boolean>;
}) {
  const { solveSpringArmChaseCamera, ITEM_BOXES } = useDriftRuntime();
  const mature=useMatureMode();
  const { camera } = useThree();
  const sumoScaleRef=useRef(1);

  // Smoothed player states at 60fps
  const smoothedPlayersRef = useRef<Record<string, PlayerWorldSnapshot>>({});
  const smoothedBallRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 1.2, 5));
  const ballMeshRef = useRef<THREE.Mesh>(null);
  const camYawRef = useRef<number>(0);
  const counterSwingRef = useRef<number>(0);
  const currentLookTargetRef = useRef(new THREE.Vector3(0, 1, 0));

  // Snapshot ring buffer for butter-smooth 60fps interpolation (45ms fixed render delay)
  const snapshotBufferRef = useRef<HistorySnapshot[]>([]);
  const lastPacketRef = useRef<WorldStatePacket | null>(null);

  // Group refs for dynamic entity rendering
  const entityGroupsRef = useRef<Record<string, THREE.Group | null>>({});

  useFrame((_, delta) => {
    sumoScaleRef.current=worldStateRef.current?.sumoState?.safeScale??1;
    for (const box of ITEM_BOXES) { const remote = worldStateRef.current?.itemBoxes?.find(b => b.id === box.id); if (remote) box.active = remote.active; }
    const dt = Math.min(0.05, delta);
    const packet = worldStateRef.current;

    const packetPlayers: PlayerWorldSnapshot[] = activeGame === 'SUMO_ISLAND'
      ? Object.values(packet?.sumoState?.karts || {}).map((k) => ({
          id: k.id, nickname: k.name, color: k.color, profile:k.profile, x: k.x, y: k.y, z: k.z,
          rotY: k.rotY, speed: k.speed, isHost: k.id === localPlayerId && isHost, isBot: k.isBot,
        }))
      : packet?.players || [];

    // Buffer incoming 30Hz server snapshots
    if (packet && packet !== lastPacketRef.current && Array.isArray(packetPlayers)) {
      lastPacketRef.current = packet;
      const playerMap: Record<string, PlayerWorldSnapshot> = {};
      for (const p of packetPlayers) {
        playerMap[p.id] = { ...p };
      }
      snapshotBufferRef.current.push({
        time: performance.now(),
        players: playerMap,
        ball: packet.ball ? { ...packet.ball } : undefined,
      });
      // Retain last 6 snapshots (~180ms buffer)
      if (snapshotBufferRef.current.length > 6) {
        snapshotBufferRef.current.shift();
      }
    }

    // 1. Interpolate Player Positions & Headings
    if (packet && Array.isArray(packetPlayers)) {
      const buf = snapshotBufferRef.current;
      const renderTime = performance.now() - 45; // 45ms fixed interpolation delay

      let s0: HistorySnapshot | null = null;
      let s1: HistorySnapshot | null = null;

      if (buf.length >= 2) {
        for (let i = buf.length - 1; i >= 0; i--) {
          if (buf[i].time <= renderTime) {
            s0 = buf[i];
            s1 = buf[i + 1] || buf[i];
            break;
          }
        }
        if (!s0) {
          s0 = buf[0];
          s1 = buf[1];
        }
      }

      const timeSpan = s0 && s1 ? s1.time - s0.time : 0;
      const alpha = s0 && s1 && timeSpan > 0 ? Math.max(0, Math.min(1, (renderTime - s0.time) / timeSpan)) : 1;

      for (const p of packetPlayers) {
        if (!smoothedPlayersRef.current[p.id]) {
          smoothedPlayersRef.current[p.id] = { ...p };
        } else {
          const sp = smoothedPlayersRef.current[p.id];
          sp.combat=p.combat;sp.rival=p.rival;
          const isLocal = p.id === localPlayerId;

          if (isLocal) {
            // Frame-1 Local Prediction for Local Player:
            // Immediate steering/yaw integration softly reconciled toward server ground truth
            if (activeGame === 'DRIFT_GP' || activeGame === 'SUMO_ISLAND') {
              const steer = localSteerRef?.current !== undefined ? localSteerRef.current : (p.steer || 0);
              const speedFactor = Math.min(1.0, Math.max(0.1, (sp.speed || 15) / 18));
              const steerSensitivity = p.drifting ? 2.6 : 2.1;
              const turnRate = -steer * steerSensitivity * speedFactor;
              sp.rotY += turnRate * dt;

              // Soft shortest-arc reconciliation to server yaw
              let diffRot = p.rotY - sp.rotY;
              while (diffRot < -Math.PI) diffRot += Math.PI * 2;
              while (diffRot > Math.PI) diffRot -= Math.PI * 2;
              sp.rotY += diffRot * Math.min(1.0, dt * 14.0);

              // Soft position reconciliation
              sp.x = THREE.MathUtils.damp(sp.x, p.x, 14, dt);
              sp.y = THREE.MathUtils.damp(sp.y, p.y, 14, dt);
              sp.z = THREE.MathUtils.damp(sp.z, p.z, 14, dt);
              sp.speed = THREE.MathUtils.damp(sp.speed, p.speed, 14, dt);
            } else {
              // Plaza & Fishing: smooth damped tracking
              sp.x = THREE.MathUtils.damp(sp.x, p.x, 18, dt);
              sp.y = THREE.MathUtils.damp(sp.y, p.y, 18, dt);
              sp.z = THREE.MathUtils.damp(sp.z, p.z, 18, dt);
              let diff = p.rotY - sp.rotY;
              while (diff < -Math.PI) diff += Math.PI * 2;
              while (diff > Math.PI) diff -= Math.PI * 2;
              sp.rotY += diff * Math.min(1.0, dt * 18.0);
              sp.speed = THREE.MathUtils.damp(sp.speed, p.speed, 14, dt);
            }
          } else {
            // Remote Players: 45ms Snapshot Buffer Linear Interpolation
            const p0 = s0?.players[p.id];
            const p1 = s1?.players[p.id];

            if (p0 && p1) {
              sp.x = THREE.MathUtils.lerp(p0.x, p1.x, alpha);
              sp.y = THREE.MathUtils.lerp(p0.y, p1.y, alpha);
              sp.z = THREE.MathUtils.lerp(p0.z, p1.z, alpha);

              let diff = p1.rotY - p0.rotY;
              while (diff < -Math.PI) diff += Math.PI * 2;
              while (diff > Math.PI) diff -= Math.PI * 2;
              sp.rotY = p0.rotY + diff * alpha;

              sp.speed = THREE.MathUtils.lerp(p0.speed, p1.speed, alpha);
            } else {
              // Fallback to exponential damping before buffer fills
              sp.x = THREE.MathUtils.damp(sp.x, p.x, 22, dt);
              sp.y = THREE.MathUtils.damp(sp.y, p.y, 22, dt);
              sp.z = THREE.MathUtils.damp(sp.z, p.z, 22, dt);
              let diff = p.rotY - sp.rotY;
              while (diff < -Math.PI) diff += Math.PI * 2;
              while (diff > Math.PI) diff -= Math.PI * 2;
              sp.rotY += diff * Math.min(1.0, dt * 22.0);
              sp.speed = THREE.MathUtils.damp(sp.speed, p.speed, 14, dt);
            }
          }

          sp.isHost = p.isHost;
          sp.emoted = p.emoted; sp.airPose=p.airPose;
          sp.drifting = p.drifting;
          sp.driftCharge = p.driftCharge;
          sp.boosting = p.boosting;
          sp.steer = p.steer;
          sp.isBot = p.isBot;
          sp.drafting = p.drafting;
          sp.rocketBoost = p.rocketBoost;
          sp.burnout = p.burnout;
        }

        // Apply smoothed transform to 3D mesh group
        const group = entityGroupsRef.current[p.id];
        const sp = smoothedPlayersRef.current[p.id];
        if (group && sp) {
          group.position.set(sp.x, sp.y, sp.z);
          group.rotation.y = sp.rotY;
        }
      }

      // Interpolate Beach Ball (using snapshot buffer when available)
      if (packet.ball) {
        if (s0?.ball && s1?.ball) {
          smoothedBallRef.current.set(
            THREE.MathUtils.lerp(s0.ball.x, s1.ball.x, alpha),
            THREE.MathUtils.lerp(s0.ball.y, s1.ball.y, alpha),
            THREE.MathUtils.lerp(s0.ball.z, s1.ball.z, alpha)
          );
        } else {
          smoothedBallRef.current.lerp(
            new THREE.Vector3(packet.ball.x, packet.ball.y, packet.ball.z),
            Math.min(1.0, dt * 14.0)
          );
        }
        if (ballMeshRef.current) {
          ballMeshRef.current.position.copy(smoothedBallRef.current);
        }
      }
    }

    // 2. Camera Lock to Local Player's POV
    const mySnapshot = smoothedPlayersRef.current[localPlayerId];

    if (!activeGame) {
      // PLAZA MODE: Fixed Isometric Arcade Perspective (Framing Plaza from South, perfectly matching TV broadcast)
      if (mySnapshot) {
        const camDistance = 12.0;
        const camHeight = 11.5;

        // Camera stays at a fixed angle (South elevated diorama looking North, gliding with avatar)
        const targetCamX = mySnapshot.x;
        const targetCamY = mySnapshot.y + camHeight;
        const targetCamZ = mySnapshot.z + camDistance;

        camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetCamX, dt * 10.0);
        camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetCamY, dt * 10.0);
        camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetCamZ, dt * 10.0);

        const lookX = mySnapshot.x;
        const lookY = mySnapshot.y + 0.6;
        const lookZ = mySnapshot.z;

        camera.lookAt(lookX, lookY, lookZ);

        if (camera instanceof THREE.PerspectiveCamera && camera.fov !== 52) {
          camera.fov = THREE.MathUtils.lerp(camera.fov, 52, dt * 8.0);
          camera.updateProjectionMatrix();
        }
      } else {
        camera.position.set(0, 16, 20);
        camera.lookAt(0, 1, 0);
      }
    } else if (activeGame === 'BASS_DERBY') {
      // BASS DERBY MODE: 3-Stage Dynamic Phase-Driven Camera
      const localAngler = worldStateRef.current?.fishingState?.anglers[localPlayerId];
      const pierX = mySnapshot ? mySnapshot.x : 0;
      const pierZ = mySnapshot ? mySnapshot.z : -0.15;
      const bobberX = localAngler?.bobberX ?? pierX;
      const bobberZ = localAngler?.bobberZ ?? (pierZ + 2.5);
      const subState = localAngler?.state || 'IDLE';

      const aim = localAngler?.aimAngle || 0;
      const power = localAngler?.castPower !== undefined ? localAngler.castPower : 0.82;
      const castDist = 4 + power * 30;
      const targetLandingX = castLanding(pierX,pierZ,aim,power).x;
      const targetLandingZ = castLanding(pierX,pierZ,aim,power).z;

      let targetCamX = pierX + 0.6;
      let targetCamY = 8;
      let targetCamZ = pierZ - 6;
      let lookTargetX = targetLandingX;
      let lookTargetY = 0.0;
      let lookTargetZ = targetLandingZ;

      if (subState === 'IDLE' || subState === 'CASTING') {
        // Stage 1: Elevated Over-the-Shoulder Forward Angler Framing
        // Positioned forward & elevated over angler's shoulder looking toward cast landing target
        targetCamX = pierX + 0.6;
        targetCamY = 8;
        targetCamZ = pierZ - 6;
        lookTargetX = targetLandingX;
        lookTargetY = 0.0;
        lookTargetZ = targetLandingZ;
      } else if (subState === 'WAITING' || subState === 'BITE') {
        // Stage 2: Semi-Submerged 3/4 Lure Chase Camera
        // Framed directly behind the swimming 3D lure looking down the water column into the lake (+Z)
        targetCamX = bobberX;
        targetCamY = 4.0;
        targetCamZ = Math.max(pierZ+1.3,bobberZ-3.0);
        lookTargetX = bobberX;
        lookTargetY = 0.1;
        lookTargetZ = bobberZ + 0.8;
      } else if (subState === 'REELING') {
        // Stage 3A: Action Duel Cam
        // Dynamic framing tracking tug-of-war pull direction facing into the lake (+Z)
        const pullDir = localAngler?.pullDirection;
        const lateralCamOffset = pullDir === 'left' ? -0.8 : pullDir === 'right' ? 0.8 : 0;
        targetCamX = bobberX + lateralCamOffset;
        targetCamY = 4.4;
        targetCamZ = Math.max(pierZ+1.3,bobberZ-3.0);
        lookTargetX = bobberX;
        lookTargetY = 0.4;
        lookTargetZ = bobberZ + 0.4;
      } else if (subState === 'CAUGHT') {
        // Stage 3B: Celebratory Trophy Cam
        // Close-up framing of avatar holding caught fish
        targetCamX = pierX + 0.45;
        targetCamY = 3.8;
        targetCamZ = pierZ + 2.2;
        lookTargetX = pierX + 0.2;
        lookTargetY = 1.2;
        lookTargetZ = pierZ;
      }

      camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetCamX, dt * 8.0);
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetCamY, dt * 8.0);
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetCamZ, dt * 8.0);

      currentLookTargetRef.current.x = THREE.MathUtils.lerp(currentLookTargetRef.current.x, lookTargetX, dt * 8.0);
      currentLookTargetRef.current.y = THREE.MathUtils.lerp(currentLookTargetRef.current.y, lookTargetY, dt * 8.0);
      currentLookTargetRef.current.z = THREE.MathUtils.lerp(currentLookTargetRef.current.z, lookTargetZ, dt * 8.0);

      camera.lookAt(currentLookTargetRef.current.x, currentLookTargetRef.current.y, currentLookTargetRef.current.z);

      if (camera instanceof THREE.PerspectiveCamera && camera.fov !== 52) {
        camera.fov = THREE.MathUtils.lerp(camera.fov, 52, dt * 8.0);
        camera.updateProjectionMatrix();
      }
    } else if (activeGame === 'SUMO_ISLAND') {
      // SUMO ISLAND MODE: 3rd-Person Bumper Battle Chase Cam / Spectator Diorama
      const sumoState = worldStateRef.current?.sumoState;
      const mySumoKart = sumoState?.karts ? sumoState.karts[localPlayerId] : undefined;
      const isAlive = mySumoKart ? mySumoKart.isAlive : true;

      if (mySnapshot && isAlive) {
        // Rigid chase camera formula locked behind kart heading
        const camDist = 10.5;
        const camHeight = 7.0;
        const lookAhead = 2.5;

        const fwdX = Math.sin(mySnapshot.rotY);
        const fwdZ = Math.cos(mySnapshot.rotY);

        const targetCamX = mySnapshot.x - fwdX * camDist;
        const targetCamY = Math.max(1.5, mySnapshot.y + camHeight);
        const targetCamZ = mySnapshot.z - fwdZ * camDist;

        camera.position.x = THREE.MathUtils.damp(camera.position.x, targetCamX, 28, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamY, 28, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCamZ, 28, dt);

        const lookAtX = mySnapshot.x + fwdX * lookAhead;
        const lookAtY = Math.max(0.5, mySnapshot.y + 1.0);
        const lookAtZ = mySnapshot.z + fwdZ * lookAhead;

        currentLookTargetRef.current.x = THREE.MathUtils.damp(currentLookTargetRef.current.x, lookAtX, 28, dt);
        currentLookTargetRef.current.y = THREE.MathUtils.damp(currentLookTargetRef.current.y, lookAtY, 28, dt);
        currentLookTargetRef.current.z = THREE.MathUtils.damp(currentLookTargetRef.current.z, lookAtZ, 28, dt);

        camera.lookAt(currentLookTargetRef.current.x, currentLookTargetRef.current.y, currentLookTargetRef.current.z);

        if (camera instanceof THREE.PerspectiveCamera) {
          const targetFov = mySumoKart?.isRamming && !prefersReducedMotion() ? 64 : 52;
          camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 12, dt);
          camera.updateProjectionMatrix();
        }
      } else {
        // SPECTATOR MODE: Elevated Diorama Tracking View looking down at remaining contenders across 130m arena
        const targetCamX = 0;
        const targetCamY = getSumoMap(sumoMapId).camera[1];
        const targetCamZ = getSumoMap(sumoMapId).camera[2];

        camera.position.x = THREE.MathUtils.damp(camera.position.x, targetCamX, 10, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamY, 10, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCamZ, 10, dt);

        camera.lookAt(0, 1.0, 0);

        if (camera instanceof THREE.PerspectiveCamera && camera.fov !== 54) {
          camera.fov = THREE.MathUtils.damp(camera.fov, 54, 10, dt);
          camera.updateProjectionMatrix();
        }
      }
    } else {
      // DRIFT GP MODE: 1:1 Mirror of Authoritative TV Split-Screen Chase Camera with Spring-Arm Collision Solver
      if (mySnapshot) {
        const isLookingBack = !!lookBackRef?.current;
        const heading = mySnapshot.rotY + (isLookingBack ? Math.PI : 0);
        const { camX, camY, camZ } = solveSpringArmChaseCamera(
          mySnapshot.x,
          mySnapshot.y,
          mySnapshot.z,
          heading,
          5.6,
          2.5
        );

        camera.position.x = THREE.MathUtils.damp(camera.position.x, camX, 18, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, camY, 18, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, camZ, 18, dt);

        const lookAhead = 3.6;
        const fwdX = Math.sin(heading);
        const fwdZ = Math.cos(heading);
        const lookAtX = mySnapshot.x + fwdX * lookAhead;
        const lookAtY = mySnapshot.y + 1.1;
        const lookAtZ = mySnapshot.z + fwdZ * lookAhead;

        currentLookTargetRef.current.x = THREE.MathUtils.damp(currentLookTargetRef.current.x, lookAtX, 20, dt);
        currentLookTargetRef.current.y = THREE.MathUtils.damp(currentLookTargetRef.current.y, lookAtY, 20, dt);
        currentLookTargetRef.current.z = THREE.MathUtils.damp(currentLookTargetRef.current.z, lookAtZ, 20, dt);

        camera.lookAt(currentLookTargetRef.current.x, currentLookTargetRef.current.y, currentLookTargetRef.current.z);

        if (camera instanceof THREE.PerspectiveCamera) {
          const isBoosting = mySnapshot.speed > 28 || (mySnapshot.driftCharge && mySnapshot.driftCharge > 0 && !mySnapshot.drifting);
          const targetFov = isBoosting && !prefersReducedMotion() ? 60 : 50;
          camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 12, dt);
          camera.updateProjectionMatrix();
        }
      } else {
        camera.position.set(44, 4, 10);
        camera.lookAt(44, 1.8, 4);
      }
    }
  });


  // Stable list of players to render in 3D scene
  const displayPlayers: PlayerWorldSnapshot[] = (() => {
    if (activeGame === 'SUMO_ISLAND') return Object.values(worldStateRef.current?.sumoState?.karts || {}).map((k) => ({
      id: k.id, nickname: k.name, color: k.color, profile:k.profile, x: k.x, y: k.y, z: k.z,
      rotY: k.rotY, speed: k.speed, isHost: k.id === localPlayerId && isHost,
    }));
    if (connectedPlayers && connectedPlayers.length > 0) return connectedPlayers;
    return [
      {
        id: localPlayer.id,
        nickname: localPlayer.name,
        color: localPlayer.color,
        x: 0,
        y: 0,
        z: 0,
        rotY: 0,
        speed: 0,
        isHost,
      },
    ];
  })();

  return (
    <group>
      {/* ================= PLAZA ENVIRONMENT ================= */}
      {!activeGame && (
        <PlazaEnvironment
          ballMeshRef={ballMeshRef}
          qualityTier="mobile"
        />
      )}

      {/* ================= DRIFT GP CIRCUIT ================= */}
      {activeGame === 'DRIFT_GP' && (
        <group>
          {/* Authoritative Shared Track & Sunlit Environment from GameScene (Mobile Quality Tier) */}
          <TrackEnvironment qualityTier="mobile" />

          {/* 1. Active Track Items (Bananas & Shockwaves) */}
          {worldStateRef.current?.trackItems?.map((item) => {
            if (item.type === 'BANANA') {
              const hopArc = item.age < 0.25 ? Math.sin((item.age / 0.25) * Math.PI) * 0.6 : 0;
              return (
                <group key={item.id} position={[item.x, item.y + hopArc, item.z]}>
                  {/* Yellow Banana Body */}
                  <mesh position={[0, 0.22, 0]} rotation={[0.2, 0, 0]}>
                    <cylinderGeometry args={[0.08, 0.18, 0.75, 6]} />
                    <meshStandardMaterial color="#FFD600" roughness={0.4} />
                  </mesh>
                  {/* Peel Slats */}
                  <mesh position={[0.1, 0.1, 0]} rotation={[0, 0, 0.4]}>
                    <boxGeometry args={[0.16, 0.35, 0.05]} />
                    <meshStandardMaterial color="#FFE066" roughness={0.4} />
                  </mesh>
                  {/* Dark Base Shadow Ring */}
                  <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]}>
                    <circleGeometry args={[0.35, 12]} />
                    <meshBasicMaterial color="#000000" />
                  </mesh>
                </group>
              );
            }
            if (item.type === 'SHOCKWAVE') {
              const r = item.radius || 4.0;
              return (
                <group key={item.id} position={[item.x, item.y, item.z]} rotation={[-Math.PI / 2, 0, 0]}>
                  <mesh>
                    <ringGeometry args={[Math.max(0.1, r - 0.6), r, 24]} />
                    <meshBasicMaterial color="#00C2FF" transparent opacity={Math.max(0, 1 - item.age / 0.6)} />
                  </mesh>
                  <mesh position={[0, 0, 0.02]}>
                    <ringGeometry args={[Math.max(0.1, r - 0.2), r, 24]} />
                    <meshBasicMaterial color="#FFD600" transparent opacity={Math.max(0, 0.8 - item.age / 0.6)} />
                  </mesh>
                </group>
              );
            }
            return null;
          })}

          {/* 3. Upgraded Neo-Arcade Homing Missiles with Smoke Rings */}
          {worldStateRef.current?.shells?.map((shell) => (
            <group key={shell.id} position={[shell.x, shell.y, shell.z]} rotation={[0, shell.heading, 0]}>
              {/* Nosecone */}
              <mesh position={[0, 0, 0.55]} rotation={[Math.PI / 2, 0, 0]}>
                <coneGeometry args={[0.24, 0.55, 8]} />
                <meshStandardMaterial color="#FF4D00" roughness={0.35} metalness={0.2} />
              </mesh>
              {/* Body */}
              <mesh position={[0, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.22, 0.22, 0.9, 8]} />
                <meshStandardMaterial color="#FFFDF7" roughness={0.4} metalness={0.1} />
              </mesh>
              {/* Checkered Ring */}
              <mesh position={[0, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.23, 0.23, 0.22, 8]} />
                <meshStandardMaterial color="#111111" roughness={0.6} />
              </mesh>
              {/* 4 Stabilizer Fins */}
              {[-0.22, 0.22].map((fx) => (
                <mesh key={fx} position={[fx, 0, -0.35]}>
                  <boxGeometry args={[0.04, 0.32, 0.35]} />
                  <meshStandardMaterial color="#111111" roughness={0.6} />
                </mesh>
              ))}
              {[-0.22, 0.22].map((fy) => (
                <mesh key={fy} position={[0, fy, -0.35]}>
                  <boxGeometry args={[0.32, 0.04, 0.35]} />
                  <meshStandardMaterial color="#111111" roughness={0.6} />
                </mesh>
              ))}
              {/* Thruster Core */}
              <mesh position={[0, 0, -0.48]} rotation={[Math.PI / 2, 0, 0]}>
                <coneGeometry args={[0.18, 0.45, 8]} />
                <meshBasicMaterial color="#FFD600" />
              </mesh>
              {/* Expanding Toon Smoke Rings trailing behind */}
              {[1, 2, 3, 4, 5].map((s) => (
                <mesh
                  key={s}
                  position={[0, (s % 2 === 0 ? 0.05 : -0.05), -0.6 - s * 0.45]}
                  rotation={[0, 0, s * 0.5]}
                >
                  <torusGeometry args={[0.18 + s * 0.08, 0.05, 4, 12]} />
                  <meshBasicMaterial color="#FFFFFF" transparent opacity={Math.max(0.1, 0.9 - s * 0.16)} />
                </mesh>
              ))}
            </group>
          ))}
        </group>
      )}

      {activeGame==='BASS_DERBY'&&<group><EmeraldCoveLagoon qualityTier="mobile"/><FishingEntities packetRef={worldStateRef} localId={localPlayerId}/></group>}

      {/* ================= SUMO ISLAND ARENA POV ================= */}
      {activeGame === 'SUMO_ISLAND' && (() => {
        const sState = worldStateRef.current?.sumoState;
        const radius = sState?.arenaRadius ?? 36;
        const isWarning = !!sState?.ringDropWarning;

        return (
          <group>
            <SumoArena mapId={sumoMapId} scaleRef={sumoScaleRef}/>

            <SumoImpactRings read={()=>worldStateRef.current?.sumoState}/>
      {/* Mega-Mass Power-Up Crates */}
            {sState?.crates?.map((c) =>
              c.active ? (
                <group key={c.id} position={[c.x, 1.6 + Math.sin(Date.now() * 0.005 + c.id) * 0.25, c.z]}>
                  <mesh>
                    <boxGeometry args={[1.8, 1.8, 1.8]} />
                    <meshStandardMaterial color="#FFD600" roughness={0.3} metalness={0.5} />
                  </mesh>
                  <mesh>
                    <boxGeometry args={[1.9, 0.35, 1.9]} />
                    <meshStandardMaterial color="#FF4D00" roughness={0.4} metalness={0.2} />
                  </mesh>
                </group>
              ) : null
            )}

            {/* 4 Speed Boost Strips */}
            {radius >= 50 &&
              [
                { x: 32, z: 0, rotY: 0 },
                { x: -32, z: 0, rotY: 0 },
                { x: 0, z: 32, rotY: Math.PI / 2 },
                { x: 0, z: -32, rotY: Math.PI / 2 },
              ].map((strip) => (
                <group key={`boost-strip-${strip.x}-${strip.z}`} position={[strip.x, 1.10, strip.z]} rotation={[0, strip.rotY, 0]}>
                  <mesh rotation={[-Math.PI / 2, 0, 0]}>
                    <planeGeometry args={[5.5, 10.0]} />
                    <meshBasicMaterial color="#00E676" polygonOffset polygonOffsetFactor={-1} />
                  </mesh>
                </group>
              ))}
          </group>
        );
      })()}

      {/* ================= PLAYERS & KARTS ================= */}
      {displayPlayers.map((p) => {
        const playerData: PlayerData = {
          id: p.id,
          number: p.number ?? 1,
          name: p.nickname, profile:p.profile,
          color: p.color,
          colorName: '',
          connected: true,
        };

        return (
          <group
            key={p.id}
            ref={(el) => {
              entityGroupsRef.current[p.id] = el;
            }}
            position={[p.x, p.y, p.z]}
            rotation={[0, p.rotY, 0]}
          >
            {activeGame === 'DRIFT_GP' && !mature ? (
              <group><KartTrails driftTier={()=>{const k=smoothedPlayersRef.current[p.id];return k?.drifting?k.driftCharge??0:0;}} boosting={()=>!!smoothedPlayersRef.current[p.id]?.boosting}/>
                <NormalizedGLB url={MODEL_PATHS.ITEMS.GO_KART} targetLength={2.7} tintColor={p.color}/><group position={[0,.28,-.1]}><AvatarMesh player={playerData} seated isHost={p.isHost}/></group></group>
            ) : activeGame === 'DRIFT_GP' ? (
              <BloodCircuitSUV player={playerData} readCombat={()=>smoothedPlayersRef.current[p.id]?.combat}
                readSpeed={()=>smoothedPlayersRef.current[p.id]?.speed??0}
                readTrail={()=>{const k=smoothedPlayersRef.current[p.id];return k?.boosting?'boost':k?.drifting && k.driftCharge?'drift':null;}}
                isRival={()=>smoothedPlayersRef.current[localPlayerId]?.rival===p.id}/>
            ) : activeGame === 'BASS_DERBY' ? (
              <group>
                <AvatarMesh player={playerData} readSpeed={()=>smoothedPlayersRef.current[p.id]?.speed??0} readAirPose={()=>smoothedPlayersRef.current[p.id]?.airPose} pose="holding-right" isHost={p.isHost} seated={false} isParachuting={p.isParachuting} emoteTimer={p.emoted ? 0.8 : 0} />
                <FishingRod packetRef={worldStateRef} playerId={p.id}/>
              </group>
            ) : activeGame === 'SUMO_ISLAND' ? (
              <MobileSumoKartMesh
                player={playerData}
                isHost={p.isHost}
                sumoKart={worldStateRef.current?.sumoState?.karts ? worldStateRef.current.sumoState.karts[p.id] : undefined}
                isLocal={p.id === localPlayerId}
              />
            ) : (
              <AvatarMesh player={playerData} readSpeed={()=>smoothedPlayersRef.current[p.id]?.speed??0} readAirPose={()=>smoothedPlayersRef.current[p.id]?.airPose}  isHost={p.isHost} seated={false} isParachuting={p.isParachuting} emoteTimer={p.emoted ? 0.8 : 0} />
            )}
          </group>
        );
      })}


    </group>
  );
}

function BowlingPov({session,world,preview,localPlayerId}:{localPlayerId:string;session:BowlingSession;world:React.MutableRefObject<WorldStatePacket|null>;preview:React.MutableRefObject<BowlingPreview>}){
 const snapshot=useRef<BowlingSnapshot|null>(null);
 useFrame(()=>{snapshot.current=world.current?.bowlingState??null;},-1);
 return <BowlingLane session={session} snapshotRef={snapshot} previewRef={session.playerId===localPlayerId?preview:undefined} mobile/>;
}
export function MobilePovCanvas({
  smashSession,tiltSession,archerySession,archeryPreviewRef,
  bowlingSession,bowlingPreviewRef,
  sumoSession, onSumoReady, onSumoFailure,
  trackId, trackRevision, onTrackReady, onTrackFailure,
  localPlayerId,
  localPlayer,
  isHost,
  activeGame,
  worldStateRef,
  connectedPlayers,
  raceStatus,
  localSteerRef,
  lookBackRef,
}: MobilePovCanvasProps) {

  const fState = worldStateRef.current?.fishingState;
  const sState = worldStateRef.current?.sumoState;
  const localAngler = fState?.anglers[localPlayerId];
  const isBite = localAngler?.state === 'BITE';
  const isCaught = localAngler?.state === 'CAUGHT';

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#74C660] select-none">
      {/* 1. Mobile Optimized 3D Viewport with Retina DPR & High-Performance WebGL */}
      <Canvas
        dpr={[1, 1.75]}
        shadows={activeGame !== 'DRIFT_GP'}
        camera={{ position: [0, 6, 10], fov: 52, near: 0.5, far: 350 }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          alpha: false,
          stencil: false,
          depth: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 0.95,
        }}
        frameloop="always"
        className="w-full h-full"
      >
        {activeGame==='SMASH_COURT'?(smashSession && <SmashCourtScene key={smashSession.revision} session={smashSession} world={worldStateRef} localId={localPlayerId}/>):activeGame==='TILT_GAUNTLET'?(tiltSession && <TiltGauntletScene key={tiltSession.revision} session={tiltSession} world={worldStateRef} localId={localPlayerId}/>):activeGame==='ARCHERY_GROVE'?(archerySession&&<ArcheryPov session={archerySession} world={worldStateRef} preview={archeryPreviewRef} localPlayerId={localPlayerId}/>):activeGame==='BOWLING_CLUB'?(bowlingSession&&<BowlingPov localPlayerId={localPlayerId} session={bowlingSession} world={worldStateRef} preview={bowlingPreviewRef}/>):<TrackSceneBoundary assets={activeGame==='SUMO_ISLAND'?SUMO_CORE_ASSETS:[...DRIFT_CORE_ASSETS,...(getTrack(trackId).sceneryGlb ? [getTrack(trackId).sceneryGlb!] : [])]} key={`${activeGame}:${trackId}:${trackRevision}:${sumoSession.sumoRevision}`} onFailure={activeGame==='SUMO_ISLAND'?onSumoFailure:onTrackFailure}><DriftRuntimeProvider trackId={trackId}><React.Suspense fallback={null}>
          {activeGame === 'DRIFT_GP' && <SceneReady assets={DRIFT_CORE_ASSETS} warmShaders onFailure={onTrackFailure} onReady={onTrackReady} />}
          {activeGame==='SUMO_ISLAND' && <SceneReady assets={SUMO_CORE_ASSETS} onReady={onSumoReady}/>}
          <PovSceneContent sumoMapId={sumoSession.selectedSumoMapId}
            localPlayerId={localPlayerId}
            localPlayer={localPlayer}
            activeGame={activeGame}
            worldStateRef={worldStateRef}
            connectedPlayers={connectedPlayers}
            isHost={isHost}
            localSteerRef={localSteerRef}
            lookBackRef={lookBackRef}
          />
        </React.Suspense></DriftRuntimeProvider></TrackSceneBoundary>}
      </Canvas>

      {activeGame==='SUMO_ISLAND' && <div className="absolute bottom-2 inset-x-2 flex justify-between gap-2 font-mono font-black text-xs pointer-events-none">
        <span className="bg-[#FFFDF7] border-2 border-black px-2 py-1">{sState?.phase==='countdown' ? sState.countdownStep ?? 'GO!' : `${sState?.aliveCount ?? 0} LEFT`}</span>
        <span className="bg-[#FFD600] border-2 border-black px-2 py-1">{sState?.ringDropWarning ? (sState.timeLeft>0 ? `EDGES RECEDE IN ${Math.ceil(sState.timeLeft)}s` : 'SUDDEN DEATH — MOVE IN!') : `${Math.ceil(sState?.timeLeft??60)}s`}</span>
      </div>}
      {activeGame==='ARCHERY_GROVE'&&archerySession&&<div className="absolute bottom-2 inset-x-2 flex justify-between gap-2 text-xs font-bold font-mono pointer-events-none"><span className="bg-[#FFFDF7] border-2 border-black px-2 py-1">{archerySession.stage==='setup'?'PRACTICE':archerySession.stage==='podium'?'FINAL':`ROUND ${archerySession.round+1}`}</span><span className="bg-[#FFFDF7] border-2 border-black px-2 py-1">{archerySession.phase==='result'?`${archerySession.result?.score??0} POINTS`:archerySession.archers.find(a=>a.player.id===archerySession.playerId)?.player.name??'ARCHERY GROVE'}</span></div>}
      {activeGame==='BOWLING_CLUB'&&bowlingSession&&<div className="absolute bottom-2 inset-x-2 flex justify-between gap-2 font-mono text-xs font-bold pointer-events-none"><span className="bg-[#FFFDF7] border-2 border-black px-2 py-1">{bowlingSession.stage==='setup'?'WARM-UP':bowlingSession.stage==='podium'?'FINAL':`FRAME ${bowlingSession.frame+1}`}</span><span className="bg-[#FFFDF7] border-2 border-black px-2 py-1">{bowlingSession.result?.label??bowlingSession.bowlers.find(b=>b.player.id===bowlingSession.playerId)?.player.name??'BOWLING CLUB'}</span></div>}
      {/* 2. Top-Left Minimal Player Badge Overlay */}
      <div className="absolute top-2.5 left-2.5 z-20 pointer-events-none">
        <div className="bg-canvas border-[2.5px] border-black shadow-brutal-sm px-2.5 py-1 flex items-center gap-1.5">
          <div
            className="w-4 h-4 rounded-sm border border-black shrink-0 relative"
            style={{ backgroundColor: localPlayer.color }}
          >
            {isHost && (
              <ArcadeIcon name="crown" size={24} className="w-3 h-3 text-arcade-yellow fill-arcade-yellow absolute -top-2 -right-2" />
            )}
          </div>
          <span className="font-mono font-extrabold text-xs text-black truncate max-w-[120px]">
            {localPlayer.name}
          </span>
          {isHost && (
            <span className="bg-arcade-yellow border border-black font-mono text-[9px] font-black px-1 py-0.2 rounded-xs">
              HOST
            </span>
          )}
          {activeGame === 'BASS_DERBY' && (
            <span className="bg-arcade-cyan border border-black font-mono text-[9px] font-black px-1.5 py-0.2 rounded-xs flex items-center gap-0.5 text-black">
              <ArcadeIcon name="fish" size={24} className="w-2.5 h-2.5" />
              <span>{localAngler?.score || 0} PTS</span>
            </span>
          )}
          {activeGame === 'SUMO_ISLAND' && (() => {
            const myKart = sState?.karts ? sState.karts[localPlayerId] : undefined;
            const alive = !!myKart?.isAlive;
            return (
              <span
                className={`border border-black font-mono text-[9px] font-black px-1.5 py-0.2 rounded-xs flex items-center gap-0.5 ${
                  alive ? 'bg-arcade-green text-black' : 'bg-arcade-pink text-white'
                }`}
              >
                <span>{!myKart ? 'SPECTATING' : alive ? '● ALIVE' : <><ArcadeIcon name="out" /> OUT</>}</span>
              </span>
            );
          })()}
        </div>
      </div>

      {/* 3. Top-Right Minimal Status Pill Overlay */}
      <div className="absolute bottom-3 right-3 z-20 pointer-events-none">
        {activeGame === 'BASS_DERBY' ? (
          <div className="bg-arcade-cyan text-black border-[2.5px] border-black shadow-brutal-sm px-2.5 py-1 font-mono font-extrabold text-xs flex items-center gap-1.5">
            <ArcadeIcon name="fish" size={24} className="w-3.5 h-3.5 text-black" />
            <span>{Math.floor((fState?.timeLeft ?? 90) / 60)}:{String(Math.ceil(fState?.timeLeft ?? 90) % 60).padStart(2, '0')}</span>
          </div>
        ) : (activeGame === 'SUMO_ISLAND'||activeGame==='BOWLING_CLUB'||activeGame==='ARCHERY_GROVE'||activeGame==='TILT_GAUNTLET'||activeGame==='SMASH_COURT') ? null : !activeGame ? (
            <div className="bg-canvas border-[2.5px] border-black shadow-brutal-sm px-2.5 py-1 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-arcade-green animate-ping" />
              <span className="font-mono font-bold text-xs text-black">
                PLAZA POV
              </span>
            </div>
        ) : (
          <div className="flex items-center gap-1.5">
            {/* Rank badge */}
            <div className="bg-arcade-yellow text-black border-[2.5px] border-black shadow-brutal-sm px-2.5 py-1 font-mono font-extrabold text-xs flex items-center gap-1">
              <ArcadeIcon name="trophy" size={24} className="w-3 h-3" />
              <span>{raceStatus?.rank || 1}{raceStatus?.rank === 2 ? 'ND' : raceStatus?.rank === 3 ? 'RD' : (raceStatus?.rank || 1) === 1 ? 'ST' : 'TH'}</span>
            </div>
            {/* Lap badge */}
            <div className="bg-white text-black border-[2.5px] border-black shadow-brutal-sm px-2.5 py-1 font-mono font-extrabold text-xs flex items-center gap-1">
              <ArcadeIcon name="flag" size={24} className="w-3 h-3" />
              <span>LAP {raceStatus?.lap || 1}/3</span>
            </div>
          </div>
        )}
      </div>

      {/* 4. Dramatic BITE! YANK UP! Visual Banner */}
      {activeGame === 'BASS_DERBY' && isBite && (
        <div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none p-4">
          <div className="bg-arcade-yellow text-black border-[4px] border-black shadow-brutal-lg px-6 py-3 flex flex-col items-center animate-bounce">
            <span className="font-extrabold text-2xl tracking-wider uppercase text-black">
              <ArcadeIcon name="zap" /> BITE! YANK UP! <ArcadeIcon name="zap" />
            </span>
            <span className="font-mono text-xs font-black text-black uppercase">
              FLICK PHONE UP OR TAP BUTTON!
            </span>
          </div>
        </div>
      )}

      {/* 4B. Bass Derby Missed Bite Banner */}
      {activeGame === 'BASS_DERBY' && localAngler?.missedBite && (
        <div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none p-4">
          <div className="bg-arcade-orange text-white border-[4px] border-black shadow-brutal-lg px-6 py-3 flex flex-col items-center animate-bounce">
            <span className="font-extrabold text-2xl tracking-wider uppercase text-white">
              <ArcadeIcon name="wind" /> TOO SLOW!
            </span>
            <span className="font-mono text-xs font-black text-black uppercase bg-arcade-yellow px-2 py-0.5 mt-1 border border-black">
              FISH GOT AWAY! CAST AGAIN!
            </span>
          </div>
        </div>
      )}

      {/* 5. Caught Fish Celebration Banner */}
      {activeGame === 'BASS_DERBY' && isCaught && localAngler?.lastCatch && (
        <div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none p-4">
          <div
            className="border-[4px] border-black shadow-brutal-lg px-6 py-3 flex flex-col items-center animate-in zoom-in-95 duration-150"
            style={{ backgroundColor: localAngler.lastCatch.color }}
          >
            <span className="font-extrabold text-xl tracking-wider uppercase text-black">
              CAUGHT: {localAngler.lastCatch.name}!
            </span>
            <span className="font-mono text-sm font-black text-black">
              {localAngler.lastCatch.points >= 0
                ? `+${localAngler.lastCatch.points}`
                : localAngler.lastCatch.points}{' '}
              PTS!
            </span>
          </div>
        </div>
      )}

      {/* 6. Drift GP Wrong-Way Recovery Banner */}
      {activeGame === 'DRIFT_GP' && raceStatus?.isWrongWay && (
        <div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none p-4">
          <div className="bg-arcade-orange text-white border-[4px] border-black shadow-brutal-lg px-6 py-3 flex flex-col items-center animate-bounce">
            <span className="font-extrabold text-2xl tracking-wider uppercase text-white">
              <ArcadeIcon name="recovery" /> WRONG WAY!
            </span>
            <span className="font-mono text-xs font-black text-black uppercase bg-arcade-yellow px-2 py-0.5 mt-1 border border-black">
              AUTO-RECOVERING...
            </span>
          </div>
        </div>
      )}

      {/* 7. Bass Derby Spool Overheat Drag Lockout Banner */}
      {activeGame === 'BASS_DERBY' && localAngler?.dragLockout && (
        <div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none p-4">
          <div className="bg-arcade-pink text-white border-[4px] border-black shadow-brutal-lg px-6 py-3 flex flex-col items-center animate-pulse">
            <span className="font-extrabold text-2xl tracking-wider uppercase text-white">
              <ArcadeIcon name="warning" /> SPOOL OVERHEAT!
            </span>
            <span className="font-mono text-xs font-black text-arcade-yellow uppercase mt-1">
              DRAG LOCKOUT! FISH PULLING AWAY!
            </span>
          </div>
        </div>
      )}

      {/* 8. Bass Derby Line Snapped Banner */}
      {activeGame === 'BASS_DERBY' && localAngler?.snapReason === 'OVER_TENSION' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none p-4">
          <div className="bg-arcade-pink text-white border-[4px] border-black shadow-brutal-lg px-6 py-3 flex flex-col items-center animate-bounce">
            <span className="font-extrabold text-2xl tracking-wider uppercase text-white">
              <ArcadeIcon name="line-break" /> LINE SNAPPED!
            </span>
            <span className="font-mono text-xs font-black text-white uppercase mt-1">
              TOO MUCH TENSION! EASE OFF!
            </span>
          </div>
        </div>
      )}

      {/* 9. Sumo Island Ring Collapse Warning Banner */}
      {activeGame === 'SUMO_ISLAND' && sState?.ringDropWarning && (
        <div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none p-4">
          <div className="bg-arcade-pink text-white border-[4px] border-black shadow-brutal-lg px-6 py-3 flex flex-col items-center animate-bounce">
            <span className="font-extrabold text-2xl tracking-wider uppercase text-white flex items-center gap-2">
              <ArcadeIcon name="warning" size={24} className="w-6 h-6 fill-arcade-yellow text-black" />
              ZONE COLLAPSING!
            </span>
            <span className="font-mono text-xs font-black text-arcade-yellow uppercase mt-1">
              OUTER RING DROPPING! GET TO CENTER ISLAND!
            </span>
          </div>
        </div>
      )}

      {/* 10. Sumo Island Elimination Banner */}
      {activeGame === 'SUMO_ISLAND' && (() => {
        const myKart = sState?.karts ? sState.karts[localPlayerId] : undefined;
        if (myKart && !myKart.isAlive) {
          return (
            <div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none p-4">
              <div className="bg-black/90 text-white border-[4px] border-arcade-pink shadow-brutal-lg px-6 py-4 flex flex-col items-center animate-in zoom-in-95 duration-150">
                <span className="font-extrabold text-2xl tracking-wider uppercase text-arcade-pink">
                  <ArcadeIcon name="waves" /> KNOCKED INTO OCEAN!
                </span>
                <span className="font-mono text-xs font-bold text-neutral-300 uppercase mt-1">
                  ELIMINATED • SPECTATING REMAINING CONTENDERS...
                </span>
              </div>
            </div>
          );
        }
        return null;
      })()}
    </div>
  );
}
