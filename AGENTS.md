# MotionParty: Agent Architecture & Visual Rules

This document establishes the canonical technical architecture, rendering rules, networking protocols, and visual aesthetic for **MotionParty** (a dual-screen Nintendo Switch / Wii U GamePad style multi-genre party console OS). All future agents and developers working in this codebase MUST strictly adhere to these rules.

---

## 1. Tech Stack & Environment Architecture

- **Framework:** Next.js 15 (App Router, TypeScript, Tailwind CSS).
- **Server:** Unified custom Node.js + Socket.io HTTP server (`server.ts` executed via `tsx`).
  - Both Next.js web application and Socket.io WebSocket server run on the **exact same origin and port** (`3000`).
  - Server binds to `0.0.0.0` so mobile devices on the local Wi-Fi network can connect directly.
- **3D Graphics & Physics:** Three.js with `@react-three/fiber` (R3F) and `@react-three/drei`.
- **Audio:** Procedural Web Audio API sound synthesizer (`soundEngine`) with zero external asset dependencies (synthesizes polyphonic engine oscillators, tire squeals, boost whooshes, and arcade UI chimes).
- **QR Code & Mobile Onboarding:** `qrcode.react` with automated Cloudflare HTTPS tunnel detection (`playtest.ts`) and local LAN Wi-Fi auto-detection.

---

## 2. STRICT Visual Direction ("Neo-Arcade Nintendo Switch / Teenage Engineering")

> [!CAUTION]
> **ABSOLUTELY NO GENERIC AI SLOP:**
> - **BANNED:** Dark purple/teal "AI aesthetic" gradients, generic glassmorphism (`backdrop-blur-md` with translucent gray), Inter or Roboto generic system typography, flat untextured gray cubes, dark depressing cyberpunk palettes.
> - **REQUIRED:** Bright, sunlit *Mario Kart Wii / Nintendo Switch / Teenage Engineering* tactile arcade aesthetic.

### Palette & Colors
- **Warm Canvas:** `#FFFDF7` (Warm Off-White / Cream background for UI elements).
- **Deep Black Borders:** `#000000` (All UI cards and interactive controls use bold `3px` or `4px` solid black borders).
- **Hard Drop Shadows:** Hard offset shadows (`shadow-[4px_4px_0px_#000]`, `shadow-[6px_6px_0px_#000]`, `shadow-[8px_8px_0px_#000]`) with **zero blur radius**.
- **Arcade Primary Accents:**
  - `#FF4D00` (Arcade Blaze Orange)
  - `#00C2FF` (Sky Cyan)
  - `#FFD600` (Trophy Electric Yellow)
  - `#00E676` (Neon Green)
  - `#FF1493` (Hot Arcade Pink)
- **3D World Shading:** Cel-shaded / toon materials (`MeshToonMaterial`) with warm sun directional lighting (`#FFFDF0`), sky ambient light (`#90E0EF`), and crisp arcade track curbs.

### Typography
- **Headings & Badges:** `Space Grotesk`, sans-serif (heavy weights: 700/800, uppercase, high tracking).
- **Telemetry & Readouts:** `JetBrains Mono`, monospace (room codes, tilt gauges, tachometer, stats).

---

## 3. Multi-Genre "Social Console OS" Architecture

MotionParty operates as a full living-room party console operating system with persistent room identity across minigames:

### Cartridge Lineup (`src/lib/games.ts`)
1. **`DRIFT_GP`** (`active: true`, `#FF4D00` Orange) — 3D Wii-Wheel style arcade kart racer with drift sparks, boost pads, mystery item boxes, and circuit radar.
2. **`BASS_DERBY`** (`active: true`, `#00C2FF` Cyan) — 3D Motion fishing party derby with phone-whip casting, haptic bite strikes, rotary crank reeling with line tension gauge, and podium trophy points.
3. **`SMASH_COURT`** (`active: false`, `#FFD600` Yellow) — Motion racket sports (in development).
4. **`SUMO_ISLAND`** (`active: false`, `#00E676` Neon Green) — Arena bumper party brawl (in development).

### Persistent Room Session (`server.ts`)
- Rooms are indexed in memory by a **4-letter uppercase code** (e.g. `X9K2`, excluding ambiguous letters like `0`, `O`, `I`, `1`, `L`).
- **Crowned Host (`hostPlayerId`):** The first player to connect is designated Crowned Host (receives a rotating 3D Gold Crown above their avatar). If the Crowned Host disconnects, the crown automatically transfers to the next connected player.
- **Session Trophies (`sessionScores`):** Cumulative score tracking across minigames (1st: 10pts, 2nd: 7pts, 3rd: 5pts, participation: 2pts).
- **Active Mode:** `activeGame: null` indicates the Hangout Plaza (`PLAZA`); string ID indicates an active minigame cartridge.

