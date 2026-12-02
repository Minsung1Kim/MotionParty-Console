"use client";
import {useMatureMode} from '@/components/ui/RoomContentMode';
import {BloodDecal} from '@/components/game/AfterHoursProps';
import React, { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { ArticulatedFishMesh } from "./environment/ArticulatedFishMesh";
import { createFishPool } from "@/game/fishing/engine";
import { castLanding } from "@/game/fishing/cast";
import { NormalizedGLB, MODEL_PATHS } from "@/lib/assetLoader";
import { WorldStatePacket } from "@/lib/types";
type Props = {
  packetRef: React.MutableRefObject<WorldStatePacket | null>;
  localId?: string;
};
function FishItem({ index, packetRef }: { index: number } & Props) {
  const root = useRef<THREE.Group>(null);
  const deepRipple = useRef<THREE.Mesh>(null);
  const position = useMemo(() => new THREE.Vector3(), []);
  const spec = useMemo(() => createFishPool(() => 0.5)[index], [index]);
  useFrame((state, dt) => {
    const s = packetRef.current?.fishingState;
    const f = s?.fishShadows[index];
    if (!root.current) return;
    root.current.visible = !!f;
    if (!f) return;
    const a = f.targetAnglerId ? s?.anglers[f.targetAnglerId] : undefined;
    const y =
      a?.state === "REELING"
        ? a.isBreaching
          ? (a.breachHeight ?? 0)
          : -0.45
        : -0.65;
    root.current.position.lerp(
      position.set(f.x, y, f.z),
      1 - Math.exp(-15 * dt),
    );
    root.current.rotation.y = f.heading;
    if (deepRipple.current) {
      const pulse = (state.clock.elapsedTime * 0.25 + index * 0.27) % 1;
      deepRipple.current.visible = f.behavior === "patrol";
      deepRipple.current.scale.setScalar(0.5 + pulse * 2);
      deepRipple.current.position.y = -0.12 - y;
      (deepRipple.current.material as THREE.MeshBasicMaterial).opacity =
        (1 - pulse) * 0.35;
    }
  });
  return (
    <group ref={root}>
      {spec.tier === "LUNKER" && (
        <mesh ref={deepRipple} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.94, 1, 24]} />
          <meshBasicMaterial color="#FFFDF7" transparent depthWrite={false} />
        </mesh>
      )}
      <ArticulatedFishMesh
        tier={spec.tier}
        scale={
          spec.species === "leviathan"
            ? 1.35
            : spec.species === "bluegill"
              ? 1.2
              : 1
        }
      />
    </group>
  );
}
function LureItem({ index, packetRef, localId }: { index: number } & Props) {
  const mature=useMatureMode();
  const targetBobber=useMemo(()=>new THREE.Vector3(),[]);
  const owner=useRef('');
  const slick=useRef<THREE.Group>(null);
  const nibble = useRef(0),
    nibbleAt = useRef(-10);
  const bobber = useRef<THREE.Group>(null),
    target = useRef<THREE.Group>(null),
    ripple = useRef<THREE.Mesh>(null),
    arc = useRef<THREE.Line>(null);
  const line = useMemo(
    () =>
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(
          Array.from({ length: 33 }, () => new THREE.Vector3()),
        ),
        new THREE.LineBasicMaterial({ color: "#FFFDF7" }),
      ),
    [],
  );
  React.useEffect(
    () => () => {
      line.geometry.dispose();
      (line.material as THREE.Material).dispose();
    },
    [line],
  );
  useFrame((state,dt) => {
    const s = packetRef.current;
    const entries = Object.entries(s?.fishingState?.anglers || {}),
      entry = entries[index];
    const visible = !!entry && (!localId || entry[0] === localId);
    if (!bobber.current || !target.current || !arc.current || !ripple.current)
      return;
    bobber.current.visible = false;
    target.current.visible = false;
    arc.current.visible = false;
    ripple.current.visible = false;
    if(slick.current)slick.current.visible=false;
    if (!visible) return;
    const [id, a] = entry;
    if(slick.current){
      slick.current.visible=['BITE','REELING','CAUGHT'].includes(a.state);
      slick.current.position.set(a.bobberX,.04,a.bobberZ);
      slick.current.scale.setScalar(2.8+Math.sin(state.clock.elapsedTime*3)*.24);
    }
    if ((a.nibbleSerial ?? 0) !== nibble.current) {
      nibble.current = a.nibbleSerial ?? 0;
      nibbleAt.current = state.clock.elapsedTime;
    }
    const nibbleAge = state.clock.elapsedTime - nibbleAt.current;
    const p = s?.players.find((p) => p.id === id);
    const x = p?.x ?? 0,
      z = p?.z ?? 0;
    const aiming = a.state === "IDLE";
    const landing = castLanding(x, z, a.aimAngle ?? 0, a.castPower ?? 0);
    target.current.visible = aiming;
    target.current.position.set(landing.x, -0.12, landing.z);
    target.current.rotation.z = state.clock.elapsedTime * 0.35;
    bobber.current.visible = !aiming && a.state !== "CAUGHT";
    targetBobber.set(
      a.bobberX,
      -0.15 +
        (a.lureY ?? 0) -
        (a.state === "BITE"
          ? 0.35
          : nibbleAge < 0.35
            ? Math.sin((nibbleAge / 0.35) * Math.PI) * 0.18
            : 0),
      a.bobberZ,
    );
    bobber.current.position.lerp(targetBobber,owner.current===id && !aiming?1-Math.exp(-32*dt):1);
    owner.current=id;
    ripple.current.visible =
      a.state === "WAITING" || a.state === "BITE" || a.state === "REELING";
    ripple.current.position.set(bobber.current.position.x, -0.12, bobber.current.position.z);
    const pulse = (state.clock.elapsedTime * 1.8) % 1;
    ripple.current.scale.setScalar(
      (a.state === "BITE"
        ? 1.4
        : a.isSurging
          ? 0.9
          : nibbleAge < 0.6
            ? 0.65
            : 0.3) +
        pulse * 0.6,
    );
    (line.material as THREE.LineBasicMaterial).color.set(
      a.isSurging ? "#FF4D00" : a.surgeWarning ? "#FFD600" : "#FFFDF7",
    );
    const dest = aiming ? landing : bobber.current.position;
    arc.current.visible = a.state !== "CAUGHT";
    const position = line.geometry.attributes.position as THREE.BufferAttribute;
    for (let j = 0; j <= 32; j++) {
      const t = j / 32;
      position.setXYZ(
        j,
        x + 0.35 + (dest.x - x - 0.35) * t,
        1.8 * (1 - t) +
          (aiming ? -0.12 : bobber.current.position.y) * t +
          Math.sin(t * Math.PI) * (aiming ? 2 + landing.distance * 0.12 : a.state === "REELING" ? 0.08 : 0.5),
        z + 0.5 + (dest.z - z - 0.5) * t,
      );
    }
    position.needsUpdate = true;
    line.geometry.computeBoundingSphere();
  });
  return (
    <>
      {mature && <group ref={slick} visible={false} rotation-x={-Math.PI/2}><BloodDecal/></group>}
      <primitive ref={arc} object={line} />
      <group ref={target} rotation={[-Math.PI / 2, 0, 0]}>
        <mesh>
          <ringGeometry args={[0.55, 0.7, 32]} />
          <meshBasicMaterial color="#FFD600" />
        </mesh>
        <mesh>
          <ringGeometry args={[0.9, 1, 32]} />
          <meshBasicMaterial color="#000" />
        </mesh>
      </group>
      <group ref={bobber}>
        <mesh>
          <sphereGeometry args={[0.16, 12, 8]} />
          <meshStandardMaterial color="#FF4D00" />
        </mesh>
        <mesh position={[0, 0.13, 0]}>
          <sphereGeometry args={[0.1, 10, 6]} />
          <meshStandardMaterial color="#FFFDF7" />
        </mesh>
      </group>
      <mesh ref={ripple} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.8, 1, 24]} />
        <meshBasicMaterial color="#FFFDF7" transparent opacity={0.7} />
      </mesh>
    </>
  );
}
export function FishingEntities(props: Props) {
  return (
    <group>
      {Array.from({ length: 17 }, (_, i) => (
        <FishItem key={`f${i}`} index={i} {...props} />
      ))}
      {Array.from({ length: 8 }, (_, i) => (
        <LureItem key={`l${i}`} index={i} {...props} />
      ))}
    </group>
  );
}

/** Shared rod asset; all action animation follows the latest snapshot in useFrame. */
export function FishingRod({
  packetRef,
  playerId,
}: {
  packetRef: Props["packetRef"];
  playerId: string;
}) {
  const rod = useRef<THREE.Group>(null);
  useFrame((state, dt) => {
    const a = packetRef.current?.fishingState?.anglers[playerId];
    if (!rod.current) return;
    const bend =
      a?.state === "IDLE" ? (a.castPower ?? 0)*.35 :
      a?.state === "CASTING" ? -.45 :
      a?.state === "BITE"
        ? 0.3
        : a?.state === "REELING"
          ? 0.15 + Math.sin(state.clock.elapsedTime * 6) * 0.04
          : 0;
    rod.current.rotation.x = THREE.MathUtils.damp(
      rod.current.rotation.x,
      1.15 - bend,
      12,
      dt,
    );
  });
  return (
    <group ref={rod} position={[0.35, 0.6, 0.4]} rotation={[1.15, 0, 0]}>
      <NormalizedGLB url={MODEL_PATHS.ITEMS.FISHING_ROD} targetLength={2.2} />
    </group>
  );
}
