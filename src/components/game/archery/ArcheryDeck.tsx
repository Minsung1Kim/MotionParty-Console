'use client';
import React,{useEffect,useRef,useState} from 'react';
import type {Socket} from 'socket.io-client';
import type {ArcheryAim,ArcherySession,ArcheryShot} from '@/game/archery/types';
import {ArcheryMotion} from '@/game/archery/motion';
import {powerFor,distanceFor,windFor} from '@/game/archery/ballistics';
import {ArcheryPanel,archeryButton} from './ArcheryUI';
import {soundEngine} from '@/lib/sound';
export function ArcheryDeck({session:s,playerId,socket,previewRef,host}:{session:ArcherySession;playerId:string;socket:Socket|null;previewRef:React.MutableRefObject<ArcheryAim>;host:boolean}){
 const [status,setStatus]=useState<'off'|'calibrating'|'ready'|'error'>('off'),[message,setMessage]=useState('Hold the phone comfortably in portrait. Tilt to aim; hold DRAW, then let go.');
 const [panel,setPanel]=useState(false),[power,setPower]=useState(.35),[drawing,setDrawing]=useState(false);
 const motion=useRef(new ArcheryMotion()),fresh=useRef(0),started=useRef<number|null>(null),calibratedAt=useRef(0),pending=useRef<ArcheryShot|null>(null),retry=useRef<ReturnType<typeof setTimeout>|null>(null);
 const live=useRef({s,playerId,socket,status});live.current={s,playerId,socket,status};
 const me=s.archers.find(a=>a.player.id===playerId),mine=s.playerId===playerId;
 const cancel=()=>{started.current=null;previewRef.current.drawing=false;setDrawing(false);};
 useEffect(()=>{
  const orientation=(e:DeviceOrientationEvent)=>{
   if(typeof e.beta!=='number'||typeof e.gamma!=='number'||![e.beta,e.gamma].every(Number.isFinite))return;
   fresh.current=performance.now();const was=motion.current.ready;
   const aim=motion.current.sample(e.beta,e.gamma,fresh.current);
   if(aim){previewRef.current={...previewRef.current,...aim};
    if(!was&&motion.current.ready){setStatus('ready');setMessage('The sight is accurate in calm air. Aim into the wind when it blows. Hold DRAW to power up; release whenever you’re ready.');
     const {s,playerId,socket}=live.current;if(s.stage==='setup'&&!s.archers.find(a=>a.player.id===playerId)?.participating)socket?.emit('archery:enroll',{participating:true});
    }
   }
  };
  const interrupt=()=>{cancel();pending.current=null;if(retry.current)clearTimeout(retry.current);live.current.socket?.emit('archery:ready',{ready:false});};
  const visibility=()=>{if(document.hidden)interrupt();};
  window.addEventListener('deviceorientation',orientation);window.addEventListener('blur',interrupt);document.addEventListener('visibilitychange',visibility);socket?.on('disconnect',interrupt);
  let tick=0;
  const interval=setInterval(()=>{
   const now=performance.now(),{s,playerId,socket,status}=live.current;
   if(status==='calibrating'&&now-calibratedAt.current>10000){setStatus('error');setMessage('Calibration needs fresh motion data and a steady grip. Check motion permission, then retry.');}
   if(started.current!==null){if(now-fresh.current>600||!socket?.connected||document.hidden){cancel();setMessage('Draw canceled: motion paused. Keep this screen open and try again.');}else previewRef.current.power=powerFor(now-started.current);}
   if(++tick%2===0){setPower(previewRef.current.power);}
   if(status==='ready'&&s.phase==='aiming'&&s.playerId===playerId&&now-fresh.current<600&&socket?.connected)socket.volatile.emit('archery:aim',{...previewRef.current,revision:s.revision,turn:s.turn});
  },50);
  return()=>{clearInterval(interval);if(retry.current)clearTimeout(retry.current);window.removeEventListener('deviceorientation',orientation);window.removeEventListener('blur',interrupt);document.removeEventListener('visibilitychange',visibility);socket?.off('disconnect',interrupt);};
 },[socket,previewRef]);
 useEffect(()=>{cancel();pending.current=null;previewRef.current={x:0,y:0,power:.35,drawing:false};if(retry.current)clearTimeout(retry.current);},[s.revision,s.turn,s.phase]);
 const calibrate=async()=>{
  cancel();socket?.emit('archery:ready',{ready:false});
  try{
   if(!window.isSecureContext)throw Error('Motion needs HTTPS. Join through the secure QR link.');
   const Orientation=window.DeviceOrientationEvent as typeof DeviceOrientationEvent&{requestPermission?:()=>Promise<string>};
   if(!Orientation)throw Error('Motion aiming is unavailable here. You can spectate and retry on a phone.');
   if(Orientation.requestPermission&&await Orientation.requestPermission()!=='granted')throw Error('Motion permission denied. Allow Motion & Orientation, then retry.');
   calibratedAt.current=performance.now();motion.current.begin(calibratedAt.current);setStatus('calibrating');setMessage('Hold still in a comfortable grip for a moment.');
  }catch(e){setStatus('error');setMessage(e instanceof Error?e.message:'Motion unavailable.');}
 };
 const send=(shot:ArcheryShot)=>{
  const {s,socket}=live.current;if(!socket?.connected||s.revision!==shot.revision||s.turn!==shot.turn||s.phase!=='aiming'){pending.current=null;return;}
  socket.timeout(1500).emit('archery:shot',shot,(error:Error|null,response?:{ok:boolean;message?:string})=>{
   if(pending.current!==shot)return;
   if(error){retry.current=setTimeout(()=>send(shot),300);return;}
   pending.current=null;setMessage(response?.ok?'Arrow away!':response?.message??'Please try again.');
  });
 };
 const arm=(e:React.PointerEvent<HTMLButtonElement>)=>{
  if(!mine||s.phase!=='aiming'||!s.tvReady||status!=='ready'||pending.current||started.current!==null||!socket?.connected)return;
  if(performance.now()-fresh.current>600){setMessage('Waiting for motion. Keep this screen open or tap RECENTER.');return;}
  e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);started.current=performance.now();previewRef.current.drawing=true;setDrawing(true);setMessage('The sight is accurate in calm air. Aim into the wind when it blows. Release whenever you’re ready.');soundEngine?.playArchery('draw');
 };
 const release=(e:React.PointerEvent<HTMLButtonElement>)=>{
  if(started.current===null)return;
  const heldMs=performance.now()-started.current;
  const aim={...previewRef.current,power:powerFor(heldMs)};cancel();
  if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
  if(heldMs<120){setMessage('Tap canceled. Hold DRAW to charge an arrow.');return;}
  if(performance.now()-fresh.current>600){setMessage('Draw canceled: motion paused. Recenter and try again.');return;}
  const shot={shotId:crypto.randomUUID(),revision:s.revision,turn:s.turn,x:aim.x,y:aim.y,power:aim.power,heldMs};
  pending.current=shot;setMessage('Sending arrow…');send(shot);navigator.vibrate?.(25);
 };
 return <div data-archery-deck className="h-full min-h-0 overflow-y-auto bg-[#FFFDF7] p-2 text-black">
  <div className="flex justify-between items-center mb-2"><b className="text-sm">{s.stage==='setup'?'PRACTICE RANGE':s.stage==='podium'?'MATCH COMPLETE':`ROUND ${s.round+1} / 3`}</b><button className="underline text-[10px] font-mono" onClick={()=>{cancel();setPanel(!panel);}}>{panel?'CONTROLS':'LOBBY / SCORES'}</button></div>
  {panel||s.stage==='podium'?<ArcheryPanel session={s} host={host} compact emit={(e,p)=>socket?.emit(e,p)}/>:<>
   {s.stage==='match'&&!me?.participating&&<p className="text-xs mb-2">SPECTATING · Join the next match.</p>}
   {status!=='ready'?<><p role="status" className="text-xs leading-snug mb-3">{message}</p><button data-archery-motion className={archeryButton+' w-full bg-[#00C2FF]'} onClick={calibrate} disabled={status==='calibrating'}>{status==='calibrating'?'HOLD STILL…':status==='off'?'ENABLE MOTION & CALIBRATE':'RETRY MOTION'}</button><p className="text-[10px] font-mono mt-3">TILT TO AIM · HOLD & RELEASE TO SHOOT</p></>:<>
    {s.stage==='setup'&&me?.practiced&&<button className={archeryButton+' bg-[#00E676] mb-2 w-full'} onClick={()=>socket?.emit('archery:ready',{ready:!me.ready})}>{me.ready?'READY ✓':'I’M READY'}</button>}
    {mine&&s.phase==='aiming'?<>
     <div className="flex justify-between text-xs font-mono mb-2"><span>{distanceFor(s)}m · {windFor(s)===0?'CALM':`WIND ${windFor(s)>0?'←':'→'} ${Math.abs(windFor(s)).toFixed(1)}`}</span><b>{drawing?'AIM · ALLOW FOR WIND':'TILT TO AIM'}</b></div>
     <div role="progressbar" aria-label="Draw power" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(power*100)} className="h-3 rounded border-2 border-black overflow-hidden bg-white mb-2"><div className="h-full bg-[#00E676]" style={{width:power*100+'%'}}/></div>
     <button data-draw onPointerDown={arm} onPointerUp={release} onPointerCancel={cancel} onLostPointerCapture={()=>{if(started.current!==null)cancel();}} onContextMenu={e=>e.preventDefault()} disabled={!s.tvReady||!socket?.connected} className={archeryButton+' w-full py-5 bg-[#B9E879] touch-none select-none text-lg'}>{drawing?(power>=.99?'FULL DRAW · RELEASE TO SHOOT':'DRAWING · RELEASE TO SHOOT'):'HOLD DRAW'}</button>
     <p role="status" className="text-[10px] mt-2 leading-snug">{message}</p>
    </>:<div className="text-center py-3"><b>{s.phase==='result'?(s.result?.score===10?'BULLSEYE!':`${s.result?.score??0} POINTS`):s.phase==='flying'?'ARROW IN FLIGHT':me?.ready?'READY · WAITING FOR YOUR TURN':me?.practiced?'PRACTICE COMPLETE':me?.participating?'WAITING FOR PRACTICE':'SPECTATING'}</b><p className="text-xs mt-2">{s.archers.find(a=>a.player.id===s.playerId)?.player.name??'Everyone takes one practice shot.'}</p></div>}
    <div className="flex justify-between mt-2"><button onClick={calibrate} className={archeryButton+' py-1'}>RECENTER</button>{host&&<button className="text-xs underline" onClick={()=>setPanel(true)}>HOST LOBBY</button>}</div>
    {s.stage==='setup'&&s.phase==='aiming'&&<button className="text-[10px] underline mt-2" onClick={()=>socket?.emit('archery:enroll',{participating:!me?.participating})}>{me?.participating?'SPECTATE':'JOIN PRACTICE'}</button>}
   </>}
  </>}
 </div>;
}