---

## 4. Stylized 3D "Toy-Vinyl" People Avatars (`AvatarMesh.tsx`)

- Expressive 3D figurine styled after *Nintendo Switch Sports* and *Fall Guys* toys:
  - Chunky rounded body and head tinted with the player's assigned color (`PLAYER_PALETTE`).
  - Dark pill eyes, floating spherical hands with idle bobbing, and two stubby feet with snappy 60fps waddle animation proportional to movement speed.
  - Floating overhead 2D canvas nickname badge with hard black drop-shadow.
  - Rotating 3D Gold Crown mesh above the Crowned Host (`isHost`).
- **Dual-Mode Rendering:**
  - **Plaza Mode:** Free-roaming running, jumping, and 360° spin-dance emotes.
  - **Seated Driver Mode (`seated: true`):** Hands grip the kart steering wheel, head leans into corners based on steering angle.

---

## 5. 3D Sandbox Hangout Plaza (`PlazaScene.tsx` & `PlazaEnvironment.tsx`)

A sunlit, tactile Town Square where players drop in, socialize, and launch minigames:
1. **Interactive Sandbox Toys:**
   - **Central Trampoline Fountain:** Squashes with spring physics on contact and launches avatars into high boing hops (with 1.8s cooldown to prevent bounce traps).
   - **Multi-Striped Beach Ball:** Dynamic rolling physics; avatars kick and bounce the ball across the square.
   - **Foam Toy Bumper Blocks:** Stack of colorful foam cubes with black edge frames for bumping.
2. **Tactile Town Square Environment:**
   - Concentric cobblestone paver rings, central 8-point rosette pattern, radial quadrant seam dividers.
   - 4 stylized cartoon trees in white ceramic planters.
   - 4 retro-arcade globe streetlamps with warm yellow glow caps.
   - Festive pennant bunting flag garlands strung across the square.
   - Puffy low-poly cartoon clouds drifting in the high atmosphere.
3. **Game Library:** Use the TV library or the crowned host’s remote to select a cartridge. Keep the plaza floor clear of launch pads.
4. **Controller readiness:** Every connected player completes the cartridge tutorial and confirms readiness before a round starts. The server tracks progress separately for each controller and round. CPU players do not participate.

---

## 6. 24/7 Portrait Split-Screen Controller (`/play` — `src/app/play/page.tsx`)

Locked into a full-height (`100dvh`, `overflow-hidden`) **Portrait Nintendo DS / Wii U GamePad** layout:

### Top Half (45vh) — Personal 60fps 3D POV Viewport (`MobilePovCanvas.tsx`)
- Lightweight mobile R3F canvas interpolating 20Hz server snapshots (`world:state`) smoothly at 60fps using mutable refs.
- **Camera Lock by Mode:**
  - In `PLAZA`: **Fixed High-Angle Isometric Arcade Perspective** framing from the South (matching the `/tv` diorama). Pushing **UP** on the joystick always walks **UP** toward the north end of the plaza, **DOWN** walks Down, **LEFT** walks Left, **RIGHT** walks Right. Zero dizzy camera whipping.
  - In `DRIFT_GP`: Dynamic **kart hood / chase camera** with speed-based FOV dilation and corner leaning.
- Overhead minimal HUD: Player badge (`P1 - MIN 👑`) top-left, live rank/lap top-right.

### Bottom Half (55vh) — Tactile Neo-Arcade Control Deck
- **Plaza Mode (`activeGame === null`):**
  - **Left Thumb:** Large virtual analog joystick for intuitive omnidirectional walking.
  - **Right Thumb:** Chunky arcade buttons with `4px` black borders:
    1. **JUMP / SHOVE** (Cyan `#00C2FF`) — Hop and bump friends or knock over foam blocks.
    2. **WAVE / EMOTE** (Yellow `#FFD600`) — 360° spin dance + synthesized chime.
- **Drift GP Racer Mode (`activeGame === "DRIFT_GP"`):**
  - **Natural Tilt Steering:** Normalized portrait gyro tilt (`tilt left -> steer left`, `tilt right -> steer right`) with gimbal-flip protection for steep phone angles.
  - **Top Strip:** Live mini steering wheel graphic, **`GAS: AUTO / MANUAL`** toggle switch, and **`RE-CENTER`** calibration pill.
  - **Action Controls:**
    - Left thumb: **DRIFT** (Hot Pink `#FF1493`) — Hold for blue/orange spark mini-turbo boost.
    - Center: **ACTIVE ITEM / BRAKE** — Boost mushroom, shockwave, or banana hazard.
    - Right thumb: **GAS** (Neon Green `#00E676`) — Accelerate (locked ON when Auto-Gas is active).
    - Bottom strip: `◀` and `▶` touch steer buttons + keyboard WASD / Arrow keys fallback.
