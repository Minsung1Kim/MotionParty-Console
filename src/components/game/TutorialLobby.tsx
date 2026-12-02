import type { TutorialState } from '@/lib/tutorial';
import { CartridgeIdentity } from '../ui/CartridgeIdentity';
import { QRCodeSVG } from 'qrcode.react';

export function TutorialLobby({
  state,
  roomCode,
  joinUrl,
  onExit,
}: {
  state: TutorialState;
  roomCode: string;
  joinUrl?: string;
  onExit?: () => void;
}) {
  const count = state.players.filter((p) => p.ready).length;
  return (
    <section
      aria-label="Player readiness"
      className="absolute inset-0 z-[290] flex items-center justify-center overflow-auto bg-[#FFFDF7] p-4 text-black"
    >
      <div className="w-full max-w-md border-4 border-black bg-white p-5 shadow-[6px_6px_0_#000]">
        <CartridgeIdentity gameId={state.gameId} compact />
        <h2 className="mt-4 text-2xl font-black">WAITING FOR PLAYERS</h2>
        <p className="my-2 font-mono text-sm" role="status">
          {count}/{state.players.length} READY · ROOM {roomCode}
        </p>
        <p>Finish the tutorial on each controller, then tap I’m Ready.</p>
        <ul className="my-3">
          {state.players.map((p) => (
            <li key={p.id} className="flex justify-between border-t-2 border-black py-1 font-bold">
              <span>{p.name}</span>
              <span>{p.ready ? '✓ READY' : 'IN TUTORIAL'}</span>
            </li>
          ))}
        </ul>
        {joinUrl && <QRCodeSVG value={joinUrl} size={88} title="Scan to join the room" />}
        {onExit && (
          <button className="mt-3 border-2 border-black px-3 py-1 font-bold" onClick={onExit}>
            RETURN TO PLAZA
          </button>
        )}
      </div>
    </section>
  );
}
