'use client';
import {useMatureMode} from '@/components/ui/RoomContentMode';
import {BloodDecal} from '@/components/game/AfterHoursProps';
import React,{useEffect,useRef,useMemo} from 'react';
import * as THREE from 'three';
import {useFrame,useThree} from '@react-three/fiber';
import {getSumoMap,arenaClearance} from '@/game/sumo/maps';
export function SumoArena({mapId,scaleRef}:{mapId:string;scaleRef:React.MutableRefObject<number>}) {
  const mature=useMatureMode();
  const map=getSumoMap(mapId), floor=useRef<THREE.Group>(null);
  const obstacles=useRef<THREE.Group>(null);
  const geometries=useMemo(()=>{
    const points: THREE.Vector2[]=[];
    if(map.id==='figure-eight') {
      const angle=Math.asin(12/25);
      for(let i=0;i<=96;i++){const a=angle+(Math.PI*2-2*angle)*i/96;points.push(new THREE.Vector2(-24+25*Math.cos(a),25*Math.sin(a)));}
      for(let i=0;i<=96;i++){const a=Math.PI+angle+(Math.PI*2-2*angle)*i/96;points.push(new THREE.Vector2(24+25*Math.cos(a),25*Math.sin(a)));}
    } else if(map.parts[0].kind==='circle') {
      const r=map.parts[0].radius;
      for(let i=0;i<128;i++){const a=i*Math.PI/64;points.push(new THREE.Vector2(Math.cos(a)*r,Math.sin(a)*r));}
    } else {const p=map.parts[0];points.push(new THREE.Vector2(-p.halfX,-p.halfZ),new THREE.Vector2(p.halfX,-p.halfZ),new THREE.Vector2(p.halfX,p.halfZ),new THREE.Vector2(-p.halfX,p.halfZ));}
    const shape=new THREE.Shape(points);shape.closePath();
    const rim=new THREE.Shape(points);rim.closePath();
    const hole=new THREE.Path(points.map(p=>p.clone().multiplyScalar(.978)).reverse());hole.closePath();rim.holes.push(hole);
    return {surface:new THREE.ShapeGeometry(shape),deck:new THREE.ExtrudeGeometry(shape,{depth:2,bevelEnabled:false}),rim:new THREE.ShapeGeometry(rim)};
  },[map]);
  useEffect(()=>()=>Object.values(geometries).forEach(g=>g.dispose()),[geometries]);
  const scene=useThree(s=>s.scene);
  useEffect(()=>{const prev=scene.background;scene.background=new THREE.Color('#8ADFFF');return()=>{scene.background=prev;};},[scene]);
  useFrame(()=>{floor.current?.scale.set(scaleRef.current,1,scaleRef.current);obstacles.current?.children.forEach((mesh,i)=>{const o=map.obstacles[i];mesh.visible=arenaClearance(map,o.x,o.z,scaleRef.current)>=o.radius;});});
  return <group>
    <ambientLight intensity={1.1} color="#90E0EF"/><hemisphereLight args={['#FFFDF0','#73C75D',1.1]}/><directionalLight position={[30,70,20]} intensity={2} color="#FFFDF0"/>
    <mesh rotation={[-Math.PI/2,0,0]} position={[0,-18,0]}><planeGeometry args={[700,700]}/><meshToonMaterial color={mature?"#9f1737":"#00B7E4"}/></mesh>
    {/* Only the flat fighting deck recedes. Scenery and obstacles retain their proportions. */}
    <group ref={floor}>
      <mesh geometry={geometries.deck} rotation={[-Math.PI/2,0,0]} position={[0,-2,0]}><meshToonMaterial color={map.accent}/></mesh>
      <mesh geometry={geometries.surface} rotation={[-Math.PI/2,0,0]} position={[0,.01,0]}><meshToonMaterial color="#FFF0C7"/></mesh>
      <mesh geometry={geometries.rim} rotation={[-Math.PI/2,0,0]} position={[0,.025,0]}><meshBasicMaterial color="#FF4D00"/></mesh>
      {/* Painted floor graphics are cosmetic; the single deck outline is the fall boundary. */}
      {(map.id==='figure-eight'?[-24,24]:[0]).map(x=><group key={x} position={[x,.035,0]}>
        <mesh rotation={[-Math.PI/2,0,0]}><ringGeometry args={[7.7,8,64]}/><meshBasicMaterial color={map.accent}/></mesh>
        <mesh rotation={[-Math.PI/2,0,0]}><circleGeometry args={[3.4,6]}/><meshBasicMaterial color={map.accent}/></mesh>
        <mesh rotation={[-Math.PI/2,0,0]} position={[0,.01,0]}><ringGeometry args={[2.8,3.1,6]}/><meshBasicMaterial color="#FFFDF7"/></mesh>
        {[-1,1].map(side=><mesh key={side} position={[side*15,0,0]} rotation={[-Math.PI/2,0,0]}><planeGeometry args={[6,.18]}/><meshBasicMaterial color="#D7C9A4"/></mesh>)}
      </group>)}
      {mature && [-1,1].map(side=><group key={side} position={[side*9,.065,side*6]} rotation={[-Math.PI/2,0,side]} scale={13}><BloodDecal/></group>)}
      {map.spawns.map((p,i)=><group key={i} position={[p.x,.04,p.z]} rotation={[0,p.heading,0]}>
        <mesh rotation={[-Math.PI/2,0,0]}><ringGeometry args={[2.8,3.1,32]}/><meshBasicMaterial color={map.accent}/></mesh>
        <mesh position={[0,0,4]} rotation={[-Math.PI/2,0,0]}><circleGeometry args={[.65,3]}/><meshBasicMaterial color="#FF4D00"/></mesh>
      </group>)}
    </group>
    <group ref={obstacles}>{map.obstacles.map((o,i)=><group key={i} position={[o.x,0,o.z]}><mesh position={[0,1.2,0]}><cylinderGeometry args={[o.radius,o.radius,2.4,12]}/><meshToonMaterial color="#00C2FF"/></mesh><mesh position={[0,2.5,0]}><cylinderGeometry args={[o.radius+0.2,o.radius+0.2,0.25,12]}/><meshToonMaterial color="#000"/></mesh></group>)}</group>
    {Array.from({length:8},(_,i)=>{const a=i*Math.PI/4;return <group key={i} position={[Math.cos(a)*80,-12,Math.sin(a)*72]}>
      {map.id==='rooftop-rumble' ? <>
        <mesh position={[0,-2,0]}><boxGeometry args={[11,20+(i%3)*3,10]}/><meshToonMaterial color={i%2?'#FFD600':'#FF9776'}/></mesh>
        <mesh position={[0,10+(i%3)*1.5,0]}><boxGeometry args={[12,1,11]}/><meshToonMaterial color="#FFFDF7"/></mesh>
        {[-1,0,1].map(w=><mesh key={w} position={[w*3,4,5.05]}><boxGeometry args={[1.7,3,.1]}/><meshToonMaterial color="#00C2FF"/></mesh>)}
      </> : <>
        <mesh position={[0,-3,0]}><cylinderGeometry args={[9,6,5,10]}/><meshToonMaterial color="#F4CE80"/></mesh>
        <mesh><cylinderGeometry args={[7,9,1,10]}/><meshToonMaterial color="#73C75D"/></mesh>
        <mesh position={[0,4,0]} rotation={[0,0,.12]}><cylinderGeometry args={[.55,.9,8,7]}/><meshToonMaterial color="#C48B50"/></mesh>
        {[0,1,2,3,4].map(leaf=><mesh key={leaf} position={[Math.cos(leaf*Math.PI*.4)*2,8,Math.sin(leaf*Math.PI*.4)*2]} rotation={[0,leaf*Math.PI*.4,.3]} scale={[1,1,2.8]}><sphereGeometry args={[1.4,5,3]}/><meshToonMaterial color={leaf%2?'#00A85A':'#00C968'}/></mesh>)}
      </>}
    </group>;})}
  </group>;
}
