import type { ObstacleEntity } from './types';

export const RADIUS = 0.7;
export const finishZ = -225;
export const checkpoints = [0, -50, -82, -135, -160];
export const splitBridge = (z: number) => z <= -172 && z > -203;
// The left beam is two tiles wide, the right bumper lane is four tiles wide.
export const bridgeGap = (x: number, z: number) => splitBridge(z) && x > -4.5 && x < 0;
export const bumperRadius = 1.15;
export const height = (z: number) => 2 + (Math.max(0, Math.min(160, -z)) * 6) / 160;
export function center(z: number) {
  const wave = (start: number, end: number, amplitude: number) => {
    const t = (-z - start) / (end - start);
    return t > 0 && t < 1 ? amplitude * Math.sin(2 * Math.PI * t) ** 3 : 0;
  };
  return wave(22, 50, 3) + wave(135, 159, 2.5);
}
export function halfWidth(z: number) {
  if (z < -22 && z > -49) return 2.35;
  if (z < -135 && z > -156) return 3.2;
  if (z <= -160 && z > -212) return 9;
  return 5.6;
}
export const gap = (z: number) => z < -89 && z > -106;
export const hasRails = (z: number) => z >= -20 || (z < -52 && z > -80);
export const obstacles: ObstacleEntity[] = [
  ...[-56, -63, -70, -77].map((z, i) => ({ kind: 'pendulum' as const, x: 0, z, phase: i * 1.7 })),
  ...[-88, -98].map((z) => ({ kind: 'mushroom' as const, x: 0, z, phase: 0 })),
  ...[
    [5.6, -175],
    [2.3, -185],
    [5.6, -195],
  ].map(([x, z]) => ({ kind: 'bumper' as const, x, z, phase: 0 })),
  { kind: 'sweeper', x: 0, z: -122, phase: 0 },
];
export const hammerAngle = (t: number, phase: number) => Math.sin(t * 1.8 + phase) * 1.05;
export const armAngle = (t: number, index: number) => t * 1.6 + (index * 2 * Math.PI) / 3;
export function surface(x: number, z: number) {
  if (obstacles.some((o) => o.kind === 'mushroom' && Math.hypot(x - o.x, z - o.z) <= 2.7))
    return height(z) + 0.28;
  return z <= 5 && z >= finishZ - 5 && !gap(z) && !bridgeGap(x, z) && Math.abs(x - center(z)) <= halfWidth(z)
    ? height(z)
    : -Infinity;
}
