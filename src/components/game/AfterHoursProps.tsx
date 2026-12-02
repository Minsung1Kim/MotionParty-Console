'use client';
import {useEffect,useMemo} from 'react';
import * as THREE from 'three';

/** Flat screen-printed blood decal. Place in the local XY plane. */
export function BloodDecal(){
  const texture=useMemo(()=>{
    const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
    const c=canvas.getContext('2d')!;
    c.fillStyle='#a31633';
    for(let i=0;i<38;i++){
      const angle=i*2.39996;
      const distance=i<12 ? i*.9 : 12+(i*17)%40;
      const r=i<12?16-i*.65:2+i%5;
      c.beginPath();c.ellipse(64+Math.cos(angle)*distance,64+Math.sin(angle)*distance,r*1.4,r,angle,0,2*Math.PI);c.fill();
    }
    const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;return map;
  },[]);
  useEffect(()=>()=>texture.dispose(),[texture]);
  return <mesh name="after-hours-blood"><planeGeometry args={[1,1]}/><meshBasicMaterial map={texture} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-2} side={THREE.DoubleSide}/></mesh>;
}

/** Stylized bone trophy with its face towards the player at negative Z. */
export function SkullProp(){
  return <group name="after-hours-skull">
    <mesh scale={[.49,.46,.38]}><icosahedronGeometry args={[1,1]}/><meshToonMaterial color="#ead9b1"/></mesh>
    <mesh position={[0,-.31,-.06]}><boxGeometry args={[.52,.26,.48]}/><meshToonMaterial color="#d4bb91"/></mesh>
    {[-1,1].map(side=><mesh key={side} position={[side*.19,0,-.328]} scale={[.12,.125,.055]} rotation-z={side*.22}>
      <icosahedronGeometry args={[1,1]}/><meshBasicMaterial color="#301a21"/></mesh>)}
    <mesh position={[0,-.16,-.32]} rotation-z={Math.PI}><coneGeometry args={[.07,.11,3]}/><meshBasicMaterial color="#301a21"/></mesh>
    {[-.14,0,.14].map(x=><mesh key={x} position={[x,-.4,-.29]}><boxGeometry args={[.085,.12,.07]}/><meshToonMaterial color="#fff1cf"/></mesh>)}
  </group>;
}

export function ButcherBumper(){
  return <group name="after-hours-ram" position={[0,.5,1.13]}>
    <mesh><boxGeometry args={[1.9,.27,.24]}/><meshToonMaterial color="#772340"/></mesh>
    {[-.7,-.35,0,.35,.7].map(x=><mesh key={x} position={[x,0,.26]} rotation-x={Math.PI/2}>
      <coneGeometry args={[.12,.48,5]}/><meshToonMaterial color="#e6d2ac"/></mesh>)}
  </group>;
}
