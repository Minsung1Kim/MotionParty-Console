import {BALL_RADIUS,LANE_HALF} from './geometry';
export interface BowlingAim {position:number;aim:number;spin:number;power?:number}
export function laneLaunch(t:BowlingAim){
 const speed=19+(t.power??.65)*14,angle=-t.aim*.055;
 return {x:t.position*-1.2,z:1.1,vx:Math.sin(angle)*speed,vz:Math.cos(angle)*speed};
}
/** Same lane steering force for the live ball and the pre-shot guide. */
export function laneVelocity(vx:number,vz:number,z:number,spin:number,dt:number){
 return {x:vx-spin*(z>27?.65:.12)*dt,z:Math.max(vz-.35*dt,12)};
}
/** Medium-power estimate until a forward stroke supplies a live power reading.
 * Stops at a gutter; reflects off optional bumpers. Pin collisions are excluded. */
export function previewPath(aim:BowlingAim,bumpers=false){
 let {x,z,vx,vz}=laneLaunch(aim);
 const points:{x:number;z:number}[]=[{x,z}],dt=1/120;
 for(let step=0;step<650&&z<52.5;step++){
  const v=laneVelocity(vx,vz,z,aim.spin,dt);vx=v.x;vz=v.z;x+=vx*dt;z+=vz*dt;
  if(bumpers&&Math.abs(x)>1.61-BALL_RADIUS){x=Math.sign(x)*(1.61-BALL_RADIUS);vx=-vx*.65;}
  if(!bumpers&&Math.abs(x)>LANE_HALF+.08){points.push({x:Math.sign(x)*(LANE_HALF+.08),z});break;}
  if(step%6===0)points.push({x,z});
 }
 if(z>=52.5)points.push({x,z});
 return points;
}
