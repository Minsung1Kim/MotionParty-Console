'use client';
import React,{useEffect,useRef,useState} from 'react';
import type {Socket} from 'socket.io-client';
import {BowlingSwing} from '@/game/bowling/swing';
import type {BowlingSession,BowlingThrow} from '@/game/bowling/types';
import {BowlingPanel,BowlingDeliveryFeedback,bowlingButton} from './BowlingUI';
export type BowlingPreview={position:number;aim:number;spin:number;power?:number};
/** Motion owns its listeners and short-lived calibration; there is no tap-to-throw path. */
export function BowlingDeck({session:s,playerId,socket,previewRef,host}:{session:BowlingSession;playerId:string;socket:Socket|null;previewRef:React.MutableRefObject<BowlingPreview>;host:boolean}){
 const [status,setStatus]=useState<'off'|'calibrating'|'ready'|'error'>('off');
 const [message,setMessage]=useState('Tilt to aim. Hold BOWL, swing back to load, then swing forward. The ball releases automatically.');
 const [swingPower,setSwingPower]=useState(0);
 const tiltNeutral=useRef<number|null>(null),tiltFresh=useRef(0),lockedAim=useRef({...previewRef.current});
 const autoRelease=useRef<(s:NonNullable<ReturnType<BowlingSwing['release']>>)=>void>(()=>{});
 const [stage,setStage]=useState('idle'),[panel,setPanel]=useState(false),[settings,setSettings]=useState({...previewRef.current});
 const axis=useRef(-1),feedbackStage=useRef('idle');
 const detector=useRef(new BowlingSwing()),fresh=useRef(0),bias=useRef(0),calibration=useRef<{start:number;values:number[]}|null>(null);
 const statusRef=useRef(status);statusRef.current=status;
 const live=useRef({s,playerId,socket});live.current={s,playerId,socket};
 const pending=useRef<BowlingThrow|null>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null),held=useRef(false),gravity=useRef({x:0,y:9.81,z:0});
 const me=s.bowlers.find(b=>b.player.id===playerId),mine=s.playerId===playerId;
 const cancel=()=>{detector.current.cancel();held.current=false;setStage('idle');};
 useEffect(()=>{
  const motion=(event:DeviceMotionEvent)=>{
   const rawRates=[event.rotationRate?.beta,event.rotationRate?.gamma,event.rotationRate?.alpha];
   const rates=rawRates.map(v=>typeof v==='number'&&Number.isFinite(v)?v:0);
   const strongest=rates.reduce((best,v,i)=>Math.abs(v)>Math.abs(rates[best])?i:best,0);
   if(held.current&&axis.current<0&&Math.abs(rates[strongest])>15)axis.current=strongest;
   const rotation=rates[held.current&&axis.current>=0?axis.current:strongest];
   const a=event.acceleration,g=event.accelerationIncludingGravity;
   if(!rawRates.some(v=>typeof v==='number'&&Number.isFinite(v)))return;
   let acceleration:number;
   if(a&&[a.x,a.y,a.z].every(v=>typeof v==='number'&&Number.isFinite(v))){acceleration=Math.hypot(a.x!,a.y!,a.z!);}
   else if(g&&[g.x,g.y,g.z].every(v=>typeof v==='number'&&Number.isFinite(v))){const v=gravity.current;v.x+=(g.x!-v.x)*.08;v.y+=(g.y!-v.y)*.08;v.z+=(g.z!-v.z)*.08;acceleration=Math.hypot(g.x!-v.x,g.y!-v.y,g.z!-v.z);}
   else return;
   const now=performance.now();fresh.current=now;
   const c=calibration.current;
   if(c){
    if(Math.abs(rotation)>12||acceleration>1.5){c.start=now;c.values=[];return;}
    c.values.push(rotation);
    if(now-c.start>=1000&&c.values.length>=15){bias.current=c.values.reduce((x,y)=>x+y,0)/c.values.length;calibration.current=null;statusRef.current='ready';setStatus('ready');setMessage('Tilt to aim. Hold BOWL, swing back, then forward. Auto-release handles the timing.');
     const {s,playerId,socket}=live.current;const b=s.bowlers.find(b=>b.player.id===playerId);
     if(s.stage==='setup'&&!b?.participating)socket?.emit('bowling:enroll',{participating:true,bumpers:b?.bumpers??false});
    }
   }
   if(statusRef.current==='ready'){
    detector.current.sample({time:now,acceleration,rotation:rotation-bias.current});
    if(held.current){const delivery=detector.current.takeAutomatic(now);if(delivery)autoRelease.current(delivery);}
   }
  };
  const orientation=(e:DeviceOrientationEvent)=>{
   if(typeof e.gamma!=='number'||!Number.isFinite(e.gamma))return;
   tiltFresh.current=performance.now();
   if(tiltNeutral.current===null)tiltNeutral.current=e.gamma;
   if(!held.current&&!pending.current){
    const delta=((e.gamma-tiltNeutral.current+540)%360)-180;
    const aim=Math.max(-1,Math.min(1,delta/22));
    previewRef.current.aim+=(aim-previewRef.current.aim)*.2;
   }
  };
  window.addEventListener('deviceorientation',orientation);
  const loseFocus=()=>{cancel();calibration.current=null;if(statusRef.current==='calibrating'){statusRef.current='off';setStatus('off');}pending.current=null;if(timer.current)clearTimeout(timer.current);};
  const visibility=()=>{if(document.hidden)loseFocus();};
  window.addEventListener('devicemotion',motion);window.addEventListener('blur',loseFocus);document.addEventListener('visibilitychange',visibility);
  socket?.on('disconnect',loseFocus);
  const interval=setInterval(()=>{
   if(held.current&&detector.current.stage==='forward')previewRef.current.power=detector.current.power;
   const current=live.current;
   if(current.s.playerId===current.playerId&&current.s.phase==='aiming'&&current.socket?.connected)current.socket.volatile.emit('bowling:aim',{...previewRef.current,power:previewRef.current.power??.65,revision:current.s.revision,turn:current.s.turn});
   setSwingPower(held.current?detector.current.power:0);setSettings({...previewRef.current});
   const nextStage=detector.current.stage;if(nextStage==='forward'&&feedbackStage.current!==nextStage)navigator.vibrate?.(20);feedbackStage.current=nextStage;setStage(nextStage);
   if(statusRef.current==='calibrating'&&calibration.current&&performance.now()-fresh.current>4000){calibration.current=null;statusRef.current='error';setStatus('error');setMessage('No motion data received. Enable motion in browser settings, then retry.');}
   if(statusRef.current==='ready'&&performance.now()-fresh.current>3000&&held.current){cancel();setMessage('Motion paused. Keep this screen open, then try again.');}
  },100);
  return()=>{clearInterval(interval);if(timer.current)clearTimeout(timer.current);detector.current.cancel();window.removeEventListener('deviceorientation',orientation);window.removeEventListener('devicemotion',motion);window.removeEventListener('blur',loseFocus);document.removeEventListener('visibilitychange',visibility);socket?.off('disconnect',loseFocus);};
 },[socket]);
 useEffect(()=>{cancel();previewRef.current.power=.65;pending.current=null;if(timer.current)clearTimeout(timer.current);},[s.turn,s.revision,s.phase]);
 const calibrate=async()=>{
  cancel();socket?.emit('bowling:ready',{ready:false});setMessage('Hold still in your comfortable bowling grip for one second.');
  try{
   if(!window.isSecureContext)throw new Error('Motion needs HTTPS. Join using the secure QR code.');
   const Motion=window.DeviceMotionEvent as typeof DeviceMotionEvent&{requestPermission?:()=>Promise<string>};
   if(!Motion)throw new Error('This device does not provide motion controls. You can watch the match.');
   const Orientation=window.DeviceOrientationEvent as typeof DeviceOrientationEvent&{requestPermission?:()=>Promise<string>};
   if(!Orientation)throw new Error('Tilt aiming needs phone orientation sensors.');
   const permissions=await Promise.all([Motion.requestPermission?.()??Promise.resolve('granted'),Orientation.requestPermission?.()??Promise.resolve('granted')]);
   if(permissions.some(p=>p!=='granted'))throw new Error('Motion permission denied. Allow Motion & Orientation in browser settings, then retry.');
   tiltNeutral.current=null;fresh.current=performance.now();calibration.current={start:fresh.current,values:[]};statusRef.current='calibrating';setStatus('calibrating');
  }catch(e){statusRef.current='error';setStatus('error');setMessage(e instanceof Error?e.message:'Motion is unavailable.');}
 };
 const send=(p:BowlingThrow)=>{
  const {socket,s}=live.current;
  if(!socket?.connected||s.turn!==p.turn||s.revision!==p.revision||s.phase!=='aiming'){pending.current=null;return;}
  socket.timeout(1500).emit('bowling:throw',p,(error:Error|null,response?:{ok:boolean;message?:string})=>{
   if(pending.current!==p)return;
   if(error){timer.current=setTimeout(()=>send(p),350);return;}
   pending.current=null;setMessage(response?.ok?`AUTO RELEASE · ${Math.round(p.power*100)}% POWER · Watch the pins!`:response?.message??'Please try your swing again.');
  });
 };
 const arm=(e:React.PointerEvent<HTMLButtonElement>)=>{
  if(!mine||s.phase!=='aiming'||status!=='ready'||!s.tvReady||!socket?.connected||pending.current||held.current)return;

  if(performance.now()-tiltFresh.current>1000){setMessage('Waiting for tilt data. Enable motion and recenter your phone.');return;}
  lockedAim.current={...previewRef.current};
  e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);held.current=true;axis.current=-1;detector.current.arm(performance.now());setStage('backswing');setMessage('Swing back to load, then forward to bowl. Keep BOWL held throughout.');
 };
 autoRelease.current=(delivery)=>{
  if(!held.current||pending.current||live.current.s.phase!=='aiming')return;
  held.current=false;setStage('idle');
  const p:BowlingThrow={...lockedAim.current,...delivery,revision:s.revision,turn:s.turn,throwId:crypto.randomUUID()};
  pending.current=p;setMessage(`AUTO RELEASE · ${Math.round(delivery.power*100)}% POWER`);send(p);navigator.vibrate?.([30,20,45]);
 };
 const release=(e:React.PointerEvent<HTMLButtonElement>)=>{
  if(held.current){cancel();setMessage('Canceled. Hold BOWL, swing back, then swing forward to auto-release.');}
  if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
 };
 const set=(key:keyof BowlingPreview,value:number)=>{if(held.current||pending.current)return;const next={...previewRef.current,[key]:value};previewRef.current=next;setSettings(next);};
 return <div className="h-full min-h-0 overflow-y-auto p-2 text-black bg-[#FFFDF7]" data-bowling-deck>
  <div className="flex items-center justify-between mb-1"><b className="text-sm">{s.stage==='setup'?'PRACTICE FIRST':s.stage==='podium'?'MATCH COMPLETE':`FRAME ${s.frame+1} / ${s.frames}`}</b><button onClick={()=>setPanel(!panel)} className="text-[10px] underline font-mono">{panel?'CONTROLS':'LOBBY / SCORES'}</button></div>
  {panel||s.stage==='podium'?<BowlingPanel session={s} emit={(e,p)=>socket?.emit(e,p)} host={host} compact/>:<>
   {s.stage==='match'&&!me?.participating&&<p className="text-xs mb-2 font-bold">SPECTATING · Join the next game.</p>}
   {status!=='ready'?<div className="space-y-2"><p role="status" className="text-xs leading-snug">{message}</p><button data-motion-enable onClick={calibrate} disabled={status==='calibrating'} className={bowlingButton+' bg-[#00C2FF] w-full'}>{status==='calibrating'?'HOLD STILL…':status==='off'?'ENABLE MOTION & CALIBRATE':'RETRY MOTION'}</button><p className="text-[10px] font-mono">Motion required · No tap throws · Keep hold of your phone</p></div>:<>
    {s.stage==='setup'&&<div className="flex gap-2 items-center mb-1"><label className="text-[11px] flex gap-1 items-center"><input type="checkbox" checked={me?.bumpers??false} disabled={s.phase!=='aiming'} onChange={e=>socket?.emit('bowling:enroll',{participating:true,bumpers:e.target.checked})}/> BUMPERS</label>{me?.practiced?<button className={bowlingButton+' ml-auto py-1 bg-[#00E676]'} onClick={()=>socket?.emit('bowling:ready',{ready:!me.ready})}>{me.ready?'READY ✓':'I’M READY'}</button>:!me?.participating?<button className={bowlingButton} onClick={()=>socket?.emit('bowling:enroll',{participating:true,bumpers:false})}>JOIN PRACTICE</button>:null}</div>}
    {mine&&s.phase==='aiming'?<>
     <div className="grid grid-cols-2 gap-3 text-[10px] font-mono"><label>POSITION <span className="float-right">{settings.position<0?'LEFT':settings.position>0?'RIGHT':'CENTER'}</span><input aria-label="Bowling position" className="w-full accent-pink-600 h-6" type="range" min="-1" max="1" step="0.05" value={settings.position} onChange={e=>set('position',+e.target.value)}/></label><div>GYRO AIM <span className="float-right">{Math.round(settings.aim*100)}</span><div className="relative h-6 border-b-2 border-black"><span className="absolute bottom-0 w-2 h-4 bg-[#FF1493]" style={{left:`${(settings.aim+1)*46}%`}}/></div></div></div>
     <div className="flex gap-1 mb-2">{[-1,0,1].map(n=><button key={n} aria-pressed={settings.spin===n} className={'flex-1 text-[10px] font-bold py-1 border-2 border-black rounded '+(settings.spin===n?'bg-[#FF91BA]':'')} onClick={()=>set('spin',n)}>{n===-1?'CURVE LEFT':n===1?'CURVE RIGHT':'STRAIGHT'}</button>)}</div>
     <p className="text-[9px] font-mono mb-1">PATH ESTIMATE · CURVE VARIES WITH POWER</p>
     <div className="h-2 mb-2 border border-black bg-white overflow-hidden"><div className="h-full bg-[#00E676]" style={{width:swingPower*100+'%'}}/></div>
     <button data-bowl onPointerDown={arm} onPointerUp={release} onPointerCancel={cancel} onLostPointerCapture={()=>{if(held.current)cancel();}} onContextMenu={e=>e.preventDefault()} disabled={!s.tvReady||!socket?.connected} className={bowlingButton+' bg-[#FF91BA] w-full py-3 touch-none select-none text-lg'}>{stage==='backswing'?'SWING BACK TO LOAD':stage==='forward'?'SWING FORWARD TO BOWL':'HOLD TO BOWL'}</button>
     <p role="status" className="text-[10px] leading-tight mt-2">{message}</p>
    </>:<div className="py-3 text-center"><BowlingDeliveryFeedback session={s}/><b className={s.phase==='result'?'hidden':''}>{s.phase==='result'?s.result?.label:s.phase==='rolling'?'BALL ON THE LANE':me?.ready?(s.stage==='setup'?'READY FOR THE MATCH':'WAITING FOR YOUR TURN'):me?.practiced?'PRACTICE COMPLETE':!me?.participating?'SPECTATING':'WAITING FOR YOUR PRACTICE TURN'}</b><p className="text-xs mt-1">{s.bowlers.find(b=>b.player.id===s.playerId)?.player.name??'Everyone bowls one warm-up ball.'}</p>{host&&s.stage==='setup'&&<button className="underline text-xs mt-2" onClick={()=>setPanel(true)}>Open lobby to start</button>}</div>}
    <button onClick={calibrate} className="text-[10px] underline mt-1">RECALIBRATE</button>
    {s.stage==='setup'&&me?.participating&&s.phase==='aiming'&&<button className="text-[10px] underline ml-3" onClick={()=>socket?.emit('bowling:enroll',{participating:false,bumpers:me.bumpers})}>SPECTATE</button>}
   </>}
  </>}
 </div>;
}
