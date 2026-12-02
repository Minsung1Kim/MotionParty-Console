# MotionParty

Turn a TV and a handful of phones into a living-room arcade. Scan the TV’s QR code, pick a nickname, and meet in the plaza. Everyone gets a personal screen and a set of controls that change with the game. The room keeps score as the group moves between cartridges.

![MotionParty launch screen with host and controller options](docs/screenshots/start.png)

## Two views of Bass Derby

On the TV, everyone fishes the same lagoon. On your phone, follow your own lure, strike when the fish bites, and ease off the reel when the line tension climbs.

<p>
  <img src="public/screenshots/fishing-skill/production-tv.png" width="72%" alt="Shared TV view of four anglers on the dock at the lagoon">
  <img src="public/screenshots/fishing-skill/fight-390.png" width="22%" alt="Portrait controller tracking a hooked fish with line tension and reel controls">
</p>

## Cartridges

- **Drift GP** — Tilt into corners, hold a drift to charge a mini-turbo, and use items on the way to the flag.
- **Bass Derby** — Cast with a flick, watch for a bite, and land your catch.
- **Sumo Island** — Drive rivals off a shrinking arena in a bumper derby.
- **Bowling Club** — Swing and release your phone to send the ball down the lane.
- **Archery Grove** — Tilt to aim and draw nine arrows across three distances.
- **Smash Court** — Toss, serve, and swing through rallies with up to four players.
- **Fall Balls** — Balance across sky bridges and dodge swinging hammers.

**Party Night Tourney** links Drift GP, Bass Derby, and Sumo Island in a three-round championship.

<p>
  <img src="docs/screenshots/bowling.png" width="49%" alt="Bowling Club TV view looking down the lane toward the pins">
  <img src="docs/screenshots/archery.png" width="49%" alt="Archery Grove TV view of the woodland target and bow">
</p>

## Host your first room

Use Node.js 24, npm, and a WebGL-capable browser. From the project directory, run:

```sh
npm ci
npm run dev
```

1. Open [the TV host](http://localhost:3000/tv) on the computer connected to the big screen.
2. Connect phones to the same Wi-Fi and scan the TV’s QR code. You can also open `http://<host-LAN-IP>:3000/play` and enter the room code.
3. Pick a nickname. The first connected player gets the crown and can choose a cartridge. Complete the controller tutorial and ready up together.

For motion controls on phones that require HTTPS, install the Cloudflare `cloudflared` executable and run `npm run playtest:fast` from an available port 3000. This builds the game and opens a temporary internet-accessible tunnel. Share the QR code with your players and press Ctrl+C when the session ends. For local play with touch controls, use `npm run dev`. Rooms and scores live in server memory for the session.

## Development

Next.js and Socket.IO share one Node server. The TV simulates the plaza and kart races at 60 Hz and broadcasts snapshots at 20 Hz. Each phone interpolates those snapshots for its own camera. Three.js renders the world and Web Audio synthesizes the sound.

```sh
npm run typecheck
npm run test:bowling
npm run test:archery
npm run build
npm start
```

With the server running, `npm run test:room-modes` checks room isolation, host permissions, and reconnects over real sockets. The display fonts are bundled with the app. Running the multiplayer game requires a Node host that supports WebSockets.

[Bowling mechanics](docs/BOWLING_CLUB.md) · [Archery mechanics](docs/ARCHERY_GROVE.md)

## Art credits

The plaza includes *Stylized Snowy Diorama | Low Poly Environment* by Umar, licensed under CC BY 4.0. The bundled credit includes the original model and license links. [Model attribution](public/maps/plaza_diorama/license.txt)

The fishing rod by Ζeses, fishing bobber by HyperProduct, and race track by elhayel77 use CC BY 4.0. The models have been scaled, converted, or dressed for the game. The notices include each original work, author, source, and license. [Model credits](docs/asset-licenses/)

Kenney supplied the racing, character, and watercraft kits. The fish are from Quaternius’s *Cute Fish Pack*, and the RPG props are by Kay Lousberg. All six packs include CC0 notices. [Pack licenses](docs/asset-licenses/)

The arena buggy, prize capsule, impact puck, and speed strip are built from primitives. The Blender source is included. [Prop generator](scripts/build_arcade_props.py)

The repository publishes the project source for inspection. Third-party assets, fonts, and dependencies retain their respective licenses.
