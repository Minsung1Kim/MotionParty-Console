import assert from 'node:assert/strict';
import {SUMO_MAPS,arenaClearance,safeScale,routeTarget} from '../src/game/sumo/maps';
import {updateSumoKartPhysics,SumoKartEntity} from '../src/lib/physics';
import {castLanding,FISHING_WATER} from '../src/game/fishing/cast';
for(const map of Object.values(SUMO_MAPS)){
 assert(Object.isFrozen(map)&&Object.isFrozen(map.spawns));
 for(const p of map.spawns){assert(arenaClearance(map,p.x,p.z)>5);for(const o of map.obstacles)assert(Math.hypot(p.x-o.x,p.z-o.z)>o.radius+2);}
 assert(arenaClearance(map,100,100)<0);
 assert.equal(safeScale(map,59),1);assert.equal(safeScale(map,200),0);
 for(let t=60;t<103;t+=.1)assert(safeScale(map,t+.1)<=safeScale(map,t));
 console.log('PASS arena spawn/boundary/collapse',map.id);
}
const eight=SUMO_MAPS['figure-eight'];assert(arenaClearance(eight,0,11)>0);assert(arenaClearance(eight,0,13)<0);assert(arenaClearance(eight,45,0)>0);
assert.deepEqual(routeTarget(eight,-30,20,30,20,1),{x:0,z:0});
const kart=():SumoKartEntity=>({id:'test',x:0,y:0,z:0,rotY:0,speed:0,vx:0,vz:0,isAlive:true,fallTimer:0,isRamming:false,ramBoostTimer:0,ramCooldown:0});
for(const hz of [30,60,120]){
 const k=kart();for(let i=0;i<hz*4;i++)updateSumoKartPhysics(k,{steer:0,throttle:1,drift:false},1/hz);assert.equal(k.speed,17);
 for(let i=0;i<hz*2;i++)updateSumoKartPhysics(k,{steer:0,throttle:-1,drift:false},1/hz);assert.equal(k.speed,-8);
 updateSumoKartPhysics(k,{steer:0,throttle:1,drift:false,ramBoost:true},1/hz);assert(k.speed<0);assert.equal(k.ramCooldown,0);assert(!k.isRamming);
 for(let i=0;i<hz;i++)updateSumoKartPhysics(k,{steer:1,throttle:1,drift:true},1/hz);
 updateSumoKartPhysics(k,{steer:0,throttle:0,drift:false},1/hz);assert.equal(k.boostTimer,0);assert.equal(k.driftCharge,0);assert(!k.isRamming);assert.equal(k.ramCooldown,0);
 assert(Object.values(k).filter(v=>typeof v==='number').every(Number.isFinite));
}
for(const x of [-1.5,-.5,.5,1.5])for(const angle of [-1,-.6,0,.6,1])for(const power of [0,.2,.5,1]){
 const p=castLanding(x,-.26,angle,power);assert(p.x>=FISHING_WATER.minX&&p.x<=FISHING_WATER.maxX&&p.z>=2.9&&p.z<=FISHING_WATER.maxZ);
}
assert(castLanding(0,-.26,0,0).z<castLanding(0,-.26,0,1).z);
console.log('PASS handling at 30/60/120Hz, reverse, disabled built-in ram, no handbrake turbo, finite transforms, shared cast landing bounds');
