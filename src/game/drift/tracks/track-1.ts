import * as THREE from 'three';
import { TrackDefinition } from '../types';

/**
 * Clean, wide (15.5m), non-overlapping Grand Circuit GP.
 * Generous turn radii (>25m) everywhere, zero self-intersecting loops,
 * and a dedicated, straight South section for the 3D Stunt Launch Ramp.
 */
export const TRACK_1_WAYPOINTS: THREE.Vector3[] = [
  // Pit Straight (Heading +X East along Z = -61.51)
  new THREE.Vector3(19.04, 0.02, -61.51),  // 00: Start / Finish Line (in front of Grandstand)
  new THREE.Vector3(48.0, 0.02, -61.51),   // 01: Pit Straight Mid
  new THREE.Vector3(72.0, 0.02, -61.51),   // 02: Approaching Turn 1

  // Turn 1 (Generous Right-Hand Sweeper into East Perimeter)
  new THREE.Vector3(94.0, 0.02, -52.0),    // 03: Turn 1 Entry
  new THREE.Vector3(105.0, 0.02, -32.0),   // 04: Turn 1 Apex

  // East Straight (Heading South along X ≈ 105)
  new THREE.Vector3(105.0, 0.02, -6.0),    // 05: East Straight Mid
  new THREE.Vector3(105.0, 0.02, 14.0),    // 06: Approaching Turn 2

  // Turn 2 (Generous Sweeping Turn into South Straight)
  new THREE.Vector3(96.0, 0.02, 29.0),     // 07: Turn 2 Entry
  new THREE.Vector3(78.0, 0.02, 38.0),     // 08: Turn 2 Apex
  new THREE.Vector3(54.0, 0.02, 38.0),     // 09: Turn 2 Exit / South Straight

  // Stunt Jump Section (Heading West along Z = 38.0)
  new THREE.Vector3(26.0, 0.02, 38.0),     // 10: Ramp Approach (Ground Level)
  new THREE.Vector3(14.0, 1.8, 38.0),      // 11: Ascending 3D Launch Ramp Incline
  new THREE.Vector3(4.0, 3.6, 38.0),       // 12: Launch Lip (Takeoff Lip at Y = 3.6)
  new THREE.Vector3(-8.0, 4.2, 38.0),      // 13: Aerial Flight Gap Apex
  new THREE.Vector3(-18.0, 2.8, 38.0),     // 14: Landing Deck Touchdown
  new THREE.Vector3(-30.0, 0.8, 38.0),     // 15: Descending Landing Slope
  new THREE.Vector3(-45.0, 0.02, 38.0),    // 16: South Straight Runoff (Ground Level)

  // Turn 3 (Generous Sweeper around Southwest Perimeter)
  new THREE.Vector3(-68.0, 0.02, 35.0),    // 17: Turn 3 Entry
  new THREE.Vector3(-88.0, 0.02, 22.0),    // 18: Turn 3 Apex (Southwest)

  // West Straight (Heading North along X ≈ -98)
  new THREE.Vector3(-98.0, 0.02, 0.0),     // 19: West Straight South
  new THREE.Vector3(-98.0, 0.02, -24.0),   // 20: West Straight Mid

  // Turn 4 (Northwest Sweeper into Pit Straight)
  new THREE.Vector3(-94.0, 0.02, -46.0),   // 21: Turn 4 Entry
  new THREE.Vector3(-76.0, 0.02, -61.51),  // 22: Turn 4 Exit into Pit Straight
  new THREE.Vector3(-35.0, 0.02, -61.51),  // 23: Pit Straight West Approach
  new THREE.Vector3(-6.0, 0.02, -61.51),   // 24: Pit Straight Approaching Finish Gantry
];

