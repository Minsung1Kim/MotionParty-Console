'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from '@/lib/sound';

export function ConsoleBootSplash({ onComplete, onAudio }: { onComplete: () => void; onAudio: (enabled: boolean) => void }) {
  const [phase, setPhase] = useState<'ready' | 'roll' | 'safety'>('ready');
  const started = useRef(false);
  const start = useCallback(() => {
    if (started.current) return;
    started.current = true;
    void soundEngine?.enable().then(enabled => {
      onAudio(enabled);
      if (enabled) soundEngine?.playConsoleBootChime();
    });
    setPhase('roll');
  }, [onAudio]);
  useEffect(() => {
    if (phase === 'ready') return;
    const timer = window.setTimeout(phase === 'roll' ? () => setPhase('safety') : onComplete, phase === 'roll' ? 1250 : 3500);
    return () => window.clearTimeout(timer);
  }, [phase, onComplete]);
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      e.preventDefault();
      if (e.repeat) return;
      if (phase === 'ready') start();
      if (phase === 'safety') onComplete();
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, [phase, start, onComplete]);
  if (phase === 'safety') return <section className="console-splash safety" data-stage="safety">
    <article className="safety-card">
      <svg viewBox="0 0 340 130" role="img" aria-label="Keep the wrist strap on and your phone clear of the television">
        <g stroke="#111" strokeWidth="5" strokeLinejoin="round">
          <rect x="191" y="21" width="110" height="77" rx="8" fill="#FFFDF7"/><rect x="201" y="31" width="90" height="54" rx="3" fill="#00C2FF"/><path d="M245 99v12m-25 0h50" fill="none"/>
          <g transform="rotate(24 116 64)"><rect x="99" y="30" width="34" height="61" rx="6" fill="#FF4D00"/><path d="M109 91c-30 44-48-9-17-2l17 5" fill="none"/></g>
          <path d="m141 56 34-9m-32 22 24-3" fill="none"/><path d="m151 107 40-84" stroke="#ff4100" strokeWidth="12"/>
        </g>
      </svg>
      <h1>HOLD YOUR PHONE TIGHT</h1><p>Don’t Yeet Your Phone Into the TV</p>
      <button onClick={onComplete}>SKIP [SPACE]</button><i className="safety-progress"/>
    </article>
  </section>;
  return <section className="console-splash" data-stage="boot" onClick={start}>
    <div className={'die-space '+(phase === 'roll' ? 'rolling' : '')} aria-hidden="true"><div className="boot-die">
      {['#FF4D00','#00C2FF','#FFD600','#00E676','#FF1493','#FFFDF7'].map((color,i)=><i key={color} style={{background:color}}>{['●','✦','✚','◆','▲','◉'][i]}</i>)}
    </div></div>
    <h1>MOTIONPARTY</h1><button onClick={start} disabled={phase === 'roll'}>{phase === 'ready' ? 'CLICK ANYWHERE OR PRESS [SPACE] TO BOOT CONSOLE' : 'BOOTING…'}</button>
  </section>;
}
