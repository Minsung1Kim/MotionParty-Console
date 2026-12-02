import * as THREE from 'three';
import { KartPhysicsState } from '@/lib/physics';
import { TrackSpline } from './TrackSpline';
export function driveBot(kart: KartPhysicsState, botIdx: number, spline: TrackSpline) {
        // Stagger bot racing lines across the 13m track (-2.2m inner, 0.0m center, +2.2m outer)
        const lateralOffset = botIdx === 0 ? -2.2 : botIdx === 1 ? 2.2 : 0;

        // Query smooth CatmullRom spline
        const surface = spline.getSurfaceAt(kart.x, kart.z, kart.y);
        const lookaheadSteps = Math.max(8, Math.min(18, Math.round(kart.speed * 0.4)));
        const targetSplineIdx = (surface.frameIndex + lookaheadSteps) % spline.frames.length;
        const targetFrame = spline.frames[targetSplineIdx];

        // Lateral offset along target frame binormal
        const targetX = targetFrame.position.x + targetFrame.binormal.x * lateralOffset;
        const targetZ = targetFrame.position.z + targetFrame.binormal.z * lateralOffset;

        const dx = targetX - kart.x;
        const dz = targetZ - kart.z;
        const targetHeading = Math.atan2(dx, dz);
        let headingDiff = targetHeading - kart.heading;
        while (headingDiff < -Math.PI) headingDiff += Math.PI * 2;
        while (headingDiff > Math.PI) headingDiff -= Math.PI * 2;

        // Proportional steering control
        kart.targetSteer = THREE.MathUtils.clamp(-headingDiff * 2.4, -1.0, 1.0);

        // Adaptive cornering speed & controlled power drift
        const turnSeverity = Math.abs(headingDiff);
        if (turnSeverity > 0.45) {
          kart.driftPressed = true;
          kart.throttle = kart.speed > 26.0 ? 0.3 : 0.9;
        } else if (turnSeverity > 0.25) {
          kart.driftPressed = false;
          kart.throttle = kart.speed > 33.0 ? 0.7 : 1.0;
        } else {
          kart.driftPressed = false;
          kart.throttle = 1.0;
        }

        // Tactical item usage
        if (kart.heldItem) {
          if (kart.heldItem === 'mushroom' || kart.heldItem === 'rocket') {
            if (turnSeverity < 0.25) {
              kart.useItemPressed = true;
            }
          } else if (kart.heldItem === 'banana' && Math.random() < 0.02) {
            kart.useItemPressed = true;
          } else if (kart.heldItem === 'shockwave' && Math.random() < 0.03) {
            kart.useItemPressed = true;
          }
        }

}
