import * as THREE from 'three';
import {
  SplineFrame,
  TrackSurfaceInfo,
  RampZoneDef,
} from './types';

export const DEFAULT_SAMPLE_COUNT = 600;

export class TrackSpline {
  public readonly curve: THREE.CatmullRomCurve3;
  public readonly frames: SplineFrame[] = [];
  public readonly totalLength: number;
  public readonly roadWidth: number;
  public readonly curbWidth: number;
  public readonly rampZone?: RampZoneDef;

  // Spatial grid acceleration for instant O(1) global point lookup
  private readonly gridCellSize = 16.0;
  private readonly grid = new Map<string, number[]>();

  constructor(
    controlPoints: THREE.Vector3[],
    roadWidth = 13.0,
    curbWidth = 1.4,
    rampZone?: RampZoneDef,
    sampleCount = DEFAULT_SAMPLE_COUNT
  ) {
    this.roadWidth = roadWidth;
    this.curbWidth = curbWidth;
    this.rampZone = rampZone;

    // Build closed centripetal Catmull-Rom spline
    this.curve = new THREE.CatmullRomCurve3(controlPoints, true, 'centripetal', 0.5);
    this.totalLength = this.curve.getLength();

    const halfWidth = roadWidth * 0.5;
    const totalCurb = halfWidth + curbWidth;

    let cumulativeDistance = 0;
    const stepT = 1.0 / sampleCount;

    // Sample evenly spaced frames along the curve
    for (let i = 0; i < sampleCount; i++) {
      const t = i * stepT;
      const position = this.curve.getPointAt(t);
      const tangent = this.curve.getTangentAt(t).normalize();

      // Compute strictly horizontal binormal pointing to racer's right
      const rawBx = -tangent.z;
      const rawBz = tangent.x;
      const bLen = Math.hypot(rawBx, rawBz) || 1.0;
      const binormal = new THREE.Vector3(rawBx / bLen, 0, rawBz / bLen);

      // Surface normal perpendicular to road and tangent (pointing upward)
      const normal = new THREE.Vector3()
        .crossVectors(binormal, tangent)
        .normalize();
      if (normal.y < 0) {
        normal.negate();
      }

      if (i > 0) {
        const prevPos = this.frames[i - 1].position;
        cumulativeDistance += position.distanceTo(prevPos);
      }

      const leftBoundary = new THREE.Vector3()
        .copy(position)
        .addScaledVector(binormal, -halfWidth);
      const rightBoundary = new THREE.Vector3()
        .copy(position)
        .addScaledVector(binormal, halfWidth);
      const leftCurb = new THREE.Vector3()
        .copy(position)
        .addScaledVector(binormal, -totalCurb);
      const rightCurb = new THREE.Vector3()
        .copy(position)
        .addScaledVector(binormal, totalCurb);

      const frame: SplineFrame = {
        index: i,
        t,
        distance: cumulativeDistance,
        position,
        tangent,
        normal,
        binormal,
        leftBoundary,
        rightBoundary,
        leftCurb,
        rightCurb,
      };

      this.frames.push(frame);

      // Populate 2D spatial hash grid
      const cellKey = this.getCellKey(position.x, position.z);
      const cellList = this.grid.get(cellKey);
      if (cellList) {
        cellList.push(i);
      } else {
        this.grid.set(cellKey, [i]);
      }
    }
  }

  private getCellKey(x: number, z: number): string {
    const gx = Math.floor(x / this.gridCellSize);
    const gz = Math.floor(z / this.gridCellSize);
    return `${gx},${gz}`;
  }

  /**
   * Fast O(1) closest frame query using frame hint or 2D spatial grid
   */
  public getClosestFrameIndex(x: number, z: number, y?: number, hintIdx?: number): number {
    const n = this.frames.length;

    // 1. Fast windowed search around hint index (typical for karts moving from frame to frame)
    if (hintIdx !== undefined && hintIdx >= 0 && hintIdx < n) {
      let bestDistSq = Infinity;
      let bestI = hintIdx;
      const windowRange = 24;

      for (let offset = -windowRange; offset <= windowRange; offset++) {
        const idx = (hintIdx + offset + n) % n;
        const pt = this.frames[idx].position;
        const dx = pt.x - x;
        const dz = pt.z - z;
        const dy = y !== undefined ? (pt.y - y) * 1.5 : 0;
        const dSq = dx * dx + dz * dz + dy * dy;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestI = idx;
        }
      }

      // If within 20m of spline, window search is authoritative
      if (bestDistSq < 400.0) {
        return bestI;
      }
    }

    // 2. Spatial grid lookup for immediate neighborhood
    const gx = Math.floor(x / this.gridCellSize);
    const gz = Math.floor(z / this.gridCellSize);
    let bestDistSq = Infinity;
    let bestI = 0;
    let candidatesFound = false;

