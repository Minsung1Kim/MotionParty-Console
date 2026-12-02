import { beginTutorial, endTutorial, tutorialReady } from '../tutorial';
import type { Socket } from 'socket.io';
import type { RoomState, PlayerData } from '@/lib/types';
import { createTiltSession, startTilt } from './session';
import type { TiltGauntletSnapshot, TiltInput } from './types';

type Entry = { type: 'host' | 'player'; roomCode: string; playerId?: string };
export function createTiltGauntletNetwork(
  rooms: Map<string, RoomState>,
  registry: Map<string, Entry>,
  broadcast: (room: RoomState, event: string, payload?: unknown) => void,
  toTV: (room: RoomState, event: string, payload: unknown) => void,
) {
  const revisions = new WeakMap<RoomState, number>();
  const sync = (r: RoomState) => broadcast(r, 'tilt:session', r.tilt);
  function reset(r: RoomState) {
    beginTutorial(r,broadcast);
    const revision = (revisions.get(r) ?? 0) + 1;
    revisions.set(r, revision);
    r.tilt = createTiltSession(revision, Object.values(r.players));
    sync(r);
  }
  function join(r: RoomState, p: PlayerData) {
    if (r.activeGame !== 'TILT_GAUNTLET' || !r.tilt) return;
    const racer = r.tilt.racers.find((v) => v.id === p.id);
    if (racer) Object.assign(racer, p);
    else if (r.tilt.stage === 'lobby' && r.tilt.racers.length < 8) r.tilt.racers.push({ ...p });
    sync(r);
  }
  function depart(r: RoomState, id: string, permanent: boolean) {
    if (r.activeGame !== 'TILT_GAUNTLET' || !r.tilt) return;
    const racer = r.tilt.racers.find((p) => p.id === id);
    if (racer) racer.connected = false;
    if (permanent && r.tilt.stage !== 'podium') r.tilt.racers = r.tilt.racers.filter((p) => p.id !== id);
    toTV(r, 'tilt:control', { id, tiltX: 0, tiltZ: 0, hop: false, revision: r.tilt.revision });
    sync(r);
  }
  function accept(r: RoomState, s?: TiltGauntletSnapshot) {
    const session = r.tilt;
    if (!s || !session || s.revision !== session.revision || !Array.isArray(s.marbles)) return false;
    if (session.stage === 'lobby' && s.stage !== 'lobby') return false;
    if (session.stage === 'countdown' && s.stage === 'racing') {
      session.stage = 'racing';
      sync(r);
    }
    if (session.stage === 'racing' && s.stage === 'podium') {
      const racers = session.racers;
      if (s.marbles.length !== racers.length || racers.some((p) => !s.marbles.some((m) => m.id === p.id)))
        return false;
      const ranks = new Set(s.marbles.map((m) => m.rank));
      if (
        ranks.size !== racers.length ||
        s.marbles.some(
          (m) =>
            !Number.isInteger(m.rank) ||
            m.rank < 1 ||
            m.rank > racers.length ||
            !Number.isFinite(m.finishTime),
        )
      )
        return false;
      session.stage = 'podium';
      session.results = s.marbles
        .map(({ id, rank, finished, finishTime }) => ({ id, rank, finished, finishTime }))
        .sort((a, b) => a.rank - b.rank);
      for (const m of s.marbles)
        if (r.players[m.id])
          r.sessionScores[m.id] =
            (r.sessionScores[m.id] ?? 0) + (m.finished ? ([10, 7, 5][m.rank - 1] ?? 2) : 2);
      broadcast(r, 'room:session_update', {
        activeGame: r.activeGame,
        hostPlayerId: r.hostPlayerId,
        sessionScores: r.sessionScores,
        sessionRoster: r.sessionRoster,
      });
      sync(r);
    }
    return s.stage === session.stage;
  }
  function attach(socket: Socket) {
    function context() {
      const entry = registry.get(socket.id),
        room = entry && rooms.get(entry.roomCode);
      if (entry && room?.activeGame === 'TILT_GAUNTLET' && room.tilt)
        return { entry, room, session: room.tilt };
    }
    socket.on('host:start_tilt', (options?: { bots?: boolean }) => {
      const c = context();
      if (!c || (c.entry.type !== 'host' && c.entry.playerId !== c.room.hostPlayerId)) return;
      if (tutorialReady(c.room) && startTilt(c.session, options?.bots !== false)) {
        endTutorial(c.room,broadcast);
        sync(c.room);
      }
    });
    socket.on('host:retry_tilt', () => {
      const c = context();
      if (
        c?.session.stage === 'podium' &&
        (c.entry.type === 'host' || c.entry.playerId === c.room.hostPlayerId)
      )
        reset(c.room);
    });
    socket.on('tilt:input', (input: TiltInput) => {
      const c = context();
      if (
        !c ||
        c.entry.type !== 'player' ||
        c.session.stage !== 'racing' ||
        !c.session.racers.some((p) => p.id === c.entry.playerId)
      )
        return;
      if (
        !input ||
        ![input.tiltX, input.tiltZ].every((v) => Number.isFinite(v) && Math.abs(v) <= 1) ||
        typeof input.hop !== 'boolean'
      )
        return;
      toTV(c.room, 'tilt:control', {
        id: c.entry.playerId,
        revision: c.session.revision,
        tiltX: input.tiltX,
        tiltZ: input.tiltZ,
        hop: input.hop,
      });
    });
  }
  return {
    attach,
    accept,
    join,
    depart,
    reset,
    clear: (r: RoomState) => {
      delete r.tilt;
    },
  };
}
