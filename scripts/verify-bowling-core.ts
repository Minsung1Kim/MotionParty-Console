import assert from 'node:assert/strict';
import { scorecard,totalScore,frameComplete,rollSymbols } from '../src/game/bowling/scoring';
import { BowlingSwing } from '../src/game/bowling/swing';
import { initializeBowlingPhysics,BowlingPhysics } from '../src/game/bowling/physics';
import {previewPath} from '../src/game/bowling/trajectory';
import { FULL_RACK } from '../src/game/bowling/types';
async function main(){
for(const n of [5,10]){
 const perfect=Array.from({length:n},(_,i)=>({rolls:i===n-1?[10,10,10]:[10]}));
 assert.equal(totalScore(perfect,n),n*30);
 const spares=Array.from({length:n},(_,i)=>({rolls:i===n-1?[5,5,5]:[5,5]}));assert.equal(totalScore(spares,n),n*15);
 assert.equal(totalScore(Array.from({length:n},()=>({rolls:[0,0]})),n),0);
 assert.equal(totalScore(Array.from({length:n},()=>({rolls:[3,4]})),n),n*7);
}
assert.equal(scorecard([{rolls:[10]},{rolls:[5]}],5)[0].score,null);
assert.deepEqual(rollSymbols([10,0,10],true),['X','–','/']);
assert(!frameComplete([10,4],true));assert(frameComplete([10,4,6],true));
for(const hz of [30,60,100]){
 const swing=new BowlingSwing();swing.arm(1000);
 let time=1000;
 for(let i=0;i<hz*.55;i++){time+=1000/hz;swing.sample({time,rotation:80,acceleration:3});}
 for(let i=0;i<hz*.6;i++){time+=1000/hz;swing.sample({time,rotation:-130,acceleration:9});}
 assert(swing.release(time+10),'Complete swing recognized at '+hz+'Hz');
 const tap=new BowlingSwing();tap.arm(1000);assert.equal(tap.release(1100),null);
 const shake=new BowlingSwing();shake.arm(1000);for(let i=1;i<60;i++)shake.sample({time:1000+i*16,rotation:i%2?300:-300,acceleration:25});assert.equal(shake.release(1960),null);
 const cancelled=new BowlingSwing();cancelled.arm(1000);cancelled.cancel();assert.equal(cancelled.release(2000),null);
}
// Loading, pausing, or continuing backward must never launch the ball.
for(const hz of [20,30,60,100])for(const sign of [-1,1]){
 const swing=new BowlingSwing();swing.arm(1000);let now=1000,fired=0;
 for(let i=0;i<hz*.6;i++){now+=1000/hz;swing.sample({time:now,rotation:sign*70,acceleration:5});assert.equal(swing.takeAutomatic(now),null,'Backswing cannot release');}
 for(let i=0;i<hz*1.2;i++){now+=1000/hz;swing.sample({time:now,rotation:0,acceleration:0});assert.equal(swing.takeAutomatic(now),null,'Pause cannot release');}
 for(let i=0;i<hz*.8;i++){now+=1000/hz;swing.sample({time:now,rotation:sign*-100,acceleration:6});if(swing.takeAutomatic(now))fired++;}
 assert.equal(fired,1,'Forward return releases exactly once for either hand at '+hz+'Hz');
}
const still=new BowlingSwing();still.arm(1000);
for(let i=1;i<=60;i++)still.sample({time:1000+i*16,rotation:.3,acceleration:.1});
assert.equal(still.release(2000),null,'Holding still cannot throw');
const dropout=new BowlingSwing();dropout.arm(1000);
dropout.sample({time:2100,rotation:90,acceleration:9});assert.equal(dropout.release(2150),null);
await initializeBowlingPhysics();
function simulate(position:number,aim:number,spin:number,power=.75,bumpers=false,standing=FULL_RACK){
 const physics=new BowlingPhysics(standing,bumpers);physics.launch({position,aim,spin,power});
 let steps=0;while(steps++<1300&&!physics.step()){}
 const result={fallen:physics.fallen(),snapshot:physics.snapshot(1,1)};
 assert(result.snapshot.pins.every(p=>p.pose.every(Number.isFinite)));assert(steps<1250);physics.dispose();return result;
}
const paths=[-1,0,1].map(spin=>previewPath({position:0,aim:0,spin,power:.65}));
assert(paths[0].at(-1)!.x>paths[1].at(-1)!.x&&paths[2].at(-1)!.x<paths[1].at(-1)!.x,'Left/right guides curve toward the matching screen side');
assert(Math.abs(paths[0].at(-1)!.x+paths[2].at(-1)!.x)<1e-9,'Curves are mirrored');
assert(previewPath({position:1,aim:1,spin:1}).at(-1)!.z<52,'Guide stops at the gutter');
assert(previewPath({position:1,aim:1,spin:1},true).at(-1)!.z>=52,'Bumper guide rebounds and reaches rack');
for(const power of [.3,.65,1])for(const spin of [-1,0,1]){
 const path=previewPath({position:0,aim:0,spin,power});
 const w=new BowlingPhysics(FULL_RACK,false);w.launch({position:0,aim:0,spin,power});
 let pose=w.snapshot(1,1).ball!;
 while(pose[2]<50){w.step();pose=w.snapshot(1,1).ball!;}
 const closest=path.reduce((a,b)=>Math.abs(a.z-pose[2])<Math.abs(b.z-pose[2])?a:b);
 assert(Math.abs(closest.x-pose[0])<.2,'Curve guide tracks live pre-impact ball within 20cm');w.dispose();
}
const center=simulate(.06,0,0);
assert(center.fallen.length>=5,'A clean head-on throw should create a pin chain');
assert.deepEqual(simulate(.06,0,0).fallen,center.fallen,'Launches are reproducible');
const gutter=simulate(1,1,0);assert(gutter.snapshot.gutter);assert.equal(gutter.fallen.length,0);
const bumper=simulate(1,1,0,.75,true);assert(!bumper.snapshot.gutter);
const survivors=FULL_RACK.filter(id=>!center.fallen.includes(id));
if(survivors.length){const second=simulate(0,0,0,.75,false,survivors);assert(second.fallen.every(id=>survivors.includes(id)));}
console.log('PASS scoring (5/10 frames), bonus rolls, complete motion gestures at 30/60/100Hz, invalid gestures, deterministic pin chains, gutters, bumpers, finite transforms and surviving pins');
console.log(JSON.stringify({center:center.fallen,gutter:gutter.fallen,bumper:bumper.fallen}));

}
main().catch(e=>{console.error(e);process.exitCode=1;});
