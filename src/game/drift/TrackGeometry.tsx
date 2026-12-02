'use client';

import React, { useMemo, useEffect } from 'react';
import * as THREE from 'three';
import { TrackDefinition } from './types';
import { TrackSpline } from './TrackSpline';

interface TrackGeometryProps {
  track: TrackDefinition;
  spline: TrackSpline;
}

/**
 * Procedural Snag-Free Track Geometry + High-Visibility 3D Stunt Ramp Assembly.
 * Renders:
 * 1. Wide (15.5m) Continuous Asphalt Road Ribbon
 * 2. Alternating Red & White Curbs
 * 3. Yellow/Black Hazard Crash Barriers
 * 4. Dashed Yellow Centerline
 * 5. Checkered Finish Line Strip
 * 6. PHYSICAL 3D LAUNCH RAMP & LANDING DECK ASSEMBLY with bold arcade chevrons
 */
export function TrackGeometry({ track, spline }: TrackGeometryProps) {
  const finishTexture = useMemo(() => {
    const texture = new THREE.DataTexture(new Uint8Array([
      255,255,255,255, 0,0,0,255,
      0,0,0,255, 255,255,255,255,
    ]), 2, 2);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.needsUpdate = true;
    return texture;
  }, []);
  useEffect(() => () => finishTexture.dispose(), [finishTexture]);
  const {
    roadGeometry,
    centerlineGeometry,
    curbsGeometry,
    barriersGeometry,
    finishLineGeometry,
  } = useMemo(() => {
    const frames = spline.frames;
    const n = frames.length;
    const halfWidth = track.roadWidth * 0.5; // 7.75m
    const curbWidth = track.curbWidth;       // 1.6m
    const totalCurb = halfWidth + curbWidth; // 9.35m
    const wallHeight = track.wallHeight;     // 1.25m

    const rz = track.rampZone;
    const launchT = rz?.launchT ?? 0.474;
    const touchdownT = rz?.touchdownT ?? 0.514;

    // Helper: is frame in the open aerial jump gap?
    // The physical StuntRampAssembly bridges the gap with a dedicated 3D launch ramp and landing deck.
    const isRampGap = (t: number) => {
      return !!rz && t >= launchT && t < touchdownT;
    };

    // -------------------------------------------------------------
    // 1. Road Surface Ribbon Geometry
    // -------------------------------------------------------------
    const roadPositions: number[] = [];
    const roadNormals: number[] = [];
    const roadUvs: number[] = [];
    const roadIndices: number[] = [];

    // -------------------------------------------------------------
    // 2. Dashed Yellow Centerline Geometry
    // -------------------------------------------------------------
    const centerPositions: number[] = [];
    const centerNormals: number[] = [];
    const centerIndices: number[] = [];

    // -------------------------------------------------------------
    // 3. Alternating Red & White Curbs Geometry
    // -------------------------------------------------------------
    const curbPositions: number[] = [];
    const curbNormals: number[] = [];
    const curbColors: number[] = [];
    const curbIndices: number[] = [];

    // -------------------------------------------------------------
    // 4. Physical Inner & Outer Crash Barriers (Guardrails)
    // -------------------------------------------------------------
    const barrierPositions: number[] = [];
    const barrierNormals: number[] = [];
    const barrierColors: number[] = [];
    const barrierIndices: number[] = [];

    let roadVertCount = 0;
    let centerVertCount = 0;
    let curbVertCount = 0;
    let barrierVertCount = 0;

    for (let i = 0; i < n; i++) {
      const f0 = frames[i];
      const nextIdx = (i + 1) % n;
      const f1 = frames[nextIdx];

      const inGap0 = isRampGap(f0.t);
      const inGap1 = isRampGap(f1.t);

      // Dash centerline: 2.5m dash on, 1.8m gap off
      const isCenterDashOn = Math.floor(f0.distance / 2.2) % 2 === 0;

      // Curbs color: alternating red (#FF1E27) and white (#FFFFFF) every 2.4 meters
      const isRedCurb = Math.floor(f0.distance / 2.4) % 2 === 0;
      const cr = isRedCurb ? 1.0 : 0.98;
      const cg = isRedCurb ? 0.12 : 0.98;
      const cb = isRedCurb ? 0.15 : 0.98;

      // Barrier color: yellow (#FFD600) & black (#111315) hazard stripes every 3m
      const isYellowBarrier = Math.floor(f0.distance / 3.0) % 2 === 0;
      const br = isYellowBarrier ? 1.0 : 0.12;
      const bg = isYellowBarrier ? 0.84 : 0.14;
      const bb = isYellowBarrier ? 0.0 : 0.16;

      // 1. ROAD (skip segment if in ramp gap)
      if (!inGap0 && !inGap1) {
        const vL0 = f0.position.clone().addScaledVector(f0.binormal, -halfWidth).addScaledVector(f0.normal, 0.01);
        const vR0 = f0.position.clone().addScaledVector(f0.binormal, halfWidth).addScaledVector(f0.normal, 0.01);
        const vL1 = f1.position.clone().addScaledVector(f1.binormal, -halfWidth).addScaledVector(f1.normal, 0.01);
        const vR1 = f1.position.clone().addScaledVector(f1.binormal, halfWidth).addScaledVector(f1.normal, 0.01);

        const vIdx = roadVertCount;
        roadPositions.push(
          vL0.x, vL0.y, vL0.z,
          vR0.x, vR0.y, vR0.z,
          vL1.x, vL1.y, vL1.z,
          vR1.x, vR1.y, vR1.z
        );

        roadNormals.push(
          f0.normal.x, f0.normal.y, f0.normal.z,
          f0.normal.x, f0.normal.y, f0.normal.z,
          f1.normal.x, f1.normal.y, f1.normal.z,
          f1.normal.x, f1.normal.y, f1.normal.z
        );

        const v0 = f0.distance / 8.0;
        const v1 = f1.distance / 8.0;
        roadUvs.push(0, v0, 1, v0, 0, v1, 1, v1);

        roadIndices.push(vIdx, vIdx + 1, vIdx + 2, vIdx + 1, vIdx + 3, vIdx + 2);
        roadVertCount += 4;

        // Centerline strip
        if (isCenterDashOn) {
          const cL0 = f0.position.clone().addScaledVector(f0.binormal, -0.2).addScaledVector(f0.normal, 0.02);
          const cR0 = f0.position.clone().addScaledVector(f0.binormal, 0.2).addScaledVector(f0.normal, 0.02);
          const cL1 = f1.position.clone().addScaledVector(f1.binormal, -0.2).addScaledVector(f1.normal, 0.02);
          const cR1 = f1.position.clone().addScaledVector(f1.binormal, 0.2).addScaledVector(f1.normal, 0.02);

          const cIdx = centerVertCount;
          centerPositions.push(
            cL0.x, cL0.y, cL0.z,
            cR0.x, cR0.y, cR0.z,
            cL1.x, cL1.y, cL1.z,
            cR1.x, cR1.y, cR1.z
          );
          centerNormals.push(
            f0.normal.x, f0.normal.y, f0.normal.z,
            f0.normal.x, f0.normal.y, f0.normal.z,
            f1.normal.x, f1.normal.y, f1.normal.z,
            f1.normal.x, f1.normal.y, f1.normal.z
          );
          centerIndices.push(cIdx, cIdx + 1, cIdx + 2, cIdx + 1, cIdx + 3, cIdx + 2);
          centerVertCount += 4;
        }
      }

      // 2. CURBS (Left & Right rumble strips)
      if (!inGap0 && !inGap1) {
        // Left Curb (from -totalCurb to -halfWidth)
        const cl_out0 = f0.position.clone().addScaledVector(f0.binormal, -totalCurb).addScaledVector(f0.normal, 0.035);
        const cl_in0 = f0.position.clone().addScaledVector(f0.binormal, -halfWidth).addScaledVector(f0.normal, 0.02);
        const cl_out1 = f1.position.clone().addScaledVector(f1.binormal, -totalCurb).addScaledVector(f1.normal, 0.035);
        const cl_in1 = f1.position.clone().addScaledVector(f1.binormal, -halfWidth).addScaledVector(f1.normal, 0.02);

        const curIdxL = curbVertCount;
        curbPositions.push(
          cl_out0.x, cl_out0.y, cl_out0.z,
          cl_in0.x, cl_in0.y, cl_in0.z,
          cl_out1.x, cl_out1.y, cl_out1.z,
          cl_in1.x, cl_in1.y, cl_in1.z
        );
        curbNormals.push(
          f0.normal.x, f0.normal.y, f0.normal.z,
          f0.normal.x, f0.normal.y, f0.normal.z,
          f1.normal.x, f1.normal.y, f1.normal.z,
          f1.normal.x, f1.normal.y, f1.normal.z
        );
        curbColors.push(cr, cg, cb, cr, cg, cb, cr, cg, cb, cr, cg, cb);
        curbIndices.push(curIdxL, curIdxL + 1, curIdxL + 2, curIdxL + 1, curIdxL + 3, curIdxL + 2);
        curbVertCount += 4;

        // Right Curb (from halfWidth to totalCurb)
        const cr_in0 = f0.position.clone().addScaledVector(f0.binormal, halfWidth).addScaledVector(f0.normal, 0.02);
        const cr_out0 = f0.position.clone().addScaledVector(f0.binormal, totalCurb).addScaledVector(f0.normal, 0.035);
        const cr_in1 = f1.position.clone().addScaledVector(f1.binormal, halfWidth).addScaledVector(f1.normal, 0.02);
        const cr_out1 = f1.position.clone().addScaledVector(f1.binormal, totalCurb).addScaledVector(f1.normal, 0.035);

        const curIdxR = curbVertCount;
        curbPositions.push(
          cr_in0.x, cr_in0.y, cr_in0.z,
          cr_out0.x, cr_out0.y, cr_out0.z,
          cr_in1.x, cr_in1.y, cr_in1.z,
          cr_out1.x, cr_out1.y, cr_out1.z
        );
        curbNormals.push(
          f0.normal.x, f0.normal.y, f0.normal.z,
          f0.normal.x, f0.normal.y, f0.normal.z,
          f1.normal.x, f1.normal.y, f1.normal.z,
          f1.normal.x, f1.normal.y, f1.normal.z
        );
        curbColors.push(cr, cg, cb, cr, cg, cb, cr, cg, cb, cr, cg, cb);
        curbIndices.push(curIdxR, curIdxR + 1, curIdxR + 2, curIdxR + 1, curIdxR + 3, curIdxR + 2);
        curbVertCount += 4;
      }

      // 3. BARRIERS (Crash Walls along outer curb edge)
      // Left Guardrail
      const wl_bot0 = f0.position.clone().addScaledVector(f0.binormal, -totalCurb).addScaledVector(f0.normal, 0.035);
      const wl_top0 = wl_bot0.clone().add(new THREE.Vector3(0, wallHeight, 0));
      const wl_bot1 = f1.position.clone().addScaledVector(f1.binormal, -totalCurb).addScaledVector(f1.normal, 0.035);
      const wl_top1 = wl_bot1.clone().add(new THREE.Vector3(0, wallHeight, 0));

      const bIdxL = barrierVertCount;
      barrierPositions.push(
        wl_bot0.x, wl_bot0.y, wl_bot0.z,
        wl_top0.x, wl_top0.y, wl_top0.z,
        wl_bot1.x, wl_bot1.y, wl_bot1.z,
        wl_top1.x, wl_top1.y, wl_top1.z
      );
      const nL0 = f0.binormal.clone();
      const nL1 = f1.binormal.clone();
      barrierNormals.push(
        nL0.x, nL0.y, nL0.z,
        nL0.x, nL0.y, nL0.z,
        nL1.x, nL1.y, nL1.z,
        nL1.x, nL1.y, nL1.z
      );
      barrierColors.push(br, bg, bb, br, bg, bb, br, bg, bb, br, bg, bb);
      barrierIndices.push(bIdxL, bIdxL + 2, bIdxL + 1, bIdxL + 1, bIdxL + 2, bIdxL + 3);
      barrierVertCount += 4;

      // Right Guardrail
      const wr_bot0 = f0.position.clone().addScaledVector(f0.binormal, totalCurb).addScaledVector(f0.normal, 0.035);
      const wr_top0 = wr_bot0.clone().add(new THREE.Vector3(0, wallHeight, 0));
      const wr_bot1 = f1.position.clone().addScaledVector(f1.binormal, totalCurb).addScaledVector(f1.normal, 0.035);
      const wr_top1 = wr_bot1.clone().add(new THREE.Vector3(0, wallHeight, 0));

      const bIdxR = barrierVertCount;
      barrierPositions.push(
        wr_bot0.x, wr_bot0.y, wr_bot0.z,
        wr_top0.x, wr_top0.y, wr_top0.z,
        wr_bot1.x, wr_bot1.y, wr_bot1.z,
        wr_top1.x, wr_top1.y, wr_top1.z
      );
      const nR0 = f0.binormal.clone().negate();
      const nR1 = f1.binormal.clone().negate();
      barrierNormals.push(
        nR0.x, nR0.y, nR0.z,
        nR0.x, nR0.y, nR0.z,
        nR1.x, nR1.y, nR1.z,
        nR1.x, nR1.y, nR1.z
      );
      barrierColors.push(br, bg, bb, br, bg, bb, br, bg, bb, br, bg, bb);
      barrierIndices.push(bIdxR, bIdxR + 1, bIdxR + 2, bIdxR + 1, bIdxR + 3, bIdxR + 2);
      barrierVertCount += 4;
    }

    // Road buffer geometry
    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPositions, 3));
    roadGeo.setAttribute('normal', new THREE.Float32BufferAttribute(roadNormals, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
    roadGeo.setIndex(roadIndices);

    // Centerline buffer geometry
    const centerGeo = new THREE.BufferGeometry();
    centerGeo.setAttribute('position', new THREE.Float32BufferAttribute(centerPositions, 3));
    centerGeo.setAttribute('normal', new THREE.Float32BufferAttribute(centerNormals, 3));
    centerGeo.setIndex(centerIndices);

    // Curbs buffer geometry
    const curbGeo = new THREE.BufferGeometry();
    curbGeo.setAttribute('position', new THREE.Float32BufferAttribute(curbPositions, 3));
    curbGeo.setAttribute('normal', new THREE.Float32BufferAttribute(curbNormals, 3));
    curbGeo.setAttribute('color', new THREE.Float32BufferAttribute(curbColors, 3));
    curbGeo.setIndex(curbIndices);

    // Barriers buffer geometry
    const barGeo = new THREE.BufferGeometry();
    barGeo.setAttribute('position', new THREE.Float32BufferAttribute(barrierPositions, 3));
    barGeo.setAttribute('normal', new THREE.Float32BufferAttribute(barrierNormals, 3));
    barGeo.setAttribute('color', new THREE.Float32BufferAttribute(barrierColors, 3));
    barGeo.setIndex(barrierIndices);

    // Checkered Finish Line Bar at t = 0
    const startFrame = frames[0];
    const finL = startFrame.position.clone().addScaledVector(startFrame.binormal, -halfWidth).addScaledVector(startFrame.normal, 0.025);
    const finR = startFrame.position.clone().addScaledVector(startFrame.binormal, halfWidth).addScaledVector(startFrame.normal, 0.025);
    const finL_fwd = finL.clone().addScaledVector(startFrame.tangent, 2.0);
    const finR_fwd = finR.clone().addScaledVector(startFrame.tangent, 2.0);

    const finGeo = new THREE.BufferGeometry();
    finGeo.setAttribute('position', new THREE.Float32BufferAttribute([
      finL.x, finL.y, finL.z,
      finR.x, finR.y, finR.z,
      finL_fwd.x, finL_fwd.y, finL_fwd.z,
      finR_fwd.x, finR_fwd.y, finR_fwd.z,
    ], 3));
    finGeo.setAttribute('normal', new THREE.Float32BufferAttribute([
      0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0
    ], 3));
    finGeo.setAttribute('uv', new THREE.Float32BufferAttribute([
      0, 0, 8, 0, 0, 1, 8, 1
    ], 2));
    finGeo.setIndex([0, 1, 2, 1, 3, 2]);

    return {
      roadGeometry: roadGeo,
      centerlineGeometry: centerGeo,
      curbsGeometry: curbGeo,
      barriersGeometry: barGeo,
      finishLineGeometry: finGeo,
    };
  }, [track, spline]);

  return (
    <group>
      {/* 1. Asphalt Road Deck */}
      <mesh geometry={roadGeometry} receiveShadow>
        <meshStandardMaterial
          color="#23262D"
          roughness={0.78}
          metalness={0.08}
        />
      </mesh>

      {/* 2. Dashed Yellow Centerline */}
      <mesh geometry={centerlineGeometry}>
        <meshBasicMaterial color="#FFD600" />
      </mesh>

      {/* 3. Red & White Rumble Curbs */}
      <mesh geometry={curbsGeometry} receiveShadow>
        <meshStandardMaterial
          vertexColors
          roughness={0.65}
          metalness={0.05}
        />
      </mesh>

      {/* 4. Yellow/Black Hazard Crash Barriers */}
      <mesh geometry={barriersGeometry} castShadow receiveShadow>
        <meshStandardMaterial
          vertexColors
          roughness={0.45}
          metalness={0.25}
        />
      </mesh>

      {/* 5. Checkered Finish Line Strip */}
      <mesh geometry={finishLineGeometry}>
        <meshBasicMaterial map={finishTexture} />
      </mesh>

      {/* 6. PHYSICAL 3D STUNT RAMP & LANDING DECK ASSEMBLY */}
      <StuntRampAssembly track={track} spline={spline} />
    </group>
  );
}

