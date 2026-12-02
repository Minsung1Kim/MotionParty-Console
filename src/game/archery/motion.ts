export function angleDelta(value:number,neutral:number){return ((value-neutral+540)%360)-180;}
export class ArcheryMotion {
 private neutral:{beta:number;gamma:number}|null=null;
 private samples:{beta:number;gamma:number}[]=[];private started=0;
 private x=0;private y=0;private last=0;
 calibrating=false;
 get ready(){return !!this.neutral&&!this.calibrating;}
 begin(time:number){this.samples=[];this.started=time;this.calibrating=true;}
 sample(beta:number,gamma:number,time:number){
  if(!Number.isFinite(beta)||!Number.isFinite(gamma))return null;
  if(this.calibrating){
   const first=this.samples[0];
   if(first&&(Math.abs(angleDelta(beta,first.beta))>4||Math.abs(angleDelta(gamma,first.gamma))>4)){this.samples=[];this.started=time;}
   this.samples.push({beta,gamma});
   if(time-this.started>=700&&this.samples.length>=8){
    const origin=this.samples[0];
    this.neutral={beta:origin.beta+this.samples.reduce((n,s)=>n+angleDelta(s.beta,origin.beta),0)/this.samples.length,gamma:origin.gamma+this.samples.reduce((n,s)=>n+angleDelta(s.gamma,origin.gamma),0)/this.samples.length};
    this.calibrating=false;this.x=this.y=0;
   }
  }
  const dt=this.last?Math.min(.1,(time-this.last)/1000):.05;this.last=time;
  if(!this.ready)return null;
  const clamp=(v:number)=>Math.max(-1,Math.min(1,v));
  const blend=1-Math.exp(-dt/.075);
  this.x+=(clamp(angleDelta(gamma,this.neutral!.gamma)/20)-this.x)*blend;
  this.y+=(clamp(-angleDelta(beta,this.neutral!.beta)/20)-this.y)*blend;
  return {x:this.x,y:this.y};
 }
}
