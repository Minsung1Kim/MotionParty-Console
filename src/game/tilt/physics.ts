import {
  armAngle,
  bumperRadius,
  finishZ,
  center,
  checkpoints,
  hammerAngle,
  hasRails,
  height,
  halfWidth,
  obstacles,
  RADIUS,
  surface,
} from './course';
import type { MarbleState, TiltInput, TiltGauntletSnapshot } from './types';

export type TiltCue = 'hop' | 'bonk' | 'bounce' | 'checkpoint' | 'win';
export const clampTilt = (n: number) => Math.min(1, Math.max(-1, n));
// Two degrees of hand tremor stay neutral. At 36 degrees the tray reaches 80% of touch input.
export function gyroTilt(degrees: number) {
  return Math.sign(degrees) * 0.8 * clampTilt(Math.max(0, Math.abs(degrees) - 2) / 34);
}
export const neutral: TiltInput = { tiltX: 0, tiltZ: 0, hop: false };
export function botInput(m: MarbleState, time: number): TiltInput {
  const ahead = m.z - 3;
  let target = center(ahead);
  if (m.z < -160 && m.z > -206) {
    // Commit before the deck forks so a respawn always has room to choose a branch.
    target = m.x < -1 ? -6.75 : 4.5;
  }
  const hammer = obstacles.find((o) => o.kind === 'pendulum' && o.z < m.z && o.z > m.z - 6);
  if (hammer) target = Math.sin(hammerAngle(time + 0.4, hammer.phase)) > 0 ? -2.8 : 2.8;
  const speed = (m.z < -22 && m.z > -50) || m.z < -135 ? 6 : 10;
  return {
    tiltX: clampTilt((target - m.x) * 0.9 - m.vx * 0.45),
    tiltZ: clampTilt((-speed - m.vz) * 0.65),
    hop: m.z < -116 && m.z > -121,
  };
}
function stepMarble(m: MarbleState, input: TiltInput, time: number, dt: number, cue: (k: TiltCue) => void) {
  if (m.finished) return;
  if (m.respawn > 0) {
    m.respawn = Math.max(0, m.respawn - dt);
    if (!m.respawn) {
      m.z = checkpoints[m.checkpoint];
      m.x = center(m.z);
      m.y = height(m.z) + RADIUS;
      m.vx = m.vy = m.vz = 0;
      m.isGrounded = true;
    }
    return;
  }
  if (input.hop && m.isGrounded && time >= m.nextHop) {
    m.vy = 9.5;
    m.nextHop = time + 1.2;
    m.isGrounded = false;
    cue('hop');
  }
  const drag = Math.exp(-(m.isGrounded ? 1.55 : 0.35) * dt);
  m.vx = (m.vx + 24 * input.tiltX * dt) * drag;
  m.vz = (m.vz + 24 * input.tiltZ * dt) * drag;
  const oldBottom = m.y - RADIUS;
  m.x += m.vx * dt;
  m.z += m.vz * dt;
  m.vy -= 28 * dt;
  m.y += m.vy * dt;
  const floor = surface(m.x, m.z);
  m.isGrounded = false;
  if (m.y - RADIUS <= floor && oldBottom >= floor - 0.4 && m.vy <= 0) {
    m.y = floor + RADIUS;
    m.vy = 0;
    m.isGrounded = true;
  }
  if (hasRails(m.z) && m.z < 5 && m.y > height(m.z) && m.y < height(m.z) + 1.5) {
    const limit = halfWidth(m.z) - RADIUS;
    if (Math.abs(m.x) > limit && Math.abs(m.x) < limit + 1) {
      m.x = Math.sign(m.x) * limit;
      m.vx = -m.vx * 0.45;
    }
  }
  for (const o of obstacles) {
    if (Math.abs(o.z - m.z) > 6) continue;
    if (o.kind === 'mushroom' && m.isGrounded && Math.hypot(m.x - o.x, m.z - o.z) < 2.7) {
      m.vy = 16.5;
      m.isGrounded = false;
      cue('bounce');
    }
    if (o.kind === 'bumper' && Math.abs(m.y - height(o.z) - 0.8) < 1.35) {
      const dx = m.x - o.x,
        dz = m.z - o.z,
        distance = Math.hypot(dx, dz);
      if (distance < bumperRadius + RADIUS) {
        const nx = distance ? dx / distance : 0,
          nz = distance ? dz / distance : 1;
        m.x = o.x + nx * (bumperRadius + RADIUS);
        m.z = o.z + nz * (bumperRadius + RADIUS);
        const incoming = m.vx * nx + m.vz * nz;
        if (incoming < 0) {
          m.vx -= 1.55 * incoming * nx;
          m.vz -= 1.55 * incoming * nz;
          if (time >= m.nextHit) {
            cue('bonk');
            m.nextHit = time + 0.25;
          }
        }
      }
    }
    if (time < m.nextHit) continue;
    if (o.kind === 'pendulum') {
      const a = hammerAngle(time, o.phase),
        x = 5 * Math.sin(a),
        y = height(o.z) + 5.9 - 5 * Math.cos(a);
      const radialGap = Math.max(0, Math.hypot(m.x - x, m.y - y) - 1);
      const axialGap = Math.max(0, Math.abs(m.z - o.z) - 0.825);
      if (Math.hypot(radialGap, axialGap) < RADIUS) {
        m.vx += Math.sign(Math.cos(time * 1.8 + o.phase)) * 8;
        m.vy = 4;
        m.nextHit = time + 0.55;
        cue('bonk');
      }
    }
    if (o.kind === 'sweeper' && Math.abs(m.y - height(o.z) - 0.8) < 1) {
      for (let i = 0; i < 3; i++) {
        const a = armAngle(time, i),
          dx = Math.cos(a),
          dz = -Math.sin(a);
        const along = Math.max(0, Math.min(4.7, (m.x - o.x) * dx + (m.z - o.z) * dz));
        if (Math.hypot(m.x - o.x - along * dx, m.z - o.z - along * dz) < 1) {
          m.vx += dz * 8;
          m.vz -= dx * 8;
          m.vy = 3;
          m.nextHit = time + 0.55;
          cue('bonk');
          break;
        }
      }
    }
  }
  m.rotX += (m.vz * dt) / RADIUS;
  m.rotZ -= (m.vx * dt) / RADIUS;
  if (m.y < -12) {
    m.respawn = 1.2;
    return;
  }
  if (Number.isFinite(floor) && m.y >= floor && m.z <= checkpoints[m.checkpoint + 1]) {
    m.checkpoint++;
    cue('checkpoint');
  }
  if (
    m.checkpoint === checkpoints.length - 1 &&
    Math.hypot(m.x, m.z - finishZ) < 2.4 &&
    Math.abs(m.y - height(finishZ)) < 3
  ) {
    m.finished = true;
    m.finishTime = time;
    m.vx = m.vz = m.vy = 0;
    cue('win');
  }
}
export function tickRace(
  r: TiltGauntletSnapshot,
  inputs: Record<string, TiltInput>,
  dt: number,
  cue: (k: TiltCue) => void = () => {},
) {
  if (r.stage === 'countdown') {
    r.countdown = Math.max(0, r.countdown - dt);
    if (!r.countdown) r.stage = 'racing';
    return;
  }
  if (r.stage !== 'racing') return;
  r.elapsed += dt;
  for (const m of r.marbles) {
    const input = m.isBot ? botInput(m, r.elapsed) : (inputs[m.id] ?? neutral);
    stepMarble(m, input, r.elapsed, dt, cue);
    if (inputs[m.id]) inputs[m.id].hop = false;
  }
  const order = [...r.marbles].sort(
    (a, b) =>
      Number(b.finished) - Number(a.finished) ||
      a.finishTime - b.finishTime ||
      b.checkpoint - a.checkpoint ||
      a.z - b.z,
  );
  order.forEach((m, i) => (m.rank = i + 1));
  if (
    order.every((m) => m.finished) ||
    r.elapsed >= 180 ||
    (order[0]?.finished && r.elapsed - order[0].finishTime >= 30)
  )
    r.stage = 'podium';
}
