import {tutorialControllers} from './tutorial-controllers';
import assert from 'node:assert/strict';
import { io, type Socket } from 'socket.io-client';
import type { PlayerData, WorldStatePacket } from '../src/lib/types';
import { createCourt } from '../src/game/smash/session';
import { stepCourt } from '../src/game/smash/physics';
import type { SmashAction, SmashSession } from '../src/game/smash/types';
const url = process.env.TEST_URL ?? 'http://localhost:3002',
  clients: Socket[] = [];
function once<T>(s: Socket, event: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('Timed out waiting for ' + event)), 4000);
    s.once(event, (p: T) => {
      clearTimeout(timer);
      resolve(p);
    });
  });
}
async function connect() {
  const s = io(url, { transports: ['websocket'], autoConnect: false, forceNew: true });
  clients.push(s);
  const ready = once(s, 'connect');
  s.connect();
  await ready;
  return s;
}
async function main() {
  const tv = await connect();const tutorials=tutorialControllers(tv);
  const created = once<{ roomCode: string }>(tv, 'host:created');
  tv.emit('host:create');
  const { roomCode } = await created;
  async function join(name: string, sessionToken?: string) {
    const s = await connect(),
      joined = once<{ player: PlayerData; sessionToken: string }>(s, 'player:joined');
    s.emit('player:join', { roomCode, nickname: name, sessionToken });
    return { s, ...(await joined) };
  }
  const players = [];
  for (let i = 0; i < 5; i++) players.push(await join('TENNIS' + i));
  const launched = once<SmashSession>(tv, 'smash:session');
  players[0].s.emit('host:launch_game', { gameId: 'SMASH_COURT' });
  let session = await launched;
  await tutorials(...players.map(p=>p.s));
  assert.equal(session.mode, 'doubles');
  assert.equal(session.seats.length, 4);
  let commits = 0;
  tv.on('smash:session', () => commits++);
  players[4].s.emit('smash:ready', { revision: session.revision });
  for (let i = 0; i < 4; i++) {
    const update = once<SmashSession>(tv, 'smash:session');
    players[i].s.emit('smash:ready', { revision: session.revision });
    session = await update;
  }
  assert.equal(commits, 4);
  assert(session.playing);
  assert.equal(session.ready.length, 4);
  const lost = once<SmashSession>(tv, 'smash:session');
  players[1].s.disconnect();
  assert(!(await lost).seats[1].connected);
  const old = players[1];
  const recovered = once<SmashSession>(tv, 'smash:session');
  players[1] = await join('RETURN', old.sessionToken);
  assert.equal(players[1].player.id, old.player.id);
  assert((await recovered).seats[1].connected);
  const action = once<SmashAction>(tv, 'smash:action');
  players[4].s.emit('smash:dive', { revision: session.revision });
  players[1].s.emit('smash:dive', { revision: session.revision });
  assert.equal((await action).id, old.player.id);
  const court = createCourt(session);
  court.players.forEach((p) => (p.isBot = true));
  for (let i = 0; i < 60 * 900 && court.stage !== 'podium'; i++) stepCourt(court, 1 / 60);
  assert.equal(court.stage, 'podium');
  const packet: WorldStatePacket = {
    activeGame: 'SMASH_COURT',
    raceState: 'podium',
    players: [],
    smashCourtState: court,
  };
  const scores = once<{ sessionScores: Record<string, number> }>(tv, 'room:session_update');
  tv.emit('host:world_state', packet);
  const result = (await scores).sessionScores;
  players.forEach(({ player }, i) =>
    assert.equal(result[player.id], i === 4 ? 0 : i % 2 === court.winner ? 10 : 7),
  );
  tv.emit('host:world_state', packet);
  const replay = once<SmashSession>(tv, 'smash:session');
  players[0].s.emit('smash:retry');
  assert((await replay).revision > session.revision);
  tv.emit('host:world_state', packet);
  const plaza = once<{ sessionScores: Record<string, number> }>(tv, 'game:return_plaza');
  tv.emit('host:return_plaza');
  assert.deepEqual((await plaza).sessionScores, result);
  console.log(
    'PASS four players, spectator, ready gate, controller recovery, input ownership, once-only team scores, rematch and plaza',
  );
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => clients.forEach((s) => s.disconnect()));
