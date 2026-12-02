import assert from 'node:assert/strict';
import { updateSumoKartPhysics, type SumoKartEntity } from '../src/lib/physics';
import { SUMO_DRIVE_SPEED } from '../src/game/sumo/config';

const createKart = (): SumoKartEntity => ({
  id: 'test', x: 0, y: 0, z: 0, rotY: 0, speed: 0, vx: 0, vz: 0,
  isAlive: true, fallTimer: 0, isRamming: false, ramBoostTimer: 0, ramCooldown: 0,
});
for (const hz of [30, 60, 120]) {
  const kart = createKart();
  for (let i = 0; i < hz * 3; i++) updateSumoKartPhysics(kart, { steer: 0, throttle: 1 }, 1 / hz);
  assert.equal(kart.speed, SUMO_DRIVE_SPEED);
  const brakeStart = kart.z;
  for (let i = 0; i < hz / 2; i++) updateSumoKartPhysics(kart, { steer: 0, throttle: -1 }, 1 / hz);
  assert(kart.speed <= 0, 'brakes must stop the car within half a second');
  assert(kart.z - brakeStart < 4, 'stopping distance must leave recovery room at the edge');
  const ordinaryKart = { ...kart };
  for (let i = 0; i < hz; i++) {
    updateSumoKartPhysics(kart, { steer: 0, throttle: 1, ramBoost: true }, 1 / hz);
    updateSumoKartPhysics(ordinaryKart, { steer: 0, throttle: 1 }, 1 / hz);
    assert.equal(kart.speed, ordinaryKart.speed, 'legacy ram input must preserve normal acceleration');
    assert.equal(kart.isRamming, false);
  }
  const turning = createKart();
  for (let i = 0; i < hz; i++) updateSumoKartPhysics(turning, { steer: -1, throttle: 1 }, 1 / hz);
  assert(turning.rotY > 0 && turning.x > 0, 'bot steering polarity must match heading math');
}
console.log('Sumo handling checks passed at 30, 60 and 120 Hz.');