    for (let ox = -2; ox <= 2; ox++) {
      for (let oz = -2; oz <= 2; oz++) {
        const key = `${gx + ox},${gz + oz}`;
        const indices = this.grid.get(key);
        if (indices) {
          candidatesFound = true;
          for (const idx of indices) {
            const pt = this.frames[idx].position;
            const dx = pt.x - x;
            const dz = pt.z - z;
            const dy = y !== undefined ? (pt.y - y) * 1.5 : 0;
            const dSq = dx * dx + dz * dz + dy * dy;
            if (dSq < bestDistSq) {
              bestDistSq = dSq;
              bestI = idx;
            }
          }
        }
      }
    }

    if (candidatesFound && bestDistSq < Infinity) {
      return bestI;
    }

    // 3. Fallback exhaustive search
    for (let i = 0; i < n; i++) {
      const pt = this.frames[i].position;
      const dx = pt.x - x;
      const dz = pt.z - z;
      const dy = y !== undefined ? (pt.y - y) * 1.5 : 0;
      const dSq = dx * dx + dz * dz + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestI = i;
      }
    }

    return bestI;
  }

  /**
   * Continuous, sub-segment surface & boundary evaluation at (x, z)
   */
  public getSurfaceAt(x: number, z: number, y?: number, hintIdx?: number): TrackSurfaceInfo {
    const n = this.frames.length;
    const bestIdx = this.getClosestFrameIndex(x, z, y, hintIdx);
    const f0 = this.frames[bestIdx];

    // Determine whether (x, z) projects better onto segment [prev, f0] or [f0, next]
    const prevIdx = (bestIdx - 1 + n) % n;
    const nextIdx = (bestIdx + 1) % n;
    const fPrev = this.frames[prevIdx];
    const fNext = this.frames[nextIdx];

    const dPrev = Math.hypot(fPrev.position.x - x, fPrev.position.z - z);
    const dNext = Math.hypot(fNext.position.x - x, fNext.position.z - z);

    let segA = f0;
    let segB = fNext;
    if (dPrev < dNext) {
      segA = fPrev;
      segB = f0;
    }

    // Project (x, z) onto segment [segA, segB]
    const abX = segB.position.x - segA.position.x;
    const abZ = segB.position.z - segA.position.z;
    const abLenSq = abX * abX + abZ * abZ || 1.0;

    const aX = segA.position.x;
    const aZ = segA.position.z;
    const u = THREE.MathUtils.clamp(
      ((x - aX) * abX + (z - aZ) * abZ) / abLenSq,
      0.0,
      1.0
    );

    // Continuous interpolated centerline position
    const centerX = aX + abX * u;
    const centerZ = aZ + abZ * u;
    const surfaceY = segA.position.y + (segB.position.y - segA.position.y) * u;
    const centerPos = new THREE.Vector3(centerX, surfaceY, centerZ);

    // Interpolate tangent, binormal, and normal
    const tangent = new THREE.Vector3()
      .copy(segA.tangent)
      .lerp(segB.tangent, u)
      .normalize();
    const binormal = new THREE.Vector3()
      .copy(segA.binormal)
      .lerp(segB.binormal, u)
      .normalize();
    const surfaceNormal = new THREE.Vector3()
      .copy(segA.normal)
      .lerp(segB.normal, u)
      .normalize();

    // Interpolate progress t
    let tA = segA.t;
    let tB = segB.t;
    if (tB < tA) tB += 1.0; // handle wrap around 0
    let t = (tA + (tB - tA) * u) % 1.0;

    // Lateral distance along binormal (negative = left, positive = right)
    const relX = x - centerX;
    const relZ = z - centerZ;
    const lateralDist = relX * binormal.x + relZ * binormal.z;
    const distToCenter = Math.abs(lateralDist);

    const halfWidth = this.roadWidth * 0.5;
    const curbLimit = halfWidth + this.curbWidth;
    const barrierLimit = curbLimit - 1.35; // Keep the kart body inside the rendered guardrail.

    const isInsideRoad = distToCenter <= halfWidth;
    const isInsideCurb = distToCenter <= curbLimit;
    const isPastBarrier = distToCenter > barrierLimit;
    const wallPenetration = Math.max(0, distToCenter - barrierLimit);

    // Wall normal points back toward centerline
    const wallNormal = new THREE.Vector3()
      .copy(binormal)
      .multiplyScalar(lateralDist >= 0 ? -1 : 1);

    // Ramp zone state
    let isInRampFlightZone = false;
    let isRampApproach = false;
    if (this.rampZone) {
      const rz = this.rampZone;
      isInRampFlightZone = t >= rz.launchT && t <= rz.touchdownT;
      isRampApproach = t >= rz.approachT && t < rz.launchT;
    }

    return {
      closestFrame: f0,
      frameIndex: bestIdx,
      t,
      surfaceY,
      surfaceNormal,
      tangent,
      binormal,
      centerPos,
      lateralDist,
      distToCenter,
      isInsideRoad,
      isInsideCurb,
      isPastBarrier,
      wallPenetration,
      wallNormal,
      isInRampFlightZone,
      isRampApproach,
    };
  }

  /**
   * Extract points for SVG Circuit Radar or minimap rendering
   */
  public getPoints(count = 90): THREE.Vector3[] {
    return this.curve.getSpacedPoints(count);
  }
}
