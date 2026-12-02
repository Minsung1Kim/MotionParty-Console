import assert from 'node:assert/strict';
import {io, type Socket} from 'socket.io-client';
const base=process.env.TEST_URL??'http://localhost:3000';
const sockets:Socket[]=[];
function open(){
  const socket=io(base,{transports:['websocket'],autoConnect:false,forceNew:true});
  sockets.push(socket);socket.connect();return socket;
}
async function event(s:Socket,name:string,action:()=>void):Promise<any>{
  return new Promise((resolve,reject)=>{
    const receive=(data:unknown)=>{clearTimeout(timer);resolve(data);};
    const timer=setTimeout(()=>{s.off(name,receive);reject(new Error('Missing '+name));},4000);
    s.once(name,receive);action();
  });
}
async function verify(){
  const tv=open(),primary=open(),guest=open(),other=open();
  const room=await event(tv,'host:created',()=>tv.emit('host:create'));
  assert.equal(room.contentMode,'clean');
  const fresh=await event(other,'host:created',()=>other.emit('host:create'));
  assert.equal(fresh.contentMode,'clean');
  const join=(s:Socket,sessionToken?:string)=>event(s,'player:joined',()=>s.emit('player:join',{roomCode:room.roomCode,nickname:'TEST',sessionToken}));
  const first=await join(primary);
  assert.equal(first.contentMode,'clean');
  assert.equal(await event(primary,'room:content_mode',()=>tv.emit('host:set_content_mode','mature')),'mature');
  const second=await join(guest);
  assert.equal(second.contentMode,'mature');
  guest.emit('host:set_content_mode','clean');primary.emit('host:set_content_mode','invalid');
  const probe=open();assert.equal((await join(probe)).contentMode,'mature');
  const isolated=open();
  assert.equal((await event(isolated,'player:joined',()=>isolated.emit('player:join',{roomCode:fresh.roomCode}))).contentMode,'clean');
  guest.disconnect();const recovered=open();assert.equal((await join(recovered,second.sessionToken)).contentMode,'mature');
  await event(tv,'game:launched',()=>primary.emit('host:launch_game',{gameId:'PARTY_TOURNEY'}));
  assert.equal((await event(tv,'player:input',()=>primary.emit('sensor:update',{fire:true}))).fire,true);
  assert.equal(await event(recovered,'room:content_mode',()=>primary.emit('host:set_content_mode','clean')),'clean');
  assert.equal((await event(tv,'player:input',()=>primary.emit('sensor:update',{fire:true}))).fire,false);
  await event(tv,'game:return_plaza',()=>primary.emit('host:return_plaza'));
  assert.equal((await join(open())).contentMode,'clean');
  console.log('PASS default, room isolation, late join, recovery, host authority, tournament and server fire gate.');
}
verify().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>sockets.forEach(s=>s.disconnect()));
