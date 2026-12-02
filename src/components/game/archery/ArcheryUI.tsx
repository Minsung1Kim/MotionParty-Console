'use client';
import React,{useState} from 'react';
import type {ArcherySession} from '@/game/archery/types';
import {canStartArchery,archeryStandings,total} from '@/game/archery/session';
import {distanceFor,windFor} from '@/game/archery/ballistics';
import {ArcadeIcon} from '@/components/ui/ArcadeIcon';
export const archeryButton='border-[3px] border-black rounded-xl px-3 py-2 font-black text-xs shadow-[3px_3px_0_#000] disabled:opacity-40 disabled:shadow-none';
export function ArcheryPanel({session:s,host,emit,compact=false}:{session:ArcherySession;host:boolean;emit:(event:string,payload?:unknown)=>void;compact?:boolean}){
 const [scores,setScores]=useState(false),[confirm,setConfirm]=useState(false);
 const current=s.archers.find(a=>a.player.id===s.playerId);
 return <section data-archery-panel className={'bg-[#FFFDF7] border-[3px] border-black rounded-xl shadow-[5px_5px_0_#000] p-3 '+(compact?'':'w-[320px] max-h-[75vh] overflow-auto')}>
  <div className="flex gap-2 items-center"><ArcadeIcon name="archery" size={26}/><h2 className="font-black text-lg">ARCHERY GROVE</h2></div>
  <p className="font-mono text-xs my-2">{s.stage==='setup'?'PRACTICE RANGE':s.stage==='podium'?'FINAL SCORES':`ROUND ${s.round+1} / 3 · ${distanceFor(s)}m`}</p>
  {s.stage==='podium'?archeryStandings(s).map(a=><p key={a.playerId} className="flex justify-between py-2 font-black"><span>{a.rank}. {a.name}</span><span>{a.score} / 90</span></p>):<>
   <h3 className="font-black text-xl">{s.phase==='result'?(s.result?.score===10?'BULLSEYE!':s.result?.score?`${s.result.score} POINTS`:'MISS'):current?`${current.player.name}’S TURN`:'JOIN ON YOUR PHONE'}</h3>
   {current&&!current.player.connected&&<p className="text-xs mt-2">Waiting for this controller to reconnect…</p>}
   {s.stage==='setup'?<>
    <p className="text-xs my-2">Calibrate, shoot one practice arrow, then mark ready. Hold DRAW and release to shoot.</p>
    {s.archers.map(a=><p key={a.player.id} className="flex justify-between gap-2 text-xs py-1"><b>{a.player.name}</b><span>{!a.player.connected?'OFFLINE':!a.participating?'SPECTATING':a.ready?'READY':a.practiced?'MARK READY':'PRACTICE NEEDED'}</span></p>)}
    {host&&<button className={archeryButton+' w-full bg-[#00E676] mt-2'} disabled={!canStartArchery(s)} onClick={()=>emit('archery:start')}>START ARCHERY</button>}
   </>:<p className="text-xs font-mono my-2">ARROW {Math.min(3,(current?.rounds[s.round]?.length??0)+(s.phase==='result'?0:1))} / 3 · WIND {Math.abs(windFor(s)).toFixed(1)} {windFor(s)>0?'←':windFor(s)<0?'→':'CALM'}</p>}
  </>}
  {!s.tvReady&&<p role="status" className="text-xs my-2">{s.error||'Preparing the grove…'}</p>}
  {s.error&&host&&<button className={archeryButton} onClick={()=>emit('archery:retry')}>RETRY GROVE</button>}
  <button className="text-xs underline my-2" onClick={()=>setScores(!scores)}>{scores?'HIDE SCORECARD':'SCORECARD'}</button>
  {(scores||s.stage==='podium')&&<div className="overflow-x-auto"><table className="w-full text-xs font-mono"><thead><tr><th className="text-left">ARCHER</th><th>10m</th><th>20m</th><th>30m</th><th>PTS</th></tr></thead><tbody>{s.archers.filter(a=>a.participating).map(a=><tr key={a.player.id} className={s.playerId===a.player.id?'bg-[#DDF3C5]':''}><th className="text-left py-2">{a.player.name}{a.withdrawn?' · LEFT':''}</th>{a.rounds.map((r,i)=><td className="p-1 text-center whitespace-nowrap" key={i}>{r.length?r.join(' · '):'—'}</td>)}<td className="font-black text-center">{total(a.rounds)}</td></tr>)}</tbody></table></div>}
  {host&&s.stage==='match'&&s.phase==='aiming'&&<div>{confirm?<><p className="text-xs">Score remaining arrows in this turn zero?</p><button className={archeryButton+' my-2'} onClick={()=>{emit('archery:skip');setConfirm(false);}}>SKIP TURN</button><button className="underline text-xs ml-3" onClick={()=>setConfirm(false)}>CANCEL</button></>:<button className="underline text-xs" onClick={()=>setConfirm(true)}>Skip this turn</button>}</div>}
  {host&&s.stage==='podium'&&<button className={archeryButton+' bg-[#00E676] my-2'} onClick={()=>emit('archery:replay')}>PLAY AGAIN</button>}
  {host&&<button className="block text-xs underline mt-3" onClick={()=>emit('host:return_plaza')}>RETURN TO PLAZA</button>}
 </section>;
}
