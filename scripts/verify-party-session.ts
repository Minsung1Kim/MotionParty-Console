import {tutorialControllers} from './tutorial-controllers';
import assert from 'node:assert/strict';
import {io,Socket} from 'socket.io-client';
const url=process.env.TEST_URL||'http://localhost:3001';const clients:Socket[]=[];
const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
const once=(s:Socket,event:string,timeout=3000):Promise<any>=>new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('Timeout '+event)),timeout);s.once(event,p=>{clearTimeout(t);resolve(p);});});
async function connect(){const s=io(url,{transports:['websocket'],forceNew:true});clients.push(s);await once(s,'connect');return s;}
async function main(){
 const tv=await connect();const tutorials=tutorialControllers(tv);let p=once(tv,'host:created');tv.emit('host:create');const {roomCode}=await p;
 const join=async(name:string)=>{const s=await connect();p=once(s,'player:joined');s.emit('player:join',{roomCode,nickname:name});await p;return s;};
 const host=await join('HOST'),guest=await join('GUEST');let state:any;tv.on('room:sumo_update',s=>state=s);
 p=once(tv,'game:launched');host.emit('host:launch_game',{gameId:'SUMO_ISLAND'});await p;await sleep(30);
 guest.emit('host:select_sumo_map',{mapId:'figure-eight'});host.emit('host:select_sumo_map',{mapId:'__proto__'});await sleep(50);assert.equal(state.selectedSumoMapId,'island-ring');
 for(const mapId of ['island-ring','rooftop-rumble','figure-eight']){p=once(tv,'room:sumo_update');host.emit('host:select_sumo_map',{mapId});await p;assert.equal(state.selectedSumoMapId,mapId);}
 const late=await connect();p=once(late,'room:sumo_update');late.emit('player:join',{roomCode,nickname:'LATE'});assert.equal((await p).selectedSumoMapId,'figure-eight');
 await tutorials(host,guest,late);
 p=once(tv,'room:sumo_update');host.emit('host:start_race');await p;assert(state.sumoLoading,'Legacy start must use readiness');
 const ready=()=>({mapId:state.selectedSumoMapId,revision:state.sumoRevision});
 tv.emit('sumo:scene_ready',ready());host.emit('sumo:scene_ready',ready());guest.emit('sumo:scene_ready',{...ready(),revision:0});await sleep(50);assert(state.sumoLoading);
 guest.emit('sumo:scene_ready',ready());await sleep(50);assert(state.sumoLoading);
 p=once(tv,'room:sumo_update');late.disconnect();await p;assert.equal(state.sumoPhase,'countdown');assert(!state.sumoLoading);
 tv.emit('host:world_state',{activeGame:'SUMO_ISLAND',sumoState:{...ready(),mapId:state.selectedSumoMapId,phase:'lobby'}});await sleep(30);
 // Old lobby snapshots must not undo the countdown.
 const spectator=await connect();p=once(spectator,'room:sumo_update');spectator.emit('player:join',{roomCode,nickname:'SPECTATOR'});assert.equal((await p).sumoPhase,'countdown');
 p=once(host,'sumo:finished');tv.emit('host:sumo_finished',{podium:[{playerId:host.id,rank:1},{playerId:guest.id,rank:1}]});const result=await p;assert.equal(result.sessionScores[host.id!],10);assert.equal(result.sessionScores[guest.id!],10);
 tv.emit('host:sumo_finished',{podium:[{playerId:host.id,rank:1}]});await sleep(50);
 p=once(tv,'room:sumo_update');host.emit('player:request_play_again');await p;assert(!state.sumoLoading);
 await tutorials(host,guest,spectator);p=once(tv,'room:sumo_update');host.emit('host:start_sumo');await p;assert(state.sumoLoading);
 const revision=state.sumoRevision;
 p=once(tv,'room:sumo_update');guest.emit('sumo:scene_ready',{...ready(),failed:true});await p;assert(!state.sumoLoading&&state.sumoMessage.includes('failed'));
 p=once(tv,'room:sumo_update');host.emit('host:start_sumo');await p;assert(state.sumoRevision>revision);
 p=once(tv,'room:sumo_update',22000);await p;assert(!state.sumoLoading&&state.sumoMessage.includes('20 seconds'));
 p=once(tv,'room:sumo_update');host.emit('host:reset_sumo');await p;assert.equal(state.sumoPhase,'lobby');
 p=once(tv,'game:return_plaza');host.emit('host:return_plaza');await p;
 p=once(tv,'game:launched');host.emit('host:launch_game',{gameId:'BASS_DERBY'});await p;
 let resets=0;tv.on('derby:reset',()=>resets++);guest.emit('host:reset_derby');await sleep(50);assert.equal(resets,0);
 p=once(tv,'player:input');guest.emit('sensor:update',{steer:0,throttle:0,castPower:.42,aimSteer:.3,pullSteer:-.2,ramBoost:true,shockwave:true});const input=await p;assert.equal(input.castPower,.42);assert.equal(input.aimSteer,.3);assert.equal(input.pullSteer,-.2);assert(input.ramBoost&&input.shockwave);
 p=once(tv,'derby:reset');host.emit('host:reset_derby');await p;
 console.log('PASS all Sumo maps, authority, bad IDs, late join/spectator, stale ready/snapshot, disconnect, ties, replay, failure/timeout, Plaza and fishing input/reset authorization');
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>clients.forEach(s=>s.disconnect()));
