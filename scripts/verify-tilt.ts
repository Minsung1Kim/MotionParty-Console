import assert from 'node:assert/strict';
import { createRace, createTiltSession, startTilt } from '../src/game/tilt/session';
import { botInput, gyroTilt, tickRace } from '../src/game/tilt/physics';
import { bridgeGap, surface, checkpoints, finishZ, height, RADIUS } from '../src/game/tilt/course';
import type { PlayerData } from '../src/lib/types';

const player: PlayerData = {
  id: 'human',
  name: 'Player',
  color: '#FFD600',
  colorName: 'Yellow',
  number: 1,
  connected: true,
};
const room = createTiltSession(1, [player]);
assert(startTilt(room, false));
const race = createRace(room);
const m = race.marbles[0];
const dt = 1 / 60;
const inputs = { human: { tiltX: 0, tiltZ: -1, hop: false } };
const step = (frames: number) => {
  for (let i = 0; i < frames; i++) tickRace(race, inputs, dt);
};
step(180);
assert.equal(m.z, 0);
step(5);
assert(m.vz < 0);
inputs.human.hop = true;
step(1);
assert(m.vy > 8 && !m.isGrounded);
step(55);
assert(m.isGrounded);
inputs.human.hop = true;
step(1);
assert(m.isGrounded, 'hop cooldown');
inputs.human.tiltZ = 0;
m.y = -13;
m.checkpoint = 1;
step(1);
assert.equal(m.respawn, 1.2);
step(71);
assert(m.respawn > 0);
step(2);
assert.equal(m.z, checkpoints[1]);
assert.equal(m.y, height(m.z) + RADIUS);
assert.equal(m.vz, 0);

const cpuRoom = createTiltSession(2, [{ ...player, id: 'tilt-cpu-0' }]);
assert(startTilt(cpuRoom, true));
const cpuRace = createRace(cpuRoom),
  cues = new Set<string>();
for (let i = 0; i < 60 * 75 && cpuRace.stage !== 'podium'; i++) tickRace(cpuRace, {}, dt, (k) => cues.add(k));
assert.equal(cpuRace.stage, 'podium');
assert(
  cpuRace.marbles.every((m) => m.finished && m.checkpoint === checkpoints.length - 1 && m.finishTime > 0),
);
assert.deepEqual(cpuRace.marbles.map((m) => m.rank).sort(), [1, 2, 3, 4]);
assert(cues.has('bounce') && cues.has('checkpoint') && cues.has('win'));
console.log('PASS countdown, tilt, hop cooldown, checkpoint recovery, full CPU course and podium');

assert.equal(gyroTilt(1.8), 0);
assert(gyroTilt(22) < 0.5);
assert.equal(gyroTilt(-45), -0.8);
const gyroRace = createRace(room);
const runner = gyroRace.marbles[0];
for (let i = 0; i < 60 * 120 && !runner.finished; i++) {
  const intended = botInput(runner, gyroRace.elapsed);
  const degrees = (v: number) => Math.sign(v) * ((Math.abs(v) * 34) / 0.8 + 2);
  tickRace(
    gyroRace,
    {
      human: {
        tiltX: gyroTilt(degrees(intended.tiltX)),
        tiltZ: gyroTilt(degrees(intended.tiltZ)),
        hop: intended.hop,
      },
    },
    dt,
  );
}
assert(runner.finished, 'A racer using capped gyro inputs must still clear every gap and finish');
console.log('PASS gyro dead zone, gentler steering and full gyro-limited course');

for (const laneX of [-6.75, 4.5]) {
  const run = createRace(room),
    ball = run.marbles[0];
  run.stage = 'racing';
  Object.assign(ball, { x: laneX, z: -166, y: height(-166) + RADIUS, checkpoint: 4 });
  for (let frame = 0; frame < 60 * 30 && !ball.finished; frame++) {
    const input = botInput(ball, run.elapsed);
    tickRace(run, { human: input }, dt);
    assert(!ball.respawn, 'Both bridge routes must be traversable from entry to finish');
  }
  assert(ball.finished && Math.abs(ball.z - finishZ) < 2.4);
}
assert(bridgeGap(-2, -180) && !Number.isFinite(surface(-2, -180)));
console.log('PASS split bridge collision, both routes and new finish');
