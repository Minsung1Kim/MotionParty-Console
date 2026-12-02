import {useMatureMode} from '@/components/ui/RoomContentMode';
import { QRCodeSVG } from 'qrcode.react';
import { Gamepad2, Crown, ScanLine } from 'lucide-react';
import type { PlayerData } from '@/lib/types';

interface Props {
  modeSetting:React.ReactNode;
  players: PlayerData[]; hostId: string | null; room: string; url: string; collapsed: boolean;
  onQr: () => void; onChannels: () => void; onEnter: () => void; onFullscreen: () => void; onSound: () => void; sound: boolean;
}
export function TitleFlyoverOverlay(p: Props) {
  const mature=useMatureMode();
  return <section className="title-flight" data-stage="title">
    <header><h1>MOTIONPARTY</h1><b>{mature?'AFTER HOURS · MATURE ROOM':'THE LIVING-ROOM MOTION CONSOLE OS'}</b></header>
    <aside className="flight-ticket"><button onClick={p.onQr} aria-expanded={!p.collapsed}><ScanLine/> SCAN TO JOIN <span>{p.collapsed ? '+' : '−'}</span></button>
      {!p.collapsed && <div>{p.url && <QRCodeSVG value={p.url} size={142} level="M"/>}<strong data-room-code>{p.room || '····'}</strong><small>{p.url.startsWith('https:') ? 'SECURE HTTPS' : 'LOCAL WI-FI'}</small></div>}
    </aside>
    <footer><div className="flight-slots">{Array.from({length:8},(_,i)=>{
      const player=p.players.find(item=>item.number===i+1 && item.connected!==false);
      return <div key={i} data-filled={!!player} style={{borderTopColor:player?.color}}>
        <small>P{i+1} {player?.id===p.hostId && <Crown size={13}/>}</small>
        {player ? <><i className="slot-avatar" aria-hidden="true" style={{color:player.color}}><i/></i><strong>{player.name}</strong>{player.id===p.hostId&&<small>HOST</small>}</> : <><Gamepad2/><span>WAITING FOR CONTROLLER…</span></>}
      </div>;
    })}</div><nav><button onClick={p.onChannels}>[M] GAME LIBRARY</button><button onClick={p.onEnter}>[SPACE] ENTER PLAZA</button><button onClick={p.onFullscreen}>[F] FULLSCREEN</button><button onClick={p.onSound}>[S] {p.sound?'MUTE':'SOUND ON'}</button>{p.modeSetting}</nav></footer>
  </section>;
}