- **Bass Derby Mode (`activeGame === "BASS_DERBY"`):**
  - **Top Viewport (45vh):** Dedicated close-up camera framed on the local player's bobber in turquoise pond; renders approaching swimming fish shadows, ripple rings, and full-screen flashing **`⚡ BITE! YANK UP! ⚡`** alert.
  - **Bottom Control Deck (55vh):**
    - State 1 (`IDLE`): Tactile **`WHIP PHONE FORWARD TO CAST!`** card + **`TAP TO CAST`** arcade button.
    - State 2 (`WAITING`): Animated radar ripple visual listening for fish strike with `navigator.vibrate([120, 60, 120])` haptic pulse on strike.
    - State 3 (`BITE`): Giant Hot Pink **`YANK UP NOW!`** strike button (triggered by upward flick or tap).
    - State 4 (`REELING`): Giant tactile **Rotary Crank Reel Wheel** + **Rapid Tap Reel** button alongside continuous **Line Tension Gauge** (`SAFE` green -> `DANGER` red) and **Catch Progress Bar**.
    - State 5 (`CAUGHT`): Celebratory monster catch card displaying fish rarity tier and points.

---

## 7. Rendering & 60Hz Physics Rules (Three.js / R3F)

> [!IMPORTANT]
> **NEVER store 60Hz state in React `useState` or trigger React re-renders during the game loop.**

1. **Authoritative TV Host Broadcast (`/tv`):**
   - The TV host runs the authoritative 60Hz physics diorama inside R3F `useFrame((state, delta) => { ... })`.
   - Dedicated 60Hz sub-components ([`PlazaAvatarItem`](src/components/game/PlazaScene.tsx), [`Kart`](src/components/game/Kart.tsx)) imperatively update 3D mesh transforms (`group.position.set`, `group.rotation.y = heading`) directly in Three.js without React re-render overhead.
   - Emits compact **20Hz** `host:world_state` packets to `server.ts`.
2. **Mobile Snapshot Interpolation (`MobilePovCanvas.tsx`):**
   - Phones receive `world:state` snapshots and smoothly interpolate (`MathUtils.lerp`) position and heading angles at 60fps inside `useFrame`.
3. **Throttled Mobile Telemetry:**
   - Touch and gyro streaming loops throttle React state updates to 10Hz (100ms) to ensure mobile main-thread CPU remains completely free for 60Hz physics streaming.

---

## 8. Network Protocols & WebSocket Event Signatures (`server.ts`)

### Lifecycle & Session Events
- `host:create` `()` ➔ `host:created` `({ roomCode, localIp, tunnelUrl })`
- `player:join` `({ roomCode, nickname })` ➔ `player:joined` `({ playerId, playerNumber, color, name })` or `player:error` `({ message })`
- `host:player_connected` `({ player, hostPlayerId, sessionScores })`
- `host:player_disconnected` `({ playerId, hostPlayerId, sessionScores })`
- `room:session_update` `({ hostPlayerId, activeGame, sessionScores })`

### Cartridge Launch Events
- `host:launch_game` `({ gameId })` ➔ `game:launched` `({ gameId })`
- `host:return_plaza` `()` ➔ `game:return_plaza` `({ sessionScores })`

### Real-Time Input & Telemetry
- `sensor:update` `(SensorInput)` ➔ Relayed to host TV as `player:input`:
  ```ts
  interface SensorInput {
    steer: number;      // [-1.0, 1.0]
    throttle: number;   // [-0.6, 1.0]
    drift: boolean;
    useItem: boolean;
    moveX: number;      // Plaza analog stick X
    moveZ: number;      // Plaza analog stick Z
    jump: boolean;      // One-shot hop
    emote: boolean;     // One-shot 360 spin
  }
  ```
- `host:world_state` `(WorldStatePacket)` ➔ Relayed to all phones in room as `world:state` at 20Hz.

---

## 9. Playtest & Local Network Infrastructure (`playtest.ts`)

- **Instant HTTPS Tunnel:** `npm run playtest` starts `tsx playtest.ts`:
  - Reports port 3000 collisions before opening the tunnel.
  - Spawns server and Cloudflare tunnel.
  - Automatically captures the `https://*.trycloudflare.com` URL within 4 seconds.
  - Passes the secure HTTPS tunnel URL to `/tv` so the TV screen's QR code encodes the secure HTTPS link directly with an `⚡ SECURE HTTPS TUNNEL` badge (required for iOS Safari motion permissions).
  - Automatically terminates all child processes cleanly on `Ctrl+C`.
- **Local Network Direct Fallback:**
  - Devices on the same Wi-Fi can always connect directly to `http://<LAN_IP>:3000/play` with `<2ms` ultra-low latency.
