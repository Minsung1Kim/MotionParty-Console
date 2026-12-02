import { beginTutorial, endTutorial, tutorialReady } from '../tutorial';
import type { Socket } from 'socket.io';
import type { RoomState, PlayerData } from '@/lib/types';
import { createSmashSession, startMatch } from './session';
import type { SmashCourtSnapshot, Swing } from './types';
type Entry = { type: 'host' | 'player'; roomCode: string; playerId?: string };
export function createSmashCourtNetwork(
  rooms: Map<string, RoomState>,
  registry: Map<string, Entry>,
  broadcast: (r: RoomState, e: string, p?: unknown) => void,
  toTV: (r: RoomState, e: string, p: unknown) => void,
) {
  const revisions = new WeakMap<RoomState, number>();
  const sync = (r: RoomState) => broadcast(r, 'smash:session', r.smash);
  function reset(r: RoomState) {
    beginTutorial(r,broadcast);
    const revision = (revisions.get(r) ?? 0) + 1;
    revisions.set(r, revision);
    r.smash = createSmashSession(revision, Object.values(r.players));
    sync(r);
  }
  function join(r: RoomState, p: PlayerData) {
    const s = r.smash;
    if (!s || r.activeGame !== 'SMASH_COURT') return;
    const seat = s.seats.find((q) => q.id === p.id);
    if (seat) Object.assign(seat, p);
    else if (!s.playing && s.seats.length < 4) {
      s.seats.push({ ...p, cpu: false });
      if (s.seats.length > 2) s.mode = 'doubles';
    }
    sync(r);
  }
  function depart(r: RoomState, id: string, permanent: boolean) {
    const s = r.smash;
    if (!s || r.activeGame !== 'SMASH_COURT') return;
    const seat = s.seats.find((p) => p.id === id);
    if (!seat) return;
    seat.connected = false;
    if (!s.playing) {
      s.ready = s.ready.filter((v) => v !== id);
      if (permanent) {
        s.seats = s.seats.filter((p) => p.id !== id);
        const waiting = Object.values(r.players).find(
          (p) => p.connected && p.id !== id && !s.seats.some((q) => q.id === p.id),
        );
        if (waiting) s.seats.push({ ...waiting, cpu: false });
        if (tutorialReady(r) && startMatch(s)) endTutorial(r,broadcast);
      }
    }
    sync(r);
  }
  function accept(r: RoomState, s?: SmashCourtSnapshot) {
    const session = r.smash;
    if (!s || !session || s.revision !== session.revision || (!session.playing && s.stage !== 'warmup'))
      return false;
    if (s.stage === 'podium' && session.winner === undefined) {
      if (!session.playing || (s.winner !== 0 && s.winner !== 1) || s.score?.games?.[s.winner] !== 3)
        return false;
      session.winner = s.winner;
      session.seats.forEach((p, i) => {
        if (!p.cpu && r.players[p.id])
          r.sessionScores[p.id] = (r.sessionScores[p.id] ?? 0) + (i % 2 === s.winner ? 10 : 7);
      });
      sync(r);
      broadcast(r, 'room:session_update', {
        activeGame: r.activeGame,
        hostPlayerId: r.hostPlayerId,
        sessionScores: r.sessionScores,
        sessionRoster: r.sessionRoster,
      });
    }
    return true;
  }
  function attach(socket: Socket) {
    function context() {
      const e = registry.get(socket.id),
        r = e && rooms.get(e.roomCode);
      if (!e || r?.activeGame !== 'SMASH_COURT' || !r.smash) return;
      return { r, s: r.smash, id: e.playerId, host: e.type === 'host' || e.playerId === r.hostPlayerId };
    }
    socket.on('smash:mode', (mode: unknown) => {
      const c = context();
      if (
        !c?.host ||
        c.s.playing ||
        (mode !== 'singles' && mode !== 'doubles') ||
        (mode === 'singles' && c.s.seats.length > 2)
      )
        return;
      c.s.mode = mode;
      sync(c.r);
    });
    socket.on('smash:ready', (payload?: { revision: number }) => {
      const c = context();
      if (
        !c ||
        c.s.revision !== payload?.revision ||
        c.s.playing ||
        !c.id ||
        !c.s.seats.some((p) => p.id === c.id)
      )
        return;
      if (!tutorialReady(c.r)) return;
      if (!c.s.ready.includes(c.id)) c.s.ready.push(c.id);
      if (startMatch(c.s)) endTutorial(c.r,broadcast);
      sync(c.r);
    });
    socket.on('smash:retry', () => {
      const c = context();
      if (c?.host && c.s.winner !== undefined) reset(c.r);
    });
    for (const kind of ['toss', 'swing', 'dive'] as const) {
      let last = 0;
      socket.on('smash:' + kind, (payload?: Swing & { revision: number }) => {
        const c = context();
        if (
          !c ||
          !c.s.playing ||
          c.s.winner !== undefined ||
          payload?.revision !== c.s.revision ||
          !c.s.seats.some((p) => p.id === c.id && p.connected)
        )
          return;
        if (
          kind === 'swing' &&
          (!Number.isFinite(payload.power) ||
            payload.power < 0.3 ||
            payload.power > 1 ||
            !['forehand', 'backhand'].includes(payload.stroke) ||
            !['flat', 'slice', 'topspin'].includes(payload.spin))
        )
          return;
        if (Date.now() - last < 120) return;
        last = Date.now();
        toTV(c.r, 'smash:action', {
          kind,
          id: c.id,
          revision: c.s.revision,
          swing:
            kind === 'swing'
              ? { power: payload.power, spin: payload.spin, stroke: payload.stroke }
              : undefined,
        });
      });
    }
  }
  return {
    attach,
    join,
    depart,
    reset,
    accept,
    clear: (r: RoomState) => {
      delete r.smash;
    },
  };
}
