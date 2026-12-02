import type { SwingEvidence } from './types';
export interface MotionSample { time:number; acceleration:number; rotation:number }
/** First deliberate movement loads the backswing. Only the opposite, forward
 * stroke can release. Sign-independent so either hand/phone grip works. */
export class BowlingSwing {
 private started=0;private last=0;private filtered=0;private angle=0;private direction=0;
 private back=0;private forward=0;private forwardTime=0;private peakRotation=0;
 private impulse=0;private peak=0;private samples=0;private armed=false;
 arm(now:number){this.cancel();this.started=this.last=now;this.armed=true;}
 cancel(){this.armed=false;this.filtered=this.angle=this.direction=this.back=this.forward=this.forwardTime=this.peakRotation=this.impulse=this.peak=this.samples=0;}
 sample(s:MotionSample){
  if(!this.armed||!Number.isFinite(s.rotation)||!Number.isFinite(s.acceleration))return;
  const gap=s.time-this.last;if(gap<=0)return;
  if(gap>900||s.time-this.started>10000){this.cancel();return;}
  this.last=s.time;this.samples++;
  const dt=Math.min(gap/1000,.1);
  this.filtered+=(Math.max(-500,Math.min(500,s.rotation))-this.filtered)*(1-Math.exp(-dt/.045));
  this.angle+=this.filtered*dt;
  if(!this.direction&&Math.abs(this.angle)>=6)this.direction=Math.sign(this.angle);
  if(!this.direction)return;
  const traveled=this.angle*this.direction;
  this.back=Math.max(this.back,traveled);
  this.forward=Math.max(0,this.back-traveled);
  if(this.back>=10&&this.filtered*this.direction < -15){
   this.forwardTime+=dt*1000;
   this.peakRotation=Math.max(this.peakRotation,Math.abs(this.filtered));
   const a=Math.min(40,Math.abs(s.acceleration));
   this.peak=Math.max(this.peak,a);this.impulse+=Math.max(0,a-.65)*dt;
  }
 }
 private evidence(now:number):SwingEvidence{return {duration:now-this.started,back:this.back,forward:this.forward,peak:this.peak};}
 private qualifies(now:number){return this.armed&&this.samples>=6&&this.forwardTime>=100&&this.forward>=Math.max(18,this.back*.9)&&validSwing(this.evidence(now));}
 get power(){return Math.max(.3,Math.min(1,.3+this.peakRotation/220*.45+this.impulse*.045));}
 get stage(){return !this.armed?'idle':this.back<10?'backswing':'forward';}
 takeAutomatic(now:number){
  if(!this.qualifies(now)||this.filtered*this.direction>=-15||now-this.last>150)return null;
  return this.release(now);
 }
 release(now:number){
  const swing=this.evidence(now),valid=this.qualifies(now)&&now-this.last<=600,power=this.power;
  this.cancel();return valid?{power,swing}:null;
 }
}
export function validSwing(s:SwingEvidence|undefined){
 return !!s&&[s.duration,s.back,s.forward,s.peak].every(Number.isFinite)&&
 s.duration>=300&&s.duration<=10000&&s.back>=10&&s.back<=1500&&s.forward>=18&&s.forward<=2500&&s.peak>=.7&&s.peak<=40;
}
