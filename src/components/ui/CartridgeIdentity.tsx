import {useMatureMode} from '@/components/ui/RoomContentMode';
import { roomCartridge } from '@/lib/games';
import { ArcadeIcon } from './ArcadeIcon';

/** Authored line art: circuit, pond ripples, and an arena shock ring. */
export function CartridgeIdentity({gameId, victory=false, compact=false}:{gameId:string;victory?:boolean;compact?:boolean}) {
  const mature=useMatureMode();
 const game=roomCartridge(gameId,mature);if(!game)return null;
 return <div data-identity={gameId} data-phase={victory?'victory':'entry'} className={`cartridge-identity relative overflow-hidden border-[3px] border-black shadow-[4px_4px_0_#000] ${compact?'p-2':'p-4'}`} style={{background:game.themeColor}}>
  <svg viewBox="0 0 400 100" aria-hidden="true" className="absolute inset-0 h-full w-full opacity-30" fill="none" stroke="#000" strokeWidth="4">
   {gameId==='ARCHERY_GROVE'?<><circle cx="300" cy="50" r="45"/><circle cx="300" cy="50" r="30"/><circle cx="300" cy="50" r="15"/><path d="M210 90 300 50m-10-3 10 3-4 10M20 10q65 40 0 80L20 10Z"/></>:gameId==='BOWLING_CLUB'?<><path d="M280 15c0-15 20-15 20 0 0 12-5 16-5 26 0 15 18 25 18 40q0 17-23 17t-23-17c0-15 18-25 18-40 0-10-5-14-5-26Z"/><path d="M280 43h20M280 49h20"/><circle cx="345" cy="73" r="25"/><circle cx="340" cy="60" r="2"/><circle cx="350" cy="65" r="2"/><circle cx="338" cy="70" r="2"/></>:gameId==='DRIFT_GP'?<><path d="M-20 80 60 0H150L50 100M220-10 120 110M400 10H290q-50 0-50 40t50 40h110"/><path strokeDasharray="12 9" d="M400 50H290"/></>:gameId==='BASS_DERBY'?<><ellipse cx="300" cy="50" rx="95" ry="40"/><ellipse cx="300" cy="50" rx="65" ry="25"/><path d="M0 70q25-30 50 0t50 0t50 0M0 90q25-30 50 0t50 0t50 0"/></>:<><path d="m300 5 80 45-80 45-80-45zM300 20l55 30-55 30-55-30zM0 10l50 40L0 90M60 10l50 40-50 40"/><circle cx="300" cy="50" r="15"/></>}
  </svg>
  <div className="relative flex items-center gap-3"><ArcadeIcon name={victory?'trophy':game.iconName} size={compact?22:38}/><div><p className="font-mono text-[10px] tracking-widest font-bold">{victory?game.victoryLabel:game.subtitle}</p><h2 className={`font-black uppercase ${compact?'text-base':'text-2xl'}`}>{game.title}</h2></div></div>
 </div>;
}
