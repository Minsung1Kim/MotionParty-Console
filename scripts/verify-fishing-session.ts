import {tutorialControllers} from './tutorial-controllers';
import assert from "node:assert/strict";
import { io, Socket } from "socket.io-client";
const url = process.env.TEST_URL || "http://localhost:3001",
  clients: Socket[] = [];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const once = (s: Socket, event: string, timeout=3000): Promise<any> =>
  new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(Error("Timeout " + event)), timeout);
    s.once(event, (p) => {
      clearTimeout(t);
      resolve(p);
    });
  });
async function connect() {
  const s = io(url, { transports: ["websocket"], forceNew: true });
  clients.push(s);
  await once(s, "connect");
  return s;
}
async function main() {
  const tv = await connect();const tutorials=tutorialControllers(tv);
  let p = once(tv, "host:created");
  tv.emit("host:create");
  const { roomCode } = await p;
  const join = async (name: string) => {
    const s = await connect();
    p = once(s, "player:joined");
    s.emit("player:join", { roomCode, nickname: name });
    await p;
    return s;
  };
  const host = await join("HOST"),
    guest = await join("GUEST");
  let state: any;
  tv.on("room:derby_update", (s) => (state = s));
  p = once(tv, "room:derby_update");
  host.emit("host:launch_game", { gameId: "BASS_DERBY" });
  await p;
  assert.equal(state.derbyDuration, 90);
  assert.equal(state.derbyPhase, "lobby");
  guest.emit("host:set_derby_duration", { duration: 120 });
  host.emit("host:set_derby_duration", { duration: 900 });
  guest.emit("host:start_derby");
  await sleep(50);
  assert.equal(state.derbyDuration, 90);
  assert.equal(state.derbyPhase, "lobby");
  p = once(tv, "room:derby_update");
  host.emit("host:set_derby_duration", { duration: 120 });
  await p;
  assert.equal(state.derbyDuration, 120);
  p = once(tv, "room:derby_update");
  await tutorials(host,guest);
  host.emit("host:start_derby");
  await p;
  const revision = state.derbyRevision;
  assert.equal(state.derbyPhase, "countdown");
  const late = await connect();
  p = once(late, "room:derby_update");
  late.emit("player:join", { roomCode, nickname: "LATE" });
  assert.deepEqual(await p, state);
  let actions = 0;
  tv.on("player:fishing_action", () => actions++);
  host.emit("fishing:action", {
    action: "cast",
    id: 1,
    revision: revision - 1,
  });
  await sleep(30);
  assert.equal(actions, 0);
  p = once(tv, "player:fishing_action");
  host.emit("fishing:action", {
    action: "cast",
    id: 2,
    revision,
    castPower: 3,
    aim: -5,
  });
  const action = await p;
  assert.equal(action.power, 1);
  assert.equal(action.aim, -1);
  host.emit("fishing:action", { action: "cast", id: 2, revision });
  await sleep(30);
  assert.equal(actions, 1);
  p = once(host, "derby:finished");
  tv.emit("host:derby_finished", {
    podium: [
      { playerId: host.id, rank: 1 },
      { playerId: guest.id, rank: 1 },
    ],
  });
  const result = await p;
  assert.equal(result.sessionScores[host.id!], 10);
  assert.equal(result.sessionScores[guest.id!], 10);
  assert.equal(state.derbyPhase, "podium");
  tv.emit("host:derby_finished", { podium: [{ playerId: host.id, rank: 1 }] });
  p = once(tv, "room:derby_update");
  host.emit("player:request_play_again");
  await p;
  assert.equal(state.derbyPhase, "lobby");
  assert(state.derbyRevision > revision);
  assert.equal(state.derbyDuration, 120);
  let session: any;
  guest.on("room:session_update", (s) => (session = s));
  p = once(guest, "room:session_update", 35000);
  host.disconnect();
  await p;
  assert.equal(session.hostPlayerId, guest.id);
  assert.equal(session.sessionScores[result.podium[0].playerId], 10);
  p = once(tv, "game:return_plaza");
  guest.emit("host:return_plaza");
  await p;
  console.log(
    "PASS duration authority, late join, exact cast payload, duplicate/stale action rejection, ties, replay, crown transfer, Plaza and trophy persistence",
  );
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => clients.forEach((c) => c.disconnect()));
