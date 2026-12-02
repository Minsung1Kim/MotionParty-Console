'use client';
import {useRef} from 'react';
import {useFrame} from '@react-three/fiber';
import * as THREE from 'three';
import type {SumoIslandState} from '@/lib/types';

type Effects = Pick<SumoIslandState,'shockwaves'|'splashes'>;

// Keep the meshes mounted so a collision can appear and finish between HUD updates.
export function SumoImpactRings({read}:{read:()=>Effects|undefined}) {
  const pool=useRef<THREE.Group>(null);
  useFrame(()=>{
    if(!pool.current)return;
    const effects=read();
    let index=0;
    function show(x:number,y:number,z:number,radius:number,progress:number,color:string) {
      const ring=pool.current?.children[index++] as THREE.Mesh<THREE.RingGeometry,THREE.MeshBasicMaterial>|undefined;
      if(!ring)return;
      ring.visible=true;
      ring.position.set(x,y,z);
      ring.scale.setScalar(.35+radius*progress);
      ring.material.color.set(color);
      ring.material.opacity=1-progress;
    }
    for(const wave of effects?.shockwaves??[])show(wave.x,.12,wave.z,8,wave.progress,wave.color);
    for(const splash of effects?.splashes??[])show(splash.x,-17.5,splash.z,splash.maxRadius,splash.age,'#ffffff');
    for(;index<pool.current.children.length;index++)pool.current.children[index].visible=false;
  });
  return <group ref={pool}>{Array.from({length:24},(_,i)=><mesh key={i} visible={false} rotation-x={-Math.PI/2}>
    <ringGeometry args={[.87,1,32]}/><meshBasicMaterial transparent depthWrite={false}/>
  </mesh>)}</group>;
}
