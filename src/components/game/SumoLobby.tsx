'use client';
import { CartridgeIdentity } from '../ui/CartridgeIdentity';
import {SUMO_MAPS} from '@/game/sumo/maps';
import {SumoSession} from '@/lib/types';
export function SumoLobby({session,host,compact,onSelect,onStart,onExit}:{session:SumoSession;host:boolean;compact?:boolean;onSelect:(id:string)=>void;onStart:()=>void;onExit:()=>void}) {
 return <section data-testid="sumo-lobby" className={`absolute z-[85] bg-[#FFFDF7] border-4 border-black shadow-[6px_6px_0_#000] text-black overflow-auto p-4 ${compact?'inset-x-2 top-14 bottom-3':'w-[min(900px,92vw)] max-h-[82vh] left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2'}`}>
 <CartridgeIdentity gameId="SUMO_ISLAND" compact={compact}/>
 <p className="font-mono text-xs font-bold">SUMO ISLAND / ARENA SELECT</p><h2 className="font-black text-2xl my-2">MAKE YOUR NEXT MOVE</h2>
 <div className={`grid gap-3 ${compact?'':'grid-cols-3'}`}>{Object.values(SUMO_MAPS).map(map=><button data-map={map.id} key={map.id} disabled={!host||session.sumoLoading} aria-pressed={session.selectedSumoMapId===map.id} onClick={()=>onSelect(map.id)} className="border-[3px] border-black p-3 text-left shadow-[3px_3px_0_#000]" style={{background:session.selectedSumoMapId===map.id?'#FFD600':'white'}}>
 <svg viewBox="-55 -40 110 80" aria-label={`${map.name} layout`} className={`w-full ${compact?'h-16':'h-28'}`}>{map.parts.map((p,i)=>p.kind==='circle'?<circle key={i} cx={p.x} cy={p.z} r={p.radius} fill={map.accent}/>:<rect key={i} x={p.x-p.halfX} y={p.z-p.halfZ} width={p.halfX*2} height={p.halfZ*2} fill={map.accent}/>)}{map.obstacles.map((o,i)=><circle key={i} cx={o.x} cy={o.z} r={o.radius} fill="black"/>)}</svg>
 <h3 className="font-black">{map.name}</h3><p className="font-mono text-xs">{map.difficulty}{session.selectedSumoMapId===map.id?' / SELECTED ✓':''}</p><p className="text-sm mt-1">{map.description}</p></button>)}</div>
 <p role="status" className="font-mono text-xs my-3">{session.sumoMessage||(host?'Drive into rivals to push them. Brake to turn; momentum wins. Stay inside the edge.':'The crowned host is choosing an arena.')}</p>
 {host&&<div className="flex gap-3"><button data-testid="start-sumo" disabled={session.sumoLoading} onClick={onStart} className="border-[3px] border-black bg-[#00E676] p-3 font-black">{session.sumoLoading?'LOADING…':'START ROUND'}</button><button onClick={onExit} className="border-[3px] border-black p-3 font-bold">PLAZA</button></div>}
 </section>;
}
