import type { RoomState } from '../lib/types';
import { lessons, type TutorialState } from '../lib/tutorial';

type Broadcast = (room: RoomState, event: string, payload?: unknown) => void;
interface Round {
  gameId: string;
  revision: number;
  progress: Map<string, number>;
}
const rounds = new WeakMap<RoomState, Round>();
let revision = 0;

export function beginTutorial(room: RoomState, broadcast: Broadcast) {
  if (!room.activeGame || !lessons[room.activeGame]) return;
  rounds.set(room, { gameId: room.activeGame, revision: ++revision, progress: new Map() });
  syncTutorial(room, broadcast);
}
function state(room: RoomState): TutorialState | null {
  const round = rounds.get(room);
  if (!round || round.gameId !== room.activeGame) return null;
  const count = lessons[round.gameId].length;
  const players = Object.values(room.players)
    .filter((p) => p.connected)
    .map((p) => {
      const progress = round.progress.get(p.id) ?? 0;
      return { id: p.id, name: p.name, step: Math.min(progress, count), ready: progress > count };
    });
  return {
    gameId: round.gameId,
    revision: round.revision,
    players,
    allReady: players.length > 0 && players.every((p) => p.ready),
  };
}
export function syncTutorial(room: RoomState, broadcast: Broadcast) {
  broadcast(room, 'room:tutorial', state(room));
}
export function tutorialReady(room: RoomState) {
  return state(room)?.allReady === true;
}
export function endTutorial(room: RoomState, broadcast: Broadcast) {
  rounds.delete(room);
  syncTutorial(room, broadcast);
}
export function advanceTutorial(
  room: RoomState,
  id: string,
  input: { revision: number; step: number } | undefined,
  broadcast: Broadcast,
) {
  const round = rounds.get(room);
  if (
    !round ||
    round.gameId !== room.activeGame ||
    !room.players[id]?.connected ||
    input?.revision !== round.revision
  )
    return;
  const step = round.progress.get(id) ?? 0;
  if (input.step !== step || step > lessons[round.gameId].length) return;
  round.progress.set(id, step + 1);
  syncTutorial(room, broadcast);
}
