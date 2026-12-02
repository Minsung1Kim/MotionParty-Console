import type { Socket } from 'socket.io-client';
import { lessons, type TutorialState } from '../src/lib/tutorial';

/** Drive simulated controllers through the same ordered steps as the phone. */
export function tutorialControllers(tv: Socket) {
  let current: TutorialState | null = null;
  tv.on('room:tutorial', (state) => {
    current = state;
  });
  return async (...phones: Socket[]) => {
    const deadline = Date.now() + 4000;
    while (Date.now() < deadline) {
      const state = current;
      if (state && phones.every((phone) => state.players.some((p) => p.id === phone.id))) {
        if (state.allReady) return;
        for (const phone of phones) {
          const player = state.players.find((p) => p.id === phone.id);
          if (player && !player.ready && player.step <= lessons[state.gameId].length)
            phone.emit('tutorial:advance', { revision: state.revision, step: player.step });
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 15));
    }
    throw Error('Controllers did not finish the tutorial');
  };
}
