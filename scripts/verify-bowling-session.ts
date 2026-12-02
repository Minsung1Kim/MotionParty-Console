import {tutorialControllers} from './tutorial-controllers';
import assert from 'node:assert/strict';
import {io,Socket} from 'socket.io-client';
import {randomUUID} from 'node:crypto';
import {createBowlingSession,choosePractice,startBowling,acceptThrow,acceptResult,advanceBowling,skipFrame,bowlingStandings} from '../src/game/bowling/session';
import type {BowlingSession,BowlingThrow} from '../src/game/bowling/types';
import type {PlayerData} from '../src/lib/types';
const player=(id:string)=>({id,name:id,color:'#ffaaaa',connected:true,number:1,colorName:'PINK'} as PlayerData);
const makeThrow=(s:BowlingSession):BowlingThrow=>({throwId:randomUUID(),turn:s.turn,revision:s.revision,position:0,aim:0,spin:0,power:.7,swing:{duration:1200,back:40,forward:60,peak:9}});
for(const frames of [5,10] as const){
 const s=createBowlingSession(1,[player('A'),player('B')],frames);s.tvReady=true;
 assert(!startBowling(s));
 for(const b of s.bowlers){b.participating=true;choosePractice(s);const t=makeThrow(s);assert.equal(acceptThrow(s,b.player.id,t),null);assert(acceptResult(s,t,s.standing));advanceBowling(s);b.ready=true;}
 assert(startBowling(s));let rolls=0;
 while(s.stage!=='podium'){
  const t=makeThrow(s),id=s.playerId!;assert.equal(acceptThrow(s,id,t),null);assert.equal(acceptThrow(s,id,t),'duplicate');
  assert(!acceptResult(s,{...t,turn:t.turn-1},[0]));
  assert(!acceptResult(s,t,[0,0]));
  assert(acceptResult(s,t,[...s.standing]));assert(!acceptResult(s,t,[]));advanceBowling(s);rolls++;assert(rolls<60);
 }
 assert.equal(rolls,(frames+2)*2);assert.deepEqual(bowlingStandings(s).map(p=>[p.score,p.rank]),[[frames*30,1],[frames*30,1]]);
}
const skips=createBowlingSession(1,[player('A')]);skips.tvReady=true;Object.assign(skips.bowlers[0],{participating:true,practiced:true,ready:true});startBowling(skips);
for(let i=0;i<5;i++)assert(skipFrame(skips));assert.equal(skips.stage,'podium');assert.equal(bowlingStandings(skips)[0].score,0);
assert.equal(acceptThrow(createBowlingSession(1,[]),'x',undefined as any),'Wait for your turn.');
console.log('PASS full 5/10-frame perfect matches, practice/start gates, bonus balls, duplicate/stale results, ties and skips');

