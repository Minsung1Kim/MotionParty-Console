import type { WorldStatePacket } from './types';
export type Feedback = { label:string; sound:'charge'|'boost'|'impact'|'pulse'|'warn'|'win'|'cast'|'snap'|'hook' };
// One detector per controller; the first snapshot of each round establishes a baseline.
export class GameFeedback {
 private previous:WorldStatePacket|null=null;
 sample(packet:WorldStatePacket,id:string):Feedback[] {
  const old=this.previous;this.previous=packet;
  if(!old||old.activeGame!==packet.activeGame||old.trackRevision!==packet.trackRevision||old.sumoState?.revision!==packet.sumoState?.revision||old.fishingState?.revision!==packet.fishingState?.revision)return [];
  const events:Feedback[]=[];
  const add=(label:string,sound:Feedback['sound'])=>events.push({label,sound});
  const p=packet.players.find(p=>p.id===id),q=old.players.find(p=>p.id===id);
  if(packet.activeGame==='DRIFT_GP'&&p&&q){
   if((p.driftCharge??0)>(q.driftCharge??0))add(p.driftCharge===2?'TURBO II · RELEASE!':'TURBO I · CHARGED','charge');
   if(p.boosting&&!q.boosting)add('TURBO RELEASE','boost');
   if((p.impact&&!q.impact)||(p.impactSerial??0)>(q.impactSerial??0))add('IMPACT · RECOVER','impact');
   if(q.heldItem&&!p.heldItem)add('ITEM DEPLOYED','pulse');
   if(p.finished&&!q.finished)add('CHECKERED FLAG','win');
  }
  const a=packet.fishingState?.anglers[id],b=old.fishingState?.anglers[id];
  if(a&&b){
   if(a.state==='CASTING'&&b.state!=='CASTING')add('CAST AWAY','cast');
   if(a.state==='REELING'&&b.state!=='REELING')add('HOOK SET · KEEP TENSION SAFE','hook');
   if(a.snapReason&&a.snapReason!==b.snapReason)add('LINE BROKE · CAST AGAIN','snap');
  }
  const k=packet.sumoState?.karts[id],l=old.sumoState?.karts[id];
  if(k&&l){
   if(k.ramCharge>=1&&l.ramCharge<1)add('RAM READY','charge');
   if(k.isRamming&&!l.isRamming)add('RAM BURST','boost');
   if((k.shockwaveCooldown??0)>(l.shockwaveCooldown??0)+.5)add('DEFENSIVE PULSE','pulse');
   if((k.impactSerial??0)>(l.impactSerial??0))add('CONTACT!','impact');
   if(!k.isAlive&&l.isAlive)add('ELIMINATED · SPECTATING','snap');
   if(packet.sumoState?.ringDropWarning&&!old.sumoState?.ringDropWarning)add('ZONE SHRINKING · MOVE IN','warn');
  }
  return events;
 }
 reset(){this.previous=null;}
}
