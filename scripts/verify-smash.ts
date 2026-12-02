import assert from 'node:assert/strict';
import type { PlayerData } from '../src/lib/types';
import {
  createSmashSession,
  startMatch,
  createCourt,
  awardPoint,
  matchPoint,
  placeServe,
} from '../src/game/smash/session';
import { applyAction, stepCourt } from '../src/game/smash/physics';
import { RacketSwing, wristSpin } from '../src/game/smash/swing';

const player: PlayerData = {
  id: 'p',
  name: 'Player',
  color: '#0099CC',
  connected: true,
  number: 1,
  colorName: 'Cyan',
};
function court(doubles = false) {
  const session = createSmashSession(1, [player]);
  session.ready = [player.id];
  session.mode = doubles ? 'doubles' : 'singles';
  assert(startMatch(session));
  return createCourt(session);
}
const score = court();
for (let i = 0; i < 3; i++) {
  awardPoint(score, 0);
  awardPoint(score, 1);
}
assert.deepEqual(score.score.points, ['DEUCE', 'DEUCE']);
awardPoint(score, 0);
assert.deepEqual(score.score.points, ['ADV', '']);
awardPoint(score, 1);
assert.deepEqual(score.score.points, ['DEUCE', 'DEUCE']);
awardPoint(score, 1);
awardPoint(score, 1);
assert.deepEqual(score.score.games, [0, 1]);
assert.equal(score.serverIndex, 1);
for (const team of [0, 1, 0] as const) for (let i = 0; i < 4; i++) awardPoint(score, team);
assert(score.tieBreak);
const initialServer = score.serverIndex;
awardPoint(score, 0);
assert.notEqual(score.serverIndex, initialServer);
for (let i = 0; i < 5; i++) {
  awardPoint(score, 1);
  awardPoint(score, 0);
}
assert(matchPoint(score));
awardPoint(score, 1);
assert(!matchPoint(score));
awardPoint(score, 1);
awardPoint(score, 1);
assert.equal(score.winner, 1);

assert.deepEqual([-11, 0, 15, 16].map(wristSpin), ['slice', 'flat', 'flat', 'topspin']);
const detector = new RacketSwing();
let time = 1000;
for (let i = 0; i < 6; i++)
  assert.equal(detector.sample((time += 16), { alpha: 0, beta: 90, gamma: 0 }, 3, 20), undefined);
const swing = detector.sample((time += 16), { alpha: 0, beta: -165, gamma: -40 }, 12, 20);
assert(
  swing &&
    swing.stroke === 'forehand' &&
    swing.spin === 'topspin' &&
    swing.power >= 0.3 &&
    swing.power <= 1,
);
assert.equal(detector.sample((time += 16), { alpha: 0, beta: -160, gamma: -40 }, 14, 20), undefined);

const faults = court();
const action = { revision: 1, id: player.id, kind: 'toss' as const };
function frames(n: number) {
  for (let i = 0; i < n; i++) stepCourt(faults, 1 / 60);
}
applyAction(faults, action);
frames(160);
assert.equal(faults.serviceAttempt, 2);
applyAction(faults, action);
frames(74);
assert.equal(faults.call, 'DOUBLE FAULT');
assert.deepEqual(faults.score.points, ['0', '15']);
// On the way into reach, a swing may connect during the forward stroke.
function approach(distance: number) {
  const state = court();
  const receiver = state.players[0];
  state.stage = 'rally';
  state.rally = 2;
  Object.assign(state.ball, {
    x: receiver.x,
    y: 1,
    z: receiver.z - distance,
    vz: 15,
    lastHitterId: state.players[1].id,
  });
  applyAction(state, {
    revision: state.revision,
    id: receiver.id,
    kind: 'swing',
    swing: { power: 0.7, spin: 'flat', stroke: 'forehand' },
  });
  assert.equal(state.contactSerial, 0);
  for (let i = 0; i < 18; i++) stepCourt(state, 1 / 60);
  return state.contactSerial;
}
assert.equal(approach(2.6), 1);
assert.equal(approach(6), 0);
const net = court();
net.stage = 'rally';
Object.assign(net.ball, { z: 0.1, y: 0.5, vz: -16, vy: 0, lastHitterId: 'p' });
stepCourt(net, 1 / 60);
assert(net.letCord);
for (let i = 0; i < 45; i++) stepCourt(net, 1 / 60);
assert.equal(net.call, 'NET');
const legal = court();
legal.stage = 'rally';
legal.serveFlight = true;
Object.assign(legal.ball, { x: -2, z: -5, y: 0.09, vy: -2, lastHitterId: 'p' });
stepCourt(legal, 1 / 60);
assert.equal(legal.call, 'IN');
assert.equal(legal.ball.bounces, 1);
assert(legal.ball.vy > 0);
for (const doubles of [false, true]) {
  const s = court(doubles);
  s.players.forEach((p) => (p.isBot = true));
  placeServe(s);
  let seed = 37;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let rally = 0;
  for (let i = 0; i < 60 * 900 && s.stage !== 'podium'; i++) {
    stepCourt(s, 1 / 60, random);
    rally = Math.max(rally, s.rally);
  }
  assert.equal(s.stage, 'podium');
  assert(rally >= 3);
  assert.equal(s.score.games[s.winner!], 3);
}
console.log(
  'PASS swing recognition, scoring, tiebreak, faults, net, service box, full singles and doubles matches',
);