export const TRACK_1: TrackDefinition = {
  id: 'track-1',
  name: 'COASTAL RACEWAY',
  subtitle: 'GRAND CIRCUIT GP',
  description: 'Seaside sweepers, a stadium straight, and a soaring stunt ramp.',
  difficulty: 'Intermediate',
  preview: '/tracks/coastal.svg',
  sceneryGlb: '/maps/drift_track.glb',
  scenery: { kind: 'coastal', ground: '#74C660', sky: '#4DA6FF' },
  lighting: { ambient: '#90E0EF', sun: '#FFFDF0', intensity: 2.1, position: [45, 80, -35] },
  broadcastCameras: [
    { name: 'PIT STRAIGHT', pos: [5, 9, -43], look: [35, 1, -61.5] },
    { name: 'EAST SWEEPER', pos: [80, 12, -32], look: [105, 1, -24] },
    { name: 'STUNT JUMP', pos: [-6, 14, 58], look: [-6, 4, 38] },
    { name: 'WEST SWEEPER', pos: [-72, 12, 6], look: [-97, 1, 0] },
  ],
  roadWidth: 15.5,    // Generous, wide road (>= 15m) for multi-kart racing
  curbWidth: 1.6,     // Red/white rumble curb strips
  wallHeight: 1.25,   // Physical outer crash barrier height
  controlPoints: TRACK_1_WAYPOINTS,

  rampZone: {
    approachPos: new THREE.Vector3(26, 0.02, 38),
    runoffPos: new THREE.Vector3(-38, 0.02, 38),
    approachT: 0.434,   // Ramp Incline Entry (WP 10: X = 26, Y = 0)
    launchT: 0.474,     // Takeoff Lip (WP 12: X = 4, Y = 3.6)
    touchdownT: 0.514,  // Landing Deck Touchdown (WP 14: X = -18, Y = 2.8)
    endT: 0.564,        // Road Runoff (WP 16: X = -45, Y = 0)
    launchLipPos: new THREE.Vector3(4.0, 3.6, 38.0),
    touchdownPos: new THREE.Vector3(-18.0, 2.8, 38.0),
    minLaunchSpeed: 22.0,
    verticalImpulse: 5.5,
  },

  checkpoints: [
    { index: 0, name: 'Start/Finish Gantry', position: new THREE.Vector3(19.04, 0.02, -61.51), t: 0.00, radius: 18.0 },
    { index: 1, name: 'Pit Straight Mid',    position: new THREE.Vector3(55.0, 0.02, -61.51),  t: 0.07, radius: 18.0 },
    { index: 2, name: 'Turn 1 Sweeper',      position: new THREE.Vector3(104.0, 0.02, -40.0),  t: 0.16, radius: 18.0 },
    { index: 3, name: 'East Straight Mid',   position: new THREE.Vector3(105.0, 0.02, 5.0),    t: 0.25, radius: 18.0 },
    { index: 4, name: 'Turn 2 Apex',         position: new THREE.Vector3(82.0, 0.02, 36.0),    t: 0.35, radius: 18.0 },
    { index: 5, name: 'Stunt Ramp Launch',   position: new THREE.Vector3(14.0, 1.8, 38.0),     t: 0.45, radius: 18.0 },
    { index: 6, name: 'Stunt Ramp Landing',  position: new THREE.Vector3(-18.0, 2.8, 38.0),    t: 0.52, radius: 18.0 },
    { index: 7, name: 'South Runoff Straight', position: new THREE.Vector3(-45.0, 0.02, 38.0), t: 0.60, radius: 18.0 },
    { index: 8, name: 'Turn 3 Sweeper Apex', position: new THREE.Vector3(-86.0, 0.02, 24.0),   t: 0.70, radius: 18.0 },
    { index: 9, name: 'West Straight Mid',   position: new THREE.Vector3(-98.0, 0.02, -18.0),  t: 0.81, radius: 18.0 },
    { index: 10, name: 'Turn 4 North Curve', position: new THREE.Vector3(-82.0, 0.02, -58.0),  t: 0.90, radius: 18.0 },
    { index: 11, name: 'Pit Approach Gantry', position: new THREE.Vector3(-25.0, 0.02, -61.51), t: 0.96, radius: 18.0 },
  ],

  startingGrid: {
    startT: 0.0,
    startPosition: new THREE.Vector3(19.04, 0.02, -61.51),
    heading: Math.PI / 2, // Facing +X East down Pit Straight
    slotSpacing: 6.5,
    lateralOffset: 2.8,
  },

  boostPads: [
    {
      id: 'boost_pit',
      t: 0.082,
      lateralOffset: 0.0,
      position: new THREE.Vector3(68.0, 0.05, -61.51),
      rotation: Math.PI / 2, // Facing East
    },
    {
      id: 'boost_ramp_approach',
      t: 0.420,
      lateralOffset: 0.0,
      position: new THREE.Vector3(34.0, 0.05, 38.0),
      rotation: -Math.PI / 2, // Facing West toward ramp
    },
    {
      id: 'boost_west',
      t: 0.820,
      lateralOffset: 0.0,
      position: new THREE.Vector3(-98.0, 0.05, -16.0),
      rotation: Math.PI, // Facing North
    },
  ],

  itemBoxes: [
    // Row 1: Pit Straight (3 boxes side by side)
    { id: 1, t: 0.045, lateralOffset: -3.5, position: new THREE.Vector3(42.0, 0.9, -61.51 - 3.5) },
    { id: 2, t: 0.045, lateralOffset: 0.0,  position: new THREE.Vector3(42.0, 0.9, -61.51) },
    { id: 3, t: 0.045, lateralOffset: 3.5,  position: new THREE.Vector3(42.0, 0.9, -61.51 + 3.5) },

    // Row 2: East Straight
    { id: 4, t: 0.220, lateralOffset: -3.5, position: new THREE.Vector3(105.0 - 3.5, 0.9, -4.0) },
    { id: 5, t: 0.220, lateralOffset: 0.0,  position: new THREE.Vector3(105.0,       0.9, -4.0) },
    { id: 6, t: 0.220, lateralOffset: 3.5,  position: new THREE.Vector3(105.0 + 3.5, 0.9, -4.0) },

    // Row 3: South Straight (after landing deck runoff)
    { id: 7, t: 0.585, lateralOffset: -3.5, position: new THREE.Vector3(-52.0, 0.9, 38.0 - 3.5) },
    { id: 8, t: 0.585, lateralOffset: 0.0,  position: new THREE.Vector3(-52.0, 0.9, 38.0) },
    { id: 9, t: 0.585, lateralOffset: 3.5,  position: new THREE.Vector3(-52.0, 0.9, 38.0 + 3.5) },

    // Row 4: West Straight
    { id: 10, t: 0.850, lateralOffset: -3.5, position: new THREE.Vector3(-98.0 - 3.5, 0.9, -32.0) },
    { id: 11, t: 0.850, lateralOffset: 0.0,  position: new THREE.Vector3(-98.0,       0.9, -32.0) },
    { id: 12, t: 0.850, lateralOffset: 3.5,  position: new THREE.Vector3(-98.0 + 3.5, 0.9, -32.0) },
  ],

  radarBounds: {
    minX: -115,
    maxX: 120,
    minZ: -80,
    maxZ: 55,
  },
};
