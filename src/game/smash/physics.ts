import { awardPoint, opposite, placeServe, receivingPlayer, side } from './session';
import type {
  SmashAction,
  SmashCourtSnapshot as Court,
  Swing,
  Team,
  TennisPlayerState as Player,
} from './types';

export const BASELINE = 11.885,
  SERVICE_LINE = 6.4,
  NET_POST = 5.95;
export const halfWidth = (count: number) => (count > 2 ? 5.485 : 4.115);
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
export const netHeight = (x: number) => 1.05 + 0.1 * Math.min(1, Math.abs(x) / NET_POST);
type Random = () => number;

function point(s: Court, winner: Team, call: string) {
  awardPoint(s, winner);
  s.call = call;
  s.stage = 'point_scored';
  s.until = s.clock + 1.45;
  s.serviceAttempt = 1;
}
function fault(s: Court, letServe = false) {
  if (!letServe && s.serviceAttempt === 2) {
    point(s, opposite(s.score.server), 'DOUBLE FAULT');
    return;
  }
  if (!letServe) s.serviceAttempt = 2;
  s.stage = 'point_scored';
  s.call = letServe ? 'LET · REPLAY SERVE' : 'FAULT';
  s.until = s.clock + 1.15;
}
function toss(s: Court, p: Player) {
  if (s.stage !== 'serve' || !p.isServing || s.tossed) return;
  s.tossed = true;
  s.ball.vy = 8.6;
  s.call = 'TOSS';
  p.racketPose = 'serve';
  p.swingAt = s.clock;
}
function hit(s: Court, p: Player, swing: Swing, random: Random) {
  const serve = s.stage === 'serve';
  if (!serve && s.stage !== 'rally') return;
  const b = s.ball,
    sign = side(p.team),
    reach = p.diveUntil > s.clock ? 3.5 : 2.05;
  if (serve) {
    if (!p.isServing || !s.tossed || b.y < 1.4) return;
  } else {
    if (
      !b.lastHitterId ||
      s.players.find((q) => q.id === b.lastHitterId)?.team === p.team ||
      b.z * sign < 0.2
    )
      return;
    if (s.rally === 1 && receivingPlayer(s) !== p) return;
    if (s.serveFlight || Math.hypot(b.x - p.x, b.z - p.z) > reach || b.y > 3.3 || b.y < 0.18) return;
  }
  if (p.isBot) {
    p.racketPose = swing.stroke;
    p.swingAt = s.clock;
  }
  p.pendingSwing = undefined;
  const power = clamp(swing.power, 0.3, 1);
  // Early contact is in front of the body. Later contact straightens the shot along the line.
  const timing = clamp(((p.z - b.z) * sign) / reach, -1, 1);
  const cross = Math.sign(b.x || sign);
  const depth = serve ? SERVICE_LINE - 0.9 : BASELINE - 1.5;
  const distance = Math.abs(b.z + sign * depth);
  const sideline = halfWidth(s.players.length) - 0.45;
  const placement = -cross * timing * sideline * 1.3;
  const error = p.isBot ? (s.botChoice - 0.5) * 1.25 : 0;
  const maxAngle = (32 * Math.PI) / 180;
  const angle = clamp(Math.atan2(placement + error - b.x, distance), -maxAngle, maxAngle);
  const aimX = serve
    ? -sign * (s.pointNumber % 2 ? -1 : 1) * (1.9 + power * 0.65)
    : b.x + Math.tan(angle) * distance;
  const dx = aimX - b.x,
    dz = -sign * depth - b.z;
  const peak = serve ? clamp(1 - Math.abs(b.vy) / 8, 0, 1) : 0;
  const speed = serve ? 17 + power * 10 + peak * 24 : 13 + power * 10 + (swing.spin === 'flat' ? 2 : 0);
  const flight = Math.hypot(dx, dz) / speed;
  // Compensate moderate drag over the flight; spin modifies the actual path after contact.
  b.vx = (dx / flight) * 1.025;
  b.vz = (dz / flight) * 1.025;
  const dip = swing.spin === 'topspin' ? 4 : swing.spin === 'slice' ? -3 : 0;
  b.vy = (0.08 - b.y) / flight + (18 + dip) * flight * 0.5;
  b.spin = { x: -sign * dip, y: 0, z: 0 };
  b.bounces = 0;
  b.lastHitterId = p.id;
  if (serve) s.speed = Math.round(Math.hypot(b.vx, b.vy, b.vz) * 3.6);
  s.shotSpin = swing.spin;
  s.stage = 'rally';
  s.serveFlight = serve;
  s.tossed = false;
  s.letCord = false;
  s.rally++;
  s.contactSerial++;
  s.call = serve
    ? peak > 0.82
      ? 'POWER SERVE'
      : 'SERVE'
    : swing.spin === 'flat'
      ? 'FLAT DRIVE'
      : swing.spin.toUpperCase();
  s.botReactAt = s.clock + 0.16 + random() * 0.22;
  s.botChoice = random();
}
export function applyAction(s: Court, a: SmashAction, random: Random = Math.random) {
  if (a.revision !== s.revision) return;
  const p = s.players.find((p) => p.id === a.id);
  if (!p || p.isBot) return;
  if (a.kind === 'toss') toss(s, p);
  if (a.kind === 'swing' && a.swing && (s.stage === 'rally' || s.stage === 'serve')) {
    if (s.clock - p.swingAt < 0.22 && p.racketPose !== 'serve') return;
    p.racketPose = a.swing.stroke;
    p.swingAt = s.clock;
    if (s.stage === 'rally') p.pendingSwing = { swing: a.swing, contactSerial: s.contactSerial };
    hit(s, p, a.swing, random);
  }
  if (a.kind === 'dive' && s.stage === 'rally' && s.clock >= p.nextDive) {
    p.diveUntil = s.clock + 0.5;
    p.nextDive = s.clock + 1.5;
  }
}
function stepFlight(s: Court, dt: number) {
  const b = s.ball,
    last = s.players.find((p) => p.id === b.lastHitterId)!;
  const oldZ = b.z,
    drag = Math.exp(-0.06 * dt);
  b.vx *= drag;
  b.vz *= drag;
  // Magnus force is proportional to spin crossed with velocity.
  b.vy += (-18 - b.spin.x * b.vz * 0.05) * dt;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.z += b.vz * dt;
  if (oldZ * b.z <= 0 && Math.abs(b.x) <= NET_POST && b.y <= netHeight(b.x) + 0.08 && !s.letCord) {
    s.call = 'NET CORD';
    s.letCord = true;
    if (b.y >= netHeight(b.x) - 0.12) {
      b.vz *= 0.62;
      b.vy = Math.abs(b.vy) * 0.38 + 0.9;
    } else {
      b.z = Math.sign(oldZ) * 0.15;
      b.vz *= -0.1;
      b.vx *= 0.3;
      b.vy = -1.4;
    }
  }
  if (b.y > 0.085 || b.vy >= 0) return;
  b.y = 0.085;
  s.mark = { x: b.x, y: 0.015, z: b.z };
  s.bounceSerial++;
  if (b.bounces >= 1) {
    point(s, last.team, 'SECOND BOUNCE');
    return;
  }
  const onOtherSide = b.z * side(last.team) < 0;
  if (s.serveFlight) {
    const diagonal = b.x * side(last.team) * (s.pointNumber % 2 ? -1 : 1) <= 0.04;
    if (!onOtherSide || !diagonal || Math.abs(b.x) > 4.115 || Math.abs(b.z) > SERVICE_LINE) {
      fault(s);
      return;
    }
    if (s.letCord) {
      fault(s, true);
      return;
    }
    s.serveFlight = false;
    s.call = 'IN';
  } else if (!onOtherSide || Math.abs(b.x) > halfWidth(s.players.length) || Math.abs(b.z) > BASELINE) {
    point(s, opposite(last.team), onOtherSide ? 'OUT!' : 'NET');
    return;
  } else s.call = 'IN';
  b.bounces++;
  b.vy = -b.vy * (s.shotSpin === 'slice' ? 0.52 : s.shotSpin === 'topspin' ? 0.81 : 0.72);
  const skid = s.shotSpin === 'slice' ? 0.95 : s.shotSpin === 'topspin' ? 1.06 : 0.88;
  b.vx *= skid;
  b.vz *= skid;
  b.spin.x *= 0.45;
}
function footwork(s: Court, dt: number, random: Random) {
  const b = s.ball,
    attacker = s.players.find((p) => p.id === b.lastHitterId)!;
  const defenders = s.players.filter((p) => p.team !== attacker.team);
  const receiver = s.rally === 1 ? receivingPlayer(s) : undefined;
  const arrival = clamp((b.y - 0.8) / Math.max(1, -b.vy), 0, 0.22);
  const aheadX = clamp(b.x + b.vx * arrival, -7, 7);
  const closest =
    receiver ??
    defenders.reduce((best, p) =>
      Math.hypot(p.x - aheadX, p.z - b.z) < Math.hypot(best.x - aheadX, best.z - b.z) ? p : best,
    );
  for (const p of s.players) {
    const sign = side(p.team),
      chasing = p === closest;
    const front = s.players.length === 4 && !p.isServing && p !== closest;
    p.targetPos.x = chasing ? aheadX : (front ? -1 : 1) * sign * (s.players.length === 4 ? 2.3 : 0.6);
    p.targetPos.z =
      sign * (chasing ? clamp(b.z * sign + Math.abs(b.vz) * 0.11, 4.5, 12.5) : front ? 4.6 : 10.5);
    const dx = p.targetPos.x - p.x,
      dz = p.targetPos.z - p.z,
      length = Math.hypot(dx, dz);
    const fraction = Math.min(1, ((p.diveUntil > s.clock ? 18 : 7.5) * dt) / Math.max(0.001, length));
    p.x += dx * fraction;
    p.z += dz * fraction;
    if (s.clock - p.swingAt > 0.55) p.racketPose = 'ready';
    if (p.pendingSwing) {
      // The forward stroke can meet the incoming ball throughout its first 100 ms.
      if (p.isBot || s.clock - p.swingAt > 0.1 || p.pendingSwing.contactSerial !== s.contactSerial)
        p.pendingSwing = undefined;
      else {
        hit(s, p, p.pendingSwing.swing, random);
        if (s.ball.lastHitterId === p.id && !p.pendingSwing) break;
      }
    }
    if (
      p.isBot &&
      chasing &&
      s.clock >= s.botReactAt &&
      b.z * sign > 3 &&
      Math.hypot(b.x - p.x, b.z - p.z) < 1.5 &&
      !s.serveFlight &&
      b.y < 2.3
    ) {
      if (s.botChoice < 0.08 && s.rally > 1) continue;
      hit(
        s,
        p,
        {
          power: 0.4 + random() * 0.55,
          spin: s.botChoice < 0.33 ? 'slice' : s.botChoice > 0.7 ? 'topspin' : 'flat',
          stroke: b.x > p.x ? 'forehand' : 'backhand',
        },
        random,
      );
      break;
    }
  }
}
export function stepCourt(s: Court, dt: number, random: Random = Math.random) {
  if (s.stage === 'warmup' || s.stage === 'podium') return;
  s.clock += dt;
  if (s.stage === 'point_scored') {
    if (s.clock >= s.until) {
      if (s.winner !== undefined) {
        s.stage = 'podium';
        return;
      }
      s.stage = 'serve';
      placeServe(s);
      s.call = s.serviceAttempt === 2 ? 'SECOND SERVE' : 'FIRST SERVE';
    }
    return;
  }
  if (s.stage === 'serve') {
    const p = s.players[s.serverIndex];
    if (!s.tossed) {
      if (p.isBot && s.clock >= s.botReactAt) toss(s, p);
      return;
    }
    s.ball.vy -= 18 * dt;
    s.ball.y += s.ball.vy * dt;
    if (p.isBot && s.ball.vy < 1.1 && s.ball.y > 2)
      hit(s, p, { power: 0.65 + random() * 0.3, spin: 'flat', stroke: 'forehand' }, random);
    else if (s.ball.y <= 0.09) fault(s);
    return;
  }
  stepFlight(s, dt);
  if (s.stage === 'rally') footwork(s, dt, random);
}
