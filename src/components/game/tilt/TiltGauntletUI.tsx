import { checkpoints } from '@/game/tilt/course';
import React, { useEffect, useState } from 'react';
import type { TiltGauntletSnapshot, TiltSession } from '@/game/tilt/types';

interface Props {
  session: TiltSession;
  snapshot: React.RefObject<TiltGauntletSnapshot | null>;
  emit: (event: string, payload?: unknown) => void;
  bots: boolean;
}
export function TiltGauntletUI({ session, snapshot, emit, bots }: Props) {
  const [hud, setHud] = useState({
    elapsed: 0,
    countdown: 3,
    rows: [] as { id: string; rank: number; checkpoint: number; finished: boolean }[],
  });
  useEffect(() => {
    const timer = setInterval(() => {
      const s = snapshot.current;
      if (s?.revision !== session.revision) return;
      setHud({
        elapsed: s.elapsed,
        countdown: Math.ceil(s.countdown),
        rows: s.marbles
          .map(({ id, rank, checkpoint, finished }) => ({ id, rank, checkpoint, finished }))
          .sort((a, b) => a.rank - b.rank),
      });
    }, 200);
    return () => clearInterval(timer);
  }, [session.revision, snapshot]);
  const podium = session.stage === 'podium';
  const rows = podium ? (session.results ?? []) : hud.rows;
  return (
    <>
      <aside className="tilt-board">
        <header>
          <small>{podium ? 'FINAL STANDINGS' : 'BALANCE & ROLL'}</small>
          <h2>{podium ? 'CROWN PODIUM' : 'FALL BALLS'}</h2>
        </header>
        <div className="tilt-clock">
          {Math.floor(hud.elapsed / 60)}m {(hud.elapsed % 60).toFixed(1)}s
        </div>
        <ol>
          {rows.map((m) => {
            const p = session.racers.find((p) => p.id === m.id);
            return (
              <li key={m.id}>
                <b style={{ background: p?.color }}>{m.rank}</b>
                <strong>{p?.name}</strong>
                <span>
                  {m.finished
                    ? podium && 'finishTime' in m
                      ? m.finishTime.toFixed(2) + 's'
                      : '★'
                    : podium
                      ? 'DNF'
                      : 'checkpoint' in m
                        ? '◆'.repeat(m.checkpoint) + '◇'.repeat(checkpoints.length - 1 - m.checkpoint)
                        : ''}
                </span>
              </li>
            );
          })}
        </ol>
        {session.stage === 'lobby' && (
          <button disabled={!session.racers.length} onClick={() => emit('host:start_tilt', { bots })}>
            START RACE
          </button>
        )}
        {podium && <button onClick={() => emit('host:retry_tilt')}>RACE AGAIN</button>}
        <button onClick={() => emit('host:return_plaza')}>PLAZA</button>
      </aside>
      {(session.stage === 'countdown' || (session.stage === 'racing' && hud.elapsed < 1)) && (
        <div className="tilt-count">{session.stage === 'countdown' ? hud.countdown || 1 : 'GO!'}</div>
      )}
    </>
  );
}
