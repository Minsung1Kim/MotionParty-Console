'use client';

import { checkpoints } from '@/game/tilt/course';
import React, { useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import type { WorldStatePacket } from '@/lib/types';
import type { TiltSession } from '@/game/tilt/types';
import { clampTilt, gyroTilt } from '@/game/tilt/physics';

interface Props {
  session: TiltSession;
  socket: Socket | null;
  playerId: string;
  host: boolean;
  world: React.RefObject<WorldStatePacket | null>;
  enableMotion: () => void;
}
export function TiltGauntletDeck({ session, socket, playerId, host, world, enableMotion }: Props) {
  const angles = useRef({ pitch: 0, roll: 0 }),
    neutral = useRef({ pitch: 0, roll: 0 });
  const hasSample = useRef(false),
    levelOnSample = useRef(true);
  const touch = useRef<{ x: number; z: number } | null>(null),
    dot = useRef<HTMLSpanElement>(null);
  const hop = useRef(false),
    nextHop = useRef(0);
  const [status, setStatus] = useState('');
  const racing = session.stage === 'racing',
    enrolled = session.racers.some((p) => p.id === playerId);
  useEffect(() => {
    const orient = (e: DeviceOrientationEvent) => {
      if (e.beta === null || e.gamma === null) return;
      angles.current = { pitch: e.beta, roll: e.gamma };
      hasSample.current = true;
      if (levelOnSample.current) {
        neutral.current = { ...angles.current };
        levelOnSample.current = false;
      }
    };
    window.addEventListener('deviceorientation', orient);
    let lastStatus = '',
      lastDisplay = 0;
    const timer = window.setInterval(() => {
      const x = touch.current?.x ?? gyroTilt(angles.current.roll - neutral.current.roll);
      const z = touch.current?.z ?? gyroTilt(neutral.current.pitch - angles.current.pitch);
      if (dot.current)
        dot.current.style.transform = 'translate(-50%, -50%) translate(' + x * 34 + 'px,' + z * 34 + 'px)';
      if (racing && enrolled && socket?.connected)
        socket.emit('tilt:input', { tiltX: x, tiltZ: z, hop: hop.current });
      hop.current = false;
      if (performance.now() - lastDisplay < 100) return;
      lastDisplay = performance.now();
      const s = world.current?.tiltGauntletState,
        m = s?.marbles.find((m) => m.id === playerId);
      const text = !enrolled
        ? 'SPECTATING'
        : s?.revision !== session.revision
          ? 'HOLD PHONE FLAT'
          : m?.respawn
            ? 'FALLEN! RESPAWNING...'
            : s.stage === 'countdown'
              ? String(Math.ceil(s.countdown))
              : m?.finished
                ? 'FINISHED · #' + m.rank
                : racing && m
                  ? '#' + m.rank + '  ·  CHECKPOINT ' + m.checkpoint + '/' + (checkpoints.length-1)
                  : 'HOLD PHONE FLAT';
      if (text !== lastStatus) {
        lastStatus = text;
        setStatus(text);
      }
    }, 50);
    return () => {
      clearInterval(timer);
      window.removeEventListener('deviceorientation', orient);
    };
  }, [world, racing, session.revision, playerId, socket, enrolled]);
  function steer(e: React.PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    touch.current = {
      x: clampTilt(((e.clientX - rect.left) / rect.width) * 2 - 1),
      z: clampTilt(((e.clientY - rect.top) / rect.height) * 2 - 1),
    };
  }
  return (
    <section className="tilt-deck">
      <output className="tilt-readout" aria-live="polite">
        {status}
      </output>
      <div className="tilt-deck-main">
        <button
          disabled={!racing || !enrolled}
          onClick={() => {
            if (performance.now() >= nextHop.current) {
              hop.current = true;
              nextHop.current = performance.now() + 1200;
            }
          }}
        >
          HOP / JUMP
        </button>
        <div
          className="tilt-gauge"
          aria-label="Touch and drag to steer"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            steer(e);
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) steer(e);
          }}
          onLostPointerCapture={() => {
            touch.current = null;
          }}
        >
          <span ref={dot} />
        </div>
      </div>
      <small>TILT YOUR TRAY OR DRAG THE LEVEL</small>
      <div className="tilt-actions">
        <button
          onClick={() => {
            enableMotion();
            levelOnSample.current = !hasSample.current;
            neutral.current = { ...angles.current };
          }}
        >
          AUTO-LEVEL TRAY
        </button>
        {host && session.stage === 'lobby' && (
          <button onClick={() => socket?.emit('host:start_tilt')}>START RACE</button>
        )}
        {host && session.stage === 'podium' && (
          <button onClick={() => socket?.emit('host:retry_tilt')}>RACE AGAIN</button>
        )}
      </div>
    </section>
  );
}
