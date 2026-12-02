import {laneLaunch,laneVelocity} from './trajectory';
import RAPIER from '@dimforge/rapier3d-compat';
import { BALL_RADIUS, LANE_HALF, PIN_POSITIONS, pinHull } from './geometry';
import type { BodyPose, BowlingThrow, BowlingSnapshot } from './types';

let initialization:Promise<void>|undefined;
export function initializeBowlingPhysics(){return initialization??=RAPIER.init().catch(error=>{initialization=undefined;throw error;});}
const pose=(body:RAPIER.RigidBody):BodyPose=>{const p=body.translation(),q=body.rotation();return [p.x,p.y,p.z,q.x,q.y,q.z,q.w].map(n=>Math.round(n*10000)/10000) as BodyPose;};
export class BowlingPhysics {
 readonly world:RAPIER.World;
 readonly pins=new Map<number,RAPIER.RigidBody>();
 ball:RAPIER.RigidBody|null=null;
 elapsed=0; gutter=false; impact=0; private quiet=0; private spin=0; private hit=false;
 private deckAt=0; private lastSpeed=0; private bumpers=false; private rolling=false;
 constructor(standing:number[],bumpers:boolean) {
  this.bumpers=bumpers;
  this.world=new RAPIER.World({x:0,y:-29.43,z:0});
  this.world.timestep=1/120;
  this.world.numSolverIterations=12;
  this.world.createCollider(RAPIER.ColliderDesc.cuboid(LANE_HALF,.15,31).setTranslation(0,-.15,29).setFriction(.12).setRestitution(.08));
  // Recessed gutter beds; once a ball enters a gutter it cannot re-enter play.
  for(const side of [-1,1]){
   this.world.createCollider(RAPIER.ColliderDesc.cuboid(.4,.15,31).setTranslation(side*2,-.56,29).setFriction(.12));
   this.world.createCollider(RAPIER.ColliderDesc.cuboid(.1,1.4,31).setTranslation(side*2.5,.6,29).setRestitution(.25));
   if(bumpers)this.world.createCollider(RAPIER.ColliderDesc.cuboid(.1,.4,26).setTranslation(side*1.71,.3,26).setRestitution(.65).setFriction(.05));
  }
  this.world.createCollider(RAPIER.ColliderDesc.cuboid(3,2,.3).setTranslation(0,1.5,59).setRestitution(.05));
  for(const id of standing){
   const p=PIN_POSITIONS[id];
   const b=this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x,.58,p.z).setLinearDamping(.25).setAngularDamping(.35).setCcdEnabled(true));
   const shape=RAPIER.ColliderDesc.convexHull(pinHull());
   if(!shape)throw Error('Pin collider could not be created');
   this.world.createCollider(shape.setMass(1.5).setFriction(.28).setRestitution(.3),b);
   this.pins.set(id,b);
  }
  // Let the rack settle before accepting a throw.
  for(let i=0;i<30;i++)this.world.step();
 }
 launch(t:Pick<BowlingThrow,'position'|'aim'|'spin'|'power'>) {
  if(this.ball)return;
  const launch=laneLaunch(t),speed=Math.hypot(launch.vx,launch.vz);
  this.ball=this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(launch.x,BALL_RADIUS+.025,launch.z)
   .setLinvel(launch.vx,0,launch.vz).setAngvel({x:speed/BALL_RADIUS,y:-t.spin*3,z:0}).setCcdEnabled(true));
  this.world.createCollider(RAPIER.ColliderDesc.ball(BALL_RADIUS).setMass(6).setFriction(.08).setRestitution(.25),this.ball);
  this.spin=t.spin;this.rolling=true;
 }
 step(dt=1/120){
  if(!this.rolling||!this.ball)return false;
  this.elapsed+=dt;
  const p=this.ball.translation(),v=this.ball.linvel();
  if(!this.bumpers&&Math.abs(p.x)>LANE_HALF+.08)this.gutter=true;
  if(this.gutter&&p.z<52){this.ball.setTranslation({x:Math.sign(p.x||1)*2,y:p.y,z:p.z},true);this.ball.setLinvel({x:0,y:v.y,z:Math.max(v.z,12)},true);}
  else if(p.z<52){
   // A deterministic, modest hook after the oil-heavy first half of the lane.
   const next=laneVelocity(v.x,v.z,p.z,this.spin,dt);
   this.ball.setLinvel({x:next.x,y:v.y,z:next.z},true);
  }
  this.world.step();
  const speed=Math.hypot(v.x,v.z);
  if(!this.hit&&p.z>=52&&speed<this.lastSpeed-1){this.hit=true;this.impact++;}
  this.lastSpeed=speed;
  if(p.z>=52&&!this.deckAt)this.deckAt=this.elapsed;
  const pinMotion=[...this.pins.values()].some(b=>{const q=b.rotation();if(1-2*(q.x*q.x+q.z*q.z)<.5||b.translation().y<.2)return false;const l=b.linvel(),a=b.angvel();return Math.hypot(l.x,l.y,l.z)>.12||Math.hypot(a.x,a.y,a.z)>.35;});
  if(this.deckAt>0&&this.elapsed-this.deckAt>1.1&&!pinMotion)this.quiet+=dt;else this.quiet=0;
  const done=this.quiet>.4||this.elapsed>=7;
  if(done)this.rolling=false;
  return done;
 }
 fallen():number[] {
  return [...this.pins].filter(([id,b])=>{
   const p=b.translation(),q=b.rotation(),origin=PIN_POSITIONS[id];
   const upright=1-2*(q.x*q.x+q.z*q.z);
   return upright<.75||p.y<.35||Math.hypot(p.x-origin.x,p.z-origin.z)>.32;
  }).map(([id])=>id);
 }
 snapshot(revision:number,turn:number):BowlingSnapshot{return {revision,turn,ball:this.ball?pose(this.ball):null,pins:[...this.pins].map(([id,b])=>({id,pose:pose(b)})),elapsed:this.elapsed,impact:this.impact,gutter:this.gutter};}
 dispose(){this.world.free();}
}
