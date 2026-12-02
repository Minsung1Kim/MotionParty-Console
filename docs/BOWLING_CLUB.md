# Bowling Club

Launch from the TV cartridge row or the crowned host's Plaza controller. One shared lane supports 1–8 real bowlers. Bowling is separate from the original three-game tournament.

## Playing

Use the secure HTTPS QR link on phones. Tap **Enable motion & calibrate**, grant motion permission, and hold still for a second. Actual acceleration and rotation samples are required. Unsupported or denied devices can spectate and retry.

Choose position and CURVE LEFT / STRAIGHT / CURVE RIGHT; tilt the phone to aim. Hold **Bowl**, swing backward to load, then forward. Only the forward return triggers automatic release; a backswing or pause never releases. Aim locks when you arm, so the delivery does not disturb your lineup. Lifting your thumb before the stroke completes cancels. Keep hold of the phone. Gyro speed and acceleration control power; a stationary press, rapid repeated shake, canceled pointer, or stale sensor stream cannot throw.

Each enrolled player bowls a practice ball and marks ready. The host chooses five or ten frames and starts when everyone enrolled is ready. Bumpers are optional per player, off by default, and marked B on scorecards. Changing bumpers requires another practice ball. Late arrivals watch until replay.

Normal strike/spare bonuses apply, including final-frame bonus balls: maximum 150 for five frames or 300 for ten. Pending bonuses remain blank. Host frame skip requires confirmation and scores remaining deliveries zero; a rolling ball cannot be skipped.

## Ownership and recovery

- TV runs Rapier rigid bodies at fixed 120 Hz inside the render loop, with capped catch-up. Ball/pin poses remain in refs; snapshots broadcast at 20 Hz.
- Phones interpolate those snapshots and use a local aim preview. No phone independently scores pinfall.
- Server owns roster, turn, rack, rolls, scoring, and awards. Revision, turn, and throw IDs reject stale deliveries/results and deduplicate retries. Only the TV may submit pinfall.
- A failed TV simulation is retried unscored; an 18-second watchdog stops a stalled throw. No invented result fallback.
- Existing secure recovery identity and 30-second grace apply. An accepted throw continues through a controller disconnect. An unstarted turn waits for recovery; permanent departure withdraws the bowler. Their scorecard remains visible, but they receive no new match trophies.
- Session awards are once per completed match: 10/7/5/2 points by competition rank; equal scores tie.
- Replay resets readiness and practice. Returning to Plaza clears bowling timers and disposes physics, textures, geometry, and bowling audio.
- Reduced motion keeps the camera fixed. The aiming camera is close to the pin deck, with a dark rack backdrop for contrast; during delivery it follows the ball from release into the rack. Power/curve feedback and numbered remaining pins explain each result. Ordinary results reset after 1.1 seconds; strikes/spares celebrate for 1.9 seconds. Shared procedural audio respects the existing audio toggle.

## Verification

- `npm run test:bowling`: 5/10-frame scoring, final bonuses, motion at 30/60/100 Hz, invalid/canceled gestures, deterministic physics, gutters, bumpers, finite poses, remaining rack.
- `TEST_URL=http://localhost:3002 npm run test:bowling-session`: full multiplayer matches, readiness/authority, duplicates, reconnect identity, late spectators, simulation retry, tied trophies once, replay and Plaza.
- `TEST_URL=http://localhost:3001 npm run test:bowling-browser`: actual rendered TV plus 390×844 and 320×568 controllers; denied spectator, calibration, stationary rejection, two practice throws, start gate, live physics and scoring, refresh/recalibration and return. Browser-only synthetic sensor events exercise the ordinary controller path. Screenshots go to `scratch/bowling/`.
- `npm run typecheck` and `npm run build`.

Hardware motion behavior is not covered by synthetic browser samples. Physical iOS Safari and Android Chrome swing feel, permissions, haptics, audio and performance still require device playtesting. Use `npm run playtest` for the existing secure tunnel workflow; LAN HTTP alone cannot enable motion on iOS.

The dotted path uses the live ball’s launch and curve-force calculations. It updates with position, tilt aim, curve, and estimated power on both the phone and TV. It stops at gutters and estimates bumper rebounds; pin collisions are not predicted. Before swinging it shows medium power; actual swing power changes the curve.
