import * as THREE from 'three';

export interface SplineFrame {
  index: number;
  t: number; // 0.0 to 1.0 along the closed loop
  distance: number; // cumulative meters along curve
  position: THREE.Vector3; // centerline 3D coordinate
  tangent: THREE.Vector3; // normalized forward heading
  normal: THREE.Vector3; // normalized surface up vector
  binormal: THREE.Vector3; // normalized right lateral vector
  leftBoundary: THREE.Vector3;
  rightBoundary: THREE.Vector3;
  leftCurb: THREE.Vector3;
  rightCurb: THREE.Vector3;
}

export interface TrackCheckpoint {
  index: number;
  name: string;
  position: THREE.Vector3;
  t: number;
  radius: number;
}

export interface BoostPadDef {
  id: string;
  t: number;
  lateralOffset: number; // meters from centerline (- = left, + = right)
  position: THREE.Vector3;
  rotation: number;
}

export interface ItemBoxDef {
  id: number;
  t: number;
  lateralOffset: number;
  position: THREE.Vector3;
}

export interface RampZoneDef {
  approachT: number;
  approachPos: THREE.Vector3;
  runoffPos: THREE.Vector3;
  launchT: number;
  touchdownT: number;
  endT: number;
  launchLipPos: THREE.Vector3;
  touchdownPos: THREE.Vector3;
  minLaunchSpeed: number;
  verticalImpulse: number;
}

export interface TrackRadarBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface TrackDefinition {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  difficulty: 'Beginner' | 'Intermediate';
  preview: string;
  scenery: { kind: 'coastal' | 'sunshine' | 'windmill'; ground: string; sky: string };
  lighting: { ambient: string; sun: string; intensity: number; position: [number, number, number] };
  broadcastCameras: { name: string; pos: number[]; look: number[] }[];
  roadWidth: number;
  curbWidth: number;
  wallHeight: number;
  controlPoints: THREE.Vector3[];
  boostPads: BoostPadDef[];
  itemBoxes: ItemBoxDef[];
  rampZone?: RampZoneDef;
  checkpoints: TrackCheckpoint[];
  startingGrid: {
    startT: number;
    startPosition: THREE.Vector3;
    heading: number;
    slotSpacing: number; // distance between consecutive rows
    lateralOffset: number; // lateral distance between left/right grid slots
  };
  sceneryGlb?: string;
  radarBounds: TrackRadarBounds;
}

export interface TrackSurfaceInfo {
  closestFrame: SplineFrame;
  frameIndex: number;
  t: number;
  surfaceY: number;
  surfaceNormal: THREE.Vector3;
  tangent: THREE.Vector3;
  binormal: THREE.Vector3;
  centerPos: THREE.Vector3;
  lateralDist: number; // signed: < 0 left, > 0 right
  distToCenter: number; // absolute
  isInsideRoad: boolean;
  isInsideCurb: boolean;
  isPastBarrier: boolean;
  wallPenetration: number;
  wallNormal: THREE.Vector3; // points inward toward track
  isInRampFlightZone: boolean;
  isRampApproach: boolean;
}
