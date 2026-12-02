import { TrackDefinition } from '../types';
import { TrackSpline } from '../TrackSpline';
import { WINDMILL } from './windmill';
import { SUNSHINE } from './sunshine';
import { TRACK_1 } from './track-1';

export const TRACK_REGISTRY: Readonly<Record<string, TrackDefinition>> = Object.freeze({
  'track-1': TRACK_1,
  sunshine: SUNSHINE,
  windmill: WINDMILL,
});

function freezeDefinition(value: object) {
  for (const child of Object.values(value)) {
    if (child && typeof child === "object" && !Object.isFrozen(child)) freezeDefinition(child);
  }
  Object.freeze(value);
}
Object.values(TRACK_REGISTRY).forEach(freezeDefinition);

// Cached TrackSpline instances indexed by track ID
const splineCache = new Map<string, TrackSpline>();

export function getTrack(id: string): TrackDefinition {
  if (!Object.hasOwn(TRACK_REGISTRY, id)) throw new Error(`Unknown track: ${id}`);
  return TRACK_REGISTRY[id];
}

export function getTrackSpline(id: string): TrackSpline {
  let spline = splineCache.get(id);
  if (!spline) {
    const track = getTrack(id);
    spline = new TrackSpline(
      track.controlPoints,
      track.roadWidth,
      track.curbWidth,
      track.rampZone
    );
    splineCache.set(id, spline);
  }
  return spline;
}

