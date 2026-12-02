'use client';
import {useMatureMode} from '@/components/ui/RoomContentMode';
import {BloodDecal,SkullProp} from '@/components/game/AfterHoursProps';
import React,{useMemo,useEffect,useRef} from 'react';
import {useFrame,useThree} from '@react-three/fiber';
import * as THREE from 'three';
import type {BowlingSession,BowlingSnapshot,BodyPose} from '@/game/bowling/types';
import {previewPath} from '@/game/bowling/trajectory';
import {PIN_PROFILE,PIN_POSITIONS,BALL_RADIUS} from '@/game/bowling/geometry';
import {createBowlingTextures} from '@/lib/proceduralTextures';
import {BOWLING_MATERIALS as M} from '@/theme/visualTheme';
import {AvatarMesh} from '../AvatarMesh';
import {prefersReducedMotion} from '@/lib/accessibility';

export function BowlingLane({session,snapshotRef,mobile=false,previewRef}:{session:BowlingSession;snapshotRef:React.MutableRefObject<BowlingSnapshot|null>;mobile?:boolean;previewRef?:React.MutableRefObject<{position:number;aim:number;spin:number;power?:number}>}){
 const mature=useMatureMode();
 const stains=useRef<(THREE.Group|null)[]>([]);
 const textures=useMemo(createBowlingTextures,[]);
 const pinGeometry=useMemo(()=>{const g=new THREE.LatheGeometry(PIN_PROFILE.map(([x,y])=>new THREE.Vector2(x,y-.575)),24);g.computeVertexNormals();return g;},[]);
 const ballGeometry=useMemo(()=>new THREE.SphereGeometry(BALL_RADIUS,32,20),[]);
 const ball=useRef<THREE.Mesh>(null),pins=useRef<Record<number,THREE.Mesh|null>>({}),sweep=useRef<THREE.Mesh>(null),guide=useRef<THREE.Group>(null);
 const pathKey=useRef('');
 const {camera}=useThree();
 const target=useMemo(()=>new THREE.Vector3(),[]),look=useMemo(()=>new THREE.Vector3(),[]);
 const quaternion=useMemo(()=>new THREE.Quaternion(),[]);
 const currentLook=useRef(new THREE.Vector3(0,.5,38));
 const previousPhase=useRef(session.phase);
 const previousTurn=useRef(''),resultTime=useRef(0);
 const active=session.bowlers.find(b=>b.player.id===session.playerId);
 useEffect(()=>()=>{Object.values(textures).forEach(t=>t.dispose());pinGeometry.dispose();ballGeometry.dispose();},[textures,pinGeometry,ballGeometry]);
 const apply=(mesh:THREE.Mesh,pose:BodyPose,alpha:number)=>{
  mesh.position.lerp(target.set(pose[0],pose[1],pose[2]),alpha);
  quaternion.set(pose[3],pose[4],pose[5],pose[6]);mesh.quaternion.slerp(quaternion,alpha);
 };
 useFrame((_,dt)=>{
  const key=session.revision+':'+session.turn,changed=previousTurn.current!==key;
  if(changed){previousTurn.current=key;resultTime.current=0;}
  const raw=snapshotRef.current,snap=raw?.revision===session.revision&&raw.turn===session.turn?raw:null;
  const alpha=changed||!mobile?1:1-Math.exp(-24*dt);
  for(let id=0;id<10;id++){
   const mesh=pins.current[id];if(!mesh)continue;
   const body=snap?.pins.find(p=>p.id===id);
   mesh.visible=!!body||(!snap&&session.standing.includes(id));
   const stain=stains.current[id];
   if(stain){
     stain.visible=!!body && (Math.hypot(body.pose[3],body.pose[5])>.42 || !session.standing.includes(id));
     if(body)stain.position.set(body.pose[0],.035,body.pose[2]);
   }
   if(body)apply(mesh,body.pose,alpha);else {const p=PIN_POSITIONS[id];mesh.position.set(p.x,.575,p.z);mesh.quaternion.identity();}
  }
  const ballPose=snap?.ball;
  if(ball.current){
   ball.current.visible=session.stage!=='podium';
   if(ballPose)apply(ball.current,ballPose,alpha);
   else {ball.current.position.set((previewRef?.current.position??0)*-1.2,BALL_RADIUS,1.1);ball.current.quaternion.identity();}
  }
  if(guide.current){
   guide.current.visible=session.phase==='aiming'&&!!session.playerId;
   const aim=previewRef?.current??snap?.preview??{position:0,aim:0,spin:0};
   const signature=[aim.position.toFixed(3),aim.aim.toFixed(3),aim.spin,(aim.power??.65).toFixed(2),active?.bumpers].join(':');
   if(signature!==pathKey.current||changed){
    pathKey.current=signature;const points=previewPath(aim,active?.bumpers??false);
    guide.current.children.forEach((dot,i)=>{dot.visible=i<points.length;dot.scale.setScalar(i===points.length-1?2:1);if(points[i])dot.position.set(points[i].x,.025,points[i].z);});
   }
  }
  if(session.phase==='result')resultTime.current+=dt;else resultTime.current=0;
  if(sweep.current){
   sweep.current.visible=session.phase==='result';
   const duration=session.result?.label.includes('STRIKE')||session.result?.label==='SPARE'?1.9:1.1;
   const t=resultTime.current/duration;
   const ease=THREE.MathUtils.smoothstep;
   const lowered=ease(t,0,.21)-ease(t,.62,.82);
   const traveled=ease(t,.21,.62)-ease(t,.82,1);
   sweep.current.position.set(0,2.4-2.1*lowered,51.7+5*traveled);
  }
  const z=ballPose?.[2]??1;
  if(prefersReducedMotion()){target.set(0,7,31);look.set(0,.5,53);}
  else if(session.phase==='result'||z>43){target.set(mobile?0:2.5,4.8,44);look.set(0,.55,54);}
  else if(session.phase==='rolling'){target.set(mobile?0:3.7,mobile?4.2:5.8,Math.max(-6,z-9));look.set(0,.45,Math.min(54,z+17));}
  else {target.set(mobile?0:1.2,6,32);look.set(0,.5,53);}
  const released=session.phase==='rolling'&&previousPhase.current!=='rolling';previousPhase.current=session.phase;
  const blend=changed||released?1:1-Math.exp(-4*dt);
  camera.position.lerp(target,blend);currentLook.current.lerp(look,blend);camera.lookAt(currentLook.current);
  if(camera instanceof THREE.PerspectiveCamera&&camera.fov!==(mobile?38:36)){camera.fov=mobile?38:36;camera.updateProjectionMatrix();}
 });
 return <>
  <color attach="background" args={[M.sky]}/><fog attach="fog" args={[M.sky,95,150]}/>
  <ambientLight intensity={.65}/><hemisphereLight args={[M.sky,M.wall.color,1.6]}/><directionalLight color={M.sun} position={[-12,30,15]} intensity={2.1} castShadow={!mobile} shadow-camera-left={-15} shadow-camera-right={15} shadow-camera-top={70} shadow-camera-bottom={-12} shadow-mapSize-width={1024} shadow-mapSize-height={1024}/>
  <mesh rotation={[-Math.PI/2,0,0]} position={[0,-.65,25]} receiveShadow><planeGeometry args={[60,105]}/><meshStandardMaterial {...M.wall}/></mesh>
  {[-9,0,9].map(x=><group key={x} position={[x,0,0]}>
   <mesh position={[0,-.18,27]} receiveShadow><boxGeometry args={[3.2,.36,62]}/><meshStandardMaterial {...M.wood} map={textures.wood}/></mesh>
   <mesh position={[0,.005,-5]} receiveShadow><boxGeometry args={[7,.05,8]}/><meshStandardMaterial {...M.wood} map={textures.wood}/></mesh>
   {[-1,1].map(side=><group key={side}>
    <mesh position={[side*2,-.42,27]}><boxGeometry args={[.8,.12,62]}/><meshStandardMaterial {...M.gutter}/></mesh>
    <mesh position={[side*2.52,-.05,27]}><boxGeometry args={[.16,.65,62]}/><meshStandardMaterial {...M.wood} map={textures.wood}/></mesh>
    {x===0&&active?.bumpers&&<mesh position={[side*1.71,.28,26]}><boxGeometry args={[.18,.55,52]}/><meshStandardMaterial {...M.stripe}/></mesh>}
   </group>)}
   <mesh position={[0,.02,0]} rotation={[-Math.PI/2,0,0]}><planeGeometry args={[3.2,.08]}/><meshBasicMaterial color={M.ink}/></mesh>
   {[-.9,-.6,-.3,0,.3,.6,.9].map((v,i)=><mesh key={i} position={[v,.014,12-Math.abs(v)*3]} rotation={[-Math.PI/2,0,0]}><circleGeometry args={[.045,3]}/><meshBasicMaterial color={M.ink}/></mesh>)}
   <mesh position={[0,2.5,59]}><boxGeometry args={[5,5,.5]}/><meshStandardMaterial {...M.gutter}/></mesh>
   <mesh position={[0,3.8,58.7]}><boxGeometry args={[4.8,.65,.08]}/><meshStandardMaterial {...M.stripe}/></mesh>
  </group>)}
  <mesh position={[0,6.4,60]}><boxGeometry args={[37,13,.6]}/><meshStandardMaterial {...M.ivory}/></mesh>
  <mesh position={[0,8.5,59.6]} rotation={[0,Math.PI,0]}><planeGeometry args={[19,4.75]}/><meshStandardMaterial map={textures.sign} roughness={.8}/></mesh>
  {[-12,0,12].map(z=><mesh key={z} position={[0,12,z+24]}><boxGeometry args={[37,.35,.5]}/><meshStandardMaterial {...M.wood} map={textures.wood}/></mesh>)}
  {/* Tall window bays and restrained wall trim make the alley a bright social space. */}
  {[-18,18].map(x=><group key={x}><mesh position={[x,4,23]}><boxGeometry args={[.5,8,76]}/><meshStandardMaterial {...M.ivory}/></mesh>
   {[0,12,24,36,48].map(z=><mesh key={z} position={[x>0?x-.3:x+.3,4.5,z]}><boxGeometry args={[.08,5,8]}/><meshStandardMaterial color={M.sky} roughness={.2}/></mesh>)}
  </group>)}
  {Array.from({length:10},(_,id)=><mesh key={id} ref={m=>{pins.current[id]=m;}} geometry={pinGeometry} castShadow={!mobile}><meshStandardMaterial {...M.ivory} map={textures.pin} color={mature?'#bd8e77':M.ivory.color}/>
    {mature && <group position-y={.42} scale={.66}><SkullProp/></group>}</mesh>)}
  {mature && Array.from({length:10},(_,id)=><group key={id} ref={g=>{stains.current[id]=g;}} rotation-x={-Math.PI/2} visible={false} scale={1.55}><BloodDecal/></group>)}
  <mesh ref={ball} geometry={ballGeometry} castShadow={!mobile}><meshStandardMaterial {...M.ball} map={textures.ball}/></mesh>
  <mesh ref={sweep}><boxGeometry args={[3.5,.22,.25]}/><meshStandardMaterial {...M.stripe}/></mesh>
  <group ref={guide}>{Array.from({length:56},(_,i)=><mesh key={i} position={[0,.025,0]} rotation={[-Math.PI/2,0,0]}><circleGeometry args={[.06,16]}/><meshBasicMaterial color={M.stripe.color}/></mesh>)}</group>
  {active&&<group position={[-2.9,0,-2]}><AvatarMesh player={active.player} pose={session.phase==='aiming'?'holding-right':session.phase==='rolling'?'interact-right':undefined} isHost={false}/></group>}
  {!mobile&&session.bowlers.filter(b=>b.player.id!==session.playerId).slice(0,7).map((b,i)=><group key={b.player.id} position={[5.3+(i%3)*1.6,0,-3-Math.floor(i/3)*2]}><AvatarMesh player={b.player}/></group>)}
 </>;
}
