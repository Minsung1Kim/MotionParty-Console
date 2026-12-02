import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createDriftRuntime } from '../src/lib/physics';
import { TRACK_REGISTRY } from '../src/game/drift/tracks';
import { driveBot } from '../src/game/drift/bots';

for (const seed of [7, 42, 2026]) {
 let randomState = seed;
 Math.random = () => { randomState = (1664525 * randomState + 1013904223) >>> 0; return randomState / 4294967296; };
 for (const trackId of Object.keys(TRACK_REGISTRY)) {
  const r = createDriftRuntime(trackId);
  // Preview generated from the exact driving spline.
  const b = r.track.radarBounds;
  const path = r.spline.getPoints(120).map((p,i)=>`${i?'L':'M'}${((p.x-b.minX)/(b.maxX-b.minX)*300+10).toFixed(1)},${((p.z-b.minZ)/(b.maxZ-b.minZ)*150+10).toFixed(1)}`).join(' ')+' Z';
  fs.writeFileSync(`public${r.track.preview}`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 170"><rect width="320" height="170" rx="16" fill="${r.track.scenery.sky}"/><path d="${path}" fill="${r.track.scenery.ground}" stroke="#000" stroke-width="20"/><path d="${path}" fill="none" stroke="#FFFDF7" stroke-width="14"/><path d="${path}" fill="none" stroke="#FF4D00" stroke-dasharray="5 8" stroke-width="2"/></svg>`);
  const karts = [0,1,2].map(i=>{const k=r.createInitialKartState(`bot_${i+1}`,i);k.isBot=true;return k;});
  let airborne = 0, landings = 0, maxOffroad = 0;
  // Every sampled road center must be drivable; outer points must report a barrier.
  for (const frame of r.spline.frames.filter((_, i) => i % 20 === 0)) {
    assert(r.spline.getSurfaceAt(frame.position.x, frame.position.z).isInsideRoad);
    const outer = frame.position.clone().addScaledVector(frame.binormal, r.track.roadWidth / 2 + r.track.curbWidth + 2);
    assert(r.spline.getSurfaceAt(outer.x, outer.z).isPastBarrier);
  }
  // High-speed impacts contain the full kart, not just its centre.
  const wallKart=r.createInitialKartState('wall-test',0);
  const wallFrame=r.spline.frames[0];
  wallKart.x=wallFrame.position.x+wallFrame.binormal.x*(r.track.roadWidth/2+r.track.curbWidth-.5);
  wallKart.z=wallFrame.position.z+wallFrame.binormal.z*(r.track.roadWidth/2+r.track.curbWidth-.5);
  wallKart.heading=Math.atan2(wallFrame.binormal.x,wallFrame.binormal.z);wallKart.speed=40;
  for(let i=0;i<60;i++){
    r.updateKartPhysics(wallKart,1/60,i/60);
    assert(r.spline.getSurfaceAt(wallKart.x,wallKart.z).distToCenter <= r.track.roadWidth/2+r.track.curbWidth-1.3,'kart clipped guardrail');
  }
  const lastCp = new Map(karts.map(k=>[k.id,k.currentCheckpoint]));
  for(let frame=0; frame<60*180 && karts.some(k=>!k.finished);frame++) {
    const dt=1/60;
    karts.forEach((k,i)=> {
      if(k.finished) return;
      driveBot(k,i,r.spline);
      const air=k.isAirborne;
      r.updateKartPhysics(k,dt,frame*dt);
      if(k.isAirborne) airborne++;
      if(air && !k.isAirborne) landings++;
      assert(Number.isFinite(k.x+k.y+k.z));
      assert(k.y>=-0.5, 'fell below terrain');
      maxOffroad=Math.max(maxOffroad,r.spline.getSurfaceAt(k.x,k.z).distToCenter);
      if(k.currentCheckpoint!==lastCp.get(k.id)) {
        assert.equal(k.currentCheckpoint, (lastCp.get(k.id)!+1)%r.TOTAL_CHECKPOINTS, 'checkpoint order');
        lastCp.set(k.id,k.currentCheckpoint);
      }
    });
    r.resolveKartCollisions(karts);
    r.updateItemBoxes(dt);r.updateBananaHazards(dt);r.updateShockwaveHazards(dt);
  }
  assert(karts.every(k=>k.finished), JSON.stringify(karts.map(k=>({id:k.id,lap:k.lap,cp:k.currentCheckpoint,x:k.x,z:k.z}))));
  if(r.track.rampZone) assert(landings>=9 && airborne>0,'ramp landings');
  else assert.equal(airborne,0,'flat track should not launch cars');
  const finishTimes = karts.map(k => k.finishTime);
  const recovery = karts[0];
  const cp = recovery.currentCheckpoint;
  r.triggerAutoRecovery(recovery);
  assert.equal(recovery.currentCheckpoint,cp);
  assert(r.spline.getSurfaceAt(recovery.x,recovery.z).distToCenter<1);
  r.ITEM_BOXES[0].active=false;r.ITEM_BOXES[0].respawnTimer=5;
  r.activeBananaHazards.push({id:'test',x:0,y:0,z:0,droppedBy:'test',active:true,age:0});
  const switched = createDriftRuntime(trackId === 'track-1' ? 'sunshine' : 'track-1');
  assert.notEqual(switched.spline, r.spline);
  assert.notDeepEqual(switched.track.broadcastCameras, r.track.broadcastCameras);
  assert(switched.ITEM_BOXES.every(b => b.active && b.respawnTimer === 0));
  assert(!switched.activeBananaHazards.length && !switched.activeShellHazards.length && !switched.activeShockwaveHazards.length);
  assert.equal(switched.createInitialKartState('new', 0).lap, 1);
  const independent=createDriftRuntime(trackId);
  assert(independent.ITEM_BOXES[0].active && !independent.activeBananaHazards.length);
  r.resetRaceObjects();
  assert(r.ITEM_BOXES.every(b=>b.active && b.respawnTimer===0) && !r.activeBananaHazards.length);
  r.resetKartToGrid(recovery,0);
  assert.equal(recovery.lap,1);assert.equal(recovery.heldItem,null);assert.equal(recovery.isAirborne,false);
  console.log(JSON.stringify({trackId,seed,finishTimes,airborne,landings,maxOffroad}));
}

}
