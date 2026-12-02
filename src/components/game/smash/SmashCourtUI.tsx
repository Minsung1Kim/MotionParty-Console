'use client';
import { useEffect, useState } from 'react';
import type React from 'react';
import type { SmashCourtSnapshot, SmashSession } from '@/game/smash/types';
import { matchPoint } from '@/game/smash/session';
interface Props {
  session: SmashSession;
  snapshot: React.RefObject<SmashCourtSnapshot | null>;
  emit: (e: string, p?: unknown) => void;
}
export function SmashCourtUI({ session, snapshot, emit }: Props) {
  const [hud, setHud] = useState<
    Pick<SmashCourtSnapshot, 'score' | 'stage' | 'rally' | 'speed' | 'call' | 'tieBreak'> & {
      matchPoint: boolean;
      announcement: string;
    }
  >();
  useEffect(() => {
    const timer = setInterval(() => {
      const s = snapshot.current;
      if (s?.revision !== session.revision) return;
      setHud({
        score: s.score,
        stage: s.stage,
        rally: s.rally,
        speed: s.speed,
        call: s.call,
        tieBreak: s.tieBreak,
        matchPoint: matchPoint(s),
        announcement:
          s.stage !== 'point_scored'
            ? ''
            : s.call === 'FAULT'
              ? 'Second serve'
              : s.call.startsWith('LET')
                ? 'Replay the serve'
                : s.winner !== undefined
                  ? 'Game and match'
                  : s.pointNumber === 0
                    ? 'Game'
                    : s.score.points[0] === 'DEUCE'
                      ? 'Deuce'
                      : s.score.points.includes('ADV')
                        ? 'Advantage ' +
                          session.seats
                            .filter((_, i) => i % 2 === s.score.points.indexOf('ADV'))
                            .map((p) => p.name)
                            .join(' / ')
                        : [s.score.points[s.score.server], s.score.points[1 - s.score.server]]
                            .map((v) => (v === '0' ? 'Love' : v))
                            .join(' – '),
      });
    }, 180);
    return () => clearInterval(timer);
  }, [session, snapshot]);
  const teams = [0, 1].map(
    (t) =>
      session.seats
        .filter((_, i) => i % 2 === t)
        .map((p) => p.name)
        .join(' / ') || 'CPU',
  );
  return (
    <aside className="smash-board">
      <header>
        <small>{session.mode.toUpperCase()} · FIRST TO 3</small>
        <h2>SMASH COURT</h2>
      </header>
      <div className="smash-score">
        <small>COURT</small>
        <small>G</small>
        <small>PTS</small>
        {teams.map((team, i) => (
          <div className="smash-row" key={i}>
            <strong>
              {hud?.score.server === i ? '● ' : ''}
              {team}
            </strong>
            <b>{hud?.score.games[i] ?? 0}</b>
            <b>{hud?.score.points[i] ?? '0'}</b>
          </div>
        ))}
      </div>
      {!session.playing ? (
        <>
          <p>
            Ready up on your controller · {session.ready.length}/{session.seats.length}
          </p>
          <div className="smash-pair">
            {(['singles', 'doubles'] as const).map((m) => (
              <button
                aria-pressed={session.mode === m}
                disabled={m === 'singles' && session.seats.length > 2}
                key={m}
                onClick={() => emit('smash:mode', m)}
              >
                {m.toUpperCase()}
              </button>
            ))}
          </div>
        </>
      ) : session.winner !== undefined ? (
        <>
          <h3>🏆 {teams[session.winner]}</h3>
          <button onClick={() => emit('smash:retry')}>REMATCH</button>
        </>
      ) : (
        <>
          <div className="smash-radar">
            <b>
              {hud?.speed ?? 0} <small>KM/H SERVE</small>
            </b>
            <span>RALLY {hud?.rally ?? 0}</span>
          </div>
          <output aria-live="polite">{hud?.call || 'FIRST SERVE'}</output>
          {hud?.announcement && <p aria-live="polite">Umpire · {hud.announcement}</p>}
          {hud?.matchPoint && <strong> MATCH POINT</strong>}
          {hud?.tieBreak && <small> · TIEBREAK</small>}
        </>
      )}
    </aside>
  );
}
