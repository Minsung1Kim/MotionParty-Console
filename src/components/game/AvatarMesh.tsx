'use client';

import { prefersReducedMotion } from '@/lib/accessibility';
import React, { useRef, useMemo, useEffect } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Billboard } from '@react-three/drei';
import { PlayerData } from '@/lib/types';
import { NormalizedGLB, MODEL_PATHS } from '@/lib/assetLoader';

export interface PlayerNameplateProps {
  player: { name: string; color: string; number?: number };
  isHost?: boolean;
  height?: number;
}

/**
 * Compact, Crisp 3D Player Nameplate Pill
 * Uses pure Three.js <Billboard> with a 2D canvas texture on <planeGeometry />.
 * NEVER creates a DOM root or calls root.unmount(), completely eliminating
 * React 19 synchronous unmount errors and iOS Safari removeChild crashes.
 */
export function PlayerNameplate({
  player,
  isHost = false,
  height = 1.8,
}: PlayerNameplateProps) {
  const texture = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Hard offset drop shadow (3px offset, zero blur)
    ctx.fillStyle = '#000000';
    if (ctx.roundRect) {
      ctx.roundRect(14, 14, 230, 44, 8);
    } else {
      ctx.rect(14, 14, 230, 44);
    }
    ctx.fill();

    // Warm off-white card background
    ctx.fillStyle = '#FFFDF7';
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(10, 10, 230, 44, 8);
    } else {
      ctx.rect(10, 10, 230, 44);
    }
    ctx.fill();

    // 4px Solid Black Border
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#000000';
    ctx.stroke();

    // Player team color dot
    ctx.fillStyle = player.color || '#FF4D00';
    ctx.beginPath();
    ctx.arc(36, 32, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#000000';
    ctx.stroke();

    // Nickname & Host Crown
    ctx.fillStyle = '#000000';
    const monoFont = getComputedStyle(document.documentElement).getPropertyValue('--font-jetbrains-mono').trim() || 'monospace';
    ctx.font = `700 22px ${monoFont}`;
    ctx.textBaseline = 'middle';
    const label = player.name.slice(0, 8).toUpperCase();
    ctx.fillText(label, 58, 33, isHost ? 142 : 170);

    // Draw a crisp gold crown instead of a platform-specific emoji glyph.
    if (isHost) {
      ctx.beginPath();
      ctx.moveTo(207, 38);
      ctx.lineTo(204, 23);
      ctx.lineTo(212, 29);
      ctx.lineTo(218, 20);
      ctx.lineTo(224, 29);
      ctx.lineTo(232, 23);
      ctx.lineTo(229, 38);
      ctx.closePath();
      ctx.fillStyle = '#FFD600';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(208, 43);
      ctx.lineTo(228, 43);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }, [player.name, player.color, isHost]);

  useEffect(()=>()=>texture?.dispose(),[texture]);
  if (!texture) return null;

  return (
    <Billboard position={[0, height, 0]}>
      <mesh>
        <planeGeometry args={[1.5, 0.375]} />
        <meshBasicMaterial map={texture} transparent opacity={0.96} depthTest={false} />
      </mesh>
    </Billboard>
  );
}

interface AvatarMeshProps {
  showNameplate?: boolean;
  player: PlayerData;
  isHost?: boolean;
  seated?: boolean;
  speed?: number;
  waddlePhase?: number;
  isJumping?: boolean;
  emoteTimer?: number;
  readSpeed?:()=>number;
  readAirPose?:()=> 'jump'|'fall'|undefined;
  pose?:'drive'|'die'|'holding-right'|'interact-right';
  steerAngle?: number; // for seated kart driving
  isParachuting?: boolean;
  stateRef?: React.MutableRefObject<{
    speed?: number;
    waddlePhase?: number;
    isJumping?: boolean;
    emoteTimer?: number;
    heading?: number;
    vy?: number;
    isParachuting?: boolean;
    parachuteSway?: number;
  } | undefined>;
}

/**
 * Toy-Vinyl Neo-Arcade Person Avatar (Studio PBR MeshStandardMaterial)
 * Styled after Nintendo Switch Sports & Fall Guys toy figurines.
 */
