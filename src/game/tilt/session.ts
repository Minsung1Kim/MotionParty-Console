import type { PlayerData } from '@/lib/types';
import { height, RADIUS } from './course';
import type { TiltSession, TiltGauntletSnapshot } from './types';

export function createTiltSession(revision: number, players: PlayerData[]): TiltSession {
  return { revision, stage: 'lobby', racers: players.filter((p) => p.connected).slice(0, 8) };
}
export const botId = (index: number) => 'tilt-cpu-' + index;
export function startTilt(session: TiltSession, bots: boolean) {
  if (session.stage !== 'lobby') return false;
  session.racers = session.racers.filter((p) => p.connected);
  if (!session.racers.length) return false;
  const colors = ['#FF4D00', '#00C2FF', '#FFD600', '#FF1493'];
  while (bots && session.racers.length < 4) {
    const i = session.racers.length;
    session.racers.push({
      id: botId(i),
      number: i + 1,
      name: 'CPU ' + (i + 1),
      color: colors[i],
      colorName: 'CPU',
      connected: true,
    });
  }
  session.stage = 'countdown';
  return true;
}
export function createRace(s: TiltSession): TiltGauntletSnapshot {
  return {
    revision: s.revision,
    stage: s.stage,
    elapsed: 0,
    countdown: 3,
    marbles: s.racers.map((p, i) => {
      const z = Math.floor(i / 4) * 1.6;
      return {
        id: p.id,
        x: ((i % 4) - 1.5) * 1.65,
        y: height(z) + RADIUS,
        z,
        vx: 0,
        vy: 0,
        vz: 0,
        rotX: 0,
        rotZ: 0,
        isGrounded: true,
        checkpoint: 0,
        finished: false,
        finishTime: 0,
        rank: i + 1,
        isBot: p.id.startsWith('tilt-cpu-'),
        nextHop: 0,
        nextHit: 0,
        respawn: 0,
      };
    }),
  };
}

// Copy the fixed-step state before handing it to the transport or a slower HUD.
export function snapshotRace(race: TiltGauntletSnapshot): TiltGauntletSnapshot {
  const round = (v: number) => Math.round(v * 100) / 100;
  return {
    ...race,
    elapsed: round(race.elapsed),
    countdown: round(race.countdown),
    marbles: race.marbles.map((m) => ({
      ...m,
      x: round(m.x),
      y: round(m.y),
      z: round(m.z),
      vx: round(m.vx),
      vy: round(m.vy),
      vz: round(m.vz),
      rotX: round(m.rotX),
      rotZ: round(m.rotZ),
      respawn: round(m.respawn),
      finishTime: round(m.finishTime),
      nextHit: round(m.nextHit),
      nextHop: round(m.nextHop),
    })),
  };
}
