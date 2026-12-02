"use client";
import { CartridgeIdentity } from '../ui/CartridgeIdentity';
import type { DerbySession } from "@/lib/types";
export function FishingLobby({
  session,
  host,
  onDuration,
  onStart,
  onExit,
}: {
  session: DerbySession;
  host: boolean;
  onDuration: (n: 90 | 120) => void;
  onStart: () => void;
  onExit: () => void;
}) {
  return (
    <div className="absolute inset-0 z-[95] flex items-center justify-center p-4 bg-[#FFFDF7]/95">
      <section className="w-full max-w-lg border-4 border-black bg-[#FFFDF7] shadow-[6px_6px_0_#000] p-5 text-black">
        <CartridgeIdentity gameId="BASS_DERBY" compact/>
        <p className="font-mono text-xs font-bold">
          EMERALD COVE • BEST THREE CATCHES
        </p>
        <h1 className="text-3xl font-black uppercase my-2">Bass Derby</h1>
        <p className="text-sm mb-4">
          Choose your water. Present your lure. Read the fish.
        </p>
        <ol className="text-sm space-y-2 mb-5">
          <li>
            <b>01 CAST</b> Hold to charge 4–34m. Aim, then release.
          </li>
          <li>
            <b>02 ENTICE</b> Jig once, pause a second, gently retrieve.
          </li>
          <li>
            <b>03 FIGHT</b> Hook the plunge. Reel in calm water; release on runs
            and pull opposite the fish.
          </li>
        </ol>
        <div className="flex gap-3 mb-4">
          {([90, 120] as const).map((n) => (
            <button
              key={n}
              disabled={!host}
              aria-pressed={session.derbyDuration === n}
              onClick={() => onDuration(n)}
              className={`flex-1 border-[3px] border-black py-3 font-mono font-bold ${session.derbyDuration === n ? "bg-[#FFD600] shadow-[3px_3px_0_#000]" : "bg-white"}`}
            >
              {n} SEC
            </button>
          ))}
        </div>
        {host ? (
          <div className="flex gap-3">
            <button
              onClick={onExit}
              className="border-[3px] border-black px-3 font-bold"
            >
              PLAZA
            </button>
            <button
              onClick={onStart}
              className="flex-1 border-[3px] border-black py-3 bg-[#00C2FF] font-black shadow-[3px_3px_0_#000]"
            >
              START DERBY
            </button>
          </div>
        ) : (
          <p className="font-mono text-sm">Waiting for the crowned host…</p>
        )}
      </section>
    </div>
  );
}
