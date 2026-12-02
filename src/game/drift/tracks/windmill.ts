import { Vector3 } from 'three';
import type { TrackDefinition } from '../types';
import { TrackSpline } from '../TrackSpline';

// The mill ridge folds back toward the orchard without crossing the lower return road.
const controlPoints = [
  [0, 0, -110],
  [72, 0, -110],
  [135, 2, -90],
  [160, 5, -42],
  [143, 8, 5],
  [94, 9, 22],
  [74, 8, 54],
  [110, 5, 91],
  [89, 2, 116],
  [28, 0, 118],
  [-26, 0, 88],
  [-70, 0, 98],
  [-131, 1, 84],
  [-157, 3, 39],
  [-123, 4, 6],
  [-91, 4, -23],
  [-112, 2, -61],
  [-87, 0, -99],
  [-45, 0, -110],
].map(([x, y, z]) => new Vector3(x, y + 0.03, z));
const roadWidth = 20;
const curbWidth = 1.6;
const spline = new TrackSpline(controlPoints, roadWidth, curbWidth);
function at(t: number, lateral = 0, rise = 0) {
  const frame = spline.frames[Math.round(t * spline.frames.length) % spline.frames.length];
  return frame.position
    .clone()
    .addScaledVector(frame.binormal, lateral)
    .add(new Vector3(0, rise, 0));
}
export const WINDMILL: TrackDefinition = {
  id: 'windmill',
  name: 'WINDMILL VALLEY',
  subtitle: 'RIDGE & ORCHARD CIRCUIT',
  description: 'Climb Mill Ridge, cut inside for a boost, or take the outside line for an item.',
  difficulty: 'Intermediate',
  preview: '/tracks/windmill.svg',
  scenery: { kind: 'windmill', sky: '#93DFFF', ground: '#B6D96C' },
  lighting: { ambient: '#A7E5FA', sun: '#FFF2D8', intensity: 2.1, position: [48, 82, -38] },
  roadWidth,
  curbWidth,
  wallHeight: 1.25,
  controlPoints,
  startingGrid: { startT: 0, startPosition: at(0), heading: Math.PI / 2, slotSpacing: 7, lateralOffset: 4 },
  checkpoints: Array.from({ length: 16 }, (_, i) => ({
    index: i,
    name: i ? 'Sector ' + i : 'Start / Finish',
    t: i / 16,
    position: at(i / 16),
    radius: 15,
  })),
  boostPads: [0.13, 0.38, 0.65, 0.86].map((t, i) => {
    const offset = i % 2 ? 5 : -5,
      tangent = spline.curve.getTangentAt(t);
    return {
      id: 'mill-boost-' + i,
      t,
      lateralOffset: offset,
      position: at(t, offset, 0.05),
      rotation: Math.atan2(tangent.x, tangent.z),
    };
  }),
  itemBoxes: [0.13, 0.38, 0.65, 0.86].flatMap((t, i) =>
    (i % 2 ? [-6, -2] : [2, 6]).map((offset, j) => ({
      id: 2 * i + j,
      t,
      lateralOffset: offset,
      position: at(t, offset, 0.9),
    })),
  ),
  broadcastCameras: [0.03, 0.26, 0.55, 0.8].map((t, i) => ({
    name: ['ORCHARD STRAIGHT', 'MILL RIDGE', 'MEADOW BEND', 'WEST CHICANE'][i],
    pos: at(t, 30, 16).toArray(),
    look: at(t, 0, 1).toArray(),
  })),
  radarBounds: { minX: -180, maxX: 182, minZ: -134, maxZ: 142 },
};
