import * as THREE from 'three';
import { TrackDefinition } from '../types';
import { TrackSpline } from '../TrackSpline';

// A broad three-corner circuit: a long pit straight and two diagonal overtaking lanes.
const points = [[0,-80],[50,-80],[90,-65],[112,-35],[100,-5],[70,30],[35,65],[0,80],[-35,65],[-70,30],[-100,-5],[-112,-35],[-90,-65],[-50,-80]].map(([x,z]) => new THREE.Vector3(x,0.02,z));
const spline = new TrackSpline(points, 22, 1.8);
const at = (t: number, offset = 0, height = 0) => {
  const p = spline.curve.getPointAt(t), d = spline.curve.getTangentAt(t);
  return p.add(new THREE.Vector3(-d.z * offset, height, d.x * offset));
};
export const SUNSHINE: TrackDefinition = {
  id: 'sunshine', name: 'SUNSHINE SPEEDWAY', subtitle: 'EVERYONE ON THE GRID',
  description: 'Wide open straights and gentle turns. Pure sunny racing, no jumps.',
  difficulty: 'Beginner', preview: '/tracks/sunshine.svg',
  roadWidth: 22, curbWidth: 1.8, wallHeight: 1.25, controlPoints: points,
  scenery: { kind: 'sunshine', ground: '#8ED65B', sky: '#79D8FF' }, lighting: { ambient: '#90E0EF', sun: '#FFFDF0', intensity: 2.1, position: [45, 80, -35] },
  startingGrid: { startT: 0, startPosition: at(0), heading: Math.PI/2, slotSpacing: 7, lateralOffset: 4 },
  checkpoints: Array.from({length:12},(_,i)=>({ index:i, name:i ? `Sector ${i}` : 'Start / Finish', t:i/12, position:at(i/12), radius:16 })),
  boostPads: [0.06,0.48,0.78].map((t,i)=>({id:`sun-boost-${i}`,t,lateralOffset:0,position:at(t,0,0.03),rotation:Math.atan2(spline.curve.getTangentAt(t).x,spline.curve.getTangentAt(t).z)})),
  itemBoxes: [0.13,0.55,0.88].flatMap((t,row)=>[-5,0,5].map((offset,i)=>({ id:row*3+i, t,lateralOffset:offset,position:at(t,offset,0.9) }))),
  broadcastCameras: [0.06,0.27,0.53,0.8].map((t,i)=>({name:`SUNSHINE SECTOR ${i+1}`,pos:at(t,30,13).toArray(),look:at(t,0,1).toArray()})),
  radarBounds: {minX:-135,maxX:135,minZ:-102,maxZ:102},
};