const url=process.env.TEST_URL||'http://localhost:3002',clients:Socket[]=[];
const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
const once=(s:Socket,event:string,timeout=4000):Promise<any>=>new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('Timeout '+event)),timeout);s.once(event,p=>{clearTimeout(t);resolve(p);});});
async function connect(){const s=io(url,{transports:['websocket'],forceNew:true});clients.push(s);await once(s,'connect');return s;}
async function main(){
 const tv=await connect();const tutorials=tutorialControllers(tv);let p=once(tv,'host:created');tv.emit('host:create');const {roomCode}=await p;
 const join=async(name:string,token?:string)=>{const socket=await connect();const p=once(socket,'player:joined');socket.emit('player:join',{roomCode,nickname:name,sessionToken:token});return {socket,data:await p};};
 let a=await join('HOST');const b=await join('GUEST');let state:BowlingSession;let scores:Record<string,number>={};
 tv.on('bowling:session',s=>state=s);tv.on('room:session_update',s=>{if(s.sessionScores)scores=s.sessionScores;});
 p=once(tv,'bowling:session');a.socket.emit('host:launch_game',{gameId:'BOWLING_CLUB'});await p;
 await tutorials(a.socket,b.socket);
 const update=async(socket:Socket,event:string,data?:unknown)=>{const p=once(tv,'bowling:session');socket.emit(event,data);await p;};
 await update(tv,'bowling:scene_ready',{revision:state!.revision});
 await update(a.socket,'bowling:enroll',{participating:true,bumpers:false});
 await update(b.socket,'bowling:enroll',{participating:true,bumpers:true});
 let aimCount=0;tv.on('bowling:aim',()=>aimCount++);
 b.socket.emit('bowling:aim',{revision:state!.revision,turn:state!.turn,position:0,aim:0,spin:1,power:.65});await sleep(100);assert.equal(aimCount,0);
 a.socket.emit('bowling:aim',{revision:state!.revision,turn:state!.turn,position:0,aim:0,spin:-1,power:.65});await sleep(100);assert.equal(aimCount,1);
 a.socket.emit('bowling:start');await sleep(80);assert.equal(state!.stage,'setup');
 const ack=(socket:Socket,event:string,p:unknown):Promise<{ok:boolean}>=>socket.timeout(3000).emitWithAck(event,p);
 assert(!(await ack(b.socket,'bowling:throw',makeThrow(state!))).ok);
 assert(!(await ack(a.socket,'bowling:throw',{...makeThrow(state!),swing:{duration:100,back:0,forward:0,peak:0}})).ok);
 const bowl=async(socket:Socket,all=true)=>{
  const t=makeThrow(state!);assert((await ack(socket,'bowling:throw',t)).ok);assert((await ack(socket,'bowling:throw',t)).ok);await sleep(50);
  assert(!(await ack(socket,'bowling:result',{...t,fallen:state!.standing})).ok);
  const next=once(tv,'bowling:session');assert((await ack(tv,'bowling:result',{...t,fallen:all?state!.standing:[]})).ok);await next;
  assert((await ack(tv,'bowling:result',{...t,fallen:all?state!.standing:[]})).ok);
  await once(tv,'bowling:session');
 };
 await bowl(a.socket);await update(a.socket,'bowling:ready',{ready:true});await bowl(b.socket);await update(b.socket,'bowling:ready',{ready:true});
 await update(a.socket,'bowling:start');assert.equal(state!.stage,'match');
 const late=await join('LATE');assert(!state!.bowlers.find(x=>x.player.id===late.data.player.id)?.participating);
 // Recovery must preserve a turn and identity.
 const originalId=a.data.player.id,turn=state!.turn;a.socket.disconnect();await once(tv,'bowling:session');assert.equal(state!.turn,turn);
 a=await join('HOST',a.data.sessionToken);assert.equal(a.data.player.id,originalId);assert.equal(state!.turn,turn);
 // TV failure must leave an unscored, retryable delivery.
 const broken=makeThrow(state!);assert((await ack(a.socket,'bowling:throw',broken)).ok);await sleep(100);
 await update(tv,'bowling:scene_ready',{revision:state!.revision,failed:true});assert.equal(state!.phase,'aiming');assert.equal(state!.bowlers[0].frames[0].rolls.length,0);
 await update(a.socket,'bowling:retry');await update(tv,'bowling:scene_ready',{revision:state!.revision});
 while(state!.stage!=='podium'){await bowl(state!.playerId===originalId?a.socket:b.socket);}
 assert.equal(scores[originalId],10);assert.equal(scores[b.data.player.id],10);assert.equal(scores[late.data.player.id]??0,0);
 a.socket.emit('bowling:start');tv.emit('bowling:result',{...broken,fallen:[0]});await sleep(100);assert.equal(scores[originalId],10);
 await update(a.socket,'bowling:replay');assert.equal(state!.stage,'setup');assert(!state!.bowlers.some(x=>x.ready));
 p=once(tv,'game:return_plaza');a.socket.emit('host:return_plaza');await p;
 console.log('PASS socket authority, enrollment, practice gating, bad/stale/duplicate throws, reconnect identity, late spectator, failed simulation retry, complete tied match, once-only trophies, replay and Plaza');
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>clients.forEach(s=>s.disconnect()));
