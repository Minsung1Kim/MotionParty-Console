import { TrackSpline } from '@/game/drift/TrackSpline';

/**
 * MotionParty: Modular Map & Asset Framework
 * Provides deterministic PRNG seeding, quality tiers, and level generation primitives.
 */

export type QualityTier = 'desktop' | 'mobile';

export type MapTheme = 'coastal_grand_prix' | 'sky_colosseum' | 'plaza';

export interface LightingPreset {
  ambientColor: string;
  ambientIntensity: number;
  sunColor: string;
  sunIntensity: number;
  sunPosition: [number, number, number];
  skyColor: string;
  groundColor: string;
  fogColor?: string;
  fogNear?: number;
  fogFar?: number;
}

export function getDistToTrackCenterline(spline: TrackSpline, x: number, z: number): number {
  return spline.getSurfaceAt(x, z).distToCenter;
}
export function isClearOfTrack(spline: TrackSpline, x: number, z: number, propRadius = 2, extraClearance = 6): boolean {
  return getDistToTrackCenterline(spline, x, z) >= spline.roadWidth / 2 + propRadius + extraClearance;
}

/**
 * Deterministic Mulberry32 32-bit PRNG
 * Produces identical pseudo-random numbers on TV and mobile screens for any given seed.
 */
export function createPRNG(seed: number) {
  let s = Math.floor(seed) >>> 0;
  if (s === 0) s = 1337;

  function next(): number {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  return {
    /** Returns float in [0, 1) */
    random: next,
    /** Returns float in [min, max) */
    range(min: number, max: number): number {
      return min + next() * (max - min);
    },
    /** Returns integer in [min, max] */
    intRange(min: number, max: number): number {
      return Math.floor(min + next() * (max - min + 1));
    },
    /** Returns random angle in [0, 2π) */
    angle(): number {
      return next() * Math.PI * 2;
    },
    /** Chooses random element from array */
    choice<T>(items: readonly T[]): T {
      return items[Math.floor(next() * items.length)];
    },
    /** Random boolean with given probability */
    chance(prob: number = 0.5): boolean {
      return next() < prob;
    },
  };
}

export const COASTAL_LIGHTING: LightingPreset = {
  ambientColor: '#90E0EF',
  ambientIntensity: 0.85,
  sunColor: '#FFFDF0',
  sunIntensity: 2.1,
  sunPosition: [65, 90, 50],
  skyColor: '#BEE9E8',
  groundColor: '#74C660',
  fogColor: '#A2D2FF',
  fogNear: 140,
  fogFar: 360,
};

export const SKY_COLOSSEUM_LIGHTING: LightingPreset = {
  ambientColor: '#90E0EF',
  ambientIntensity: 1.0,
  sunColor: '#FFFDF0',
  sunIntensity: 2.3,
  sunPosition: [45, 95, 45],
  skyColor: '#72DDF7',
  groundColor: '#0077B6',
  fogColor: '#72DDF7',
  fogNear: 160,
  fogFar: 420,
};
