# Archery Grove

Launch **Archery Grove** from the TV cartridge row or crowned host's Plaza launcher. It is separate from the original three-game tournament.

## Playing
Use the secure phone QR link for motion permission. Calibrate in a comfortable portrait grip, shoot one practice arrow (a miss counts), and mark ready. The host starts after all enrolled players are ready. Unsupported or denied devices can spectate and retry; late arrivals watch until replay.

Tilt left/right and forward/back to move aim. Hold DRAW to charge, then release. Full power is reached after one second and stays steady. There is no flick recognition, fatigue, random spread, or timing window. Presses shorter than 120 ms cancel. Releasing with stale motion or losing focus/pointer capture cancels without spending an arrow.

The outlined reticle shows the calm-weather impact at the current draw power. Arrow drop is accounted for, so a calm shot lands at the sight. Wind still moves the arrow sideways; aim into it. There is no predicted score. An edge arrow indicates an off-target calm-weather impact. RECENTER establishes a new comfortable neutral grip.

Each player takes three consecutive arrows at 10 m, then 20 m, then 30 m. Round one is calm; later rounds share the same crosswind for everyone. Ten target rings score 1–10, boundaries favor the inner ring, and misses score zero. Maximum score is 90; equal totals tie.

## Architecture
- Server owns enrollment, readiness, turn/revision/shot IDs, scores, and once-only trophy awards. The TV reports shot completion; the server calculates impact and score itself from the accepted aim, draw duration, distance, and wind.
- Client draw duration determines power. Server recomputes that power rather than trusting a supplied value.
- Server scoring and TV flight use the same deterministic ballistic equations; the aiming reticle compensates for drop but excludes wind. Flight advances at fixed 120 Hz with swept target-plane intersection; TV broadcasts 20 Hz snapshots and phones interpolate.
- Orientation samples, aiming, draw power, arrow poses, and camera movement stay in refs. Controller UI updates at 10 Hz.
- Archery events: session, enroll, ready, start, aim, shot, scene_ready, result, retry, skip, replay. Existing room launch/return/recovery events remain in use.
- Stable player recovery identity and 30-second grace apply. An accepted arrow finishes through a disconnect. A permanent departure withdraws a player while preserving their visible scorecard. No new match award goes to withdrawn players.
- Failed or stalled simulations retry unscored. A 10-second watchdog marks the scene unavailable. Host skip scores remaining arrows in the current turn zero and cannot run during flight.
- Awards use competition rank and existing 10/7/5/2 session points. Replay resets practice/readiness. Plaza return clears timers.
- The target remains large at every distance; reduced-motion mode keeps a stable camera. Procedural sounds respect the audio setting. Scene-owned target/sign textures and bow/string geometry are disposed on unmount; shared terrain textures use the existing cache.

## Checks
- `npm run test:archery`: target boundaries, preview/flight agreement at all distances and powers, wind, orientation smoothing/recentering, 1/2/8-player full matches, maximum scores, ties, turn order, duplicates and skips.
- `TEST_URL=http://localhost:3002 npm run test:archery-session`: live Socket.io authority, aiming ownership, practice gates, duplicates, server-calculated scores, recovery, late spectator, simulation failure/retry, full match awards, replay and Plaza.
- `TEST_URL=http://localhost:3000 npm run test:archery-browser`: TV and 390×844/320×568 phones, denied permissions, real-data calibration path using synthetic orientation events, tap cancellation, stale-sensor cancellation, pointer cancellation, practice/start, shots, scorecard, refresh and Plaza. Screenshots are saved under `scratch/archery/`.
- Type checking, production build, and existing bowling/party/feedback checks.

Physical iOS Safari and Android Chrome tilt feel, real permission prompts, haptics, and audio still require hardware testing. The existing `npm run playtest` workflow provides HTTPS; LAN HTTP alone is insufficient for iOS motion permission.
