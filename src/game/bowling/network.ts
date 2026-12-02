import { beginTutorial, endTutorial, tutorialReady } from '../tutorial';
import type { Socket } from 'socket.io';
import type { RoomState, PlayerData } from '@/lib/types';
import type { BowlingThrow } from './types';
import { acceptResult, acceptThrow, advanceBowling, bowlingStandings, choosePractice, createBowlingSession, skipFrame, startBowling } from './session';
type Entry={type:'host'|'player';roomCode:string;playerId?:string};
export function createBowlingNetwork(rooms:Map<string,RoomState>,registry:Map<string,Entry>,broadcast:(room:RoomState,event:string,payload?:unknown)=>void){
 const timers=new Map<string,ReturnType<typeof setTimeout>>();
 const watchdogs=new Map<string,ReturnType<typeof setTimeout>>();
 const clear=(room:RoomState)=>{clearTimeout(timers.get(room.code));timers.delete(room.code);clearTimeout(watchdogs.get(room.code));watchdogs.delete(room.code);};
 const sync=(room:RoomState)=>broadcast(room,'bowling:session',room.bowling);
 const award=(room:RoomState)=>{
  const s=room.bowling;if(!s||s.stage!=='podium'||s.awarded)return;
  s.awarded=true;
  for(const p of bowlingStandings(s)){room.sessionScores[p.playerId]=(room.sessionScores[p.playerId]??0)+(p.rank===1?10:p.rank===2?7:p.rank===3?5:2);}
  broadcast(room,'room:session_update',{hostPlayerId:room.hostPlayerId,activeGame:room.activeGame,sessionScores:room.sessionScores,sessionRoster:room.sessionRoster});
 };
 const reset=(room:RoomState)=>{
  beginTutorial(room,broadcast);
  clear(room);room.bowling=createBowlingSession((room.bowling?.revision??0)+1,Object.values(room.players),room.bowling?.frames??5);sync(room);
 };
 const afterResult=(room:RoomState)=>{
  clear(room);
  const s=room.bowling!;
  timers.set(room.code,setTimeout(()=>{
   timers.delete(room.code);
   if(rooms.get(room.code)!==room||room.bowling!==s||room.activeGame!=='BOWLING_CLUB')return;
   advanceBowling(s);award(room);sync(room);
  },s.result?.label.includes('STRIKE')||s.result?.label==='SPARE'?1900:1100));
 };
 const join=(room:RoomState,player:PlayerData)=>{
  const s=room.bowling;if(!s||room.activeGame!=='BOWLING_CLUB')return;
  const b=s.bowlers.find(b=>b.player.id===player.id);
  if(b)b.player={...player};
  else s.bowlers.push({player:{...player},participating:false,practiced:false,ready:false,bumpers:false,withdrawn:false,frames:[]});
  choosePractice(s);sync(room);
 };
 const depart=(room:RoomState,id:string,permanent:boolean)=>{
  const s=room.bowling;if(!s||room.activeGame!=='BOWLING_CLUB')return;
  const b=s.bowlers.find(b=>b.player.id===id);if(!b)return;
  b.player.connected=false;b.ready=false;
  if(permanent)b.withdrawn=true;
  if(s.stage==='setup'&&s.phase==='aiming')choosePractice(s);
  if(permanent&&s.stage==='match'&&s.playerId===id&&s.phase==='aiming'){advanceBowling(s);award(room);}
  sync(room);
 };
 const attach=(socket:Socket)=>{
  let lastAim=0;
  const context=()=>{const e=registry.get(socket.id),r=e&&rooms.get(e.roomCode);return e&&r?.activeGame==='BOWLING_CLUB'&&r.bowling?{e,r,s:r.bowling}:null;};
  const host=(c:NonNullable<ReturnType<typeof context>>)=>c.e.type==='host'||c.r.hostPlayerId===c.e.playerId;
  socket.on('bowling:settings',(p:{frames?:number})=>{const c=context();if(!c||!host(c)||c.s.stage!=='setup'||c.s.phase!=='aiming'||![5,10].includes(p?.frames??0))return;c.s.frames=p.frames as 5|10;sync(c.r);});
  socket.on('bowling:enroll',(p:{participating:boolean;bumpers?:boolean})=>{
   const c=context();if(!c||c.e.type!=='player'||c.s.stage!=='setup'||typeof p?.participating!=='boolean')return;
   const b=c.s.bowlers.find(b=>b.player.id===c.e.playerId);if(!b||c.s.phase!=='aiming'&&c.s.playerId===b.player.id)return;
   b.participating=p.participating;b.withdrawn=false;b.ready=false;b.practiced=false;
   b.bumpers=!!p.bumpers;choosePractice(c.s);sync(c.r);
  });
  socket.on('bowling:aim',(p:{revision:number;turn:number;position:number;aim:number;spin:number;power:number})=>{
   const c=context();if(!c||c.e.type!=='player'||c.s.phase!=='aiming'||c.s.playerId!==c.e.playerId||p?.revision!==c.s.revision||p.turn!==c.s.turn||![p.position,p.aim,p.spin,p.power].every(Number.isFinite)||Math.abs(p.position)>1||Math.abs(p.aim)>1||Math.abs(p.spin)>1||p.power<.15||p.power>1)return;
   const now=Date.now();if(now-lastAim<80)return;lastAim=now;
   broadcast(c.r,'bowling:aim',{revision:p.revision,turn:p.turn,position:p.position,aim:p.aim,spin:p.spin,power:p.power});
  });
  socket.on('bowling:ready',(p:{ready:boolean})=>{
   const c=context();if(!c||c.e.type!=='player'||c.s.stage!=='setup'||typeof p?.ready!=='boolean')return;
   const b=c.s.bowlers.find(b=>b.player.id===c.e.playerId);if(!b?.participating||!b.practiced)return;
   b.ready=p.ready;sync(c.r);
  });
  socket.on('bowling:start',()=>{const c=context();if(!c||!host(c)||!tutorialReady(c.r)||!startBowling(c.s))return;endTutorial(c.r,broadcast);sync(c.r);});
  socket.on('bowling:replay',()=>{const c=context();if(!c||!host(c)||c.s.stage!=='podium')return;reset(c.r);});
  socket.on('bowling:skip',()=>{const c=context();if(!c||!host(c)||!skipFrame(c.s))return;award(c.r);sync(c.r);});
  socket.on('bowling:scene_ready',(p:{revision:number;failed?:boolean})=>{
   const c=context();if(!c||c.e.type!=='host'||p?.revision!==c.s.revision)return;
   c.s.tvReady=!p.failed;c.s.error=p.failed?'Bowling physics could not load. Retry the lane.':'';
   // Fail closed. Never turn a failed simulation into invented pinfall.
   if(p.failed&&c.s.phase==='rolling'){clear(c.r);c.s.phase='aiming';c.s.throw=undefined;c.s.turn++;}
   sync(c.r);
  });
  socket.on('bowling:retry',()=>{const c=context();if(!c||!host(c)||c.s.tvReady)return;clear(c.r);c.s.revision++;c.s.phase='aiming';c.s.throw=undefined;c.s.turn++;c.s.error='';sync(c.r);});
  socket.on('bowling:throw',(p:BowlingThrow,ack?:(r:{ok:boolean;message?:string})=>void)=>{
   const c=context();if(!c||c.e.type!=='player'){if(typeof ack==='function')ack({ok:false,message:'Reconnect to the room.'});return;}
   const error=acceptThrow(c.s,c.e.playerId!,p);
   if(typeof ack==='function')ack({ok:!error||error==='duplicate',message:error??undefined});
   if(error)return;
   sync(c.r);
   const s=c.s,turn=s.turn;
   watchdogs.set(c.r.code,setTimeout(()=>{
    watchdogs.delete(c.r.code);
    if(c.r.bowling!==s||s.turn!==turn||s.phase!=='rolling')return;
    s.phase='aiming';s.throw=undefined;s.turn++;s.tvReady=false;s.error='The lane stopped responding. Retry the lane; this throw was not scored.';sync(c.r);
   },18000));
  });
  socket.on('bowling:result',(p:{revision:number;turn:number;throwId:string;fallen:number[]},ack?:(r:{ok:boolean})=>void)=>{
   const c=context();if(!c||c.e.type!=='host'){if(typeof ack==='function')ack({ok:false});return;}
   const duplicate=c.s.phase==='result'&&p?.revision===c.s.revision&&p.turn===c.s.turn&&p.throwId===c.s.throw?.throwId;
   const accepted=!!p&&acceptResult(c.s,p,p.fallen);
   if(typeof ack==='function')ack({ok:accepted||duplicate});
   if(accepted){sync(c.r);afterResult(c.r);}
  });
 };
 return {attach,reset,join,depart,clear};
}
