'use client';

import React, { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { AvatarMesh, PlayerNameplate } from '../AvatarMesh';
import { soundEngine } from '@/lib/sound';
import type { PlayerData, WorldStatePacket } from '@/lib/types';
import {
  armAngle,
  bridgeGap,
  splitBridge,
  finishZ,
  bumperRadius,
  center,
  checkpoints,
  gap,
  halfWidth,
  hammerAngle,
  hasRails,
  height,
  obstacles,
} from '@/game/tilt/course';
import { createRace, snapshotRace } from '@/game/tilt/session';
import { tickRace } from '@/game/tilt/physics';
import type { ObstacleEntity, TiltGauntletSnapshot, TiltInput, TiltSession } from '@/game/tilt/types';

type Live = React.RefObject<TiltGauntletSnapshot>;
const yellow = '#FFD600',
  cyan = '#00C2FF',
  orange = '#FF4D00',
  cream = '#FFFDF7';
function Box({
  position,
  size,
  color,
}: {
  position: [number, number, number];
  size: [number, number, number];
  color: string;
}) {
  return (
    <mesh position={position}>
      <boxGeometry args={size} />
      <meshToonMaterial color={color} />
    </mesh>
  );
}

// Batch the checker tiles, fascia and raised curbs into one colored ribbon.
function TrackSurface() {
  const geometry = useMemo(() => {
    const vertices: number[] = [],
      colors: number[] = [];
    type Point = [number, number, number];
    function quad(a: Point, b: Point, c: Point, d: Point, color: string) {
      const tint = new THREE.Color(color);
      for (const p of [a, b, c, a, c, d]) {
        vertices.push(...p);
        colors.push(tint.r, tint.g, tint.b);
      }
    }
    for (let z = 5; z > finishZ - 5; z--) {
      if (gap(z - 0.5)) continue;
      const w = halfWidth(z - 0.5),
        rail = hasRails(z - 0.5);
      const point = (offset: number, depth: number, elevation = 0): Point => [
        center(depth) + offset,
        height(depth) + elevation,
        depth,
      ];
      for (let tile = 0; tile < 8; tile++) {
        const left = w * (tile / 4 - 1),
          right = left + w / 4;
        if (bridgeGap((left + right) / 2, z - 0.5)) continue;
        const stripe = (z + tile) % 2 === 0;
        let color = stripe ? '#658391' : '#708D97';
        if (z <= -164 && z > -203) {
          if (tile < 2) color = stripe ? '#1FAAAF' : '#32C1BB';
          if (tile >= 4) color = stripe ? '#EDAC41' : '#FFD16E';
        }
        if (z === 1 || z === finishZ + 2) color = stripe ? '#20262A' : cream;
        quad(point(left, z), point(right, z), point(right, z - 1), point(left, z - 1), color);
      }
      if (splitBridge(z - 0.5)) {
        for (const x of [-4.5, 0])
          quad(point(x, z), point(x, z, -0.85), point(x, z - 1, -0.85), point(x, z - 1), cyan);
      }
      for (const sign of [-1, 1]) {
        const edge = sign * w,
          inner = edge - sign * 0.23,
          top = rail ? 0.62 : 0.045;
        quad(
          point(edge, z, top),
          point(inner, z, top),
          point(inner, z - 1, top),
          point(edge, z - 1, top),
          z % 4 < -1 ? cream : orange,
        );
        quad(
          point(edge, z, top),
          point(edge, z, -0.85),
          point(edge, z - 1, -0.85),
          point(edge, z - 1, top),
          cyan,
        );
        if (rail)
          quad(
            point(inner, z),
            point(inner, z, top),
            point(inner, z - 1, top),
            point(inner, z - 1),
            '#FFA82E',
          );
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry}>
      <meshToonMaterial vertexColors side={THREE.DoubleSide} />
    </mesh>
  );
}
function CloudBanks() {
  const clouds = useRef<THREE.InstancedMesh>(null);
  React.useLayoutEffect(() => {
    const mesh = clouds.current;
    if (!mesh) return;
    const transform = new THREE.Object3D();
    for (let i = 0; i < 16; i++) {
      for (let n = -1; n <= 1; n++) {
        transform.position.set((i % 2 ? 1 : -1) * (14 + (i % 4) * 3) + n * 2.4, -2 + (i % 3) * 3, 8 - i * 16);
        transform.scale.set(3, 2 - Math.abs(n) * 0.6, 2);
        transform.updateMatrix();
        mesh.setMatrixAt(i * 3 + n + 1, transform.matrix);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, []);
  return (
    <instancedMesh ref={clouds} args={[undefined, undefined, 48]}>
      <icosahedronGeometry args={[1, 1]} />
      <meshToonMaterial color={cream} />
    </instancedMesh>
  );
}
function Gate({ z, color }: { z: number; color: string }) {
  const span = halfWidth(z) * 2;
  const barHeight = z === 0 ? 5.8 : 3.9;
  return (
    <group position={[center(z), height(z), z]}>
      {[-1, 1].map((sign) => (
        <Box key={sign} position={[sign * span / 2, barHeight / 2, 0]} size={[0.44, barHeight, 0.55]} color={cyan} />
      ))}
      <Box position={[0, barHeight, 0]} size={[span + 0.6, 0.7, 0.65]} color={color} />
      <Box position={[0, 0.035, 0]} size={[span, 0.07, 0.42]} color={color} />
    </group>
  );
}
function Obstacle({ o, live }: { o: ObstacleEntity; live: Live }) {
  const moving = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!moving.current) return;
    const t = live.current.elapsed;
    if (o.kind === 'pendulum') moving.current.rotation.z = hammerAngle(t, o.phase);
    if (o.kind === 'sweeper') moving.current.rotation.y = armAngle(t, 0);
  });
  return (
    <group position={[o.x, height(o.z), o.z]}>
      {o.kind === 'pendulum' && (
        <>
          <Box position={[0, 6, 0]} size={[12, 0.33, 0.4]} color={cyan} />
          <Box position={[-5.8, 3, 0]} size={[0.32, 6, 0.4]} color={yellow} />
          <group ref={moving} position-y={5.9}>
            <Box position={[0, -2.5, 0]} size={[0.17, 5, 0.17]} color="#252A33" />
            <mesh position-y={-5} rotation-x={Math.PI / 2}>
              <cylinderGeometry args={[1, 1, 1.65, 16]} />
              <meshToonMaterial color={orange} />
            </mesh>
          </group>
        </>
      )}
      {o.kind === 'sweeper' && (
        <group ref={moving} position-y={0.8}>
          {[0, 1, 2].map((i) => (
            <group key={i} rotation-y={armAngle(0, i)}>
              <Box position={[2.35, 0, 0]} size={[4.7, 0.55, 0.55]} color={orange} />
              <Box position={[4.4, 0, 0]} size={[0.4, 0.62, 0.62]} color={cream} />
            </group>
          ))}
          <mesh>
            <cylinderGeometry args={[0.72, 0.9, 1.4, 16]} />
            <meshToonMaterial color={yellow} />
          </mesh>
        </group>
      )}
      {o.kind === 'bumper' && (
        <group position-y={0.8}>
          <mesh>
            <cylinderGeometry args={[bumperRadius, bumperRadius, 1.6, 16]} />
            <meshToonMaterial color="#FF4977" />
          </mesh>
          <mesh position-y={0.2}>
            <cylinderGeometry args={[bumperRadius + 0.02, bumperRadius + 0.02, 0.28, 16]} />
            <meshToonMaterial color={cream} />
          </mesh>
          <mesh position-y={0.83}>
            <cylinderGeometry args={[0.62, 0.72, 0.12, 12]} />
            <meshToonMaterial color={yellow} />
          </mesh>
        </group>
      )}
      {o.kind === 'mushroom' && (
        <>
          <mesh position-y={-0.85}>
            <cylinderGeometry args={[1, 1.25, 1.8, 16]} />
            <meshToonMaterial color={cream} />
          </mesh>
          <mesh scale={[2.7, 0.65, 2.7]} position-y={-0.34}>
            <sphereGeometry args={[1, 20, 12]} />
            <meshToonMaterial color={orange} />
          </mesh>
          {[-1, 0, 1].map((i) => (
            <mesh key={i} position={[i * 1.4, 0.21 - Math.abs(i) * 0.1, 0]} scale={[0.46, 0.11, 0.46]}>
              <sphereGeometry args={[1, 10, 6]} />
              <meshToonMaterial color={cream} />
            </mesh>
          ))}
        </>
      )}
    </group>
  );
}
const podiumX = [0, -2, 2],
  podiumHeight = [1.7, 1.15, 0.7];
const podiumZ = finishZ + 5;
function Marble({ player, live, mobile }: { player: PlayerData; live: Live; mobile: boolean }) {
  const body = useRef<THREE.Group>(null),
    shell = useRef<THREE.Group>(null);
  const target = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, dt) => {
    const m = live.current.marbles.find((m) => m.id === player.id);
    if (!body.current || !shell.current) return;
    const ceremony = live.current.stage === 'podium';
    body.current.visible = !!m && (ceremony ? m.rank <= 3 : !m.respawn);
    if (!m) return;
    target.set(m.x, m.y, m.z);
    if (ceremony) {
      const place = m.rank - 1;
      if (place >= 3) return;
      target.set(podiumX[place], height(podiumZ) + podiumHeight[place] + 0.7, podiumZ);
      body.current.position.copy(target);
      shell.current.rotation.set(0, Math.PI, 0);
      return;
    }
    const blend = mobile && body.current.position.distanceToSquared(target) < 36 ? 1 - Math.exp(-22 * dt) : 1;
    body.current.position.lerp(target, blend);
    shell.current.rotation.x = THREE.MathUtils.lerp(shell.current.rotation.x, m.rotX, blend);
    shell.current.rotation.z = THREE.MathUtils.lerp(shell.current.rotation.z, m.rotZ, blend);
  });
  return (
    <group ref={body}>
      <group ref={shell}>
        <Suspense fallback={null}>
          <group rotation-y={Math.PI} scale={0.53} position-y={-0.48}>
            <AvatarMesh player={player} showNameplate={false} />
          </group>
        </Suspense>
        <mesh>
          <sphereGeometry args={[0.7, 24, 18]} />
          <meshToonMaterial color={player.color} transparent opacity={0.26} depthWrite={false} />
        </mesh>
        <mesh>
          <torusGeometry args={[0.69, 0.024, 6, 32]} />
          <meshToonMaterial color={player.color} />
        </mesh>
      </group>
      {!mobile && <PlayerNameplate player={player} height={1} />}
    </group>
  );
}
interface Props {
  session: TiltSession;
  inputs?: React.RefObject<Record<string, TiltInput>>;
  onWorldState?: (p: WorldStatePacket) => void;
  world?: React.RefObject<WorldStatePacket | null>;
  localId?: string;
}
export function TiltGauntletScene({ session, inputs, onWorldState, world, localId }: Props) {
  const live = useRef<TiltGauntletSnapshot>(null!) as React.RefObject<TiltGauntletSnapshot>;
  if (!live.current) live.current = createRace(session);
  const accumulator = useRef(0),
    steps = useRef(0);
  const target = useMemo(() => new THREE.Vector3(), []),
    look = useMemo(() => new THREE.Vector3(), []);
  useEffect(() => () => soundEngine?.playTiltGauntlet('roll', 0), []);
  useFrame(({ camera }, delta) => {
    if (world) {
      const snapshot = world.current?.tiltGauntletState;
      if (snapshot?.revision === session.revision) live.current = snapshot;
    } else {
      const race = live.current;
      if (race.stage === 'lobby') {
        if (session.stage === 'countdown' || race.marbles.length !== session.racers.length)
          live.current = createRace(session);
      } else if (race.marbles.length !== session.racers.length) {
        race.marbles = race.marbles.filter((m) => session.racers.some((p) => p.id === m.id));
      }
      accumulator.current += Math.min(delta, 0.2);
      while (accumulator.current >= 1 / 60) {
        accumulator.current -= 1 / 60;
        tickRace(live.current, inputs?.current ?? {}, 1 / 60, (k) => soundEngine?.playTiltGauntlet(k));
        if (++steps.current % 3 === 0) {
          const s = live.current;
          onWorldState?.({
            activeGame: 'TILT_GAUNTLET',
            raceState: s.stage,
            players: [],
            tiltGauntletState: snapshotRace(s),
          });
          const leader = s.marbles.find((m) => m.rank === 1);
          soundEngine?.playTiltGauntlet(
            'roll',
            s.stage === 'racing' && leader?.isGrounded ? Math.hypot(leader.vx, leader.vz) : 0,
          );
        }
      }
    }
    const s = live.current;
    const racing = s.marbles.filter((m) => !m.finished).sort((a, b) => a.rank - b.rank);
    const m = s.marbles.find((m) => m.id === localId) ?? racing[0] ?? s.marbles.find((m) => m.rank === 1);
    const x = m?.x ?? 0,
      z = m?.z ?? 0,
      y = Math.max(height(z) + 0.7, m?.y ?? 0);

    if (s.stage === 'podium') {
      target.set(0, 13, podiumZ + 10);
      look.set(0, 9, podiumZ);
    } else if (world) {
      // A steady course heading keeps bends, jumps and network samples from pitching the phone view.
      target.set(x, height(z) + 4.5 + Math.max(0, y - height(z) - 0.7) * 0.35, z + 6.5);
      if (camera.position.distanceToSquared(target) > 225) camera.position.copy(target);
      else camera.position.lerp(target, 1 - Math.exp(-7 * delta));
      look.copy(camera.position);
      look.y -= 3.5;
      look.z -= 9.5;
      camera.lookAt(look);
      return;
    } else {
      const chase = racing[1] && Math.abs(racing[1].z - z) < 9 ? racing[1] : undefined;
      const midX = (x + (chase?.x ?? x)) / 2,
        midZ = (z + (chase?.z ?? z)) / 2;
      target.set(midX + 8, y + 10, midZ + 12);
      look.set(midX, y, midZ - 2.5);
    }
    camera.position.lerp(target, 1 - Math.exp(-6 * delta));
    camera.lookAt(look);
  }, -1);
  return (
    <>
      <color attach="background" args={['#A6E5FE']} />
      <fog attach="fog" args={['#D3F3FF', 38, 120]} />
      <hemisphereLight args={['#D4F5FF', '#FFDC98', 1.65]} />
      <directionalLight position={[18, 40, 15]} color="#FFFDF0" intensity={2} />
      <TrackSurface />
      {checkpoints.map((z) => (
        <Gate key={z} z={z} color={z === 0 ? cream : yellow} />
      ))}
      {obstacles.map((o) => (
        <Obstacle key={o.kind + o.z} o={o} live={live} />
      ))}
      {session.stage === 'podium' &&
        podiumX
          .slice(0, session.racers.length)
          .map((x, i) => (
            <Box
              key={x}
              position={[x, height(podiumZ) + podiumHeight[i] / 2, podiumZ]}
              size={[1.85, podiumHeight[i], 1.8]}
              color={[yellow, cyan, orange][i]}
            />
          ))}
      <group position={[0, height(finishZ), finishZ]}>
        <mesh position-y={0.32}>
          <cylinderGeometry args={[2.2, 2.5, 0.6, 24]} />
          <meshToonMaterial color={orange} />
        </mesh>
        <mesh position-y={1}>
          <cylinderGeometry args={[1.75, 1.5, 0.95, 20]} />
          <meshToonMaterial color={yellow} />
        </mesh>
        {Array.from({ length: 7 }, (_, i) => (
          <mesh key={i} position={[1.35 * Math.cos(i * 0.898), 1.9, 1.35 * Math.sin(i * 0.898)]}>
            <coneGeometry args={[0.54, 1.4, 4]} />
            <meshToonMaterial color={yellow} />
          </mesh>
        ))}
      </group>
      <CloudBanks />
      {session.racers.map((p) => (
        <Marble key={p.id} player={p} live={live} mobile={!!world} />
      ))}
    </>
  );
}
