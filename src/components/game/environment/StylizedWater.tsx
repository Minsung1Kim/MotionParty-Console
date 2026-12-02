'use client';

import React, { useRef, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { VISUAL_THEME } from '@/theme/visualTheme';

export interface StylizedWaterProps {
  size?: [number, number];
  position?: [number, number, number];
  rotation?: [number, number, number];
  shallowColor?: string;
  deepColor?: string;
  foamColor?: string;
  shoreRadius?: number;
  waveScale?: number;
  opacity?: number;
  depthRange?: [number,number];
}

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uWaveScale;
  varying vec2 vUv;
  varying vec3 vWorldPosition;

  void main() {
    vUv = uv;
    vec3 pos = position;
    // Gentle undulating surface waves
    float wave = sin(pos.x * 0.06 * uWaveScale + uTime * 1.1) * cos(pos.y * 0.06 * uWaveScale + uTime * 0.85) * 0.15;
    pos.z += wave;

    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    vWorldPosition = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uTime;
  uniform vec3 uShallowColor;
  uniform vec3 uDeepColor;
  uniform vec3 uFoamColor;
  uniform float uShoreRadius;
  uniform float uOpacity;
  uniform vec2 uDepthRange;
  varying vec2 vUv;
  varying vec3 vWorldPosition;

  // Simple procedural cellular caustic noise
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float cellularNoise(vec2 uv) {
    vec2 p = floor(uv);
    vec2 f = fract(uv);
    float minDist = 1.0;
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2 neighbor = vec2(float(x), float(y));
        vec2 point = vec2(hash(p + neighbor), hash(p + neighbor + vec2(13.5, 47.1)));
        vec2 diff = neighbor + point - f;
        minDist = min(minDist, length(diff));
      }
    }
    return minDist;
  }

  void main() {
    // 1. Dual-Frequency Scrolling Ripple Waves
    vec2 uvScroll1 = vUv * 32.0 + vec2(uTime * 0.04, uTime * 0.03);
    vec2 uvScroll2 = vUv * 48.0 - vec2(uTime * 0.03, -uTime * 0.05);

    float ripple1 = sin(uvScroll1.x * 3.1415 + sin(uvScroll1.y * 2.0));
    float ripple2 = cos(uvScroll2.y * 3.1415 + cos(uvScroll2.x * 2.0));
    float ripple = (ripple1 + ripple2) * 0.5;

    // 2. Base Water Gradient (Shallow to Deep)
    float depthFactor = clamp(0.5 + 0.5 * sin(vUv.x * 4.0 + vUv.y * 4.0 + ripple * 0.3), 0.0, 1.0);
    if(uDepthRange.y > uDepthRange.x) depthFactor = smoothstep(uDepthRange.x,uDepthRange.y,vWorldPosition.z);
    vec3 baseColor = mix(uShallowColor, uDeepColor, depthFactor);

    // 3. Cellular Caustic Sparkle Highlights (HDR Bloom Trigger > 1.1)
    float cNoise = cellularNoise(vUv * 64.0 + vec2(uTime * 0.05, uTime * 0.02));
    float caustic = smoothstep(0.12, 0.02, cNoise);
    vec3 causticColor = vec3(1.3, 1.45, 1.5) * caustic * (uDepthRange.y > uDepthRange.x ? 0.12 : 0.45);

    vec3 finalColor = baseColor + causticColor;

    // 4. Shoreline Foam Ring (when shoreRadius > 0)
    if (uShoreRadius > 0.0) {
      float distFromCenter = length(vWorldPosition.xz);
      float distToShore = abs(distFromCenter - uShoreRadius);
      float foamWave = sin(uTime * 2.0 + distFromCenter * 0.5) * 0.5 + 0.5;
      float foam = smoothstep(2.5, 0.2, distToShore) * (0.6 + 0.4 * foamWave);
      finalColor = mix(finalColor, uFoamColor * 1.25, foam);
    }

    gl_FragColor = vec4(finalColor, uOpacity);
  }
`;

export function StylizedWater({
  size = [600, 600],
  position = [0, -1.2, 0],
  rotation = [-Math.PI / 2, 0, 0],
  shallowColor = VISUAL_THEME.waterShallow,
  deepColor = VISUAL_THEME.waterDeep,
  foamColor = VISUAL_THEME.waterFoam,
  shoreRadius = 0,
  waveScale = 1.0,
  opacity = 0.92,
  depthRange = [0,0],
}: StylizedWaterProps) {
  const materialRef = useRef<THREE.ShaderMaterial>(null);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uDepthRange: { value: new THREE.Vector2(...depthRange) },
      uWaveScale: { value: waveScale },
      uShallowColor: { value: new THREE.Color(shallowColor) },
      uDeepColor: { value: new THREE.Color(deepColor) },
      uFoamColor: { value: new THREE.Color(foamColor) },
      uShoreRadius: { value: shoreRadius },
      uOpacity: { value: opacity },
    }),
    [shallowColor, deepColor, foamColor, shoreRadius, waveScale, opacity, depthRange[0], depthRange[1]]
  );

  // 60Hz Shader Clock Integration strictly inside mutable ref
  useFrame((_, delta) => {
    if (materialRef.current) {
      materialRef.current.uniforms.uTime.value += delta;
    }
  });

  return (
    <mesh position={position} rotation={rotation} receiveShadow>
      <planeGeometry args={[size[0], size[1], 48, 48]} />
      <shaderMaterial
        ref={materialRef}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        uniforms={uniforms}
        transparent={true}
        depthWrite={false}
      />
    </mesh>
  );
}
