import { freshCombat, type CombatState } from '@/game/drift/combat';
import { SUMO_DRIVE_SPEED, SUMO_RAM_SPEED, SUMO_REVERSE_SPEED } from '@/game/sumo/config';
import * as THREE from 'three';
import { soundEngine } from './sound';
import { TOTAL_LAPS, ItemType } from './types';
import { getTrack, getTrackSpline } from '@/game/drift/tracks';
import { TrackSurfaceInfo } from '@/game/drift/types';

export interface KartPhysicsState {
  combat: CombatState;
  id: string;
  x: number;
  y: number;
  z: number;
  heading: number;         // yaw angle in radians (0 = along +Z)
  speed: number;           // forward velocity
  steerAngle: number;      // smoothed steering [-1.0, 1.0]

  // Drift mechanic
  isDrifting: boolean;
  driftDirection: number;  // -1 for left drift, +1 for right drift
  driftCharge: number;     // 0.0 to 1.5
  driftTier: 0 | 1 | 2;    // 0: none, 1: blue sparks, 2: orange sparks
  boostTimer: number;      // duration of active speed boost (seconds)

  // Visuals & wheel spins
  wheelRotation: number;   // rolling angle of tires
  bodyTilt: number;        // roll lean during turns & drifts
  hopOffset: number;       // vertical hop

  // Track state
  onGrass: boolean;
  boostPadCooldown: number;

  // Raw inputs from mobile
  targetSteer: number;
  throttle: number;
  driftPressed: boolean;
  useItemPressed: boolean;

  // Race Progression & Anti-cheat
  currentCheckpoint: number;
  nextCheckpoint: number;
  lap: number;
  finished: boolean;
  finishTime: number;       // elapsed race time when finished
  progressScore: number;    // continuous score for leaderboard sorting
  locked: boolean;          // locked on grid during countdown

  // Party Chaos & Safeguards
  heldItem: ItemType;
  spinOutTimer: number;     // when > 0, kart spins out from banana
  stuckTimer: number;       // accumulated time off-track with near-zero speed
  wrongWayTimer: number;    // accumulated time driving backwards
  isWrongWay: boolean;
  isStuck: boolean;
  isRecovering: boolean;
  recoveringTimer: number;
  shockwaveEffectTimer: number;
  bumpSparkMidpoint: THREE.Vector3 | null;

  // New in v0.7.0: Bots, Drafting & Rocket Mechanics
  isBot?: boolean;
  draftingTimer: number;
  isDrafting: boolean;
  draftBoostTimer: number;
  rocketStartActive: boolean;
  burnoutTimer: number;
  groundY?: number;
  isGrounded?: boolean;
  verticalVelocity?: number;
  pitch?: number;
  isAirborne?: boolean;
  airborneTimer?: number;
  jumpRampActive?: boolean;
}