export function AvatarMesh({
  player, showNameplate=true,
  isHost = false,
  seated = false,
  speed = 0,
  waddlePhase = 0,
  isJumping = false,
  emoteTimer = 0,
  steerAngle = 0,
  stateRef, isParachuting=false, readSpeed, readAirPose, pose,
}: AvatarMeshProps) {
  const canopy = useRef<THREE.Group>(null);
  const landingTime = useRef(0);
  const previouslyAirborne = useRef(false);
  const rootRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const crownRef = useRef<THREE.Group>(null);

  // Select character model variant based on player number
  const characterModelUrl = useMemo(() => {
    const list = [
      MODEL_PATHS.CHARACTERS.MALE_A,
      MODEL_PATHS.CHARACTERS.FEMALE_A,
      MODEL_PATHS.CHARACTERS.MALE_B,
      MODEL_PATHS.CHARACTERS.FEMALE_B,
    ];
    return list[player.profile?.avatar ?? Math.max(0, (player.number || 1) - 1) % list.length];
  }, [player.number, player.profile?.avatar]);

  const remoteEmote=useRef({active:false,time:0});
  const animation=()=>{
    const av=stateRef?.current;
    if(pose)return pose;
    if(seated)return 'drive';
    if(av?.isParachuting || isParachuting)return 'fall';
    const airborne=readAirPose?.() ?? (av?.isJumping?((av.vy??0)>0?'jump':'fall'):undefined);
    if(airborne)return airborne;
    if((av?.emoteTimer??remoteEmote.current.time)>0)return 'emote-yes';
    const velocity=av?.speed??readSpeed?.()??speed;
    return velocity>5?'sprint':velocity>.4?'walk':'idle';
  };
  // Animation state stays in mutable refs on both screens.
  useFrame((state,delta) => {
    if(!stateRef) {
      if(emoteTimer>0&&!remoteEmote.current.active)remoteEmote.current.time=.9;
      remoteEmote.current.active=emoteTimer>0;
      remoteEmote.current.time=Math.max(0,remoteEmote.current.time-delta);
    }
    const t = state.clock.getElapsedTime();

    if (canopy.current) {
      canopy.current.visible=stateRef?.current?.isParachuting ?? isParachuting;
      if (previouslyAirborne.current && !canopy.current.visible) landingTime.current=.18;
      previouslyAirborne.current=canopy.current.visible;
      if (rootRef.current && landingTime.current>0) {
        landingTime.current=Math.max(0,landingTime.current-delta);
        const squash=landingTime.current/.18*.15;
        rootRef.current.scale.set(1+squash,1-squash,1+squash);
      }
      canopy.current.rotation.z=(stateRef?.current?.parachuteSway ?? Math.sin(t*3.5))*.08;
    }
    // Rotating Gold Crown above Crowned Host
    if (crownRef.current) {
      crownRef.current.rotation.y = t * 2.0;
      crownRef.current.position.y = (seated ? 1.45 : 1.6) + Math.sin(t * 3.5) * 0.08;
    }

    if (seated) {
      // Seated driving pose: Driver leans and looks dynamically into the corner
      if (headRef.current) {
        const targetHeadYaw = -steerAngle * 0.45;
        const targetHeadRoll = -steerAngle * 0.28;
        headRef.current.rotation.y = THREE.MathUtils.lerp(
          headRef.current.rotation.y,
          targetHeadYaw,
          0.3
        );
        headRef.current.rotation.z = THREE.MathUtils.lerp(
          headRef.current.rotation.z,
          targetHeadRoll,
          0.3
        );
      }
      return;
    }

    if(!rootRef.current)return;
    const remaining=stateRef?.current?.emoteTimer??remoteEmote.current.time;
    const progress=THREE.MathUtils.clamp(1-remaining/.9,0,1);
    const eased=THREE.MathUtils.smoothstep(progress,0,1);
    const style=player.profile?.celebration??'SPIN';
    const moving=remaining>0 && !prefersReducedMotion();
    rootRef.current.rotation.y=moving && style==='SPIN'?Math.PI*2*eased:0;
    rootRef.current.rotation.z=moving && style==='SWAY'?Math.sin(eased*Math.PI*4)*.25:0;
    rootRef.current.position.y=moving && style==='HOP'?Math.sin(eased*Math.PI*2)**2*.48:0;

  });

  return (
    <group ref={rootRef}>
      {!seated && <group ref={canopy} visible={false} position-y={1}>
        {Array.from({length:12},(_,i)=><mesh key={i} position-y={2.1} scale-y={.65}>
          <sphereGeometry args={[1.35,3,6,i*Math.PI/6,Math.PI/6,0,Math.PI/2]} onUpdate={geometry=>{
            // Dip the middle of each fabric panel below the cord attachment points.
            const positions=geometry.attributes.position;
            for (const index of [25,26]) positions.setY(index,-.16);
            positions.needsUpdate=true;
            geometry.computeVertexNormals();
          }}/>
          <meshToonMaterial color={i%2?'#FFFDF7':player.color} side={THREE.DoubleSide}/>
        </mesh>)}
        {[0,1,2,3].map(i=><group key={i} rotation-y={i*Math.PI/2+Math.PI/4}>
          <mesh position={[.72,1.07,0]} rotation-z={-.49}><cylinderGeometry args={[.019,.019,2.38,5]}/><meshBasicMaterial color="#111"/></mesh>
        </group>)}
      </group>}
      {/* 1. Overhead Compact Nameplate (Rendered only when standing; kart renders its own at 1.8m) */}
      {showNameplate && !seated && (
        <PlayerNameplate player={player} isHost={isHost} height={1.95} />
      )}

      {/* 2. Floating Gold Crown for Crowned Host (P1) */}
      {isHost && (
        <group ref={crownRef} position={[0, seated ? 1.45 : 1.6, 0]}>
          {/* Metallic Gold Crown Base Rim */}
          <mesh castShadow>
            <cylinderGeometry args={[0.26, 0.28, 0.14, 8]} />
            <meshStandardMaterial color="#FFD600" roughness={0.25} metalness={0.8} />
          </mesh>
          {/* 5 Crown Spikes */}
          {[0, 1, 2, 3, 4].map((i) => {
            const angle = (i / 5) * Math.PI * 2;
            const sx = Math.sin(angle) * 0.24;
            const sz = Math.cos(angle) * 0.24;
            return (
              <group key={i} position={[sx, 0.12, sz]}>
                <mesh castShadow>
                  <coneGeometry args={[0.07, 0.22, 5]} />
                  <meshStandardMaterial color="#FFD600" roughness={0.25} metalness={0.8} />
                </mesh>
                {/* Ruby jewel tip */}
                <mesh position={[0, 0.12, 0]}>
                  <sphereGeometry args={[0.035, 6, 6]} />
                  <meshStandardMaterial color="#FF1493" roughness={0.2} metalness={0.6} />
                </mesh>
              </group>
            );
          })}
        </group>
      )}

      {/* 3. Driver / Avatar Figure Body */}
      {seated ? (
        /* ================= SEATED RACING POSE (DRIFT GP & SUMO) ================= */
        <group position={[0, 0.1, 0]}>
          {/* Driver head & torso leaning into corner */}
          <group ref={headRef} position={[0, 0, 0]}>
            <NormalizedGLB
              url={characterModelUrl} readAnimation={animation}
              targetHeight={1.25}
              rotationYOffset={0}
              tintColor={player.color}
            />
            {/* Tactile Mini Steering Wheel */}
            <group position={[0, 0.38, 0.28]} rotation={[-0.45, 0, 0]}>
              <mesh castShadow>
                <torusGeometry args={[0.18, 0.03, 8, 16]} />
                <meshStandardMaterial color="#111111" roughness={0.6} metalness={0.4} />
              </mesh>
              <mesh position={[0, 0, 0]}>
                <cylinderGeometry args={[0.06, 0.06, 0.03, 8]} />
                <meshStandardMaterial color={player.color} roughness={0.4} metalness={0.2} />
              </mesh>
            </group>
          </group>
        </group>
      ) : (
        /* ================= STANDING PLAZA WADDLE POSE ================= */
        <group position={[0, 0, 0]}>
          <NormalizedGLB
            url={characterModelUrl} readAnimation={animation}
            targetHeight={1.45}
            rotationYOffset={0}
            tintColor={player.color}
          />
        </group>
      )}
    </group>
  );
}
