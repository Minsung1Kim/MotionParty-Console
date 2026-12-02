'use client';
import React, { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { AvatarMesh, PlayerNameplate } from '../AvatarMesh';
import { soundEngine } from '@/lib/sound';
import type { WorldStatePacket } from '@/lib/types';
import type { SmashAction, SmashCourtSnapshot, SmashSession, SmashSeat } from '@/game/smash/types';
import { createCourt, side } from '@/game/smash/session';
import { applyAction, BASELINE, NET_POST, SERVICE_LINE, stepCourt } from '@/game/smash/physics';

const purple = '#9D00FF',
  white = '#FFFDF7',
  yellow = '#FFD600';
type Live = React.RefObject<SmashCourtSnapshot>;
function Box({
  at,
  size,
  color,
}: {
  at: [number, number, number];
  size: [number, number, number];
  color: string;
}) {
  return (
    <mesh position={at}>
      <boxGeometry args={size} />
      <meshToonMaterial color={color} />
    </mesh>
  );
}
function Net({ live }: { live: Live }) {
  const ref = useRef<THREE.Group>(null);
  const geo = useMemo(() => {
    const data: number[] = [];
    const top = (x: number) => 1.05 + (0.1 * Math.abs(x)) / NET_POST;
    for (let i = 0; i <= 80; i++) {
      const x = (i / 40 - 1) * NET_POST;
      data.push(x, 0.05, 0, x, top(x), 0);
    }
    for (let i = 0; i <= 8; i++)
      data.push(
        -NET_POST,
        (1.15 * i) / 8,
        0,
        0,
        (1.05 * i) / 8,
        0,
        0,
        (1.05 * i) / 8,
        0,
        NET_POST,
        (1.15 * i) / 8,
        0,
      );
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(data, 3));
    return g;
  }, []);
  useEffect(() => () => geo.dispose(), [geo]);
  useFrame(() => {
    if (ref.current)
      ref.current.rotation.x = live.current.letCord ? 0.12 * Math.sin(live.current.clock * 32) : 0;
  });
  return (
    <group>
      {[-1, 1].map((n) => (
        <Box key={n} at={[n * NET_POST, 0.63, 0]} size={[0.14, 1.26, 0.14]} color="#27293B" />
      ))}
      <group ref={ref}>
        <lineSegments geometry={geo}>
          <lineBasicMaterial color="#18313C" />
        </lineSegments>
        {[-1, 1].map((n) => (
          <group key={n} position={[(n * NET_POST) / 2, 1.1, 0]} rotation-z={(n * 0.1) / NET_POST}>
            <Box at={[0, 0, 0]} size={[NET_POST, 0.085, 0.07]} color={white} />
          </group>
        ))}
      </group>
    </group>
  );
}
function Crowd() {
  const heads = useRef<THREE.InstancedMesh>(null),
    bodies = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const fans = useMemo(
    () =>
      Array.from({ length: 96 }, (_, i) => {
        const row = Math.floor(i / 24) % 2,
          bank = Math.floor(i / 48) ? 1 : -1;
        return { x: bank * (10.8 + row * 1.15), y: 1.75 + row * 0.85, z: ((i % 24) - 11.5) * 1.14 };
      }),
    [],
  );
  useEffect(() => {
    const palette = [purple, '#FF4D00', '#00E676', '#FFD600', '#00C2FF', white];
    fans.forEach((_, i) => {
      bodies.current?.setColorAt(i, new THREE.Color(palette[(i * 7 + Math.floor(i / 4)) % 6]));
      heads.current?.setColorAt(i, new THREE.Color(['#C67845', '#F3CBA4', '#835239'][i % 3]));
    });
  }, [fans]);
  useFrame(({ clock }) => {
    if (!heads.current || !bodies.current) return;
    fans.forEach((p, i) => {
      const y = p.y + 0.06 * Math.sin(clock.elapsedTime * 3 + i * 1.9);
      dummy.position.set(p.x, y, p.z);
      dummy.scale.set(0.39, 0.45, 0.35);
      dummy.updateMatrix();
      bodies.current!.setMatrixAt(i, dummy.matrix);
      dummy.position.y += 0.48;
      dummy.scale.setScalar(0.24);
      dummy.updateMatrix();
      heads.current!.setMatrixAt(i, dummy.matrix);
    });
    heads.current.instanceMatrix.needsUpdate = true;
    bodies.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      {[bodies, heads].map((ref, i) => (
        <instancedMesh key={i} ref={ref} args={[undefined, undefined, fans.length]} frustumCulled={false}>
          <icosahedronGeometry args={[1, 1]} />
          <meshToonMaterial />
        </instancedMesh>
      ))}
    </>
  );
}
function Stadium({ live }: { live: Live }) {
  return (
    <>
      <color attach="background" args={['#C5F0FF']} />
      <hemisphereLight args={['#BCEBFF', '#FFDC9A', 1.45]} />
      <directionalLight position={[-8, 18, 9]} color="#FFFDF0" intensity={2.2} />
      <Box at={[0, -0.55, 0]} size={[32, 1, 40]} color={purple} />
      <Box at={[0, -0.12, 0]} size={[30, 0.2, 38]} color="#38CF99" />
      <Box at={[0, -0.023, 0]} size={[10.97, 0.045, 2 * BASELINE]} color="#00BCEF" />
      {[-1, 1].map((n) => (
        <group key={n}>
          <Box at={[0, 0.012, n * BASELINE]} size={[11.04, 0.025, 0.095]} color={white} />
          <Box at={[0, 0.014, n * SERVICE_LINE]} size={[8.23, 0.025, 0.08]} color={white} />
          <Box at={[0, 0.02, n * (BASELINE - 0.16)]} size={[0.09, 0.025, 0.32]} color={white} />
          {[4.115, 5.485].map((x) => (
            <Box key={x} at={[n * x, 0.011, 0]} size={[0.08, 0.025, 2 * BASELINE]} color={white} />
          ))}
          <Box at={[n * 10.8, 0.45, 0]} size={[1.55, 0.9, 28]} color="#FFF4D3" />
          <Box at={[n * 12, 1, 0]} size={[1.42, 2, 28]} color={purple} />
          <Box at={[0, 0.58, n * 17]} size={[27, 1.2, 0.32]} color={purple} />
          {[-10, -5, 0, 5, 10].map((x) => (
            <Box key={x} at={[x, 1.22, n * 17]} size={[3.8, 0.12, 0.36]} color={yellow} />
          ))}
        </group>
      ))}
      <Box at={[0, 0.016, 0]} size={[0.08, 0.025, 2 * SERVICE_LINE]} color={white} />
      <Net live={live} />
      <Crowd />
      <group position={[7.1, 0, 0]}>
        {[-0.46, 0.46].map((x) => (
          <group key={x}>
            <Box at={[x, 1.35, 0]} size={[0.12, 2.7, 0.12]} color={purple} />
            <Box at={[x, 1.3, 0.6]} size={[0.12, 2.6, 0.12]} color={purple} />
          </group>
        ))}
        {[0.45, 0.95, 1.45, 1.95].map((y) => (
          <Box key={y} at={[0, y, 0.6]} size={[0.95, 0.09, 0.14]} color={white} />
        ))}
        <Box at={[0, 2.65, 0.25]} size={[1.3, 0.22, 1.2]} color={yellow} />
        <Box at={[0.53, 3.1, 0.25]} size={[0.16, 1, 1.2]} color={purple} />
        <mesh position={[0, 3.1, 0.25]} scale={[0.35, 0.48, 0.34]}>
          <sphereGeometry />
          <meshToonMaterial color="#FFFDF7" />
        </mesh>
        <mesh position={[0, 3.76, 0.25]}>
          <sphereGeometry args={[0.28, 12, 10]} />
          <meshToonMaterial color="#B9845A" />
        </mesh>
      </group>
    </>
  );
}
function Racket() {
  return (
    <group rotation-z={-0.22}>
      <Box at={[0, 0.22, 0]} size={[0.095, 0.46, 0.085]} color="#2A2034" />
      <group position-y={0.8} scale={[0.78, 1, 1]}>
        <mesh>
          <torusGeometry args={[0.35, 0.057, 8, 24]} />
          <meshToonMaterial color={purple} />
        </mesh>
        {[-2, -1, 0, 1, 2].map((i) => (
          <group key={i}>
            <Box
              at={[i * 0.105, 0, 0]}
              size={[0.014, Math.sqrt(0.12 - (i * 0.105) ** 2) * 2, 0.02]}
              color={white}
            />
            <Box
              at={[0, i * 0.105, 0]}
              size={[Math.sqrt(0.12 - (i * 0.105) ** 2) * 2, 0.014, 0.02]}
              color={white}
            />
          </group>
        ))}
      </group>
    </group>
  );
}
function Athlete({ seat, live }: { seat: SmashSeat; live: Live }) {
  const body = useRef<THREE.Group>(null),
    arm = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    const s = live.current,
      p = s.players.find((p) => p.id === seat.id);
    if (!p || !body.current || !arm.current) return;
    const ceremony = s.stage === 'podium';
    const x = ceremony ? (s.players.length > 2 ? (s.players.indexOf(p) > 1 ? 1.3 : -1.3) : 0) : p.x;
    const z = ceremony ? (p.team === s.winner ? 4 : 1.7) : p.z;
    const blend = 1 - Math.exp(-22 * dt);
    body.current.position.x += (x - body.current.position.x) * blend;
    body.current.position.z += (z - body.current.position.z) * blend;
    body.current.position.y = ceremony && p.team === s.winner ? 0.7 : 0;
    body.current.rotation.y = ceremony ? 0 : p.team === 0 ? Math.PI : 0;
    body.current.rotation.z = p.diveUntil > s.clock ? 0.42 * Math.sign(p.targetPos.x - p.x) : 0;
    const t = Math.min(1, Math.max(0, (s.clock - p.swingAt) / 0.42)),
      sweep = Math.sin(t * Math.PI);
    arm.current.rotation.set(
      p.racketPose === 'serve' ? -sweep * 1.9 : -0.25,
      sweep * (p.racketPose === 'backhand' ? -2.5 : 2.5),
      -0.35 - sweep * 0.5,
    );
  });
  return (
    <group ref={body}>
      <Suspense fallback={null}>
        <AvatarMesh player={seat} pose="holding-right" showNameplate={false} />
      </Suspense>
      <group ref={arm} position={[-0.43, 0.83, 0.12]}>
        <Racket />
      </group>
      <PlayerNameplate player={seat} height={2.1} />
    </group>
  );
}
interface Props {
  session: SmashSession;
  actions?: React.RefObject<SmashAction[]>;
  onWorldState?: (p: WorldStatePacket) => void;
  world?: React.RefObject<WorldStatePacket | null>;
  localId?: string;
}
export function SmashCourtScene({ session, actions, onWorldState, world, localId }: Props) {
  const live = useRef<SmashCourtSnapshot>(null!);
  if (!live.current) live.current = createCourt(session);
  const ball = useRef<THREE.Mesh>(null),
    shadow = useRef<THREE.Mesh>(null),
    dust = useRef<THREE.Group>(null),
    podium = useRef<THREE.Group>(null);
  const acc = useRef(0),
    steps = useRef(0),
    dustAt = useRef(-2),
    bounce = useRef(0);
  const target = useMemo(() => new THREE.Vector3(), []),
    aim = useMemo(() => new THREE.Vector3(), []),
    eye = useMemo(() => new THREE.Vector3(), []);
  useEffect(() => {
    if (world) return;
    if (live.current.stage === 'warmup') live.current = createCourt(session);
    for (const p of live.current.players) {
      const seat = session.seats.find((q) => q.id === p.id);
      p.isBot = !seat?.connected || seat.cpu;
    }
  }, [session, world]);
  useFrame(({ camera }, delta) => {
    if (world) {
      const s = world.current?.smashCourtState;
      if (s?.revision === session.revision) live.current = s;
    } else {
      const s = live.current;
      acc.current += Math.min(delta, 0.2);
      while (acc.current >= 1 / 60) {
        acc.current -= 1 / 60;
        const oldContact = s.contactSerial,
          oldBounce = s.bounceSerial,
          oldCord = s.letCord,
          stage = s.stage;
        for (const a of actions?.current.splice(0) ?? []) applyAction(s, a);
        stepCourt(s, 1 / 60);
        if (s.contactSerial !== oldContact)
          soundEngine?.playSmashCourt(
            s.serveFlight ? 'serve' : 'hit',
            Math.hypot(s.ball.vx, s.ball.vz) / 40,
          );
        if (s.bounceSerial !== oldBounce) soundEngine?.playSmashCourt('bounce');
        if (!oldCord && s.letCord) soundEngine?.playSmashCourt('net');
        if (stage !== s.stage && s.stage === 'point_scored') {
          soundEngine?.playSmashCourt('whistle');
          if (s.call.includes('FAULT')) soundEngine?.playCourtCall('fault');
          else if (s.call.startsWith('LET')) soundEngine?.playCourtCall('let');
          else if (s.pointNumber === 0) soundEngine?.playCourtCall('game');
          else if (s.call === 'OUT!') soundEngine?.playCourtCall('out');
        }
        if (stage !== s.stage && s.stage === 'podium') soundEngine?.playSmashCourt('cheer');
        if (++steps.current % 3 === 0)
          onWorldState?.({
            activeGame: 'SMASH_COURT',
            raceState: s.stage === 'warmup' ? 'lobby' : s.stage === 'podium' ? 'podium' : 'racing',
            players: [],
            smashCourtState: s,
          });
      }
    }
    const s = live.current,
      b = s.ball,
      blend = 1 - Math.exp(-22 * delta);
    if (ball.current && shadow.current) {
      target.set(b.x, b.y, b.z);
      ball.current.position.lerp(target, world ? blend : 1);
      shadow.current.position.set(ball.current.position.x, 0.045, ball.current.position.z);
      shadow.current.scale.setScalar(0.8 + Math.min(3, b.y) * 0.12);
    }
    if (bounce.current !== s.bounceSerial) {
      dustAt.current = s.clock;
      bounce.current = s.bounceSerial;
    }
    if (dust.current) {
      const t = s.clock - dustAt.current;
      dust.current.visible = t >= 0 && t < 0.42;
      dust.current.position.set(s.mark.x, 0.08 + t * 0.3, s.mark.z);
      dust.current.scale.setScalar(0.2 + Math.max(0, t) * 2);
    }
    const local = s.players.find((p) => p.id === localId),
      sign = side(local?.team ?? 0);
    if (podium.current) podium.current.visible = s.stage === 'podium';
    if (s.stage === 'podium') {
      eye.set(2.5, 4.3, 14);
      aim.set(0, 1, 4);
    } else if (world) {
      eye.set((local?.x ?? 0) * 0.42, 6, sign * 18.5);
      aim.set(b.x * 0.35, 1, sign * 1.4 + b.z * 0.15);
    } else {
      eye.set(6 + b.x * 0.27, 15.8, 24 + b.z * 0.13);
      aim.set(b.x * 0.26, 0.3, b.z * 0.18);
    }
    camera.position.lerp(eye, 1 - Math.exp(-5 * delta));
    camera.lookAt(aim);
  }, -1);
  return (
    <>
      <Stadium live={live} />
      {session.seats.map((p) => (
        <Athlete key={p.id} seat={p} live={live} />
      ))}
      <mesh ref={ball}>
        <sphereGeometry args={[0.155, 16, 12]} />
        <meshToonMaterial color={yellow} />
      </mesh>
      <mesh ref={shadow} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[0.19, 16]} />
        <meshBasicMaterial color="#13455F" transparent opacity={0.55} />
      </mesh>
      <group ref={dust} visible={false}>
        {[-1, 0, 1].map((i) => (
          <mesh key={i} position={[i * 0.23, 0, (i % 2) * 0.12]}>
            <icosahedronGeometry args={[0.12, 0]} />
            <meshBasicMaterial color={white} />
          </mesh>
        ))}
      </group>
      <group ref={podium} visible={false}>
        <Box at={[0, 0.35, 4]} size={[4, 0.7, 2]} color={yellow} />
      </group>
    </>
  );
}
