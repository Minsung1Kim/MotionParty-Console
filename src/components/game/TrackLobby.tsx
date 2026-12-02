'use client';
import {useMatureMode} from '@/components/ui/RoomContentMode';
import { TRACK_REGISTRY } from '@/game/drift/tracks';
import { DriftSession } from '@/lib/types';
export function TrackLobby({session,canChoose,onSelect,onStart,onExit,compact=false,playerId,onReady}:{
 session:DriftSession;canChoose:boolean;onSelect:(id:string)=>void;onStart:()=>void;onExit:()=>void;compact?:boolean;playerId?:string;onReady?:(ready:boolean)=>void;
}){
  const mature=useMatureMode();
 const drivers=(session.drivers??[]).filter(p=>p.connected),ready=drivers.filter(p=>p.ready).length;
 const mine=drivers.find(p=>p.id===playerId)?.ready??false;
 const allReady=drivers.length>0&&ready===drivers.length;
 return <section data-testid="track-lobby" className={`absolute z-[80] bg-[#FFFDF7] border-[3px] border-black shadow-[4px_4px_0_#000] text-black overflow-auto ${compact?'inset-x-2 bottom-[56%] max-h-[23%] p-2':'left-5 bottom-5 w-[360px] max-h-[60vh] p-4'}`}>
  <div className="flex items-center justify-between gap-2"><h2 className="font-black text-sm">{mature?'BLOOD CIRCUIT':'FREE DRIVE'}</h2><span className="font-mono text-[10px]">{ready}/{drivers.length} READY</span></div>
  {!compact&&<p className="text-xs my-2">{mature?'Drift to line up the roof gun. Hold FIRE during the race. Four hits wreck an SUV. First across the line wins.':'Warm up, calibrate your steering, then mark ready to race.'}</p>}
  {compact&&<p className="text-[10px]">Drive, calibrate or use touch. Mark ready when comfortable.</p>}
  {!compact&&<div className="flex flex-wrap gap-2 my-2">{drivers.map(p=><span key={p.id} className="border-2 border-black px-2 py-1 text-xs" style={{background:p.ready?'#00E676':'#FFFDF7'}}>{p.name} · {p.ready?'READY':'WARMING UP'}</span>)}</div>}
  <div className="flex gap-2 mt-2">
   {onReady&&<button data-testid="driver-ready" disabled={session.trackLoading} aria-pressed={mine} onClick={()=>onReady(!mine)} className="border-2 border-black bg-[#00C2FF] px-2 py-2 font-black text-xs">{mine?'NOT READY':'CALIBRATE / READY'}</button>}
   {canChoose&&<button data-testid="start-track" disabled={!allReady||session.trackLoading} onClick={onStart} className="border-2 border-black bg-[#00E676] px-2 py-2 font-black text-xs disabled:opacity-40">{session.trackLoading?'LOADING…':'START RACE'}</button>}
  </div>
  {session.trackMessage&&<p role="status" className="text-[10px] mt-1">{session.trackMessage}</p>}
  {canChoose&&<details className="mt-2 text-xs"><summary className="cursor-pointer font-bold">TRACK OPTIONS</summary><div className="grid grid-cols-2 gap-2 my-2">{Object.values(TRACK_REGISTRY).map(track=><button key={track.id} data-track={track.id} disabled={session.trackLoading} aria-pressed={track.id===session.selectedTrackId} onClick={()=>onSelect(track.id)} className="border-2 border-black p-2 text-left aria-pressed:bg-[#FFD600]"><img src={track.preview} alt="" className="h-12 w-full object-contain"/>{track.name}</button>)}</div><p className="mb-2">{TRACK_REGISTRY[session.selectedTrackId]?.description}</p><button className="border-2 border-black p-2" onClick={onExit}>PLAZA</button></details>}
 </section>;
}
