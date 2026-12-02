"use client";
import React, { useRef, useMemo, useEffect } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import {
  PlayerData,
  SensorInput,
  WorldStatePacket,
  RacePlayerRanking,
  DerbySession,
} from "@/lib/types";
import {
  createAngler,
  createFishPool,
  stepFishing,
} from "@/game/fishing/engine";
import { EmeraldCoveLagoon } from "./environment/EmeraldCoveLagoon";
import { FishingEntities, FishingRod } from "./FishingEntities";
import { AvatarMesh } from "./AvatarMesh";
import { soundEngine } from "@/lib/sound";
interface Props {
  players: PlayerData[];
  inputsRef: React.MutableRefObject<Record<string, SensorInput>>;
  resetSignal: number;
  hostPlayerId?: string | null;
  onDerbyFinished?: (podium: RacePlayerRanking[]) => void;
  onWorldState?: (packet: WorldStatePacket) => void;
  botsEnabled?: boolean;
  derbySession: DerbySession;
}
export function BassDerbyScene({
  players,
  inputsRef,
  resetSignal,
  hostPlayerId,
  onDerbyFinished,
  onWorldState,
  botsEnabled = true,
  derbySession,
}: Props) {
  const roster = useMemo(() => {
    const all = [...players];
    for (let i = 0; botsEnabled && all.length < 4; i++)
      all.push({
        id: `bot_${i + 1}`,
        number: all.length + 1,
        name: ["BOT DASH", "BOT BLITZ", "BOT COMET", "BOT REED"][i],
        color: ["#FF1493", "#FFD600", "#00C2FF", "#00E676"][i],
        colorName: "CPU",
        connected: true,
      });
    return all;
  }, [
    derbySession.derbyPhase === "lobby" ? players : null,
    derbySession.derbyPhase === "lobby" ? botsEnabled : null,
    derbySession.derbyRevision,
  ]);
  const anglersRef = useRef(
      Object.fromEntries(
        roster.map((p, i) => [
          p.id,
          createAngler(p.id, i, p.id.startsWith("bot_")),
        ]),
      ),
    ),
    fishPoolRef = useRef(createFishPool());
  const packetRef = useRef<WorldStatePacket | null>(null),
    clock = useRef(0),
    broadcast = useRef(0),
    finished = useRef(false),
    previousPhase = useRef(derbySession.derbyPhase);
  const { camera } = useThree();
  const cameraPosition = useMemo(() => new THREE.Vector3(0, 24, -23), []);
  const previousStates = useRef<Record<string, string>>({});
  useEffect(() => {
    clock.current = 0;
    previousStates.current = {};
    finished.current = false;
    fishPoolRef.current = createFishPool();
    anglersRef.current = Object.fromEntries(
      roster.map((p, i) => [
        p.id,
        createAngler(p.id, i, p.id.startsWith("bot_")),
      ]),
    );
    for (const input of Object.values(inputsRef.current)) {
      input.fishingAction = undefined;
      input.castTrigger = false;
      input.yankTrigger = false;
      input.jigTrigger = false;
      input.reelVelocity = 0;
    }
  }, [
    resetSignal,
    derbySession.derbyRevision,
    derbySession.derbyPhase === "lobby" ? roster : null,
  ]);
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    camera.position.lerp(cameraPosition, 1-Math.exp(-5*dt));
    camera.lookAt(0, 0, 17);
    if (camera instanceof THREE.PerspectiveCamera && camera.fov !== 52) {
      camera.fov = 52;
      camera.updateProjectionMatrix();
    }
    if (previousPhase.current !== derbySession.derbyPhase) {
      if (derbySession.derbyPhase === "countdown") clock.current = 0;
      previousPhase.current = derbySession.derbyPhase;
    }
    if (derbySession.derbyPhase === "countdown" && !finished.current)
      clock.current += dt;
    const active =
      derbySession.derbyPhase === "countdown" &&
      clock.current >= 3 &&
      !finished.current;
    const phase =
      finished.current || derbySession.derbyPhase === "podium"
        ? "podium"
        : derbySession.derbyPhase === "lobby"
          ? "lobby"
          : clock.current < 3
            ? "countdown"
            : "fishing";
    for (const a of Object.values(anglersRef.current))
      if (!a.isBot && !players.some((p) => p.id === a.id)) {
        for (const f of fishPoolRef.current)
          if (f.targetBobberId === a.id) {
            f.targetBobberId = null;
            f.behavior = "flee";
            f.timer = 2;
          }
        delete anglersRef.current[a.id];
      }
    if (active)
      stepFishing(
        anglersRef.current,
        fishPoolRef.current,
        inputsRef.current,
        dt,
      );
    else if (phase === "lobby")
      for (const a of Object.values(anglersRef.current)) {
        a.castPower = inputsRef.current[a.id]?.castPower ?? 0;
        a.aimAngle = (inputsRef.current[a.id]?.aimSteer ?? 0) * 0.6;
      }
    for (const a of Object.values(anglersRef.current)) {
      const previous = previousStates.current[a.id];
      if (previous && previous !== a.state) {
        if (a.state === "CASTING") soundEngine?.playLureCastSound(a.castPower);
        else if (a.state === "WAITING") soundEngine?.playLureSplashSound();
        else if (a.state === "BITE") soundEngine?.playBiteAlarm();
        else if (a.state === "CAUGHT") soundEngine?.playCatchFanfare();
        else if (a.state === "IDLE" && a.snapReason === "OVER_TENSION")
          soundEngine?.playLineSnap();
      }
      previousStates.current[a.id] = a.state;
    }
    const timeLeft = Math.max(
      0,
      derbySession.derbyDuration - Math.max(0, clock.current - 3),
    );
    if (active && timeLeft === 0) {
      finished.current = true;
      const sorted = Object.values(anglersRef.current).sort(
        (a, b) => b.score - a.score,
      );
      const podium = sorted.map((a, index) => {
        const p = roster.find((p) => p.id === a.id)!;
        return {
          playerId: a.id,
          playerNumber: p.number,
          name: p.name,
          color: p.color,
          colorName: p.colorName,
          rank: sorted.findIndex((b) => b.score === a.score) + 1,
          lap: 1,
          totalLaps: 1,
          finished: true,
          finishTime: derbySession.derbyDuration,
          progressScore: a.score,
          heldItem: null,
          isWrongWay: false,
          isStuck: false,
          isRecovering: false,
        } as RacePlayerRanking;
      });
      soundEngine?.playPodiumFanfare();
      onDerbyFinished?.(podium);
    }
    const packet: WorldStatePacket = {
      activeGame: "BASS_DERBY",
      raceState: finished.current
        ? "podium"
        : phase === "lobby"
          ? "lobby"
          : phase === "countdown"
            ? "countdown"
            : "racing",
      players: roster
        .map((p, i) => ({
          id: p.id,
          nickname: p.name,
          color: p.color,
          x: anglersRef.current[p.id]?.pierX ?? (i - 3.5) * 1.7,
          y: 0,
          z: 0,
          rotY: 0,
          speed: 0,
          isHost: p.id === hostPlayerId,
          isBot: p.id.startsWith("bot_"),
        }))
        .filter((p) => p.isBot || players.some((player) => player.id === p.id)),
      fishingState: {
        revision: derbySession.derbyRevision,
        duration: derbySession.derbyDuration,
        phase: finished.current ? "podium" : phase,
        timeLeft,
        countdownStep:
          phase === "countdown" ? 3 - Math.floor(clock.current) : null,
        anglers: anglersRef.current,
        fishShadows: fishPoolRef.current.map((f) => ({
          ...f,
          targetAnglerId: f.targetBobberId,
        })),
      },
    };
    packetRef.current = packet;
    broadcast.current += dt;
    if (broadcast.current >= 0.05) {
      broadcast.current = 0;
      onWorldState?.(packet);
    }
    if (process.env.NODE_ENV !== "production") {
      (window as any).__ANGLERS__ = anglersRef.current;
      (window as any).__FISH_POOL__ = fishPoolRef.current;
    }
  });
  return (
    <group>
      <EmeraldCoveLagoon qualityTier="desktop" />
      <FishingEntities packetRef={packetRef} />
      {roster.map((p, i) =>
        !p.id.startsWith("bot_") &&
        !players.some((player) => player.id === p.id) ? null : (
          <group key={p.id} position={[(i - 3.5) * 1.7, 0, 0]}>
            <AvatarMesh pose="holding-right" player={p} isHost={p.id === hostPlayerId} />
            <FishingRod packetRef={packetRef} playerId={p.id} />
          </group>
        ),
      )}
    </group>
  );
}