export interface TrackCheckpoint {
  index: number;
  name: string;
  position: THREE.Vector3;
  radius: number;
}
export interface ItemBoxState {
  id: number;
  x: number;
  y: number;
  z: number;
  active: boolean;
  respawnTimer: number;
}
export interface BananaHazard {
  id: string;
  x: number;
  y: number;
  z: number;
  droppedBy: string;
  active: boolean;
  age: number;
}
export interface ShellHazard {
  id: string;
  x: number;
  y: number;
  z: number;
  heading: number;
  firedBy: string;
  targetId: string;
  speed: number;
  active: boolean;
  age: number;
}
export interface ShockwaveHazard {
  id: string;
  x: number;
  z: number;
  radius: number;
  maxRadius: number;
  firedBy: string;
  age: number;
  active: boolean;
}
export interface CollisionEvent {
  playerIds?: string[];
  point: THREE.Vector3;
  intensity: number;
}
export interface PhysicsCallbacks {
  onLapComplete?: (playerId: string, newLap: number) => void;
  onPlayerFinish?: (playerId: string, finishTime: number) => void;
  onShockwaveTrigger?: (senderId: string, x: number, z: number) => void;
  onRocketFired?: (senderId: string, x: number, z: number, heading: number) => void;
}
export type DriftRuntime = ReturnType<typeof createDriftRuntime>;
export function createDriftRuntime(trackId: string) {
  const track = getTrack(trackId);
  const spline = getTrackSpline(trackId);
  // Track center control points (Multi-Track Architecture linked to track)
  const DRIFT_TRACK_WAYPOINTS: THREE.Vector3[] = track.controlPoints;

  const TRACK_POINTS = DRIFT_TRACK_WAYPOINTS;

  const TRACK_CURVE = spline.curve;

  const TRACK_WIDTH = track.roadWidth;
  const HALF_TRACK = TRACK_WIDTH / 2; // 6.5m (matches 13m wide studio asphalt road)

  // Ordered Checkpoints for Lap Counting & Anti-Cheat


  const CHECKPOINTS: TrackCheckpoint[] = track.checkpoints;

  const TOTAL_CHECKPOINTS = CHECKPOINTS.length;

  // Mystery Item Box Positions: Linked to track


  const ITEM_BOXES: ItemBoxState[] = track.itemBoxes.map((b) => ({
    id: b.id,
    x: b.position.x,
    y: b.position.y,
    z: b.position.z,
    active: true,
    respawnTimer: 0,
  }));

  // Banana Hazard Collection


  const activeBananaHazards: BananaHazard[] = [];

  // Homing Shell Projectile Collection


  const activeShellHazards: ShellHazard[] = [];

  // Shockwave Hazard Collection


  const activeShockwaveHazards: ShockwaveHazard[] = [];

  function updateShockwaveHazards(delta: number) {
    for (let i = activeShockwaveHazards.length - 1; i >= 0; i--) {
      const sw = activeShockwaveHazards[i];
      sw.age += delta;
      sw.radius = Math.min(sw.maxRadius, (sw.age / 0.6) * sw.maxRadius);
      if (sw.age >= 0.6) {
        activeShockwaveHazards.splice(i, 1);
      }
    }
  }

  // Boost pad positions along the track (Linked to track)
  const BOOST_PADS = track.boostPads.map((p) => ({
    position: new THREE.Vector3(p.position.x, p.position.y, p.position.z),
    rotation: p.rotation,
  }));

  function getStartingGridPosition(index: number): { x: number; y: number; z: number; heading: number } {
    const grid = track.startingGrid;
    const t = (grid.startT - (1 + Math.floor(index / 2)) * grid.slotSpacing / spline.totalLength + 1) % 1;
    const point = spline.curve.getPointAt(t);
    const tangent = spline.curve.getTangentAt(t);
    const side = (index % 2 ? 1 : -1) * grid.lateralOffset;
    return { x: point.x - tangent.z * side, y: point.y, z: point.z + tangent.x * side, heading: Math.atan2(tangent.x, tangent.z) };
  }

  function createInitialKartState(id: string, index: number): KartPhysicsState {
    const grid = getStartingGridPosition(index);

    return {
      id,
      combat: freshCombat(),
      x: grid.x,
      y: grid.y,
      z: grid.z,
      heading: grid.heading,
      groundY: grid.y,
      isGrounded: true,
      isAirborne: false,
      airborneTimer: 0,
      jumpRampActive: false,
      verticalVelocity: 0,
      pitch: 0,
      speed: 0,
      steerAngle: 0,

      isDrifting: false,
      driftDirection: 0,
      driftCharge: 0,
      driftTier: 0,
      boostTimer: 0,

      wheelRotation: 0,
      bodyTilt: 0,
      hopOffset: 0,

      onGrass: false,
      boostPadCooldown: 0,

      targetSteer: 0,
      throttle: 0,
      driftPressed: false,
      useItemPressed: false,

      currentCheckpoint: 0,
      nextCheckpoint: 1,
      lap: 1,
      finished: false,
      finishTime: 0,
      progressScore: 0,
      locked: false,

      heldItem: null,
      spinOutTimer: 0,
      stuckTimer: 0,
      wrongWayTimer: 0,
      isWrongWay: false,
      isStuck: false,
      isRecovering: false,
      recoveringTimer: 0,
      shockwaveEffectTimer: 0,
      bumpSparkMidpoint: null,
      isBot: false,
      draftingTimer: 0,
      isDrafting: false,
      draftBoostTimer: 0,
      rocketStartActive: false,
      burnoutTimer: 0,
    };
  }

  function resetKartToGrid(state: KartPhysicsState, index: number) {
    const isBot = state.isBot;
    Object.assign(state, createInitialKartState(state.id, index));
    state.isBot = isBot;
  }

  // Reusable vectors for distance calculations to prevent GC pressure in 60Hz loop
  const TRACK_SAMPLES = 400;
  const cachedTrackPoints = spline.getPoints(TRACK_SAMPLES);

  function getDistanceToTrack(x: number, z: number, y?: number): number {
    return spline.getSurfaceAt(x, z, y).distToCenter;
  }

  function getClosestTrackInfo(x: number, z: number, y?: number, hintIdx?: number): {
    distance: number;
    closestX: number;
    closestY: number;
    closestZ: number;
    tangentX: number;
    tangentZ: number;
    index: number;
    surfaceInfo: TrackSurfaceInfo;
  } {
    const surface = spline.getSurfaceAt(x, z, y, hintIdx);

    return {
      distance: surface.distToCenter,
      closestX: surface.centerPos.x,
      closestY: surface.centerPos.y,
      closestZ: surface.centerPos.z,
      tangentX: surface.tangent.x,
      tangentZ: surface.tangent.z,
      index: surface.frameIndex,
      surfaceInfo: surface,
    };
  }

  /**
   * Spring-Arm Camera Collision Solver for Drift GP Chase Cameras
   * Smoothly pulls camera distance inward, lifts height,
   * and biases laterally toward the track centerline whenever the ideal chase position
   * approaches or exceeds the drivable road corridor.
   */
  function solveSpringArmChaseCamera(
    kartX: number,
    kartY: number,
    kartZ: number,
    heading: number,
    baseDist = 5.6,
    baseHeight = 2.5
  ): { camX: number; camY: number; camZ: number } {
    let idealX = kartX - Math.sin(heading) * baseDist;
    let idealY = kartY + baseHeight;
    let idealZ = kartZ - Math.cos(heading) * baseDist;

    // Fast spline query for camera collision corridor
    const camSurface = spline.getSurfaceAt(idealX, idealZ, idealY);
    const closestX = camSurface.centerPos.x;
    const closestY = camSurface.centerPos.y;
    const closestZ = camSurface.centerPos.z;
    const distToCenterline = camSurface.distToCenter;

    const trackHalfWidth = track.roadWidth / 2;
    const corridorLimit = trackHalfWidth + 1.5; // 10.5m

    if (distToCenterline > corridorLimit) {
      const excess = distToCenterline - corridorLimit;
      const compDist = Math.max(3.6, baseDist - excess * 1.2);
      const liftY = baseHeight + Math.min(0.75, 0.4 + excess * 0.25);

      const biasAlpha = Math.min(0.5, excess * 0.15);
      const rawX = kartX - Math.sin(heading) * compDist;
      const rawZ = kartZ - Math.cos(heading) * compDist;

      return {
        camX: rawX * (1 - biasAlpha) + closestX * biasAlpha,
        camY: kartY + liftY,
        camZ: rawZ * (1 - biasAlpha) + closestZ * biasAlpha,
      };
    }

    return { camX: idealX, camY: idealY, camZ: idealZ };
  }

  // Update item box respawn timers
  function updateItemBoxes(delta: number) {
    for (const box of ITEM_BOXES) {
      if (!box.active) {
        box.respawnTimer -= delta;
        if (box.respawnTimer <= 0) {
          box.active = true;
          box.respawnTimer = 0;
        }
      }
    }
  }

  // Update banana hazard lifetimes
  function updateBananaHazards(delta: number) {
    for (let i = activeBananaHazards.length - 1; i >= 0; i--) {
      const b = activeBananaHazards[i];
      b.age += delta;
      if (!b.active || b.age > 45) {
        activeBananaHazards.splice(i, 1);
      }
    }
  }

  // Update homing shell projectiles toward their targets
  function updateShellHazards(
    delta: number,
    karts: KartPhysicsState[],
    onHit?: (targetId: string) => void
  ) {
    const dt = Math.min(delta, 0.05);
    const kartMap = new Map(karts.map((k) => [k.id, k]));

    for (let i = activeShellHazards.length - 1; i >= 0; i--) {
      const s = activeShellHazards[i];
      s.age += dt;

      if (!s.active || s.age > 12) {
        activeShellHazards.splice(i, 1);
        continue;
      }

      const target = kartMap.get(s.targetId);
      if (!target) {
        // Fly forward along track if target lost
        s.x += Math.sin(s.heading) * s.speed * dt;
        s.z += Math.cos(s.heading) * s.speed * dt;
        s.y = spline.getSurfaceAt(s.x,s.z).surfaceY + 0.45;
        continue;
      }

      const dx = target.x - s.x;
      const dz = target.z - s.z;
      const distSq = dx * dx + dz * dz;

      // Contact within 2.2m triggers explosive 360 spinout
      if (distSq < 4.8) {
        target.spinOutTimer = 1.2;
        target.speed = 0;
        target.hopOffset = 0.6;
        s.active = false;
        soundEngine?.playSpinOutSound();
        onHit?.(target.id);
        activeShellHazards.splice(i, 1);
        continue;
      }

      // Smoothly home heading toward target
      const targetHeading = Math.atan2(dx, dz);
      let diff = targetHeading - s.heading;
      while (diff < -Math.PI) diff += Math.PI * 2;
      while (diff > Math.PI) diff -= Math.PI * 2;
      s.heading += Math.sign(diff) * Math.min(Math.abs(diff), dt * 7.5);

      s.x += Math.sin(s.heading) * s.speed * dt;
      s.z += Math.cos(s.heading) * s.speed * dt;
      s.y = spline.getSurfaceAt(s.x,s.z).surfaceY + 0.45;
    }
  }

  // Slipstream / Drafting: Driving directly behind a rival kart within 4.5m builds draft energy
  function updateDraftingAndSlipstream(
    kart: KartPhysicsState,
    allKarts: KartPhysicsState[],
    dt: number
  ) {
    if (kart.speed < 10 || kart.locked || kart.finished || kart.spinOutTimer > 0) {
      kart.draftingTimer = 0;
      kart.isDrafting = false;
      return;
    }

    // Decay draft speed surge
    if (kart.draftBoostTimer > 0) {
      kart.draftBoostTimer -= dt;
      kart.speed = Math.max(kart.speed, 34);
    }

    let rivalInDraft = false;
    const fwdX = Math.sin(kart.heading);
    const fwdZ = Math.cos(kart.heading);

    for (const rival of allKarts) {
      if (rival.id === kart.id || rival.finished) continue;

      const dx = rival.x - kart.x;
      const dz = rival.z - kart.z;
      const distSq = dx * dx + dz * dz;

      // Must be between 1.5m and 5.0m directly ahead
      if (distSq > 2.25 && distSq < 26.0) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        const dot = fwdX * nx + fwdZ * nz;

        // Tight forward cone within ~26 degrees
        if (dot > 0.89) {
          rivalInDraft = true;
          break;
        }
      }
    }

    if (rivalInDraft) {
      kart.draftingTimer += dt;
      kart.isDrafting = true;
      if (kart.draftingTimer >= 1.2 && kart.draftBoostTimer <= 0) {
        // Award slipstream surge boost (+8m/s for 1.5s)
        kart.draftBoostTimer = 1.5;
        kart.speed = Math.min(kart.speed + 8, 38);
        kart.boostTimer = Math.max(kart.boostTimer, 1.2);
        soundEngine?.playBoostSound();
        kart.draftingTimer = 0;
      }
    } else {
      kart.draftingTimer = Math.max(0, kart.draftingTimer - dt * 2.0);
      kart.isDrafting = false;
    }
  }



  /**
   * Circle-to-Circle Kart Collision Resolution at 60Hz
   */
  function resolveKartCollisions(karts: KartPhysicsState[]): CollisionEvent[] {
    const collisions: CollisionEvent[] = [];
    const radius = 1.35;
    const minDist = radius * 2;
    const minDistSq = minDist * minDist;

    for (let i = 0; i < karts.length; i++) {
      for (let j = i + 1; j < karts.length; j++) {
        const a = karts[i];
        const b = karts[j];

        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const distSq = dx * dx + dz * dz;

        if (distSq < minDistSq && distSq > 0.0001) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const nz = dz / dist;
          const overlap = (minDist - dist) * 0.5;

          // Push positions apart
          a.x -= nx * overlap;
          a.z -= nz * overlap;
          b.x += nx * overlap;
          b.z += nz * overlap;

          // Knockback velocity nudge
          const bumpForce = 7.0;
          a.x -= nx * 0.25;
          a.z -= nz * 0.25;
          b.x += nx * 0.25;
          b.z += nz * 0.25;

          a.speed = Math.max(0, a.speed * 0.7);
          b.speed = Math.max(0, b.speed * 0.7);

          const midpoint = new THREE.Vector3((a.x + b.x) * 0.5, 0.45, (a.z + b.z) * 0.5);
          a.bumpSparkMidpoint = midpoint;
          b.bumpSparkMidpoint = midpoint;

          soundEngine?.playBumpSound();
          collisions.push({ point: midpoint, intensity: 1.0, playerIds:[a.id,b.id] });
        }
      }
    }

    return collisions;
  }



  /**
   * Auto-Recovery: Respawns kart facing forward at its last cleared checkpoint
   */
  function triggerAutoRecovery(state: KartPhysicsState) {
    const cp = CHECKPOINTS[state.currentCheckpoint];
    const nextCp = CHECKPOINTS[state.nextCheckpoint];

    const dx = nextCp.position.x - cp.position.x;
    const dz = nextCp.position.z - cp.position.z;
    const frame = spline.getSurfaceAt(cp.position.x, cp.position.z);
    const fwdAngle = Math.atan2(frame.tangent.x, frame.tangent.z);

    state.x = cp.position.x;
    state.y = (cp.position.y || 0) + 0.3;
    state.groundY = cp.position.y || 0;
    state.z = cp.position.z;
    state.heading = fwdAngle;
    state.speed = 12.0; // rolling recovery forward
    state.steerAngle = 0;
    state.isAirborne = false;
    state.jumpRampActive = false;
    state.verticalVelocity = 0;
    state.pitch = 0;
    state.stuckTimer = 0;
    state.wrongWayTimer = 0;
    state.isWrongWay = false;
    state.isStuck = false;
    state.isRecovering = true;
    state.recoveringTimer = 2.0;
    state.hopOffset = 0.5;

    soundEngine?.playAlertBeep();
  }

  /**
   * Executes one step of 60Hz arcade kart physics.
   * Mutates `state` in-place without triggering React re-renders.
   */
  function updateKartPhysics(
    state: KartPhysicsState,
    delta: number,
    raceTime: number = 0,
    callbacks?: PhysicsCallbacks
  ) {
    // If locked during countdown, hold kart in place
    if (state.locked) {
      state.speed = 0;
      state.steerAngle = THREE.MathUtils.lerp(state.steerAngle, state.targetSteer, delta * 14);
      return;
    }

    const dt = Math.min(delta, 0.05);

    // 0.0 Handle Engine Burnout (0.6s sputter on false start)
    if (state.burnoutTimer > 0) {
      state.burnoutTimer -= dt;
      state.speed = 0;
      return;
    }

    // 0. Handle Recovery Animation
    if (state.isRecovering) {
      state.recoveringTimer -= dt;
      state.hopOffset = Math.sin(state.recoveringTimer * 6) * 0.35;
      if (state.recoveringTimer <= 0) {
        state.isRecovering = false;
        state.recoveringTimer = 0;
        state.hopOffset = 0;
      }
    }

    // 0.1 Handle Banana Spin-Out (1.2s spinout)
    if (state.spinOutTimer > 0) {
      state.spinOutTimer -= dt;
      state.heading += dt * 12.0; // spin 360 degrees
      state.speed = Math.max(0, state.speed - 30.0 * dt);
      state.bodyTilt = Math.sin(state.spinOutTimer * 10) * 0.2;
      return; // cannot steer or accelerate while spinning out
    }

    // 0.2 Handle Shockwave Visual Animation Decay
    if (state.shockwaveEffectTimer > 0) {
      state.shockwaveEffectTimer -= dt;
    }

    // 1. Progressive Steering Sensitivity & Damped Ackermann Interpolation
    // Non-linear S-curve: micro-corrections near center, progressive smooth full lock
    const rawSteer = THREE.MathUtils.clamp(state.targetSteer, -1.0, 1.0);
    const shapedSteer = Math.sign(rawSteer) * (0.65 * Math.abs(rawSteer) + 0.35 * Math.pow(Math.abs(rawSteer), 2.2));
    const steerDampRate = Math.abs(shapedSteer) > Math.abs(state.steerAngle) ? 7.5 : 9.5;
    state.steerAngle = THREE.MathUtils.damp(state.steerAngle, shapedSteer, steerDampRate, dt);

    // 2. Track & Terrain Check via spline
    const trackInfo = getClosestTrackInfo(state.x, state.z, state.y);
    const surface = trackInfo.surfaceInfo;
    state.onGrass = !surface.isInsideCurb;

    // 2B. Forgiving Arcade Bumper-Slide Barrier Containment
    if (surface.isPastBarrier) {
      // Resolve penetration fully so fast karts cannot remain inside the wall.
      const pushDist = surface.wallPenetration + 0.002;
      state.x += surface.wallNormal.x * pushDist;
      state.z += surface.wallNormal.z * pushDist;

      // Glancing angle calculation: alignment with track tangent
      const dot = Math.sin(state.heading) * surface.tangent.x + Math.cos(state.heading) * surface.tangent.z;
      const glanceFactor = Math.abs(dot);
      const fwdSign = dot >= 0 ? 1 : -1;

      // Preserve glancing momentum without accelerating stopped or braking karts.
      const speedRetention = 0.85 + 0.10 * glanceFactor;
      state.speed = state.speed * (1.0 - (1.0 - speedRetention) * Math.min(1.0, dt * 8.0));

      // Align and blend heading partially toward the track tangent in forward direction
      const targetHeading = Math.atan2(surface.tangent.x * fwdSign, surface.tangent.z * fwdSign);
      let headingDiff = targetHeading - state.heading;
      while (headingDiff < -Math.PI) headingDiff += Math.PI * 2;
      while (headingDiff > Math.PI) headingDiff -= Math.PI * 2;
      state.heading += headingDiff * Math.min(1.0, dt * 4.5);

      // Wall contact sparks
      state.bumpSparkMidpoint = new THREE.Vector3(
        state.x - surface.wallNormal.x * 0.4,
        (state.groundY || state.y) + 0.35,
        state.z - surface.wallNormal.z * 0.4
      );
    }

    // 3. Boost Pad Triggering
    if (state.boostPadCooldown > 0) {
      state.boostPadCooldown -= dt;
    } else {
      for (const pad of BOOST_PADS) {
        const dx = pad.position.x - state.x;
        const dz = pad.position.z - state.z;
        if (dx * dx + dz * dz < 12.0) {
          state.boostTimer = 1.2;
          state.speed = Math.max(state.speed, 42.0);
          state.boostPadCooldown = 2.0;
          soundEngine?.playBoostSound();
          break;
        }
      }
    }

    // 4. Boost Countdown
    const isBoostActive = state.boostTimer > 0;
    if (isBoostActive) {
      state.boostTimer -= dt;
    }

    // 5. Mystery Item Boxes Pickup Check
    for (const box of ITEM_BOXES) {
      if (box.active) {
        const dx = box.x - state.x;
        const dz = box.z - state.z;
        if (dx * dx + dz * dz < 5.0) { // radius ~2.2
          box.active = false;
          box.respawnTimer = 5.0;

          if (state.heldItem === null) {
            const items: ItemType[] = ['mushroom', 'shockwave', 'banana', 'rocket'];
            state.heldItem = items[Math.floor(Math.random() * items.length)];
            soundEngine?.playItemPickupSound();
          }
          break;
        }
      }
    }

    // 6. Use Held Item Trigger (Button or Flick Gesture)
    if (state.useItemPressed) {
      if (state.heldItem) {
        const item = state.heldItem;
        if (item === 'mushroom') {
          state.boostTimer = 1.8;
          state.speed = Math.min(state.speed + 20, 50.0);
          soundEngine?.playItemUseSound('mushroom');
        } else if (item === 'shockwave') {
          state.shockwaveEffectTimer = 0.8;
          soundEngine?.playItemUseSound('shockwave');
          callbacks?.onShockwaveTrigger?.(state.id, state.x, state.z);
          activeShockwaveHazards.push({
            id: Math.random().toString(36).substring(2, 9),
            x: state.x,
            z: state.z,
            radius: 0.5,
            maxRadius: 10.0,
            firedBy: state.id,
            age: 0,
            active: true,
          });
        } else if (item === 'banana') {
          const bx = state.x - Math.sin(state.heading) * 2.4;
          const bz = state.z - Math.cos(state.heading) * 2.4;
          activeBananaHazards.push({
            id: Math.random().toString(36).substring(2, 9),
            x: bx,
            y: spline.getSurfaceAt(bx,bz).surfaceY + 0.1,
            z: bz,
            droppedBy: state.id,
            active: true,
            age: 0,
          });
          soundEngine?.playItemUseSound('banana');
        } else if (item === 'rocket') {
          soundEngine?.playItemUseSound('mushroom');
          callbacks?.onRocketFired?.(state.id, state.x, state.z, state.heading);
        }

        state.heldItem = null;
      }
      state.useItemPressed = false;
    }

    // 7. Banana Hazard Collision Check
    for (const banana of activeBananaHazards) {
      if (banana.active) {
        banana.age += dt;
        if (banana.droppedBy !== state.id || banana.age > 0.4) {
          const dx = banana.x - state.x;
          const dz = banana.z - state.z;
          if (dx * dx + dz * dz < 3.2) { // radius ~1.7
            banana.active = false;
            state.spinOutTimer = 1.2;
            state.speed = 0;
            soundEngine?.playSpinOutSound();
            break;
          }
        }
      }
    }

    // 8. Arcade Drift Mechanic
    const canInitiateDrift = state.driftPressed && Math.abs(state.steerAngle) > 0.12 && state.speed > 4.0;

    if (canInitiateDrift && !state.isDrifting) {
      state.isDrifting = true;
      state.driftDirection = state.steerAngle > 0 ? -1 : 1;
      state.driftCharge = 0;
      state.driftTier = 0;
      state.hopOffset = 0.22;
    } else if (!state.driftPressed && state.isDrifting) {
      if (state.driftTier === 2) {
        state.boostTimer = 1.4;
        state.speed = Math.min(state.speed + 15, 48.0);
        soundEngine?.playBoostSound();
      } else if (state.driftTier === 1) {
        state.boostTimer = 0.8;
        state.speed = Math.min(state.speed + 9, 41.0);
        soundEngine?.playBoostSound();
      }

      state.isDrifting = false;
      state.driftDirection = 0;
      state.driftCharge = 0;
      state.driftTier = 0;
    }

    // Charge drift sparks while drifting
    if (state.isDrifting) {
      state.driftCharge += dt * 1.1;
      if (state.driftCharge >= 1.2) {
        state.driftTier = 2;
      } else if (state.driftCharge >= 0.6) {
        state.driftTier = 1;
      } else {
        state.driftTier = 0;
      }

      state.hopOffset = Math.max(0, state.hopOffset - dt * 2.5);
    } else if (!state.isRecovering) {
      state.hopOffset = 0;
    }

    // 9. Acceleration & Top Speed Limits (+25% speed & boost acceleration)
    let maxSpeed = 32.5;
    if (isBoostActive) {
      maxSpeed = 47.5;
    } else if (state.onGrass) {
      maxSpeed = 19.0; // Softened grass penalty (keeps racing fast & controllable)
    }

    const accelerationRate = 30.0;
    const brakeDecel = 32.0;
    const naturalDrag = 14.0;

    if (state.throttle > 0.05) {
      state.speed = Math.min(maxSpeed, state.speed + accelerationRate * state.throttle * dt);
    } else if (state.throttle < -0.05) {
      state.speed = Math.max(-8.0, state.speed - brakeDecel * Math.abs(state.throttle) * dt);
    } else {
      if (state.speed > 0) {
        state.speed = Math.max(0, state.speed - naturalDrag * dt);
      } else if (state.speed < 0) {
        state.speed = Math.min(0, state.speed + naturalDrag * dt);
      }
    }

    if (state.onGrass && state.speed > maxSpeed) {
      state.speed = Math.max(maxSpeed, state.speed - naturalDrag * 1.5 * dt);
    }

    // 10. Angular Turning & Drift Slide Yaw (Corrected polarity: steer < 0 turns left, steer > 0 turns right)
    // Speed factor: responsive at low speeds (>= 0.70), stable controlled authority at high speeds (<= 1.15)
    const speedFactor = THREE.MathUtils.clamp(Math.abs(state.speed) / 14.0, 0.70, 1.15);

    if (state.isDrifting) {
      // Forgiving drift assist: smooth base drift yaw and forgiving counter-steer control to prevent spinouts
      const baseDriftBias = state.driftDirection * 1.18;
      const steerInfluence = -state.steerAngle * 0.95;
      const driftTurn = (baseDriftBias + steerInfluence) * speedFactor;
      state.heading += driftTurn * dt;
    } else {
      const normalTurnRate = 2.25; // Smooth, controllable Mario Kart style turn rate
      const turn = -state.steerAngle * normalTurnRate * speedFactor;
      state.heading += turn * dt;
    }

    // 11. Body Tilt / Roll Angle
    const targetTilt = state.isDrifting
      ? state.driftDirection * -0.16
      : state.steerAngle * 0.10 * speedFactor;
    state.bodyTilt = THREE.MathUtils.lerp(state.bodyTilt, targetTilt, dt * 10);

    // 12. Coordinate Update
    let motionAngle = state.heading;
    if (state.isDrifting) {
      // Smooth, controlled lateral slip (10.3 degrees) maintaining forward momentum
      motionAngle = state.heading - state.driftDirection * 0.18;
    }

    state.x += Math.sin(motionAngle) * state.speed * dt;
    state.z += Math.cos(motionAngle) * state.speed * dt;

    // 12B. Instant Spline Surface, Elevation, Wall Containment & Ramp Flight
    const curSurface = spline.getSurfaceAt(state.x, state.z, state.y);

    // Contain within barrier boundary after motion update with forgiving bumper slide
    if (curSurface.isPastBarrier) {
      const pushDist = curSurface.wallPenetration + 0.002;
      state.x += curSurface.wallNormal.x * pushDist;
      state.z += curSurface.wallNormal.z * pushDist;
      const dot = Math.sin(state.heading) * curSurface.tangent.x + Math.cos(state.heading) * curSurface.tangent.z;
      const glanceFactor = Math.abs(dot);
      const speedRetention = 0.88 + 0.08 * glanceFactor;
      state.speed *= speedRetention;
      const targetHeading = Math.atan2(curSurface.tangent.x * (dot>=0?1:-1),curSurface.tangent.z * (dot>=0?1:-1));
      let headingDiff=targetHeading-state.heading;
      while(headingDiff < -Math.PI)headingDiff+=Math.PI*2;
      while(headingDiff > Math.PI)headingDiff-=Math.PI*2;
      state.heading+=headingDiff*Math.min(1,dt*4.5);
    }

    // Check for Ramp Takeoff Lip launch
    const rz = track.rampZone;
    const isNearLip = rz &&
      curSurface.t >= rz.launchT &&
      curSurface.t < rz.touchdownT &&
      !state.isAirborne &&
      state.speed > 5.0;

    if (isNearLip && rz) {
      state.isAirborne = true;
      state.airborneTimer = 0;
      state.jumpRampActive = true;
      state.isGrounded = false;
      const forwardSpeed = Math.max(22.0, Math.abs(state.speed));
      state.speed = Math.max(state.speed, 26.0); // guarantee momentum to clear aerial gap
      state.verticalVelocity = rz.verticalImpulse + forwardSpeed * 0.04;
      soundEngine?.playBoingSound?.();
      soundEngine?.playTactileThump?.('medium');
    }

    if (state.isAirborne) {
      state.airborneTimer = (state.airborneTimer || 0) + dt;
      state.isGrounded = false;
      state.verticalVelocity = (state.verticalVelocity || 0) - 17.5 * dt;
      state.y += (state.verticalVelocity || 0) * dt;
      state.groundY = state.y;

      const targetAirPitch =
        (state.verticalVelocity || 0) > 0.5 ? 0.20 : (state.verticalVelocity || 0) < -0.5 ? -0.16 : 0.0;
      state.pitch = THREE.MathUtils.damp(state.pitch || 0, targetAirPitch, 8, dt);

      // Touchdown detection: descending and reached landing ramp deck or road surface
      const reachedTouchdown = !rz || curSurface.t >= rz.touchdownT || curSurface.t < rz.launchT;
      const canTouchdown =
        (state.verticalVelocity || 0) <= 0 &&
        reachedTouchdown &&
        state.y <= curSurface.surfaceY + 0.45;

      if (canTouchdown && (state.airborneTimer || 0) > 0.25) {
        state.isAirborne = false;
        state.jumpRampActive = false;
        state.isGrounded = true;
        state.groundY = curSurface.surfaceY;
        state.y = state.groundY + state.hopOffset;
        state.verticalVelocity = 0;
        state.hopOffset = -0.16;
        state.boostTimer = Math.max(state.boostTimer, 0.9);
        state.speed = Math.min(state.speed + 6.0, 36.0);
        soundEngine?.playTactileThump?.('heavy');
        soundEngine?.playBoostSound?.();
      }
    } else {
      // Normal grounded surface tracking directly from spline
      state.isGrounded = true;
      state.groundY = curSurface.surfaceY;
      state.y = THREE.MathUtils.damp(state.y, state.groundY + state.hopOffset, 24, dt);
      const slopeAngle = Math.atan2(curSurface.tangent.y, Math.hypot(curSurface.tangent.x, curSurface.tangent.z));
      state.pitch = THREE.MathUtils.damp(state.pitch || 0, slopeAngle, 18, dt);
    }

    // 13. Wheel Rolling
    const tireRadius = 0.42;
    state.wheelRotation += (state.speed / tireRadius) * dt;

    // 14. Checkpoint & Lap Verification (Anti-Cheat)
    if (!state.finished) {
      const nextCp = CHECKPOINTS[state.nextCheckpoint];
      const prevCp = CHECKPOINTS[(state.nextCheckpoint - 1 + TOTAL_CHECKPOINTS) % TOTAL_CHECKPOINTS];
      const dx = nextCp.position.x - state.x;
      const dz = nextCp.position.z - state.z;
      const vertDiff = Math.abs(nextCp.position.y - state.y);
      const isLevelMatch = vertDiff < 4.8;
      const dist2D = Math.sqrt(dx * dx + dz * dz);
      const cpRadius = nextCp.radius || 14.0;

      // Segment vector from prev to next
      const segX = nextCp.position.x - prevCp.position.x;
      const segZ = nextCp.position.z - prevCp.position.z;
      const segLen = Math.sqrt(segX * segX + segZ * segZ) || 1;
      const segDirX = segX / segLen;
      const segDirZ = segZ / segLen;

      // Projection of kart relative to next checkpoint along segment direction
      const pastNext = (state.x - nextCp.position.x) * segDirX + (state.z - nextCp.position.z) * segDirZ;
      // Lateral distance from segment line
      const lateralDist = Math.abs((state.x - nextCp.position.x) * -segDirZ + (state.z - nextCp.position.z) * segDirX);

      // Trigger if within proximity radius OR crossed the gate plane while on the track corridor
      const crossedGate = isLevelMatch && pastNext > 0 && pastNext < 16.0 && lateralDist < (HALF_TRACK + 4.5);
      const inRadius = isLevelMatch && dist2D < cpRadius;

      if (inRadius || crossedGate) {
        state.currentCheckpoint = state.nextCheckpoint;
        state.nextCheckpoint = (state.nextCheckpoint + 1) % TOTAL_CHECKPOINTS;

        if (state.currentCheckpoint === 0) {
          if (state.lap < TOTAL_LAPS) {
            state.lap += 1;
            const isFinal = state.lap === TOTAL_LAPS;
            soundEngine?.playLapChime(isFinal);
            callbacks?.onLapComplete?.(state.id, state.lap);
          } else {
            state.finished = true;
            state.finishTime = Math.round(raceTime * 100) / 100;
            soundEngine?.playPodiumFanfare();
            callbacks?.onPlayerFinish?.(state.id, state.finishTime);
          }
        }
      }

      // 15. Progress score calculation for live leaderboard sorting (strictly monotonic spline progress)
      state.progressScore = (state.lap - 1) * 2000 + curSurface.t * 2000;

      // 16. Wrong-Way & Stuck Auto-Recovery Detection
      const curCp = CHECKPOINTS[state.currentCheckpoint];
      const nextExpCp = CHECKPOINTS[state.nextCheckpoint];
      const expDx = nextExpCp.position.x - curCp.position.x;
      const expDz = nextExpCp.position.z - curCp.position.z;
      const expLen = Math.sqrt(expDx * expDx + expDz * expDz) || 1;
      const expNx = expDx / expLen;
      const expNz = expDz / expLen;

      const fwdX = Math.sin(state.heading);
      const fwdZ = Math.cos(state.heading);
      const dot = fwdX * expNx + fwdZ * expNz;

      // Heading backwards (>135 degrees) at significant speed
      if (dot < -0.7 && state.speed > 5.0) {
        state.wrongWayTimer += dt;
        state.isWrongWay = state.wrongWayTimer > 1.2;
        if (state.wrongWayTimer > 3.8) {
          triggerAutoRecovery(state);
        }
      } else {
        state.wrongWayTimer = Math.max(0, state.wrongWayTimer - dt * 2);
        state.isWrongWay = false;
      }

      // Off-track and genuinely stuck against outer barrier with near-zero speed
      if (state.onGrass && Math.abs(state.speed) < 0.4 && curSurface.distToCenter > (HALF_TRACK + 3.0)) {
        state.stuckTimer += dt;
        state.isStuck = state.stuckTimer > 1.5;
        if (state.stuckTimer > 4.0) {
          triggerAutoRecovery(state);
        }
      } else {
        state.stuckTimer = Math.max(0, state.stuckTimer - dt);
        state.isStuck = false;
      }

      // Void Safeguard: If kart falls through map or underpass chasm below Y < -4.5m
      if (state.y < -4.5 && !state.isRecovering) {
        triggerAutoRecovery(state);
      }
    } else {
      state.progressScore = 1000000 - state.finishTime;
      state.isWrongWay = false;
      state.isStuck = false;
    }
  }

  function resetRaceObjects() {
    activeBananaHazards.length = 0;
    activeShellHazards.length = 0;
    activeShockwaveHazards.length = 0;
    for (const box of ITEM_BOXES) {
      box.active = true;
      box.respawnTimer = 0;
    }
  }
  return { track, spline, resetRaceObjects, DRIFT_TRACK_WAYPOINTS, TRACK_POINTS, TRACK_CURVE, TRACK_WIDTH, HALF_TRACK, CHECKPOINTS, TOTAL_CHECKPOINTS, ITEM_BOXES, activeBananaHazards, activeShellHazards, activeShockwaveHazards, updateShockwaveHazards, BOOST_PADS, getStartingGridPosition, createInitialKartState, resetKartToGrid, TRACK_SAMPLES, cachedTrackPoints, getDistanceToTrack, getClosestTrackInfo, solveSpringArmChaseCamera, updateItemBoxes, updateBananaHazards, updateShellHazards, updateDraftingAndSlipstream, resolveKartCollisions, triggerAutoRecovery, updateKartPhysics };
}
export interface SumoKartPhysicsInput {
  steer: number;
  throttle: number;
  drift?: boolean | number;
  ramBoost?: boolean;
}

