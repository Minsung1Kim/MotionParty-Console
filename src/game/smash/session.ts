import type { PlayerData } from '@/lib/types';
import type { SmashSession, SmashCourtSnapshot, TennisPlayerState, Team } from './types';
export const opposite = (team: Team): Team => (team === 0 ? 1 : 0);
export const side = (team: Team) => (team === 0 ? 1 : -1);
export function createSmashSession(revision: number, players: PlayerData[]): SmashSession {
  const seats = players
    .filter((p) => p.connected)
    .slice(0, 4)
    .map((p) => ({ ...p, cpu: false }));
  return { revision, seats, mode: seats.length > 2 ? 'doubles' : 'singles', playing: false, ready: [] };
}
export function startMatch(s: SmashSession) {
  if (s.playing || !s.seats.length || !s.seats.every((p) => s.ready.includes(p.id))) return false;
  if (s.seats.length > 2) s.mode = 'doubles';
  const names = ['Ace', 'Pip', 'Coco', 'Kit'],
    colors = ['#FF4D00', '#9D00FF', '#00C2FF', '#FFD600'];
  while (s.seats.length < (s.mode === 'singles' ? 2 : 4)) {
    const i = s.seats.length;
    s.seats.push({
      id: 'smash-cpu-' + i,
      name: names[i],
      number: i + 1,
      color: colors[i],
      colorName: 'CPU',
      connected: true,
      cpu: true,
    });
  }
  s.playing = true;
  return true;
}
export function createCourt(s: SmashSession): SmashCourtSnapshot {
  const players = s.seats.map((p, i): TennisPlayerState => {
    const team = (i % 2) as Team;
    return {
      id: p.id,
      team,
      x: 0,
      y: 0,
      z: side(team) * 10,
      targetPos: { x: 0, y: 0, z: 0 },
      racketPose: 'ready',
      swingAt: -2,
      diveUntil: -1,
      nextDive: 0,
      isServing: false,
      isBot: p.cpu || !p.connected,
    };
  });
  const state: SmashCourtSnapshot = {
    revision: s.revision,
    stage: s.playing ? 'serve' : 'warmup',
    clock: 0,
    score: { games: [0, 0], points: ['0', '0'], server: 0 },
    counts: [0, 0],
    tieBreak: false,
    ball: {
      x: 0,
      y: 1,
      z: 10,
      vx: 0,
      vy: 0,
      vz: 0,
      spin: { x: 0, y: 0, z: 0 },
      bounces: 0,
      lastHitterId: '',
    },
    players,
    serverIndex: 0,
    pointNumber: 0,
    serviceAttempt: 1,
    tossed: false,
    serveFlight: false,
    letCord: false,
    rally: 0,
    speed: 0,
    call: '',
    until: 0,
    winner: undefined,
    contactSerial: 0,
    bounceSerial: 0,
    mark: { x: 0, y: 0, z: 0 },
    botReactAt: 0,
    botChoice: 0,
    shotSpin: 'flat',
  };
  placeServe(state);
  return state;
}
export function receivingPlayer(s: SmashCourtSnapshot) {
  const servingTeam = s.players[s.serverIndex]?.team;
  const receivers = s.players.filter((p) => p.team !== servingTeam);
  return receivers[s.pointNumber % receivers.length];
}
export function placeServe(s: SmashCourtSnapshot) {
  const server = s.players[s.serverIndex];
  if (!server) return;
  const courtSide = s.pointNumber % 2 ? -1 : 1,
    receiver = receivingPlayer(s);
  for (const [i, p] of s.players.entries()) {
    p.isServing = i === s.serverIndex;
    const front = s.players.length === 4 && (p.team === server.team ? !p.isServing : p !== receiver);
    p.z = side(p.team) * (front ? 4.3 : 11.3);
    p.x = (front ? -1 : 1) * side(p.team) * courtSide * 2.2;
    p.targetPos = { x: p.x, y: 0, z: p.z };
    p.racketPose = 'ready';
    p.pendingSwing = undefined;
  }
  Object.assign(s.ball, {
    x: server.x,
    y: 1.1,
    z: server.z,
    vx: 0,
    vy: 0,
    vz: 0,
    bounces: 0,
    lastHitterId: '',
    spin: { x: 0, y: 0, z: 0 },
  });
  s.score.server = server.team;
  s.tossed = false;
  s.serveFlight = false;
  s.letCord = false;
  s.rally = 0;
  s.botReactAt = s.clock + 0.95;
}
const names = ['0', '15', '30', '40'];
export function awardPoint(s: SmashCourtSnapshot, winner: Team) {
  const loser = opposite(winner);
  s.counts[winner]++;
  s.pointNumber++;
  const a = s.counts[winner],
    b = s.counts[loser];
  if (a >= (s.tieBreak ? 7 : 4) && a - b >= 2) {
    s.score.games[winner]++;
    s.counts = [0, 0];
    s.score.points = ['0', '0'];
    s.pointNumber = 0;
    if (s.score.games[winner] === 3) {
      s.winner = winner;
      return;
    }
    s.tieBreak = s.score.games.every((n) => n === 2);
    s.serverIndex = (s.serverIndex + 1) % s.players.length;
  } else if (s.tieBreak) {
    s.score.points = [String(s.counts[0]), String(s.counts[1])];
    if (s.pointNumber % 2 === 1) s.serverIndex = (s.serverIndex + 1) % s.players.length;
  } else if (Math.min(...s.counts) >= 3) {
    s.score.points = a === b ? ['DEUCE', 'DEUCE'] : s.counts[0] > s.counts[1] ? ['ADV', ''] : ['', 'ADV'];
  } else s.score.points = [names[s.counts[0]], names[s.counts[1]]];
}
export function matchPoint(s: SmashCourtSnapshot) {
  return ([0, 1] as const).some(
    (t) =>
      s.score.games[t] === 2 && s.counts[t] >= (s.tieBreak ? 6 : 3) && s.counts[t] > s.counts[opposite(t)],
  );
}
