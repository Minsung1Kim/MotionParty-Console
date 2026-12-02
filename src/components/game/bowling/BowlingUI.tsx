'use client';
import React,{useState} from 'react';
import type {BowlingSession} from '@/game/bowling/types';
import {scorecard,rollSymbols,totalScore} from '@/game/bowling/scoring';
import {canStartBowling,bowlingStandings} from '@/game/bowling/session';
import {ArcadeIcon} from '@/components/ui/ArcadeIcon';
export const bowlingButton='border-[3px] border-black rounded-lg px-3 py-2 font-black text-xs shadow-[3px_3px_0_#000] disabled:opacity-40 disabled:shadow-none';
export type BowlingEmit=(event:string,payload?:unknown)=>void;
export function BowlingScorecard({session:s}:{session:BowlingSession}){
 return <div className="overflow-x-auto" aria-label="Bowling scorecard"><table className="w-full font-mono text-xs border-collapse"><thead><tr><th className="text-left p-2">BOWLER</th>{Array.from({length:s.frames},(_,i)=><th key={i} className="border border-black p-1 min-w-12">{i+1}</th>)}<th className="p-2">PTS</th></tr></thead><tbody>{s.bowlers.filter(b=>b.participating).map(b=><tr key={b.player.id} className={s.playerId===b.player.id?'bg-[#FAD8E6]':''}><th className="text-left p-2 whitespace-nowrap">{b.player.name}{b.bumpers?' · B':''}{b.withdrawn?' · LEFT':!b.player.connected?' · OFFLINE':''}</th>{scorecard(b.frames,s.frames).map((f,i)=><td key={i} className="border border-black text-center"><div className="border-b border-black/30 h-5 tracking-widest">{rollSymbols(f.rolls,i===s.frames-1).join(' ')}</div><b className="block p-1">{f.cumulative??'·'}</b></td>)}<td className="p-2 text-lg font-black">{totalScore(b.frames,s.frames)}</td></tr>)}</tbody></table><p className="text-[10px] font-mono mt-2">X STRIKE · / SPARE · B BUMPERS · Bonuses appear after the next rolls.</p></div>;
}
export function BowlingDeliveryFeedback({session:s}:{session:BowlingSession}){
 if(!s.throw)return null;
 return <div className="my-2">
  <p className="text-[10px] font-mono font-bold">POWER {Math.round(s.throw.power*100)}% · {s.throw.spin<0?'CURVE LEFT':s.throw.spin>0?'CURVE RIGHT':'STRAIGHT'}</p>
  {s.phase==='result'&&<><p className={'font-black text-2xl '+(s.result?.label.includes('STRIKE')||s.result?.label==='SPARE'?'text-[#C22063]':'')}>{s.result?.label}</p><div className="flex gap-1 mt-1" aria-label={s.standing.length+' pins remain'}>{Array.from({length:10},(_,id)=><span key={id} className={'rounded-full border-2 border-black w-5 h-5 text-center text-[10px] font-black '+(s.standing.includes(id)?'bg-white':'bg-[#FF91BA] opacity-40')}>{id+1}</span>)}</div><p className="text-[10px] mt-1">{s.standing.length?s.standing.length+' PINS REMAIN':'CLEAN RACK!'}</p></>}
 </div>;
}
export function BowlingPanel({session:s,emit,host=false,compact=false}:{session:BowlingSession;emit:BowlingEmit;host?:boolean;compact?:boolean}){
 const [scores,setScores]=useState(false),[confirm,setConfirm]=useState(false);
 const current=s.bowlers.find(b=>b.player.id===s.playerId);
 return <section className={`bg-[#FFFDF7] border-[3px] border-black rounded-xl shadow-[5px_5px_0_#000] ${compact?'p-2':'p-4 w-[360px] max-h-[75vh] overflow-auto'}`}>
  <div className="flex items-center gap-2"><ArcadeIcon name="bowling" size={24}/><h2 className="font-black text-lg">BOWLING CLUB</h2><button className="ml-auto underline font-mono text-xs" onClick={()=>setScores(!scores)}>{scores?'CLOSE':'SCORES'}</button></div>
  {s.stage==='podium'?<><p className="font-mono text-xs mt-2">FINAL SCORES · {s.frames} FRAMES</p>{bowlingStandings(s).map(p=><p key={p.playerId} className="flex justify-between font-black py-2"><span>{p.rank}. {p.name}</span><span>{p.score}</span></p>)}{host&&<button className={bowlingButton+' bg-[#FF91BA]'} onClick={()=>emit('bowling:replay')}>PLAY AGAIN</button>}</>:<>
   <p className="font-mono text-xs my-2">{s.stage==='setup'?'WARM-UP LANE':`FRAME ${s.frame+1} / ${s.frames}`} · {s.phase.toUpperCase()}</p>
   <p className={s.phase==='result'?'hidden':'font-black text-xl'}>{s.result?.label??(current?`${current.player.name}’S TURN`:'JOIN ON YOUR PHONE')}</p>
   <BowlingDeliveryFeedback session={s}/>
   {current&&!current.player.connected&&<p className="text-xs mt-1">Waiting for this controller to reconnect…</p>}
   {s.stage==='setup'&&<><p className="text-xs my-2">Enable motion, calibrate, and bowl one practice ball. Then mark yourself ready.</p>
    <div className="flex gap-2 my-2">{([5,10] as const).map(n=><button key={n} disabled={!host||s.phase!=='aiming'} aria-pressed={s.frames===n} className={bowlingButton+(s.frames===n?' bg-[#FF91BA]':'')} onClick={()=>emit('bowling:settings',{frames:n})}>{n} FRAMES</button>)}</div>
    {!compact&&s.bowlers.map(b=><p key={b.player.id} className="text-xs py-1 flex justify-between gap-3"><b>{b.player.name}{b.bumpers?' · B':''}</b><span>{!b.player.connected?'OFFLINE':!b.participating?'SPECTATING':b.ready?'READY':b.practiced?'MARK READY':'PRACTICE NEEDED'}</span></p>)}
    {host&&<button className={bowlingButton+' bg-[#00E676] w-full mt-2'} disabled={!canStartBowling(s)} onClick={()=>emit('bowling:start')}>START BOWLING</button>}
   </>}
  </>}
  {!s.tvReady&&<p role="status" className="text-xs my-2">{s.error||'Preparing the TV lane…'}</p>}
  {host&&s.error&&<button className={bowlingButton} onClick={()=>emit('bowling:retry')}>RETRY LANE</button>}
  {scores&&<div className="my-3"><BowlingScorecard session={s}/></div>}
  {host&&s.stage==='match'&&s.phase==='aiming'&&<div className="mt-2">{confirm?<><p className="text-xs mb-2">Score remaining balls in this frame as zero?</p><button className={bowlingButton} onClick={()=>{emit('bowling:skip');setConfirm(false);}}>SKIP FRAME</button><button className="ml-3 text-xs underline" onClick={()=>setConfirm(false)}>CANCEL</button></>:<button className="text-xs underline" onClick={()=>setConfirm(true)}>Skip this frame</button>}</div>}
  {host&&<button className="text-xs underline mt-3 ml-2" onClick={()=>emit('host:return_plaza')}>RETURN TO PLAZA</button>}
 </section>;
}