export interface SumoKartEntity {
  id: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  speed: number;
  vx: number;
  vz: number;
  isAlive: boolean;
  fallTimer: number;
  isRamming: boolean;
  ramBoostTimer: number;
  ramCooldown: number;
  shockwaveCooldown?: number;
  isMegaMass?: boolean;
  megaMassTimer?: number;
  // Drift mechanics
  steerAngle?: number;
  isDrifting?: boolean;
  driftDirection?: number;
  driftCharge?: number;
  driftTier?: number;
  boostTimer?: number;
}

/**
 * 60Hz Arcade Car Physics Drivetrain for SUMO_ISLAND.
 * Powered directly by DRIFT_GP's proven steering, rotation, and drift mechanics,
 * extended with a true Forward / Reverse transmission and low-speed turning torque.
 */
export function updateSumoKartPhysics(
  kart: SumoKartEntity,
  input: SumoKartPhysicsInput,
  delta: number
) {
  const dt = Math.min(delta, 0.05);

  // 1. Steering angle smoothing (responsive Ackermann interpolation)
  const targetSteer = THREE.MathUtils.clamp(input.steer || 0, -1.0, 1.0);
  kart.steerAngle = kart.steerAngle ?? 0;
  kart.steerAngle = THREE.MathUtils.lerp(kart.steerAngle, targetSteer, dt * 14.0);

  // 2. Timers decrement
  if (kart.ramCooldown > 0) kart.ramCooldown = Math.max(0, kart.ramCooldown - dt);
  if (kart.ramBoostTimer > 0) {
    kart.ramBoostTimer = Math.max(0, kart.ramBoostTimer - dt);
    if (kart.ramBoostTimer <= 0) kart.isRamming = false;
  }
  if (kart.boostTimer && kart.boostTimer > 0) {
    kart.boostTimer = Math.max(0, kart.boostTimer - dt);
  }
  if (kart.shockwaveCooldown && kart.shockwaveCooldown > 0) {
    kart.shockwaveCooldown = Math.max(0, kart.shockwaveCooldown - dt);
  }
  if (kart.megaMassTimer && kart.megaMassTimer > 0) {
    kart.megaMassTimer = Math.max(0, kart.megaMassTimer - dt);
    if (kart.megaMassTimer <= 0) kart.isMegaMass = false;
  }

  // Sumo is driven by momentum, never a built-in boost button.
  kart.isRamming = false;
  kart.ramBoostTimer = 0;
  kart.ramCooldown = 0;

  // 4. Arcade Drift Mechanic
  const driftPressed = !!input.drift;
  kart.isDrifting = kart.isDrifting ?? false;
  kart.driftDirection = kart.driftDirection ?? 0;
  kart.driftCharge = kart.driftCharge ?? 0;
  kart.driftTier = kart.driftTier ?? 0;
  kart.boostTimer = kart.boostTimer ?? 0;

  const canInitiateDrift = driftPressed && Math.abs(kart.steerAngle) > 0.12 && Math.abs(kart.speed) > 3.0;

  if (canInitiateDrift && !kart.isDrifting) {
    kart.isDrifting = true;
    kart.driftDirection = kart.steerAngle > 0 ? -1 : 1;
    kart.driftCharge = 0;
    kart.driftTier = 0;
  } else if (!driftPressed && kart.isDrifting) {
    // Sumo handbrake release never grants racing-style turbo.
    kart.boostTimer = 0;
    kart.isDrifting = false;
    kart.driftDirection = 0;
    kart.driftCharge = 0;
    kart.driftTier = 0;
  }

  // A handbrake trades speed for rotation, without accumulating turbo.
  kart.driftCharge=0;kart.driftTier=0;kart.boostTimer=0;
  if(driftPressed)kart.speed *= Math.exp(-2.8*dt);

  // 5. Forward / Reverse Drivetrain Torque & Top Speeds
  const maxForward = kart.isRamming ? SUMO_RAM_SPEED : (kart.boostTimer > 0 ? 20 : (kart.isMegaMass ? 13 : SUMO_DRIVE_SPEED));
  const maxReverse = -SUMO_REVERSE_SPEED;

  const throttle = input.throttle || 0;

  if (throttle > 0.05) {
    if (kart.speed < -0.5) {
      // Rapid forward braking out of reverse
      kart.speed = Math.min(0, kart.speed + 34.0 * throttle * dt);
    } else {
      // Forward acceleration
      const accelRate = kart.isRamming ? 28.0 : (kart.isMegaMass ? 12.0 : 16.0);
      kart.speed = kart.speed > maxForward
        ? Math.max(maxForward, kart.speed - 12 * dt)
        : Math.min(maxForward, kart.speed + accelRate * throttle * dt);
    }
  } else if (throttle < -0.05) {
    const brakeThrottle = Math.abs(throttle);
    if (kart.speed > 0.5) {
      // Rapid brake deceleration forward to 0
      kart.speed = Math.max(0, kart.speed - 36.0 * brakeThrottle * dt);
    } else {
      // Smooth reverse gear acceleration
      kart.speed = Math.max(maxReverse, kart.speed - 20.0 * brakeThrottle * dt);
    }
  } else {
    // Natural rolling friction drag
    if (kart.speed > 0) {
      kart.speed = Math.max(0, kart.speed - 16.0 * dt);
    } else if (kart.speed < 0) {
      kart.speed = Math.min(0, kart.speed + 16.0 * dt);
    }
  }

  // 6. Angular Turning & Drift Slide Yaw (DRIFT_GP polarity: steer < 0 turns left, steer > 0 turns right)
  // Low-speed turning torque factor (0.45 min) ensures karts can always rotate when stopped or after hit
  const minTurnFactor = 0.45;
  const speedRatio = THREE.MathUtils.clamp(Math.abs(kart.speed) / 14.0, minTurnFactor, 1.25);
  // Reverse gear inverted steering polarity: backing up turns the rear in the desired direction
  const reverseFactor = kart.speed < -0.5 ? -1.0 : 1.0;

  if (kart.isDrifting) {
    const driftTurnRate = 2.2;
    const baseDriftBias = kart.driftDirection * 1.1;
    const steerInfluence = -kart.steerAngle * 1.0;
    const driftTurn = (baseDriftBias + steerInfluence) * speedRatio * driftTurnRate;
    kart.rotY += driftTurn * reverseFactor * dt;
  } else {
    const baseTurnRate = 2.25;
    const turn = -kart.steerAngle * baseTurnRate * speedRatio * reverseFactor;
    kart.rotY += turn * dt;
  }

  // 7. Lateral Drift Slide Impulse
  if (kart.isDrifting && Math.abs(kart.speed) > 5.0) {
    const slideDir = kart.steerAngle !== 0 ? Math.sign(kart.steerAngle) : 1;
    kart.vx += Math.cos(kart.rotY) * slideDir * 0.4 * Math.abs(kart.speed) * dt;
    kart.vz -= Math.sin(kart.rotY) * slideDir * 0.4 * Math.abs(kart.speed) * dt;
  }

  // 8. Velocity Integration
  const forwardX = Math.sin(kart.rotY) * kart.speed;
  const forwardZ = Math.cos(kart.rotY) * kart.speed;

  // Decay external impulse velocities
  kart.vx *= Math.pow(0.18, dt);
  kart.vz *= Math.pow(0.18, dt);

  kart.x += (forwardX + kart.vx) * dt;
  kart.z += (forwardZ + kart.vz) * dt;
}
