import {tutorialControllers} from './tutorial-controllers';
import assert from 'node:assert/strict';
import {io,Socket} from 'socket.io-client';
import {randomUUID} from 'node:crypto';
import type {ArcherySession,ArcheryShot} from '../src/game/archery/types';
import {distanceFor,windFor,predictImpact} from '../src/game/archery/ballistics';
const url=process.env.TEST_URL||'http://localhost:3002',clients:Socket[]=[];
const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
const once=(s:Socket,event:string,timeout=4000):Promise<any>=>new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('Timeout '+event)),timeout);s.once(event,p=>{clearTimeout(t);resolve(p);});});
async function connect(){const s=io(url,{transports:['websocket'],forceNew:true});clients.push(s);await once(s,'connect');return s;}
async function main(){
 const tv=await connect();const tutorials=tutorialControllers(tv);let p=once(tv,'host:created');tv.emit('host:create');const {roomCode}=await p;
 const join=async(name:string,token?:string)=>{const socket=await connect();const p=once(socket,'player:joined');socket.emit('player:join',{roomCode,nickname:name,sessionToken:token});return {socket,data:await p};};
 let a=await join('HOST');const b=await join('GUEST');let state:ArcherySession;let scores:Record<string,number>={};
 tv.on('archery:session',s=>state=s);tv.on('room:session_update',s=>{if(s.sessionScores)scores=s.sessionScores;});
 p=once(tv,'archery:session');a.socket.emit('host:launch_game',{gameId:'ARCHERY_GROVE'});await p;
 await tutorials(a.socket,b.socket);
 const update=async(socket:Socket,event:string,data?:unknown)=>{const p=once(tv,'archery:session');socket.emit(event,data);await p;};
 const ack=(socket:Socket,event:string,p:unknown):Promise<{ok:boolean}>=>socket.timeout(3000).emitWithAck(event,p);
 const shot=():ArcheryShot=>{
  const d=distanceFor(state!),wind=windFor(state!);let x=0,y=0;
  for(let i=0;i<12;i++){const p=predictImpact({x,y,power:1},d,wind),dx=predictImpact({x:x+.001,y,power:1},d,wind),dy=predictImpact({x,y:y+.001,power:1},d,wind);x-=p.x/((dx.x-p.x)/.001);y-=p.y/((dy.y-p.y)/.001);}
  return {shotId:randomUUID(),revision:state!.revision,turn:state!.turn,heldMs:1000,x,y,power:1};
 };
 await update(tv,'archery:scene_ready',{revision:state!.revision});
 await update(a.socket,'archery:enroll',{participating:true});await update(b.socket,'archery:enroll',{participating:true});
 a.socket.emit('archery:start');await sleep(50);assert.equal(state!.stage,'setup');
 assert(!(await ack(b.socket,'archery:shot',shot())).ok);
 assert(!(await ack(a.socket,'archery:shot',{...shot(),heldMs:40})).ok);
 let aimCount=0;tv.on('archery:aim',()=>aimCount++);
 b.socket.emit('archery:aim',{...shot(),drawing:true});await sleep(50);assert.equal(aimCount,0);
 a.socket.emit('archery:aim',{...shot(),drawing:true});await sleep(50);assert.equal(aimCount,1);
 const shoot=async(socket:Socket)=>{
  const t=shot();assert((await ack(socket,'archery:shot',t)).ok);assert((await ack(socket,'archery:shot',t)).ok);await sleep(40);
  assert(!(await ack(socket,'archery:result',t)).ok);const next=once(tv,'archery:session');
  assert((await ack(tv,'archery:result',{...t,score:999})).ok);await next;
  assert.equal(state!.result?.score,10,'Server computes score, ignoring injected points');
  assert((await ack(tv,'archery:result',t)).ok);
  await once(tv,'archery:session');
 };
 await shoot(a.socket);await update(a.socket,'archery:ready',{ready:true});await shoot(b.socket);await update(b.socket,'archery:ready',{ready:true});
 await update(a.socket,'archery:start');assert.equal(state!.stage,'match');
 const late=await join('WATCHER');assert(!state!.archers.find(x=>x.player.id===late.data.player.id)?.participating);
 const id=a.data.player.id,turn=state!.turn;a.socket.disconnect();await once(tv,'archery:session');assert.equal(state!.turn,turn);
 a=await join('HOST',a.data.sessionToken);assert.equal(a.data.player.id,id);assert.equal(state!.turn,turn);
 const broken=shot();assert((await ack(a.socket,'archery:shot',broken)).ok);await sleep(60);
 await update(tv,'archery:scene_ready',{revision:state!.revision,failed:true});assert.equal(state!.phase,'aiming');assert.equal(state!.archers[0].rounds[0].length,0);
 await update(a.socket,'archery:retry');await update(tv,'archery:scene_ready',{revision:state!.revision});
 while(state!.stage!=='podium')await shoot(state!.playerId===id?a.socket:b.socket);
 assert.equal(scores[id],10);assert.equal(scores[b.data.player.id],10);assert.equal(scores[late.data.player.id]??0,0);
 tv.emit('archery:result',broken);a.socket.emit('archery:start');await sleep(50);assert.equal(scores[id],10);
 await update(a.socket,'archery:replay');assert.equal(state!.stage,'setup');assert(!state!.archers.some(x=>x.ready));
 p=once(tv,'game:return_plaza');a.socket.emit('host:return_plaza');await p;
 console.log('PASS archery socket authority, aim ownership, practice gate, duplicate shots, server-owned scores, late spectator, reconnect, simulation retry, full tied match, once-only awards, replay and Plaza');
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>clients.forEach(s=>s.disconnect()));