/**
 * High-visibility physical 3D launch ramp and landing deck assembly.
 * Prominently visible from afar with massive concrete support foundations,
 * yellow/black diagonal hazard foundation stripes, glowing neon boost chevron markings,
 * and an open aerial jump gap over a spectator water hazard pit.
 */
// Support follows the same sampled surface as kart physics; a full-height box
// would protrude through the sloping road and swallow approaching karts.
function RampFoundation({ spline, startT, endT, width }: {
  spline: TrackSpline; startT: number; endT: number; width: number;
}) {
  const geometry = useMemo(() => {
    const frames = spline.frames.filter((frame) => frame.t >= startT && frame.t <= endT);
    const shape = new THREE.Shape();
    shape.moveTo(frames[0].position.x, -0.3);
    for (const frame of frames) shape.lineTo(frame.position.x, frame.position.y - 0.16);
    shape.lineTo(frames[frames.length - 1].position.x, -0.3);
    shape.closePath();
    const result = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false, steps: 1 });
    result.translate(0, 0, 38 - width / 2);
    return result;
  }, [spline, startT, endT, width]);
  return <mesh geometry={geometry} castShadow receiveShadow>
    <meshStandardMaterial color="#2B303A" roughness={0.7} metalness={0.2} />
  </mesh>;
}

