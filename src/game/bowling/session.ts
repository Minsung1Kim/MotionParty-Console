import type { PlayerData } from '@/lib/types';
import { FULL_RACK, type BowlingSession, type BowlingThrow } from './types';
import { frameComplete, freshRackAfter, totalScore } from './scoring';
import { validSwing } from './swing';

export function createBowlingSession(revision:number,players:PlayerData[],frames:5|10=5):BowlingSession {
 return {revision,frames,stage:'setup',phase:'aiming',bowlers:players.map(player=>({player:{...player},participating:false,practiced:false,ready:false,bumpers:false,withdrawn:false,frames:[]})),playerId:null,frame:0,turn:1,standing:[...FULL_RACK],tvReady:false,error:'',awarded:false};
}
export function choosePractice(s:BowlingSession){
 if(s.stage!=='setup'||s.phase!=='aiming')return;
 const p=s.bowlers.find(b=>b.participating&&!b.practiced&&b.player.connected&&!b.withdrawn);
 if(s.playerId!==(p?.player.id??null)){s.turn++;s.standing=[...FULL_RACK];s.throw=undefined;s.result=undefined;}
 s.playerId=p?.player.id??null;
}
export function canStartBowling(s:BowlingSession){
 const p=s.bowlers.filter(b=>b.participating&&!b.withdrawn);
 return s.stage==='setup'&&s.tvReady&&s.phase==='aiming'&&p.length>0&&p.every(b=>b.player.connected&&b.practiced&&b.ready);
}
export function startBowling(s:BowlingSession){
 if(!canStartBowling(s))return false;
 s.stage='match';s.frame=0;s.turn++;s.phase='aiming';s.throw=undefined;s.result=undefined;s.standing=[...FULL_RACK];
 for(const b of s.bowlers)b.frames=Array.from({length:s.frames},()=>({rolls:[]}));
 s.playerId=s.bowlers.find(b=>b.participating&&!b.withdrawn)!.player.id;return true;
}
export function acceptThrow(s:BowlingSession,playerId:string,t:BowlingThrow):string|null {
 if(s.throw&&t&&s.throw.throwId===t.throwId&&s.throw.turn===t.turn&&s.throw.revision===t.revision&&s.playerId===playerId)return 'duplicate';
 if(!t||s.stage==='podium'||!s.tvReady||s.phase!=='aiming'||s.playerId!==playerId||s.turn!==t.turn||s.revision!==t.revision)return 'Wait for your turn.';
 const b=s.bowlers.find(b=>b.player.id===playerId);
 if(!b?.player.connected||!b.participating||b.withdrawn)return 'Controller is not participating.';
 if(typeof t.throwId!=='string'||t.throwId.length<8||t.throwId.length>100||!validSwing(t.swing)||
    ![t.position,t.aim,t.spin,t.power].every(Number.isFinite)||Math.abs(t.position)>1||Math.abs(t.aim)>1||Math.abs(t.spin)>1||t.power<.15||t.power>1)return 'A complete swing is required.';
 s.throw={throwId:t.throwId,revision:t.revision,turn:t.turn,position:t.position,aim:t.aim,spin:t.spin,power:t.power,swing:{...t.swing}};
 s.phase='rolling';s.result=undefined;s.error='';return null;
}
export function acceptResult(s:BowlingSession,key:{revision:number;turn:number;throwId:string},fallen:number[]):boolean {
 if(s.phase!=='rolling'||!s.throw||s.revision!==key.revision||s.turn!==key.turn||s.throw.throwId!==key.throwId||
    !Array.isArray(fallen)||fallen.some(id=>!Number.isInteger(id)||!s.standing.includes(id))||new Set(fallen).size!==fallen.length)return false;
 const b=s.bowlers.find(b=>b.player.id===s.playerId)!;
 const count=fallen.length;
 let label=count===0?'GUTTER / MISS':count+' PINS';
 if(s.stage==='setup'){b.practiced=true;label=count===10?'PRACTICE STRIKE':'PRACTICE COMPLETE';}
 else if(!b.withdrawn){
  const f=b.frames[s.frame],before=s.standing.length;
  f.rolls.push(count);
  if(count===10&&before===10)label='STRIKE';
  else if(count===before&&before<10)label='SPARE';
 }
 s.standing=s.standing.filter(id=>!fallen.includes(id));
 s.phase='result';s.result={pins:count,label,fallen:[...fallen]};return true;
}
export function advanceBowling(s:BowlingSession){
 const previous=s.bowlers.find(b=>b.player.id===s.playerId);
 s.phase='aiming';s.turn++;s.throw=undefined;s.result=undefined;
 if(s.stage==='setup'){s.standing=[...FULL_RACK];s.playerId=null;choosePractice(s);return;}
 if(s.stage==='podium')return;
 if(previous&&!previous.withdrawn&&!frameComplete(previous.frames[s.frame].rolls,s.frame===s.frames-1)){
  if(freshRackAfter(previous.frames[s.frame].rolls,s.frame===s.frames-1))s.standing=[...FULL_RACK];
  return;
 }
 const eligible=s.bowlers.filter(b=>b.participating&&!b.withdrawn);
 let next=eligible.find(b=>!frameComplete(b.frames[s.frame].rolls,s.frame===s.frames-1));
 if(!next){s.frame++;next=eligible[0];}
 if(!next||s.frame>=s.frames){s.stage='podium';s.playerId=null;s.standing=[];return;}
 s.playerId=next.player.id;s.standing=[...FULL_RACK];
}
export function skipFrame(s:BowlingSession){
 if(s.stage!=='match'||s.phase!=='aiming')return false;
 const b=s.bowlers.find(b=>b.player.id===s.playerId);
 if(!b||b.withdrawn)return false;
 while(!frameComplete(b.frames[s.frame].rolls,s.frame===s.frames-1))b.frames[s.frame].rolls.push(0);
 advanceBowling(s);return true;
}
export function bowlingStandings(s:BowlingSession){
 const ranked=s.bowlers.filter(b=>b.participating&&!b.withdrawn).map(b=>({playerId:b.player.id,name:b.player.name,color:b.player.color,score:totalScore(b.frames,s.frames)})).sort((a,b)=>b.score-a.score);
 return ranked.map((b,i)=>({...b,rank:ranked.findIndex(p=>p.score===b.score)+1}));
}
