'use client';
import {useMatureMode} from '@/components/ui/RoomContentMode';
import {BloodDecal,SkullProp} from '@/components/game/AfterHoursProps';
import React,{useEffect,useMemo,useRef} from 'react';
import * as THREE from 'three';
import {useFrame,useThree} from '@react-three/fiber';
import type {ArcheryAim,ArcherySession,ArcherySnapshot} from '@/game/archery/types';
import type {WorldStatePacket} from '@/lib/types';
import {ArrowFlight,arrowAt,directionAtTarget,distanceFor,windFor,TARGET_HEIGHT,TARGET_RADIUS} from '@/game/archery/ballistics';
import {createArcheryTextures,getTimberPlankTextures,getMowedTurfTextures} from '@/lib/proceduralTextures';
import {ARCHERY_MATERIALS as M} from '@/theme/visualTheme';
import {prefersReducedMotion} from '@/lib/accessibility';
import {soundEngine} from '@/lib/sound';
type ResultKey={revision:number;turn:number;shotId:string};
export function ArcheryScene({session:s,aimRef,onReady,onResult,onWorldState}:{session:ArcherySession;aimRef:React.MutableRefObject<ArcheryAim>;onReady:(revision:number,failed?:boolean)=>void;onResult:(key:ResultKey,ack:(ok:boolean)=>void)=>void;onWorldState:(p:WorldStatePacket)=>void}){
 const snapshot=useRef<ArcherySnapshot|null>(null),flight=useRef<ArrowFlight|null>(null),key=useRef(''),accumulator=useRef(0),broadcast=useRef(0),retry=useRef(0),busy=useRef(false),done=useRef(false);
 const callbacks=useRef({onReady,onResult,onWorldState});callbacks.current={onReady,onResult,onWorldState};
 useEffect(()=>{callbacks.current.onReady(s.revision);},[s.revision]);
 useEffect(()=>{flight.current=null;key.current='';snapshot.current=null;accumulator.current=0;busy.current=false;done.current=false;retry.current=0;},[s.revision,s.turn]);
 useEffect(()=>{if(s.phase==='result')soundEngine?.playArchery(s.result?.score===10?'bullseye':'impact');},[s.phase,s.turn,s.result?.score]);
 useFrame((_,delta)=>{
  if(s.phase==='flying'&&s.shot&&key.current!==s.shot.shotId){key.current=s.shot.shotId;flight.current=new ArrowFlight(s.shot,distanceFor(s),windFor(s));soundEngine?.playArchery('release');}
  accumulator.current=Math.min(.1,accumulator.current+delta);
  while(accumulator.current>=1/120){accumulator.current-=1/120;if(s.phase==='flying'&&flight.current&&!flight.current.impact)flight.current.step();}
  if(s.phase==='flying'&&flight.current?.impact&&!done.current){
   retry.current-=delta;
   if(!busy.current&&retry.current<=0){busy.current=true;retry.current=.75;const id=key.current;
    callbacks.current.onResult({revision:s.revision,turn:s.turn,shotId:id},ok=>{if(key.current!==id)return;busy.current=false;done.current=ok;});
   }
  }
  snapshot.current={revision:s.revision,turn:s.turn,elapsed:flight.current?.elapsed??0,arrow:flight.current?.position??null,aim:aimRef.current};
  broadcast.current+=delta;if(broadcast.current>=.05){broadcast.current=0;callbacks.current.onWorldState({activeGame:'ARCHERY_GROVE',raceState:'lobby',players:[],archeryState:snapshot.current});}
 });
 return <ArcheryRange session={s} aimRef={aimRef} snapshotRef={snapshot}/>;
}
export function ArcheryPov({session,world,preview,localPlayerId}:{session:ArcherySession;world:React.MutableRefObject<WorldStatePacket|null>;preview:React.MutableRefObject<ArcheryAim>;localPlayerId:string}){
 const snapshot=useRef<ArcherySnapshot|null>(null),aim=useRef<ArcheryAim>({x:0,y:0,power:.35,drawing:false});
 useFrame(()=>{snapshot.current=world.current?.archeryState??null;aim.current=session.playerId===localPlayerId?preview.current:snapshot.current?.aim??{x:0,y:0,power:.35,drawing:false};},-1);
 return <ArcheryRange session={session} aimRef={aim} snapshotRef={snapshot} mobile/>;
}
export function ArcheryRange({session:s,aimRef,snapshotRef,mobile=false}:{session:ArcherySession;aimRef:React.MutableRefObject<ArcheryAim>;snapshotRef:React.MutableRefObject<ArcherySnapshot|null>;mobile?:boolean}){
 const mature=useMatureMode();
 const textures=useMemo(createArcheryTextures,[]),wood=useMemo(()=>getTimberPlankTextures(1,2),[]),turf=useMemo(()=>getMowedTurfTextures(6,6),[]);
 const {camera}=useThree(),d=distanceFor(s);
 const marker=useRef<THREE.Group>(null),arrow=useRef<THREE.Group>(null),bow=useRef<THREE.Group>(null),string=useRef<THREE.Line>(null);
 const releaseTip=useMemo(()=>new THREE.Vector3(),[]);
 const drawDepth=useRef(0),releaseAge=useRef(1),impactAge=useRef(1);
 const previous=useRef(''),drawing=useRef(false);
 const vector=useMemo(()=>new THREE.Vector3(),[]),look=useMemo(()=>new THREE.Vector3(),[]),direction=useMemo(()=>new THREE.Vector3(),[]),forward=useMemo(()=>new THREE.Vector3(0,0,1),[]);
 const bowGeometry=useMemo(()=>new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0,-.7,0),new THREE.Vector3(.3,-.35,.03),new THREE.Vector3(.4,0,.04),new THREE.Vector3(.3,.35,.03),new THREE.Vector3(0,.7,0)]),24,.035,6,false),[]);
 const stringObject=useMemo(()=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(9),3));return new THREE.Line(g,new THREE.LineBasicMaterial({color:M.ivory}));},[]);
 useEffect(()=>()=>{Object.values(textures).forEach(t=>t.dispose());bowGeometry.dispose();stringObject.geometry.dispose();(stringObject.material as THREE.Material).dispose();},[textures,bowGeometry,stringObject]);
 useFrame((_,delta)=>{
  const snap=snapshotRef.current?.revision===s.revision&&snapshotRef.current.turn===s.turn?snapshotRef.current:null;
  const aim=aimRef.current,impact=directionAtTarget(aim,d),isResult=s.phase==='result';
  const turn=s.revision+':'+s.turn,changed=previous.current!==turn;previous.current=turn;
  // Keep the target large regardless of physical shooting distance.
  const close=isResult&&!prefersReducedMotion();
  vector.set(mobile?0:1,close?2.85:3.2,d-(close?3.6:6.1));
  look.set(0,TARGET_HEIGHT,d);
  if(s.phase==='flying'&&snap?.arrow&&!prefersReducedMotion()){vector.z=d-5.4;vector.y=3.0;}
  camera.position.lerp(vector,changed?1:1-Math.exp(-5*delta));camera.lookAt(look);
  if(camera instanceof THREE.PerspectiveCamera&&camera.fov!==(mobile?40:36)){camera.fov=mobile?40:36;camera.updateProjectionMatrix();}
  if(marker.current){
   marker.current.visible=s.phase==='aiming'&&!!s.playerId;
   // Keep an off-target marker on the edge, pointing toward the bow direction.
   const radius=Math.hypot(impact.x,impact.y),clamp=radius>TARGET_RADIUS*1.1?TARGET_RADIUS*1.1/radius:1;
   marker.current.position.set(impact.x*clamp,TARGET_HEIGHT+impact.y*clamp,d-.08);
   marker.current.rotation.z=Math.atan2(impact.y,impact.x);
   marker.current.scale.setScalar(1);
   marker.current.children[1].visible=radius>TARGET_RADIUS;
  }
  const aiming=s.phase==='aiming'&&!!s.playerId;
  drawDepth.current=THREE.MathUtils.damp(changed?0:drawDepth.current,aiming&&aim.drawing?aim.power*.4:0,aiming?18:44,delta);
  releaseAge.current=aiming?0:Math.min(1,releaseAge.current+delta);
  impactAge.current=isResult?impactAge.current+delta:0;
  if(bow.current){
   bow.current.visible=aiming||(s.phase==='flying'&&releaseAge.current<.24);
   bow.current.position.set(mobile?-.65:-.6,2.1,d-3.8);
   bow.current.rotation.set(-aim.y*.12,-aim.x*.12,0);
   if(!aiming)bow.current.position.y-=THREE.MathUtils.smoothstep(releaseAge.current,0,.24)*1.6;
  }
  if(arrow.current){
   const shaft=arrow.current;
   shaft.visible=aiming||!!snap?.arrow||!!s.result;
   if(aiming&&bow.current){
    shaft.position.copy(bow.current.position);
    shaft.quaternion.copy(bow.current.quaternion);
    shaft.translateZ(.71-drawDepth.current);
    releaseTip.copy(shaft.position);
   }else if(s.shot){
    // Frame long shots in the close-up range, matching the nock at release
    // and the authoritative impact at the target plane.
    if(changed||releaseTip.z===0)releaseTip.set(mobile?-.65:-.6,2.1,d-3.5);
    const wind=windFor(s),t=s.result?.time??snap?.elapsed??0;
    const p=arrowAt(s.shot,wind,t),q=arrowAt(s.shot,wind,t+.01);
    const remaining=1-THREE.MathUtils.clamp(p[2]/d,0,1);
    vector.set(p[0]+releaseTip.x*remaining,p[1]+(releaseTip.y-1.5)*remaining,p[2]+releaseTip.z*remaining-.12*(1-remaining));
    if(isResult)shaft.position.copy(vector);
    else shaft.position.lerp(vector,1-Math.exp(-40*delta));
    const dz=q[2]-p[2];
    direction.set(q[0]-p[0]-releaseTip.x*dz/d,q[1]-p[1]-(releaseTip.y-1.5)*dz/d,dz*(1-(releaseTip.z+.12)/d)).normalize();
    shaft.quaternion.setFromUnitVectors(forward,direction);
    if(s.result?.score && !prefersReducedMotion())shaft.rotateX(.1*Math.exp(-14*impactAge.current)*Math.sin(55*impactAge.current));
   }
  }
  const attr=stringObject.geometry.getAttribute('position') as THREE.BufferAttribute;
  attr.setXYZ(0,0,-.7,0);attr.setXYZ(1,0,0,-drawDepth.current);attr.setXYZ(2,0,.7,0);attr.needsUpdate=true;
  if(aim.drawing&&!drawing.current&&!mobile)soundEngine?.playArchery('draw');drawing.current=aim.drawing;
 });
 return <>
  <color attach="background" args={[M.sky]}/><fog attach="fog" args={[M.sky,45,100]}/>
  <ambientLight intensity={.8}/><hemisphereLight args={[M.sky,M.grass,1.5]}/><directionalLight position={[-10,20,d-5]} color={M.sun} intensity={2.5} castShadow={!mobile} shadow-mapSize-width={1024} shadow-mapSize-height={1024}/>
  <mesh rotation={[-Math.PI/2,0,0]} position={[0,-.04,20]} receiveShadow><planeGeometry args={[100,100]}/><meshStandardMaterial color={M.grass} {...turf}/></mesh>
  <mesh rotation={[-Math.PI/2,0,0]} position={[0,0,d/2]} receiveShadow><planeGeometry args={[4,d+8]}/><meshStandardMaterial color={M.wood} {...turf}/></mesh>
  {/* Textured timber stand and woven-looking ring face, facing the shooting line. */}
  <group position={[0,0,d]}>
   {[-1,1].map(side=><mesh key={side} position={[side*.7,1.15,.2]} rotation={[0,0,side*.17]} castShadow><boxGeometry args={[.16,2.6,.2]}/><meshStandardMaterial color={M.wood} {...wood}/></mesh>)}
   <mesh position={[0,1.35,.12]}><boxGeometry args={[2.1,.16,.25]}/><meshStandardMaterial color={M.wood} {...wood}/></mesh>
   <mesh position={[0,TARGET_HEIGHT,.12]} rotation={[Math.PI/2,0,0]} castShadow><cylinderGeometry args={[1.28,1.28,.24,64]}/><meshStandardMaterial color={M.wood} {...wood}/></mesh>
   {mature && <>
     <group position={[0,TARGET_HEIGHT,-.035]} scale={[.6,.6,.06]}><SkullProp/></group>
     {s.phase==='result' && s.result && s.result.score>0 && <group position={[s.result.x,TARGET_HEIGHT+s.result.y,-.09]} scale={.9}><BloodDecal/></group>}
   </>}
   <mesh position={[0,TARGET_HEIGHT,-.015]} rotation={[0,Math.PI,0]}><circleGeometry args={[TARGET_RADIUS,64]}/><meshStandardMaterial map={textures.target} roughness={.95}/></mesh>
  </group>
  {Array.from({length:14},(_,i)=>{const side=i%2?1:-1,x=side*(4+(i%3)*2),z=d-8+Math.floor(i/2)*4;return <group key={i} position={[x,0,z]}>
   <mesh position={[0,1.8,0]}><cylinderGeometry args={[.18,.28,3.6,8]}/><meshStandardMaterial color={M.bark} {...wood}/></mesh>
   <mesh position={[0,4.1,0]} scale={[1.6,2.1,1.5]}><icosahedronGeometry args={[1,1]}/><meshStandardMaterial color={i%3?M.leaf:M.leafLight} {...turf}/></mesh>
   <mesh position={[.7,3.5,.3]} scale={[1.1,1.2,1.2]}><icosahedronGeometry args={[1,1]}/><meshStandardMaterial color={M.leafLight} {...turf}/></mesh>
  </group>;})}
  <mesh position={[0,5,d+3]} rotation={[0,Math.PI,0]}><planeGeometry args={[5.6,1.4]}/><meshStandardMaterial map={textures.sign}/></mesh>
  {[-1,1].map(side=><mesh key={side} position={[side*2.7,2.5,d+3.1]}><boxGeometry args={[.18,5,.2]}/><meshStandardMaterial color={M.wood} {...wood}/></mesh>)}
  <group ref={marker}><mesh rotation={[0,Math.PI,0]}><ringGeometry args={[.055,.085,24]}/><meshBasicMaterial color={M.ivory} depthTest={false}/></mesh><mesh position={[.13,0,0]}><circleGeometry args={[.07,3]}/><meshBasicMaterial color={M.cyan} side={THREE.DoubleSide} depthTest={false}/></mesh><mesh rotation={[0,Math.PI,0]}><ringGeometry args={[.085,.105,24]}/><meshBasicMaterial color={M.ink} depthTest={false}/></mesh></group>
  <group ref={arrow}>
   <mesh position={[0,0,-.36]} rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[.012,.012,.72,8]}/><meshStandardMaterial color={M.wood} {...wood}/></mesh>
   <mesh position={[0,0,-.65]} rotation={[0,0,Math.PI/4]}><boxGeometry args={[.13,.035,.16]}/><meshStandardMaterial color={M.cyan} {...wood}/></mesh>
  </group>
  <group ref={bow}><mesh geometry={bowGeometry}><meshStandardMaterial color={M.wood} {...wood}/></mesh><primitive ref={string} object={stringObject}/></group>
 </>;
}
