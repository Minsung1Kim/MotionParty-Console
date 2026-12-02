import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {ringScore,directionAtTarget,predictImpact,ArrowFlight,distanceFor,windFor,powerFor} from '../src/game/archery/ballistics';
import {ArcheryMotion,angleDelta} from '../src/game/archery/motion';
import {createArcherySession,choosePractice,canStartArchery,startArchery,acceptShot,acceptResult,advanceArchery,skipTurn,archeryStandings} from '../src/game/archery/session';
import type {ArcherySession,ArcheryShot} from '../src/game/archery/types';
import type {PlayerData} from '../src/lib/types';
export function perfectAim(distance:number,wind:number,power=1){
 let x=0,y=.1;
 for(let i=0;i<12;i++){const p=predictImpact({x,y,power},distance,wind),dx=predictImpact({x:x+.001,y,power},distance,wind),dy=predictImpact({x,y:y+.001,power},distance,wind);x-=p.x/((dx.x-p.x)/.001);y-=p.y/((dy.y-p.y)/.001);}
 return {x,y,power};
}
for(const distance of [10,20,30])for(const power of [.35,.6,1])for(const x of [-.3,0,.3]){
 const aim={x,y:.12,power},reticle=directionAtTarget(aim,distance),calm=predictImpact(aim,distance,0);
 assert.equal(reticle.x,calm.x);assert.equal(reticle.y,calm.y);
 const windy=predictImpact(aim,distance,2.2);
 assert(windy.x>reticle.x,'Wind still displaces the arrow from the sight');assert.equal(windy.y,reticle.y);
}
assert.equal(ringScore(0,0),10);
for(let i=1;i<=10;i++){assert.equal(ringScore(i*.12,0),11-i);assert.equal(ringScore(i*.12+.00001,0),10-i);}
assert.equal(ringScore(NaN,0),0);assert.equal(ringScore(1.3,0),0);
for(const distance of [10,20,30])for(const wind of [-2.2,0,2.2])for(const power of [.35,.6,1]){
 const aim=perfectAim(distance,wind,power);
 for(const dt of [1/30,1/60,1/120]){
  const flight=new ArrowFlight(aim,distance,wind);let steps=0;while(!flight.step(dt))assert(++steps<1000);
  assert.deepEqual(flight.impact,predictImpact(aim,distance,wind));assert.equal(flight.impact?.score,10);
 }
}
assert.equal(powerFor(1000),1);assert.equal(powerFor(60000),1);
for(const hz of [20,30,60,100]){
 const motion=new ArcheryMotion();motion.begin(1000);let now=1000;
 for(let i=0;i<hz;i++){now+=1000/hz;motion.sample(50,3,now);}
 assert(motion.ready);
 let aim;for(let i=0;i<hz;i++){now+=1000/hz;aim=motion.sample(40,13,now);}
 assert(Math.abs(aim!.x-.5)<.01&&Math.abs(aim!.y-.5)<.01);
 motion.begin(now);assert(!motion.ready);
 for(let i=0;i<hz;i++){now+=1000/hz;aim=motion.sample(40,13,now);}
 assert(motion.ready);assert(Math.abs(aim!.x)<.001&&Math.abs(aim!.y)<.001);
}
assert.equal(angleDelta(-179,179),2);
const player=(id:string):PlayerData=>({id,name:id,color:'#EE9955',colorName:'ORANGE',number:1,connected:true});
for(const count of [1,2,8]){
 const s=createArcherySession(1,Array.from({length:count},(_,i)=>player('P'+i)));s.tvReady=true;
 assert(!canStartArchery(s));
 const shot=():ArcheryShot=>({shotId:randomUUID(),revision:s.revision,turn:s.turn,heldMs:1000,...perfectAim(distanceFor(s),windFor(s))});
 for(const a of s.archers){a.participating=true;choosePractice(s);const p=shot();assert.equal(acceptShot(s,a.player.id,p),null);assert(acceptResult(s,p));advanceArchery(s);a.ready=true;}
 assert(startArchery(s));const turns:string[]=[];
 while(s.stage!=='podium'){
  const p=shot();turns.push(s.playerId!);
  assert.equal(acceptShot(s,s.playerId!,{...p,heldMs:50}),'Hold DRAW, then release.');
  assert.equal(acceptShot(s,s.playerId!,p),null);assert.equal(acceptShot(s,s.playerId!,p),'duplicate');
  assert(!skipTurn(s));assert(!acceptResult(s,{...p,turn:p.turn-1}));assert(acceptResult(s,p));assert(!acceptResult(s,p));advanceArchery(s);
 }
 assert.equal(turns.length,count*9);
 for(let r=0;r<3;r++)for(let a=0;a<count;a++)assert.deepEqual(turns.slice(r*count*3+a*3,r*count*3+a*3+3),Array(3).fill('P'+a));
 assert(archeryStandings(s).every(a=>a.rank===1&&a.score===90));
}
const skipped=createArcherySession(2,[player('A')]);Object.assign(skipped.archers[0],{participating:true,practiced:true,ready:true});skipped.tvReady=true;startArchery(skipped);
for(let i=0;i<3;i++)assert(skipTurn(skipped));assert.equal(skipped.stage,'podium');assert.equal(archeryStandings(skipped)[0].score,0);
console.log('PASS ring boundaries, exact preview/flight agreement, all distances/powers/winds, motion smoothing/calibration at 20–100Hz, hold power, 1/2/8-player perfect matches, turn order, duplicate/stale rejection, ties and skips');
