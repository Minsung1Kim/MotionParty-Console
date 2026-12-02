'use client';
import React,{useEffect,useRef,useState} from 'react';
import {useFrame} from '@react-three/fiber';
import type {BowlingAim} from '@/game/bowling/trajectory';
import type {BowlingSession,BowlingSnapshot} from '@/game/bowling/types';
import type {WorldStatePacket} from '@/lib/types';
import {BowlingPhysics,initializeBowlingPhysics} from '@/game/bowling/physics';
import {BowlingLane} from './BowlingLane';
import {soundEngine} from '@/lib/sound';

export function BowlingScene({session,previewRef,onReady,onResult,onWorldState}:{session:BowlingSession;previewRef:React.MutableRefObject<BowlingAim>;onReady:(revision:number,failed?:boolean)=>void;onResult:(p:{revision:number;turn:number;throwId:string;fallen:number[]},ack:(ok:boolean)=>void)=>void;onWorldState:(p:WorldStatePacket)=>void}){
 useEffect(()=>()=>soundEngine?.stopBowlingSounds(),[]);
 const [initialized,setInitialized]=useState(false);
 const simulation=useRef<BowlingPhysics|null>(null),snapshot=useRef<BowlingSnapshot|null>(null);
 const callbacks=useRef({onReady,onResult,onWorldState});callbacks.current={onReady,onResult,onWorldState};
 const current=useRef(session);current.current=session;
 const accumulator=useRef(0),broadcast=useRef(0),launched=useRef(''),reported=useRef(false),retry=useRef(0),busy=useRef(false);
 const result=useRef<{revision:number;turn:number;throwId:string;fallen:number[]}|null>(null),lastImpact=useRef(0),lastGutter=useRef(false),lastResult=useRef('');
 useEffect(()=>{
  let live=true;
  initializeBowlingPhysics().then(()=>{if(live)setInitialized(true);}).catch(()=>{if(live)callbacks.current.onReady(current.current.revision,true);});
  return()=>{live=false;};
 },[session.revision]);
 useEffect(()=>{
  if(!initialized)return;
  try{
   const active=session.bowlers.find(b=>b.player.id===session.playerId);
   const world=new BowlingPhysics(session.standing,active?.bumpers??false);
   simulation.current=world;launched.current='';reported.current=false;busy.current=false;result.current=null;retry.current=0;accumulator.current=0;lastImpact.current=0;lastGutter.current=false;
   snapshot.current=world.snapshot(session.revision,session.turn);
   callbacks.current.onReady(session.revision);
   return()=>{if(simulation.current===world)simulation.current=null;world.dispose();snapshot.current=null;};
  }catch{callbacks.current.onReady(session.revision,true);}
 },[initialized,session.revision,session.turn]);
 useEffect(()=>{
  if(session.phase==='result'&&session.result){
   const key=session.revision+':'+session.turn;
   if(lastResult.current!==key){lastResult.current=key;soundEngine?.playBowling(session.result.label.includes('STRIKE')?'strike':session.result.label==='SPARE'?'spare':session.result.pins?'pins':'gutter');}
  }
 },[session.phase,session.revision,session.turn,session.result]);
 useFrame((_,delta)=>{
  const w=simulation.current;if(!w)return;
  const s=current.current;
  if(s.phase==='rolling'&&s.throw&&launched.current!==s.throw.throwId){
   launched.current=s.throw.throwId;w.launch(s.throw);soundEngine?.playBowling('roll');
  }
  accumulator.current=Math.min(.1,accumulator.current+delta);
  while(accumulator.current>=1/120){accumulator.current-=1/120;
   if(s.phase==='rolling'&&!result.current&&w.step()){
    result.current={revision:s.revision,turn:s.turn,throwId:s.throw!.throwId,fallen:w.fallen()};
   }
  }
  snapshot.current={...w.snapshot(s.revision,s.turn),preview:previewRef.current};
  if(snapshot.current.impact>lastImpact.current){lastImpact.current=snapshot.current.impact;soundEngine?.playBowling('pins');}
  if(snapshot.current.gutter&&!lastGutter.current){lastGutter.current=true;soundEngine?.playBowling('gutter');}
  if(result.current&&!reported.current&&s.phase==='rolling'){
   retry.current-=delta;
   if(retry.current<=0&&!busy.current){busy.current=true;retry.current=.75;const key=launched.current;
    callbacks.current.onResult(result.current,ok=>{if(launched.current!==key)return;busy.current=false;if(ok)reported.current=true;});
   }
  }
  broadcast.current+=delta;
  if(broadcast.current>=.05){broadcast.current=0;callbacks.current.onWorldState({activeGame:'BOWLING_CLUB',raceState:'lobby',players:[],bowlingState:snapshot.current});}
 });
 return <BowlingLane session={session} snapshotRef={snapshot} previewRef={previewRef}/>;
}
