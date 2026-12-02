import type {ArcheryAim,ArcheryImpact,ArcherySession} from './types';
export const TARGET_RADIUS=1.2,TARGET_HEIGHT=2.4,GRAVITY=9.81;
export const distances=[10,20,30] as const;
export const distanceFor=(s:ArcherySession)=>s.stage==='setup'?10:distances[Math.min(2,s.round)];
export const windFor=(s:ArcherySession)=>s.stage==='setup'?0:s.winds[Math.min(2,s.round)];
export function powerFor(ms:number){return Math.min(1,.35+Math.max(0,ms)/1000*.65);}
export function ringScore(x:number,y:number){
 const radius=Math.hypot(x,y);
 if(!Number.isFinite(radius)||radius>TARGET_RADIUS+1e-9)return 0;
 return Math.max(1,10-Math.floor(Math.max(0,radius-1e-9)/(TARGET_RADIUS/10)));
}
export function velocity(aim:Pick<ArcheryAim,'x'|'y'|'power'>){
 const speed=18+aim.power*18;
 // Screen-right is world -X when looking down +Z. Neutral aim lifts slightly.
 const yaw=-aim.x*.16,pitch=.10+aim.y*.22;
 return {x:Math.sin(yaw)*Math.cos(pitch)*speed,y:Math.sin(pitch)*speed,z:Math.cos(yaw)*Math.cos(pitch)*speed};
}
export function arrowAt(aim:Pick<ArcheryAim,'x'|'y'|'power'>,wind:number,t:number):[number,number,number]{
 const v=velocity(aim);return [v.x*t+.5*wind*t*t,1.5+v.y*t-.5*GRAVITY*t*t,v.z*t];
}
export function predictImpact(aim:Pick<ArcheryAim,'x'|'y'|'power'>,distance:number,wind:number):ArcheryImpact{
 const time=distance/velocity(aim).z,[x,y]=arrowAt(aim,wind,time);
 // A ground strike before the target is a miss.
 return {x,y:y-TARGET_HEIGHT,time,score:y<0?0:ringScore(x,y-TARGET_HEIGHT)};
}
/** Fixed-step flight with an exact swept target-plane intersection. */
export class ArrowFlight {
 elapsed=0;position:[number,number,number]=[0,1.5,0];impact:ArcheryImpact|null=null;
 constructor(readonly aim:Pick<ArcheryAim,'x'|'y'|'power'>,readonly distance:number,readonly wind:number){}
 step(dt=1/120){
  const crossing=predictImpact(this.aim,this.distance,this.wind);
  this.elapsed=Math.min(this.elapsed+dt,crossing.time);
  this.position=arrowAt(this.aim,this.wind,this.elapsed);
  if(this.elapsed>=crossing.time){this.impact=crossing;return true;}return false;
 }
}

/** Calm-weather sight: compensates for drop at the current draw power.
 * Wind remains a real displacement that the player must judge. */
export function directionAtTarget(aim:Pick<ArcheryAim,'x'|'y'|'power'>,distance:number){
 const hit=predictImpact(aim,distance,0);return {x:hit.x,y:hit.y};
}
