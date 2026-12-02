import assert from 'node:assert/strict';
import {io,Socket} from 'socket.io-client';
const url=process.env.TEST_URL||'http://localhost:3000',clients:Socket[]=[];
const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
function once(s:Socket,event:string,ms=4000):Promise<any>{return new Promise((resolve,reject)=>{const t=setTimeout(()=>{s.off(event,listener);reject(Error('Timeout '+event));},ms);function listener(v:any){clearTimeout(t);resolve(v);}s.once(event,listener);});}
async function connect(){const s=io(url,{transports:['websocket'],forceNew:true,reconnection:false});clients.push(s);await once(s,'connect');return s;}
async function join(s:Socket,roomCode:string,extra={}){const p=once(s,'player:joined');s.emit('player:join',{roomCode,nickname:'HOST',...extra});return p;}
async function main(){
 const tv=await connect();let p=once(tv,'host:created');tv.emit('host:create');const {roomCode}=await p;
 const host=await connect(),first=await join(host,roomCode),id=first.player.id,token=first.sessionToken;
 assert.match(token,/^[a-f0-9]{64}$/);
 const guest=await connect();await join(guest,roomCode,{nickname:'GUEST'});
 const duplicate=await connect();p=once(duplicate,'player:error');duplicate.emit('player:join',{roomCode,sessionToken:token});assert.equal((await p).code,'DUPLICATE_TAB');
 p=once(tv,'player:profile_updated');host.emit('player:profile',{avatar:3,celebration:'HOP'});assert.equal((await p).player.profile.avatar,3);
 p=once(tv,'game:launched');host.emit('host:launch_game',{gameId:'BASS_DERBY'});await p;
 p=once(tv,'room:derby_update');host.emit('host:start_derby');const initialDerby=await p;
 p=once(tv,'player:fishing_action');host.emit('fishing:action',{id:1,action:'cast',revision:initialDerby.derbyRevision,castPower:.5});const firstAction=await p;
 p=once(host,'derby:finished');tv.emit('host:derby_finished',{podium:[{playerId:id,rank:1},{playerId:id,rank:1},{playerId:'forged',rank:1}]});
 const scores=(await p).sessionScores;assert.equal(scores[id],10);assert.equal(scores.forged,undefined);
 const stop=once(tv,'player:input');host.disconnect();assert.equal((await stop).throttle,0);await sleep(50);
 let recovered=await connect();const r=await join(recovered,roomCode,{sessionToken:token});
 assert.equal(r.player.id,id);assert.equal(r.player.name,first.player.name);assert.equal(r.player.color,first.player.color);
 assert.equal(r.hostPlayerId,id);assert.equal(r.sessionScores[id],10);assert.equal(r.player.profile.celebration,'HOP');
 p=once(tv,'player:input');recovered.emit('sensor:update',{steer:.5,throttle:1,drift:false});assert.equal((await p).playerId,id);
 p=once(tv,'derby:reset');recovered.emit('host:reset_derby');await p;
 p=once(tv,'room:derby_update');recovered.emit('host:start_derby');const derby=await p;
 p=once(tv,'player:fishing_action');recovered.emit('fishing:action',{id:1,action:'cast',revision:derby.derbyRevision,castPower:.5});assert((await p).id>firstAction.id,'Recovered actions must retain a server monotonic sequence');
 p=once(tv,'game:return_plaza');recovered.emit('host:return_plaza');await p;
 let launches=0;tv.on('game:launched',()=>launches++);guest.emit('host:launch_game',{gameId:'DRIFT_GP'});await sleep(100);assert.equal(launches,0);
 p=once(tv,'game:launched');recovered.emit('host:launch_game',{gameId:'SUMO_ISLAND'});await p;
 p=once(tv,'room:sumo_update');recovered.emit('host:select_sumo_map',{mapId:'rooftop-rumble'});assert.equal((await p).selectedSumoMapId,'rooftop-rumble');
 p=once(tv,'room:sumo_update');recovered.emit('host:start_sumo');const loading=await p;
 recovered.disconnect();await sleep(50);recovered=await connect();const loadingRecovery=await join(recovered,roomCode,{sessionToken:token});assert(loadingRecovery.sumoLoading);
 const ready={mapId:loading.selectedSumoMapId,revision:loading.sumoRevision};
 tv.emit('sumo:scene_ready',ready);guest.emit('sumo:scene_ready',ready);
 await sleep(80);p=once(tv,'room:sumo_update');recovered.emit('sumo:scene_ready',ready);assert.equal((await p).sumoPhase,'countdown');
 p=once(tv,'game:return_plaza');recovered.emit('host:return_plaza');await p;
 // Leave is immediate; temporary disconnect holds ownership until grace expires.
 p=once(tv,'host:player_disconnected');recovered.emit('player:leave');assert.equal((await p).hostPlayerId,guest.id);
 p=once(duplicate,'player:error');duplicate.emit('player:join',{roomCode,sessionToken:token});assert.equal((await p).code,'RECOVERY_EXPIRED');
 const expiry=await connect(),exp=await join(expiry,roomCode,{nickname:'EXPIRY'});
 p=once(tv,'host:player_disconnected',35000);expiry.disconnect();const removed=await p;assert.equal(removed.playerId,exp.player.id);
 const retry=await connect();p=once(retry,'player:error');retry.emit('player:join',{roomCode,sessionToken:exp.sessionToken});assert.equal((await p).code,'RECOVERY_EXPIRED');
 p=once(guest,'player:error');tv.disconnect();await p;
 p=once(retry,'player:error');retry.emit('player:join',{roomCode,sessionToken:exp.sessionToken});assert.equal((await p).code,'ROOM_EXPIRED');
 console.log('PASS secure recovery, stable identity, crown, profile, scores, duplicate tabs, neutral input, authority, permanent leave, grace expiry, room closure');
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>clients.forEach(s=>s.disconnect()));
