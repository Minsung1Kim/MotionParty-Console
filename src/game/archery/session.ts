import type {PlayerData} from '@/lib/types';
import type {ArcherySession,ArcheryShot} from './types';
import {predictImpact,distanceFor,windFor,powerFor} from './ballistics';
export function createArcherySession(revision:number,players:PlayerData[]):ArcherySession {
 return {revision,turn:1,stage:'setup',phase:'aiming',archers:players.map(player=>({player:{...player},participating:false,practiced:false,ready:false,withdrawn:false,rounds:[[],[],[]]})),playerId:null,round:0,winds:[0,revision%2?1.2:-1.2,revision%2?-2.2:2.2],tvReady:false,error:'',awarded:false};
}
export function choosePractice(s:ArcherySession){
 if(s.stage!=='setup'||s.phase!=='aiming')return;
 const id=s.archers.find(a=>a.participating&&!a.practiced&&!a.withdrawn&&a.player.connected)?.player.id??null;
 if(s.playerId!==id){s.turn++;s.shot=undefined;s.result=undefined;}s.playerId=id;
}
export function canStartArchery(s:ArcherySession){
 const a=s.archers.filter(a=>a.participating&&!a.withdrawn);
 return s.stage==='setup'&&s.phase==='aiming'&&s.tvReady&&a.length>0&&a.every(a=>a.player.connected&&a.practiced&&a.ready);
}
export function startArchery(s:ArcherySession){
 if(!canStartArchery(s))return false;
 s.stage='match';s.round=0;s.turn++;s.phase='aiming';s.shot=undefined;s.result=undefined;
 for(const a of s.archers)a.rounds=[[],[],[]];
 s.playerId=s.archers.find(a=>a.participating&&!a.withdrawn)!.player.id;return true;
}
export function acceptShot(s:ArcherySession,id:string,p:ArcheryShot){
 if(p&&s.shot&&p.shotId===s.shot.shotId&&p.turn===s.turn&&p.revision===s.revision&&s.playerId===id)return 'duplicate';
 if(!p||s.stage==='podium'||s.phase!=='aiming'||!s.tvReady||s.playerId!==id||p.turn!==s.turn||p.revision!==s.revision)return 'Wait for your turn.';
 const a=s.archers.find(a=>a.player.id===id);
 if(!a?.participating||a.withdrawn||!a.player.connected)return 'Reconnect your controller.';
 if(typeof p.shotId!=='string'||p.shotId.length<8||p.shotId.length>100||![p.x,p.y,p.power,p.heldMs].every(Number.isFinite)||Math.abs(p.x)>1||Math.abs(p.y)>1||p.power<.35||p.power>1||p.heldMs<120||p.heldMs>3600000)return 'Hold DRAW, then release.';
 s.shot={shotId:p.shotId,turn:p.turn,revision:p.revision,x:p.x,y:p.y,power:powerFor(p.heldMs),heldMs:p.heldMs};s.phase='flying';s.result=undefined;s.error='';return null;
}
/** The TV reports completion, but cannot supply or invent a score. */
export function acceptResult(s:ArcherySession,key:{revision:number;turn:number;shotId:string}){
 if(!key||s.phase!=='flying'||!s.shot||key.revision!==s.revision||key.turn!==s.turn||key.shotId!==s.shot.shotId)return false;
 s.result=predictImpact(s.shot,distanceFor(s),windFor(s));s.phase='result';
 const a=s.archers.find(a=>a.player.id===s.playerId)!;
 if(s.stage==='setup')a.practiced=true;
 else if(!a.withdrawn)a.rounds[s.round].push(s.result.score);
 return true;
}
export function advanceArchery(s:ArcherySession){
 s.phase='aiming';s.turn++;s.shot=undefined;s.result=undefined;
 if(s.stage==='setup'){s.playerId=null;choosePractice(s);return;}
 if(s.stage==='podium')return;
 const eligible=s.archers.filter(a=>a.participating&&!a.withdrawn);
 let next=eligible.find(a=>a.rounds[s.round].length<3);
 if(!next){s.round++;next=eligible[0];}
 if(!next||s.round>=3){s.stage='podium';s.playerId=null;return;}
 s.playerId=next.player.id;
}
export function skipTurn(s:ArcherySession){
 if(s.stage!=='match'||s.phase!=='aiming')return false;
 const a=s.archers.find(a=>a.player.id===s.playerId);if(!a||a.withdrawn)return false;
 while(a.rounds[s.round].length<3)a.rounds[s.round].push(0);
 advanceArchery(s);return true;
}
export const total=(rounds:number[][])=>rounds.flat().reduce((a,b)=>a+b,0);
export function archeryStandings(s:ArcherySession){
 const ranked=s.archers.filter(a=>a.participating&&!a.withdrawn).map(a=>({playerId:a.player.id,name:a.player.name,score:total(a.rounds)})).sort((a,b)=>b.score-a.score);
 return ranked.map(a=>({...a,rank:ranked.findIndex(b=>b.score===a.score)+1}));
}