function StuntRampAssembly({ track, spline }: { track: TrackDefinition; spline: TrackSpline }) {
  const rz = track.rampZone;
  if (!rz) return null;

  const roadWidth = track.roadWidth; // 15.5m
  const halfW = roadWidth * 0.5;     // 7.75m
  const zCenter = rz.launchLipPos.z;

  // Geometry dimensions:
  // Launch Ramp: X from 26.0 (Y=0.02) to 4.0 (Y=3.6)
  // Landing Deck: X from -18.0 (Y=2.8) to -38.0 (Y=0.02)
  const rampStartX = rz.approachPos.x;
  const launchLipX = rz.launchLipPos.x;
  const launchLipY = rz.launchLipPos.y;

  const touchdownX = rz.touchdownPos.x;
  const touchdownY = rz.touchdownPos.y;
  const landingEndX = rz.runoffPos.x;

  // Chevron arrow data (4 large forward arrows on launch ramp deck)
  const chevronOffsets = [0.23, 0.43, 0.64, 0.84].map(t => THREE.MathUtils.lerp(rampStartX, launchLipX, t));

  return (
    <group>
      {/* ============================================================== */}
      {/* 1. PHYSICAL 3D LAUNCH RAMP STRUCTURE                           */}
      {/* ============================================================== */}
      <group>
        {/* A. Massive Concrete Foundation Bulkhead under Launch Ramp */}
        {/* Solid wedge under the inclined ramp */}
        <RampFoundation spline={spline} startT={rz.approachT} endT={rz.launchT} width={roadWidth + 3.2} />

        {/* B. Inclined Asphalt Launch Deck Slab */}
        {/* Rotated to match slope angle: dx = -22m, dy = 3.58m -> pitch = atan2(3.58, 22) ≈ 0.161 rad */}
        <group
          position={[(rampStartX + launchLipX) * 0.5, launchLipY * 0.5 + 0.08, zCenter]}
          rotation={[0, 0, -Math.atan2(launchLipY, rampStartX - launchLipX)]}
        >
          {/* Driving surface is the shared spline road ribbon. */}

          {/* Left & Right Red/White Ramp Curbs */}
          <mesh position={[0, 0.06, -halfW - 0.7]} receiveShadow>
            <boxGeometry args={[Math.hypot(rampStartX - launchLipX, launchLipY), 0.24, 1.4]} />
            <meshStandardMaterial color="#FF1E27" roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.06, halfW + 0.7]} receiveShadow>
            <boxGeometry args={[Math.hypot(rampStartX - launchLipX, launchLipY), 0.24, 1.4]} />
            <meshStandardMaterial color="#FF1E27" roughness={0.6} />
          </mesh>

          {/* Left & Right High Safety Barriers */}
          <mesh position={[0, 0.7, -halfW - 1.4]} castShadow>
            <boxGeometry args={[Math.hypot(rampStartX - launchLipX, launchLipY), 1.2, 0.35]} />
            <meshStandardMaterial color="#FFD600" roughness={0.4} metalness={0.3} />
          </mesh>
          <mesh position={[0, 0.7, halfW + 1.4]} castShadow>
            <boxGeometry args={[Math.hypot(rampStartX - launchLipX, launchLipY), 1.2, 0.35]} />
            <meshStandardMaterial color="#FFD600" roughness={0.4} metalness={0.3} />
          </mesh>
        </group>

        {/* C. Vertical Launch Lip Front Bulkhead (facing -X into the gap) */}
        <mesh position={[launchLipX, launchLipY * 0.5, zCenter]} castShadow receiveShadow>
          <boxGeometry args={[0.3, launchLipY, roadWidth + 3.2]} />
          <meshStandardMaterial color="#111316" roughness={0.8} />
        </mesh>
        {/* Warning Hazard Edge Strip along Lip */}
        <mesh position={[launchLipX - 0.05, launchLipY + 0.05, zCenter]}>
          <boxGeometry args={[0.4, 0.15, roadWidth + 0.2]} />
          <meshStandardMaterial color="#FF4D00" emissive="#FF4D00" emissiveIntensity={0.6} />
        </mesh>

        {/* D. Glowing Arcade Booster Chevrons on Launch Incline */}
        {chevronOffsets.map((cx, idx) => {
          const progress = (rampStartX - cx) / (rampStartX - launchLipX);
          const cy = progress * launchLipY + 0.22;
          return (
            <group key={idx} position={[cx, cy, zCenter]} rotation={[0, 0, -Math.atan2(launchLipY, rampStartX - launchLipX)]}>
              {/* Center Chevron Arrow (Electric Yellow with Blaze Orange Accent) */}
              <mesh rotation={[-Math.PI / 2, 0, -Math.PI / 2]}>
                <coneGeometry args={[1.6, 3.2, 3]} />
                <meshStandardMaterial
                  color="#FFD600"
                  emissive="#FF8800"
                  emissiveIntensity={0.85}
                  roughness={0.2}
                />
              </mesh>
              {/* Outer chevron outline */}
              <mesh position={[0, -0.01, 0]} rotation={[-Math.PI / 2, 0, -Math.PI / 2]}>
                <coneGeometry args={[2.0, 3.6, 3]} />
                <meshBasicMaterial color="#000000" />
              </mesh>
            </group>
          );
        })}
      </group>

      {/* ============================================================== */}
      {/* 2. RECESSED SPECTATOR LAGOON / HAZARD GAP (UNDERNEATH FLIGHT)   */}
      {/* ============================================================== */}
      <group position={[(launchLipX + touchdownX) * 0.5, -0.4, zCenter]}>
        {/* Turquoise Water Basin */}
        <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[Math.abs(launchLipX - touchdownX) + 6.0, roadWidth + 12.0]} />
          <meshStandardMaterial color="#00C2FF" roughness={0.15} metalness={0.6} />
        </mesh>
        {/* Concrete Canal Borders */}
        <mesh position={[0, 0.35, -halfW - 5.5]} castShadow>
          <boxGeometry args={[Math.abs(launchLipX - touchdownX) + 6.0, 0.7, 1.2]} />
          <meshStandardMaterial color="#333842" roughness={0.7} />
        </mesh>
        <mesh position={[0, 0.35, halfW + 5.5]} castShadow>
          <boxGeometry args={[Math.abs(launchLipX - touchdownX) + 6.0, 0.7, 1.2]} />
          <meshStandardMaterial color="#333842" roughness={0.7} />
        </mesh>
      </group>

      {/* ============================================================== */}
      {/* 3. PHYSICAL 3D LANDING DECK STRUCTURE                          */}
      {/* ============================================================== */}
      <group>
        {/* A. Massive Concrete Foundation Bulkhead under Landing Deck */}
        <RampFoundation spline={spline} startT={rz.touchdownT} endT={rz.endT} width={roadWidth + 3.2} />

        {/* B. Inclined Landing Deck Slab (slopes down to ground level) */}
        <group
          position={[(touchdownX + landingEndX) * 0.5, touchdownY * 0.5 + 0.08, zCenter]}
          rotation={[0, 0, Math.atan2(touchdownY, Math.abs(touchdownX - landingEndX))]}
        >
          {/* Driving surface is the shared spline road ribbon. */}

          {/* Touchdown Landing Guidance Stripes */}
          {[-4.0, 0, 4.0].map((lz, idx) => (
            <mesh key={idx} position={[0, 0.12, lz]} receiveShadow>
              <boxGeometry args={[Math.hypot(touchdownX - landingEndX, touchdownY) * 0.8, 0.04, 0.4]} />
              <meshBasicMaterial color="#FFD600" />
            </mesh>
          ))}

          {/* Left & Right Landing Rumble Curbs */}
          <mesh position={[0, 0.06, -halfW - 1.4]} receiveShadow>
            <boxGeometry args={[Math.hypot(touchdownX - landingEndX, touchdownY), 0.24, 1.5]} />
            <meshStandardMaterial color="#FF1E27" roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.06, halfW + 1.4]} receiveShadow>
            <boxGeometry args={[Math.hypot(touchdownX - landingEndX, touchdownY), 0.24, 1.5]} />
            <meshStandardMaterial color="#FF1E27" roughness={0.6} />
          </mesh>

          {/* Left & Right Elevated Landing Funnel Barriers */}
          <mesh position={[0, 0.7, -halfW - 2.2]} castShadow>
            <boxGeometry args={[Math.hypot(touchdownX - landingEndX, touchdownY), 1.2, 0.35]} />
            <meshStandardMaterial color="#FFD600" roughness={0.4} metalness={0.3} />
          </mesh>
          <mesh position={[0, 0.7, halfW + 2.2]} castShadow>
            <boxGeometry args={[Math.hypot(touchdownX - landingEndX, touchdownY), 1.2, 0.35]} />
            <meshStandardMaterial color="#FFD600" roughness={0.4} metalness={0.3} />
          </mesh>
        </group>

        {/* C. Vertical Landing Touchdown Bulkhead (facing +X into the gap) */}
        <mesh position={[touchdownX, touchdownY * 0.5, zCenter]} castShadow receiveShadow>
          <boxGeometry args={[0.3, touchdownY, roadWidth + 3.2]} />
          <meshStandardMaterial color="#111316" roughness={0.8} />
        </mesh>
      </group>
    </group>
  );
}
