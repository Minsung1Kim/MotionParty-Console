import assert from 'node:assert/strict';
import { createDriftRuntime } from '../src/lib/physics';
import { fireBurst, tickCombat } from '../src/game/drift/combat';

const runtime = createDriftRuntime('track-1');
const field = ['A','B','C'].map((id,i)=>runtime.createInitialKartState(id,i));
const [a,b,c]=field;
for(const [i,k] of field.entries()) Object.assign(k,{x:0,y:0,z:i*6,heading:0});
for(let i=0;i<4;i++){
  assert(fireBurst(a,field));
  assert(!fireBurst(a,field),'cooldown gates repeat fire');
  tickCombat(a,.24);
}
assert.equal(b.combat.wreckTime,2);
assert.equal(a.combat.wrecks,1);
assert.equal(c.combat.health,4,'closest eligible racer absorbs the shot');
assert.equal(b.combat.rival,a.id);
assert(!fireBurst(b,field));
tickCombat(b,2);
assert.equal(b.combat.health,4);
fireBurst(a,field);
assert.equal(b.combat.health,4,'respawn protection');
tickCombat(b,2);
b.heading=Math.PI;
for(let i=0;i<4;i++){fireBurst(b,field);tickCombat(b,.24);}
assert(b.combat.payback);
assert.equal(b.combat.rival,'');
assert.equal(b.combat.defeats.A,1);
runtime.resetKartToGrid(b,1);
assert.equal(b.combat.wrecks,0);
assert.equal(b.combat.health,4);
assert.deepEqual(b.combat.defeats,{});
console.log('PASS directional fire, cooldown, nearest hit, wreck, respawn shield, payback and race reset');
