import { ArcadeIcon } from '@/components/ui/ArcadeIcon';
import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="min-h-screen w-full bg-canvas flex flex-col items-center justify-center p-6 select-none font-display">
      <div className="w-full max-w-2xl bg-canvas border-[4px] border-black shadow-brutal-lg p-5 sm:p-8">
        {/* Arcade Header Banner */}
        <div className="flex items-center justify-between gap-3 border-b-4 border-black pb-6 mb-8">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="w-3 h-3 rounded-full bg-arcade-orange animate-ping" />
              <span className="font-mono text-xs uppercase tracking-widest font-extrabold text-neutral-600">
                THE LIVING ROOM PARTY CONSOLE
              </span>
            </div>
            <h1 className="font-extrabold text-3xl sm:text-5xl tracking-tight text-black">
              MOTION<span className="text-arcade-orange">PARTY</span>
            </h1>
          </div>
          <div className="w-12 h-12 sm:w-16 sm:h-16 shrink-0 rounded-2xl bg-arcade-yellow border-[3px] border-black shadow-brutal flex items-center justify-center -rotate-6">
            <ArcadeIcon name="trophy" size={24} className="w-9 h-9 text-black" />
          </div>
        </div>

        <p className="font-mono text-sm font-semibold text-neutral-700 leading-relaxed mb-8">
          Your phone is the controller. Your TV is the playground. Race, fish, and battle with up to 8 players, then hang out together in the Plaza.
        </p>

        {/* Action Choice Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
          {/* TV Host Screen Choice */}
          <Link
            href="/tv"
            className="btn-arcade group bg-arcade-yellow text-black border-[3px] border-black shadow-brutal p-6 flex flex-col justify-between hover:bg-yellow-300 transition-all"
          >
            <div>
              <div className="w-12 h-12 rounded-xl bg-white border-2 border-black flex items-center justify-center shadow-brutal-sm mb-4 group-hover:scale-105 transition-transform">
                <ArcadeIcon name="tv" size={24} className="w-6 h-6 text-black" />
              </div>
              <h2 className="font-extrabold text-2xl tracking-tight text-black mb-1 uppercase">
                HOST ON TV
              </h2>
              <p className="font-mono text-xs text-neutral-800 leading-normal">
                Open on your TV, laptop, or monitor. Hosts the shared game screen and a QR code for everyone to join.
              </p>
            </div>
            <div className="mt-6 flex items-center gap-2 font-mono text-xs font-extrabold text-black uppercase">
              <span>Launch Big Screen</span>
              <ArcadeIcon name="right" />
            </div>
          </Link>

          {/* Mobile Controller Choice */}
          <Link
            href="/play"
            className="btn-arcade group bg-arcade-cyan text-black border-[3px] border-black shadow-brutal p-6 flex flex-col justify-between hover:bg-sky-300 transition-all"
          >
            <div>
              <div className="w-12 h-12 rounded-xl bg-white border-2 border-black flex items-center justify-center shadow-brutal-sm mb-4 group-hover:scale-105 transition-transform">
                <ArcadeIcon name="smartphone" size={24} className="w-6 h-6 text-black" />
              </div>
              <h2 className="font-extrabold text-2xl tracking-tight text-black mb-1 uppercase">
                PLAY AS RACER
              </h2>
              <p className="font-mono text-xs text-neutral-800 leading-normal">
                Open on your mobile phone. Tilt to steer like a Wii Wheel, tap Drift to slide, and release for boosts.
              </p>
            </div>
            <div className="mt-6 flex items-center gap-2 font-mono text-xs font-extrabold text-black uppercase">
              <span>Enter Room Code</span>
              <ArcadeIcon name="right" />
            </div>
          </Link>
        </div>

        {/* Feature Pills */}
        <div className="grid grid-cols-3 gap-3 border-t-2 border-black pt-6 text-center">
          <div className="bg-neutral-100 border-2 border-black p-2.5">
            <span className="font-mono text-[11px] font-bold text-black uppercase block">
              60Hz Low Latency
            </span>
          </div>
          <div className="bg-neutral-100 border-2 border-black p-2.5">
            <span className="font-mono text-[11px] font-bold text-black uppercase block">
              Up to 8 Players
            </span>
          </div>
          <div className="bg-neutral-100 border-2 border-black p-2.5">
            <span className="font-mono text-[11px] font-bold text-black uppercase block">
              Zero Install
            </span>
          </div>
        </div>
      </div>
    </main>
  );
}
