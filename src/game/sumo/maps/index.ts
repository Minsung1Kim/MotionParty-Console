export type ArenaPart = Readonly<{ kind: 'circle'; x: number; z: number; radius: number } | { kind: 'rect'; x: number; z: number; halfX: number; halfZ: number }>;
export interface SumoMapDefinition {
  readonly id: string; readonly name: string; readonly description: string;
  readonly difficulty: string; readonly accent: string;
  readonly parts: readonly ArenaPart[];
  readonly obstacles: readonly { x: number; z: number; radius: number }[];
  readonly spawns: readonly { x: number; z: number; heading: number }[];
  readonly camera: readonly [number, number, number];
  readonly suddenDeath: { warningAt: number; startsAt: number; collapseDuration: number };
}
const spawn = (x: number, z: number) => ({ x, z, heading: Math.atan2(-x, -z) });
const definitions: SumoMapDefinition[] = [
  { id:'island-ring', name:'ISLAND RING', description:'72 metres of open island. Learn to brake, line up, and land a clean ram.', difficulty:'Beginner', accent:'#00C2FF', parts:[{kind:'circle',x:0,z:0,radius:36}], obstacles:[], spawns:Array.from({length:8},(_,i)=>spawn(Math.sin(i*Math.PI/4)*16,Math.cos(i*Math.PI/4)*16)), camera:[0,66,72], suddenDeath:{warningAt:50,startsAt:60,collapseDuration:38} },
  { id:'rooftop-rumble', name:'ROOFTOP RUMBLE', description:'A broad rooftop with two padded vents. Use corners and cover to set up your hit.', difficulty:'Intermediate', accent:'#FF4D00', parts:[{kind:'rect',x:0,z:0,halfX:40,halfZ:30}], obstacles:[{x:-14,z:0,radius:3},{x:14,z:0,radius:3}], spawns:[spawn(-28,-19),spawn(28,19),spawn(28,-19),spawn(-28,19),spawn(0,-20),spawn(0,20),spawn(-29,0),spawn(29,0)], camera:[0,72,78], suddenDeath:{warningAt:50,startsAt:60,collapseDuration:38} },
  { id:'figure-eight', name:'FIGURE EIGHT', description:'Two roomy islands and a 24-metre bridge. Cross to flank, or hold your ground.', difficulty:'Tactical', accent:'#FF1493', parts:[{kind:'circle',x:-24,z:0,radius:25},{kind:'circle',x:24,z:0,radius:25},{kind:'rect',x:0,z:0,halfX:24,halfZ:12}], obstacles:[], spawns:[spawn(-32,-12),spawn(32,12),spawn(-32,12),spawn(32,-12),spawn(-15,-12),spawn(15,12),spawn(-15,12),spawn(15,-12)], camera:[0,80,86], suddenDeath:{warningAt:50,startsAt:60,collapseDuration:42} },
];
function freeze(value: object) { Object.values(value).forEach(v=>{if(v && typeof v==='object')freeze(v);});Object.freeze(value); }
definitions.forEach(freeze);
export const SUMO_MAPS: Readonly<Record<string,SumoMapDefinition>> = Object.freeze(Object.fromEntries(definitions.map(m=>[m.id,m])));
export function getSumoMap(id: string) { if(!Object.hasOwn(SUMO_MAPS,id))throw Error('Unknown Sumo map');return SUMO_MAPS[id]; }
// Union of exact primitives: the same primitives are rendered on TV and phone.
export function arenaClearance(map: SumoMapDefinition,x:number,z:number,scale=1):number {
  return Math.max(...map.parts.map(p=>p.kind==='circle'
    ? p.radius*scale-Math.hypot(x-p.x*scale,z-p.z*scale)
    : Math.min(p.halfX*scale-Math.abs(x-p.x*scale),p.halfZ*scale-Math.abs(z-p.z*scale))));
}
export function safeScale(map:SumoMapDefinition,elapsed:number) { return Math.max(0,1-Math.max(0,elapsed-map.suddenDeath.startsAt)/map.suddenDeath.collapseDuration); }
export function safeTarget(map:SumoMapDefinition,x:number,z:number,scale:number) {
  const choices=[{x:0,z:0},...map.parts.map(p=>({x:p.x*scale,z:p.z*scale}))];
  return choices.sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z))[0];
}
export function routeTarget(map:SumoMapDefinition,x:number,z:number,tx:number,tz:number,scale:number) {
  for(let i=1;i<=8;i++)if(arenaClearance(map,x+(tx-x)*i/8,z+(tz-z)*i/8,scale)<3)return {x:0,z:0};
  // Route around padded vents instead of repeatedly driving into them.
  for(const o of map.obstacles){
    if(arenaClearance(map,o.x,o.z,scale)<o.radius)continue;
    const dx=tx-x,dz=tz-z,length2=dx*dx+dz*dz;
    if(length2<1)continue;
    const t=Math.max(0,Math.min(1,((o.x-x)*dx+(o.z-z)*dz)/length2));
    if(Math.hypot(x+t*dx-o.x,z+t*dz-o.z)<o.radius+2.5){
      const length=Math.sqrt(length2),side=(x-o.x)*dz-(z-o.z)*dx>=0?1:-1;
      const waypoint={x:o.x+dz/length*(o.radius+5)*side,z:o.z-dx/length*(o.radius+5)*side};
      if(arenaClearance(map,waypoint.x,waypoint.z,scale)>3)return waypoint;
    }
  }
  return {x:tx,z:tz};
}
