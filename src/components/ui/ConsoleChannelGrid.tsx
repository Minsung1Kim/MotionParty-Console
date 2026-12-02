import {useMatureMode} from '@/components/ui/RoomContentMode';
import { useEffect, useRef, useState } from 'react';
import { roomCartridge } from '@/lib/games';
import { ArcadeIcon } from './ArcadeIcon';
import { soundEngine } from '@/lib/sound';
export const channelIds = ['DRIFT_GP','BASS_DERBY','SUMO_ISLAND','PARTY_TOURNEY','BOWLING_CLUB','ARCHERY_GROVE','TILT_GAUNTLET','SMASH_COURT'] as const;
export function ConsoleChannelGrid({ onClose, onLaunch }: { onClose: () => void; onLaunch: (id: string) => void }) {
  const mature=useMatureMode();
  const [focus,setFocus] = useState(0);
  const buttons = useRef<(HTMLButtonElement|null)[]>([]);
  useEffect(()=>{buttons.current[0]?.focus();},[]);
  useEffect(()=>{
    const move=(direction:string)=>{
      const delta:Record<string,number>={left:-1,right:1,up:-3,down:3};
      if(direction==='close') onClose();
      else if(direction==='select') buttons.current[focus]?.click();
      else if(direction in delta) buttons.current[(focus+delta[direction]+channelIds.length)%channelIds.length]?.focus();
    };
    const remote=(event:Event)=>move((event as CustomEvent<string>).detail);
    const key=(event:KeyboardEvent)=>{
      const direction:Record<string,string>={arrowup:'up',w:'up',arrowdown:'down',s:'down',arrowleft:'left',a:'left',arrowright:'right',d:'right',escape:'close'};
      const name=direction[event.key.toLowerCase()];
      if(name){event.preventDefault();move(name);}
    };
    window.addEventListener('launcher-input',remote);
    window.addEventListener('keydown',key);
    return ()=>{window.removeEventListener('launcher-input',remote);window.removeEventListener('keydown',key);};
  },[focus,onClose]);
  return <section data-stage="channels" role="dialog" aria-label="Game Library" className="channel-screen"><div>
    <header><h1>GAME LIBRARY</h1><button onClick={onClose}>✕ CLOSE [ESC]</button></header>
    <div className="channel-grid">{channelIds.map((id,i)=>{
      const game=roomCartridge(id,mature);
      return <button key={id} data-cartridge={id} ref={node=>{buttons.current[i]=node;}} onFocus={()=>{setFocus(i);soundEngine?.playMenuHoverSound();}} onMouseMove={e=>{if(document.activeElement!==e.currentTarget)e.currentTarget.focus();}} onClick={()=>{soundEngine?.playMenuSelectSound();onLaunch(id);}}>
        <div style={{background:game.themeColor}}><ArcadeIcon name={game.iconName} size={50}/><small>{game.minPlayers}–{game.maxPlayers} PLAYERS</small></div>
        <article><small>{game.subtitle}</small><h2>{game.title}</h2><p>{game.tagline}</p></article>
      </button>;
    })}</div>
  </div></section>;
}
