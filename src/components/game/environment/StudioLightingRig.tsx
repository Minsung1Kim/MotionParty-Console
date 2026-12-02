'use client';

import React from 'react';
import { Environment, ContactShadows, Sky } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import { QualityTier } from '@/lib/mapFramework';
import { ATMOSPHERE_PRESETS, AtmospherePresetKey, VISUAL_THEME } from '@/theme/visualTheme';

export interface StudioLightingRigProps {
  preset?: AtmospherePresetKey;
  qualityTier?: QualityTier;
  enablePostprocessing?: boolean;
}

/**
 * StudioLightingRig: Centralized AAA studio PBR lighting, calibrated atmosphere,
 * soft contact shadows, and selective desktop HDR bloom & vignette postprocessing.
 */
export function StudioLightingRig({
  preset = 'coastal',
  qualityTier = 'desktop',
  enablePostprocessing = true,
}: StudioLightingRigProps) {
  const theme = ATMOSPHERE_PRESETS[preset] || ATMOSPHERE_PRESETS.coastal;
  const isDesktop = qualityTier === 'desktop';

  return (
    <>
      {/* 0. Studio Background Sky Fill */}
      <color attach="background" args={[theme.skyColor]} />

      {/* 1. Environment Map Fill (Zero Background Artifacts) */}
      <Environment preset={theme.envPreset} background={false} />

      {/* 2. Ambient & Sky Hemisphere Bounce */}
      <ambientLight color={theme.ambientColor} intensity={theme.ambientIntensity} />
      <hemisphereLight
        args={[theme.hemiSkyColor, theme.hemiGroundColor, theme.hemiIntensity]}
      />

      {/* 3. Shadow-Casting Directional Sun */}
      <directionalLight
        position={theme.sunPosition}
        color={theme.sunColor}
        intensity={theme.sunIntensity}
        castShadow
        shadow-mapSize-width={isDesktop ? 2048 : 1024}
        shadow-mapSize-height={isDesktop ? 2048 : 1024}
        shadow-bias={-0.0003}
        shadow-normalBias={0.02}
        shadow-camera-near={10}
        shadow-camera-far={260}
        shadow-camera-left={-75}
        shadow-camera-right={75}
        shadow-camera-top={75}
        shadow-camera-bottom={-75}
      />

      {/* 4. Soft Ground Contact Shadows */}
      <ContactShadows
        position={[0, 0.02, 0]}
        opacity={VISUAL_THEME.contactShadow.opacity}
        scale={VISUAL_THEME.contactShadow.scale}
        blur={VISUAL_THEME.contactShadow.blur}
        far={VISUAL_THEME.contactShadow.far}
        resolution={isDesktop ? VISUAL_THEME.contactShadow.resolution : 256}
        color={VISUAL_THEME.contactShadow.color}
      />

      {/* 5. Calibrated Atmosphere Sky & Distance Fog */}
      <Sky
        sunPosition={theme.sunPosition}
        turbidity={0.3}
        rayleigh={0.5}
      />
      <fog attach="fog" args={[theme.fogColor, theme.fogNear, theme.fogFar]} />

      {/* 6. Selective Desktop Postprocessing (Bloom for HDR Emissive Strips + Vignette) */}
      {isDesktop && enablePostprocessing && (
        <EffectComposer multisampling={4}>
          <Bloom
            luminanceThreshold={1.1}
            mipmapBlur
            intensity={0.45}
          />
          <Vignette offset={0.18} darkness={0.32} />
        </EffectComposer>
      )}
    </>
  );
}
