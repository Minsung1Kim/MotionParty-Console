'use client';

import {useMatureMode} from '@/components/ui/RoomContentMode';
import type { CombatView } from '@/game/drift/combat';
import { ArcadeIcon } from '@/components/ui/ArcadeIcon';

import React, { useEffect, useRef, useState } from 'react';

type HoldProps = { label: string; detail?: string; color: string; onHold: (held: boolean) => void; children?: React.ReactNode; className?: string };
function Hold({ label, detail, color, onHold, children, className = '' }: HoldProps) {
  const [pressed, setPressed] = useState(false);
  const active = useRef(false);
  const callback = useRef(onHold);
  callback.current = onHold;
  const release = () => { active.current = false; setPressed(false); callback.current(false); };
  useEffect(() => {
    const stop = () => { if (active.current) release(); };
    const hidden = () => { if (document.hidden) stop(); };
    window.addEventListener('blur', stop);
    document.addEventListener('visibilitychange', hidden);
    return () => { window.removeEventListener('blur', stop); document.removeEventListener('visibilitychange', hidden); if (active.current) callback.current(false); };
  }, []);
  return <button type="button" aria-label={label} aria-pressed={pressed}
    onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); active.current = true; setPressed(true); callback.current(true); }}
    onPointerUp={release} onPointerCancel={release} onLostPointerCapture={() => { if (active.current) release(); }}
    onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); active.current = true; setPressed(true); callback.current(true); } }}
    onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') release(); }}
    className={`remote-key ${pressed ? 'is-held' : ''} ${className}`} style={{ background: color }}>
    {children}<strong>{label}</strong>{detail && <small>{detail}</small>}
  </button>;
}
interface Props {
  mode: 'DRIFT_GP' | 'SUMO_ISLAND';
  autoGas: boolean; autoGasLocked?: boolean; onAutoGas: () => void;
  onFire: (held:boolean)=>void; combat?: CombatView;
  onGas: (held: boolean) => void; onBrake: (held: boolean) => void; onDrift: (held: boolean) => void;
  onSteer: (value: number) => void; onLookBack: (held: boolean) => void;
  onAction: () => void; actionLabel: string; actionDetail: string; actionReady: boolean;
  onShockwave: () => void; shockReady: boolean;
  onCalibrate: () => void; onEnableMotion: () => void; motionReady: boolean;
  steer: number; eliminated?: boolean; spectator?: boolean; onStart?: () => void;
}
export function RemoteDriveDeck(p: Props) {
  const mature=useMatureMode();
  const fireButton=<Hold label="FIRE" detail={p.combat?.wreckTime?'WRECKED':p.combat?.shieldTime?'SHIELDED':('HULL '+(p.combat?.health??4)+'/4')} color="#FF4D00" onHold={p.onFire}><ArcadeIcon name="archery" size={19}/></Hold>;
  return <div className="remote-drive">
    <div className="remote-settings">
      <button onClick={p.onAutoGas} aria-pressed={p.autoGas} disabled={p.autoGasLocked} title={p.autoGasLocked ? "Host sets room transmission" : "Toggle automatic gas"}>GAS <b>{p.autoGas ? 'AUTO' : 'MANUAL'}</b></button>
      <button onClick={p.motionReady ? p.onCalibrate : p.onEnableMotion}><ArcadeIcon name="recovery" size={14}/>{p.motionReady ? 'RE-CENTER' : 'ENABLE TILT'}</button>
      <div className="remote-steer-meter" aria-label="Steering position"><span style={{ transform: `translateX(${p.steer * 30}px)` }}/></div>{p.onStart && <button className="remote-start" onClick={p.onStart}>START</button>}
    </div>
    {p.eliminated ? <div className="remote-spectator"><strong>{p.spectator ? 'SPECTATING' : 'YOU’RE OUT'}</strong><span>Watch the battle. Your next round is coming.</span></div> : <>
      <div className="remote-abilities" style={p.mode==='SUMO_ISLAND'?{gridTemplateColumns:'1fr'}:undefined}>
        <Hold label={p.mode === 'SUMO_ISLAND' ? 'HANDBRAKE' : 'DRIFT'} detail="HOLD + STEER" color="#FF1493" onHold={p.onDrift}><ArcadeIcon name="flame" size={19}/></Hold>
        {p.mode === 'DRIFT_GP' && <button className="remote-key" style={{background:'#FFD600'}} onClick={p.onAction} disabled={!p.actionReady}><ArcadeIcon name="zap" size={19}/><strong>{p.actionLabel}</strong><small>{p.actionDetail}</small></button>}
        {mature && p.mode==='DRIFT_GP' && !p.autoGas && fireButton}
      </div>
      <div className="remote-pedals">
        <Hold label="BRAKE" detail="HOLD TO REVERSE" color="#00C2FF" onHold={p.onBrake}><ArcadeIcon name="down" size={24}/></Hold>
        {mature && p.mode==='DRIFT_GP' && p.autoGas ? fireButton : <Hold label="GAS" detail={p.autoGas ? 'AUTO DRIVE ON' : 'HOLD TO DRIVE'} color="#00E676" onHold={p.onGas}><ArcadeIcon name="up" size={24}/></Hold>}
      </div>
      <div className="remote-steering">
        <Hold label="LEFT" color="#FFFDF7" onHold={(held) => p.onSteer(held ? -1 : 0)}><ArcadeIcon name="left" size={20}/></Hold>
        {p.mode === 'DRIFT_GP' ? <Hold label="REAR VIEW" color="#FFFDF7" onHold={p.onLookBack}><ArcadeIcon name="eye" size={17}/></Hold> : <span>TILT OR TOUCH<br/>TO STEER</span>}
        <Hold label="RIGHT" color="#FFFDF7" onHold={(held) => p.onSteer(held ? 1 : 0)}><ArcadeIcon name="right" size={20}/></Hold>
      </div>
    </>}
  </div>;
}
