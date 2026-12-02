'use client';
import React, { useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import type { WorldStatePacket } from '@/lib/types';
import type { SmashSession, Spin } from '@/game/smash/types';
import { RacketSwing, wristSpin } from '@/game/smash/swing';

interface Props {
  session: SmashSession;
  world: React.RefObject<WorldStatePacket | null>;
  id: string;
  host: boolean;
  socket: Socket | null;
  enableMotion: () => void;
}
export function SmashCourtDeck({ session, world, id, host, socket, enableMotion }: Props) {
  const wrist = useRef(0),
    pitch = useRef<number | null>(null),
    roll = useRef(0),
    neutral = useRef<{ pitch: number; roll: number } | null>(null);
  const face = useRef<HTMLDivElement>(null),
    spin = useRef<Spin>('flat'),
    touchSpin = useRef<Spin | null>(null);
  const [label, setLabel] = useState('HOLD UPRIGHT'),
    [canToss, setCanToss] = useState(false),
    [canSwing, setCanSwing] = useState(false),
    [canDive, setCanDive] = useState(false);
  const seat = session.seats.find((p) => p.id === id),
    ready = session.ready.includes(id);
  useEffect(() => {
    const detector = new RacketSwing();
    let lastToss = 0,
      lastContact = -1;
    const orient = (e: DeviceOrientationEvent) => {
      if (e.beta === null || e.gamma === null) return;
      pitch.current = e.beta;
      roll.current = e.gamma;
      neutral.current ??= { pitch: e.beta, roll: e.gamma };
      wrist.current = e.beta - neutral.current.pitch + e.gamma - neutral.current.roll;
      spin.current = wristSpin(wrist.current);
    };
    const motion = (e: DeviceMotionEvent) => {
      const s = world.current?.smashCourtState,
        p = s?.players.find((p) => p.id === id);
      if (!s || s.revision !== session.revision || !p || !['serve', 'rally'].includes(s.stage)) return;
      const r = e.rotationRate,
        a = e.acceleration,
        now = performance.now();
      if (!s.tossed && s.stage === 'serve' && p.isServing && (a?.y ?? 0) > 8 && now - lastToss > 600) {
        lastToss = now;
        socket?.emit('smash:toss', { revision: s.revision });
        return;
      }
      if (!r || !a) return;
      const swing = detector.sample(
        now,
        { alpha: r.alpha ?? 0, beta: r.beta ?? 0, gamma: r.gamma ?? 0 },
        Math.hypot(a.x ?? 0, a.y ?? 0, a.z ?? 0),
        wrist.current,
      );
      if (swing) {
        touchSpin.current = null;
        socket?.emit('smash:swing', { revision: s.revision, ...swing });
      }
    };
    window.addEventListener('deviceorientation', orient);
    window.addEventListener('devicemotion', motion);
    const timer = setInterval(() => {
      const s = world.current?.smashCourtState;
      const selected = touchSpin.current ?? spin.current;
      const faceAngle =
        touchSpin.current === null
          ? wrist.current
          : selected === 'flat'
            ? 0
            : selected === 'topspin'
              ? 30
              : -25;
      if (face.current)
        face.current.style.transform =
          'rotateY(' + Math.max(-55, Math.min(55, faceAngle)) + 'deg) rotateZ(-22deg)';
      const p = s?.players.find((p) => p.id === id);
      if (!s || s.revision !== session.revision) return;
      if (lastContact >= 0 && s.contactSerial !== lastContact && s.ball.lastHitterId === id)
        navigator.vibrate?.([40, 20, 60]);
      lastContact = s.contactSerial;
      const serving = s.stage === 'serve' && !!p?.isServing;
      setCanToss(serving && !s.tossed);
      setCanDive(!!p && s.stage === 'rally' && s.clock >= p.nextDive);
      setCanSwing(!!p && (s.stage === 'rally' || (serving && s.tossed)));
      const cue =
        s.stage === 'warmup'
          ? 'HOLD UPRIGHT'
          : s.stage === 'podium'
            ? 'MATCH COMPLETE'
            : s.stage === 'point_scored'
              ? s.call
              : serving
                ? s.tossed
                  ? 'SWING AT THE PEAK'
                  : 'YOUR SERVE'
                : s.stage === 'serve'
                  ? 'RECEIVE SERVE'
                  : s.ball.lastHitterId === id
                    ? 'RECOVER'
                    : 'TRACK THE BALL';
      setLabel(cue + ' · ' + selected.toUpperCase());
    }, 100);
    return () => {
      clearInterval(timer);
      window.removeEventListener('deviceorientation', orient);
      window.removeEventListener('devicemotion', motion);
    };
  }, [id, session.revision, socket, world]);
  function level() {
    enableMotion();
    neutral.current = pitch.current === null ? null : { pitch: pitch.current, roll: roll.current };
    touchSpin.current = null;
    wrist.current = 0;
    spin.current = 'flat';
  }
  return (
    <section className="smash-deck">
      <div className="smash-grip">
        <button
          type="button"
          className="smash-model"
          aria-label="Change wrist spin"
          onClick={() => {
            const current = touchSpin.current ?? spin.current;
            touchSpin.current = current === 'flat' ? 'topspin' : current === 'topspin' ? 'slice' : 'flat';
          }}
        >
          <div ref={face} className="smash-face">
            <i />
          </div>
        </button>
        <div>
          <small>{seat ? (session.mode === 'doubles' ? 'DOUBLES' : 'SINGLES') : 'SPECTATING'}</small>
          <strong>{label}</strong>
          <button onClick={level}>LEVEL RACKET</button>
        </div>
      </div>
      {!session.playing ? (
        <>
          <p>Hold your phone upright. Draw back, then swing forward. Roll your wrist for spin.</p>
          {host && session.seats.length <= 2 && (
            <button
              onClick={() => socket?.emit('smash:mode', session.mode === 'singles' ? 'doubles' : 'singles')}
            >
              {session.mode === 'singles' ? 'SWITCH TO DOUBLES' : 'SWITCH TO SINGLES'}
            </button>
          )}
          <button
            className="smash-primary"
            disabled={!seat || ready}
            onClick={() => {
              level();
              socket?.emit('smash:ready', { revision: session.revision });
            }}
          >
            {ready ? 'WAITING FOR PLAYERS' : seat ? 'READY TO PLAY' : 'COURT FULL'}
          </button>
        </>
      ) : session.winner !== undefined ? (
        <div>{host && <button onClick={() => socket?.emit('smash:retry')}>REMATCH</button>}</div>
      ) : (
        <>
          <button
            className="smash-primary"
            disabled={!canSwing}
            onClick={() =>
              socket?.emit('smash:swing', {
                revision: session.revision,
                power: 0.78,
                stroke: 'forehand',
                spin: touchSpin.current ?? spin.current,
              })
            }
          >
            TAP TO SWING
          </button>
          <div className="smash-pair">
            <button
              disabled={!canToss}
              onClick={() => socket?.emit('smash:toss', { revision: session.revision })}
            >
              TOSS SERVE
            </button>
            <button
              disabled={!canDive}
              onClick={() => socket?.emit('smash:dive', { revision: session.revision })}
            >
              DIVE / REACH
            </button>
          </div>
        </>
      )}
    </section>
  );
}
