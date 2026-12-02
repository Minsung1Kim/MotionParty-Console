import { beginTutorial, endTutorial, tutorialReady } from '../tutorial';
import type { Socket } from 'socket.io';
import type { RoomState, PlayerData } from '@/lib/types';
import type { ArcheryShot } from './types';
import { acceptResult, acceptShot, advanceArchery, archeryStandings, choosePractice, createArcherySession, skipTurn, startArchery } from './session';
type Entry={type:'host'|'player';roomCode:string;playerId?:string};
export function createArcheryNetwork(rooms:Map<string,RoomState>,registry:Map<string,Entry>,broadcast:(room:RoomState,event:string,payload?:unknown)=>void){
 const timers=new Map<string,ReturnType<typeof setTimeout>>();
 const watchdogs=new Map<string,ReturnType<typeof setTimeout>>();
 const clear=(room:RoomState)=>{clearTimeout(timers.get(room.code));timers.delete(room.code);clearTimeout(watchdogs.get(room.code));watchdogs.delete(room.code);};
 const sync=(room:RoomState)=>broadcast(room,'archery:session',room.archery);
 const award=(room:RoomState)=>{
  const s=room.archery;if(!s||s.stage!=='podium'||s.awarded)return;
  s.awarded=true;
  for(const p of archeryStandings(s)){room.sessionScores[p.playerId]=(room.sessionScores[p.playerId]??0)+(p.rank===1?10:p.rank===2?7:p.rank===3?5:2);}
  broadcast(room,'room:session_update',{hostPlayerId:room.hostPlayerId,activeGame:room.activeGame,sessionScores:room.sessionScores,sessionRoster:room.sessionRoster});
 };
 const reset=(room:RoomState)=>{
  beginTutorial(room,broadcast);
  clear(room);room.archery=createArcherySession((room.archery?.revision??0)+1,Object.values(room.players));sync(room);
 };
 const afterResult=(room:RoomState)=>{
  clear(room);
  const s=room.archery!;
  timers.set(room.code,setTimeout(()=>{
   timers.delete(room.code);
   if(rooms.get(room.code)!==room||room.archery!==s||room.activeGame!=='ARCHERY_GROVE')return;
   advanceArchery(s);award(room);sync(room);
  },2200));
 };
 const join=(room:RoomState,player:PlayerData)=>{
  const s=room.archery;if(!s||room.activeGame!=='ARCHERY_GROVE')return;
  const b=s.archers.find(b=>b.player.id===player.id);
  if(b)b.player={...player};
  else s.archers.push({player:{...player},participating:false,practiced:false,ready:false,withdrawn:false,rounds:[[],[],[]]});
  choosePractice(s);sync(room);
 };
 const depart=(room:RoomState,id:string,permanent:boolean)=>{
  const s=room.archery;if(!s||room.activeGame!=='ARCHERY_GROVE')return;
  const b=s.archers.find(b=>b.player.id===id);if(!b)return;
  b.player.connected=false;b.ready=false;
  if(permanent)b.withdrawn=true;
  if(s.stage==='setup'&&s.phase==='aiming')choosePractice(s);
  if(permanent&&s.stage==='match'&&s.playerId===id&&s.phase==='aiming'){advanceArchery(s);award(room);}
  sync(room);
 };
 const attach=(socket:Socket)=>{
  let lastAim=0;
  const context=()=>{const e=registry.get(socket.id),r=e&&rooms.get(e.roomCode);return e&&r?.activeGame==='ARCHERY_GROVE'&&r.archery?{e,r,s:r.archery}:null;};
  const host=(c:NonNullable<ReturnType<typeof context>>)=>c.e.type==='host'||c.r.hostPlayerId===c.e.playerId;
  socket.on('archery:enroll',(p:{participating:boolean;})=>{
   const c=context();if(!c||c.e.type!=='player'||c.s.stage!=='setup'||typeof p?.participating!=='boolean')return;
   const b=c.s.archers.find(b=>b.player.id===c.e.playerId);if(!b||c.s.phase!=='aiming'&&c.s.playerId===b.player.id)return;
   b.participating=p.participating;b.withdrawn=false;b.ready=false;b.practiced=false;
   choosePractice(c.s);sync(c.r);
  });
  socket.on('archery:aim',(p:{revision:number;turn:number;x:number;y:number;power:number;drawing:boolean})=>{
   const c=context();if(!c||c.e.type!=='player'||c.s.phase!=='aiming'||c.s.playerId!==c.e.playerId||p?.revision!==c.s.revision||p.turn!==c.s.turn||![p.x,p.y,p.power].every(Number.isFinite)||Math.abs(p.x)>1||Math.abs(p.y)>1||p.power<.35||p.power>1||typeof p.drawing!=='boolean')return;
   const now=Date.now();if(now-lastAim<45)return;lastAim=now;
   broadcast(c.r,'archery:aim',{revision:p.revision,turn:p.turn,x:p.x,y:p.y,power:p.power,drawing:p.drawing});
  });
  socket.on('archery:ready',(p:{ready:boolean})=>{
   const c=context();if(!c||c.e.type!=='player'||c.s.stage!=='setup'||typeof p?.ready!=='boolean')return;
   const b=c.s.archers.find(b=>b.player.id===c.e.playerId);if(!b?.participating||!b.practiced)return;
   b.ready=p.ready;sync(c.r);
  });
  socket.on('archery:start',()=>{const c=context();if(!c||!host(c)||!tutorialReady(c.r)||!startArchery(c.s))return;endTutorial(c.r,broadcast);sync(c.r);});
  socket.on('archery:replay',()=>{const c=context();if(!c||!host(c)||c.s.stage!=='podium')return;reset(c.r);});
  socket.on('archery:skip',()=>{const c=context();if(!c||!host(c)||!skipTurn(c.s))return;award(c.r);sync(c.r);});
  socket.on('archery:scene_ready',(p:{revision:number;failed?:boolean})=>{
   const c=context();if(!c||c.e.type!=='host'||p?.revision!==c.s.revision)return;
   c.s.tvReady=!p.failed;c.s.error=p.failed?'The grove could not load. Retry the scene.':'';
   // Fail closed. Never turn a failed simulation into an invented score.
   if(p.failed&&c.s.phase==='flying'){clear(c.r);c.s.phase='aiming';c.s.shot=undefined;c.s.turn++;}
   sync(c.r);
  });
  socket.on('archery:retry',()=>{const c=context();if(!c||!host(c)||c.s.tvReady)return;clear(c.r);c.s.revision++;c.s.phase='aiming';c.s.shot=undefined;c.s.turn++;c.s.error='';sync(c.r);});
  socket.on('archery:shot',(p:ArcheryShot,ack?:(r:{ok:boolean;message?:string})=>void)=>{
   const c=context();if(!c||c.e.type!=='player'){if(typeof ack==='function')ack({ok:false,message:'Reconnect to the room.'});return;}
   const error=acceptShot(c.s,c.e.playerId!,p);
   if(typeof ack==='function')ack({ok:!error||error==='duplicate',message:error??undefined});
   if(error)return;
   sync(c.r);
   const s=c.s,turn=s.turn;
   watchdogs.set(c.r.code,setTimeout(()=>{
    watchdogs.delete(c.r.code);
    if(c.r.archery!==s||s.turn!==turn||s.phase!=='flying')return;
    s.phase='aiming';s.shot=undefined;s.turn++;s.tvReady=false;s.error='The grove stopped responding. Retry; this arrow was not scored.';sync(c.r);
   },10000));
  });
  socket.on('archery:result',(p:{revision:number;turn:number;shotId:string},ack?:(r:{ok:boolean})=>void)=>{
   const c=context();if(!c||c.e.type!=='host'){if(typeof ack==='function')ack({ok:false});return;}
   const duplicate=c.s.phase==='result'&&p?.revision===c.s.revision&&p.turn===c.s.turn&&p.shotId===c.s.shot?.shotId;
   const accepted=!!p&&acceptResult(c.s,p);
   if(typeof ack==='function')ack({ok:accepted||duplicate});
   if(accepted){sync(c.r);afterResult(c.r);}
  });
 };
 return {attach,reset,join,depart,clear};
}
