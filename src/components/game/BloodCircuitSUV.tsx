'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { CombatView } from '@/game/drift/combat';
import type { PlayerData } from '@/lib/types';
import { AvatarMesh } from './AvatarMesh';

function paint(width:number,height:number,draw:(ctx:CanvasRenderingContext2D)=>void) {
  const canvas=document.createElement('canvas');
  canvas.width=width; canvas.height=height;
  draw(canvas.getContext('2d')!);
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  return texture;
}

// Extrude the side silhouette from rear to nose; project UVs onto each face.
function bodyShell(points:number[][],width:number) {
  const shape=new THREE.Shape(points.map(([z,y])=>new THREE.Vector2(z,y)));
  const geometry=new THREE.ExtrudeGeometry(shape,{depth:width,bevelEnabled:true,bevelSegments:1,bevelThickness:.035,bevelSize:.035});
  geometry.translate(0,0,-width/2);
  geometry.rotateY(-Math.PI/2);
  const {position,normal,uv}=geometry.attributes;
  for(let i=0;i<position.count;i++) {
    const side=Math.abs(normal.getX(i))>.6, top=Math.abs(normal.getY(i))>.6;
    uv.setXY(i,(side?position.getZ(i):position.getX(i))*.65+.5,(top?position.getZ(i):position.getY(i))*.65+.5);
  }
  return geometry;
}

interface Props {
  player:PlayerData;
  readCombat:()=>CombatView|undefined;
  isRival?:()=>boolean;
  readSpeed:()=>number;
  readTrail?:()=> 'boost'|'drift'|null;
}

export function BloodCircuitSUV({player,readCombat,isRival,readSpeed,readTrail}:Props) {
  const chassis=useRef<THREE.Group>(null), driver=useRef<THREE.Group>(null);
  const barrel=useRef<THREE.Group>(null);
  const muzzle=useRef<THREE.Mesh>(null), shield=useRef<THREE.Mesh>(null), blood=useRef<THREE.Group>(null);
  const rival=useRef<THREE.Sprite>(null), trackStain=useRef<THREE.Mesh>(null);
  const droplets=useRef<THREE.Group>(null),lastHealth=useRef(4),spray=useRef(0);
  const trail=useRef<THREE.Group>(null);
  const wheels=useRef<(THREE.Group|null)[]>([]);
  const lastShot=useRef(0), flash=useRef(0);
  const assets=useMemo(()=>{
    let seed=27;
    const random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
    const camo=paint(128,128,ctx=>{
      ctx.fillStyle='#e6d2ab';ctx.fillRect(0,0,128,128);
      for(let i=0;i<42;i++){
        ctx.fillStyle=['#baa387','#f8e7c5','#463e37','#807361'][i%4];
        const x=Math.floor(random()*32)*4,y=Math.floor(random()*32)*4;
        ctx.fillRect(x,y,16,8);ctx.fillRect(x+8,y+4,16,12);ctx.fillRect(x+16,y+12,12,8);
      }
    });
    camo.wrapS=camo.wrapT=THREE.RepeatWrapping;camo.magFilter=THREE.NearestFilter;
    const number=paint(128,80,ctx=>{
      ctx.fillStyle=player.color;ctx.fillRect(0,0,128,80);
      ctx.font='italic 900 72px sans-serif';ctx.textAlign='center';ctx.fillStyle='#181715';
      ctx.fillText(String(player.number).padStart(2,'0'),64,66);
    });
    const splatter=paint(128,64,ctx=>{
      ctx.fillStyle='#8c111e';
      for(let i=0;i<52;i++){const x=random()*115,y=12+random()*40,r=random()*5+.7;
        ctx.beginPath();ctx.ellipse(x,y,r*2,r,-.25,0,Math.PI*2);ctx.fill();}
      ctx.fillRect(33,24,3,31);ctx.fillRect(52,20,2,26);
    });
    const skull=paint(64,64,ctx=>{
      ctx.fillStyle='#ff4d00';ctx.beginPath();ctx.arc(32,25,23,0,Math.PI*2);ctx.fill();ctx.fillRect(18,33,28,22);
      ctx.fillStyle='#111';ctx.fillRect(15,20,12,11);ctx.fillRect(37,20,12,11);ctx.fillRect(30,32,5,7);
      ctx.fillRect(24,46,4,10);ctx.fillRect(36,46,4,10);
    });
    return {camo,number,splatter,skull,
      hull:bodyShell([[-1.7,.34],[-1.65,.78],[-1.32,.91],[.64,.89],[1.58,.77],[1.69,.53],[1.55,.34]],1.65),
      glass:bodyShell([[-1.39,.9],[-1.22,1.43],[.35,1.46],[.88,.9]],1.49)};
  },[player.color,player.number]);
  useEffect(()=>()=>Object.values(assets).forEach(asset=>asset.dispose()),[assets]);

  useFrame((_,dt)=>{
    const c=readCombat();
    if(!chassis.current)return;
    const wreck=c?.wreckTime??0;
    const arc=wreck?Math.sin(Math.PI*wreck/2):0;
    chassis.current.position.y=arc*1.5;
    chassis.current.rotation.z=wreck?(2-wreck)*Math.PI:0;
    if(driver.current){
      driver.current.visible=wreck>0;
      driver.current.position.set(arc*1.2,1.1+arc*3,-arc*.8);
      driver.current.rotation.z=arc*3.5;
    }
    if(muzzle.current){
      if(c && c.shots>lastShot.current)flash.current=.12;
      lastShot.current=c?.shots??0;
      const impulse=flash.current/.12;
      muzzle.current.visible=impulse>0;
      muzzle.current.scale.setScalar(Math.sqrt(impulse));
      if(barrel.current)barrel.current.position.z=-.12*impulse*impulse;
      flash.current=Math.max(0,flash.current-dt);
    }
    const health=c?.health??4;
    if(health<lastHealth.current)spray.current=.38;
    lastHealth.current=health;
    if(droplets.current){
      droplets.current.visible=spray.current>0;
      const age=1-spray.current/.38;
      droplets.current.scale.setScalar(.3+age*1.7);
      droplets.current.position.y=1.05+age*.7-age*age*1.1;
      spray.current=Math.max(0,spray.current-dt);
    }
    if(shield.current)shield.current.visible=(c?.shieldTime??0)>0;
    if(blood.current)blood.current.visible=(c?.health??4)<4;
    if(trackStain.current)trackStain.current.visible=wreck>0;
    if(rival.current)rival.current.visible=!!isRival?.();
    if(trail.current && readTrail){
      const effect=readTrail();trail.current.visible=!!effect;
      trail.current.scale.z=effect==='boost'?1.7:1;
      for(const mesh of trail.current.children as THREE.Mesh<THREE.ConeGeometry,THREE.MeshBasicMaterial>[])mesh.material.color.set(effect==='boost'?'#ff9a00':'#00c2ff');
    }
    for(const wheel of wheels.current)if(wheel)wheel.rotation.x+=readSpeed()*dt/.35;
  });
  const block=(size:[number,number,number],at:[number,number,number],color:string)=>
    <mesh position={at}><boxGeometry args={size}/><meshToonMaterial color={color}/></mesh>;
  return <group>
    <group ref={chassis}>
      <mesh geometry={assets.hull} castShadow><meshToonMaterial map={assets.camo}/></mesh>
      <mesh geometry={assets.glass}><meshStandardMaterial color="#253d49" metalness={.24} roughness={.25}/></mesh>
      <mesh position={[-.01,1.48,-.44]}><boxGeometry args={[1.57,.085,1.68]}/><meshToonMaterial map={assets.camo}/></mesh>
      {[-1,1].map(side=><group key={side}>
        {block([.08,.49,.085],[side*.766,1.19,-.32],'#242322')}
        {block([.08,.47,.09],[side*.766,1.17,-.93],'#242322')}
        {block([.12,.12,2.85],[side*.84,.36,0],'#343330')}
        <mesh position={[side*.872,.66,-.09]} rotation-y={side*Math.PI/2}><planeGeometry args={[.69,.39]}/><meshBasicMaterial map={assets.number}/></mesh>
        {block([.43,.1,.07],[side*.54,.69,1.61],'#fff2bc')}
        {block([.48,.1,.09],[side*.52,.68,-1.68],'#ef293f')}
      </group>)}
      {block([1.62,.16,.14],[0,.38,1.65],'#232323')}
      {block([1.62,.16,.14],[0,.38,-1.68],'#232323')}
      {block([.82,.14,.09],[0,.62,1.68],'#17191a')}
      <mesh position={[0,.63,-1.72]} rotation-y={Math.PI}><planeGeometry args={[.43,.24]}/><meshBasicMaterial map={assets.number}/></mesh>
      {block([1.46,.065,.12],[0,1.45,-1.29],'#24282b')}
      {block([.74,.045,.08],[0,1.46,-1.36],'#fc293c')}
      {[-.6,.6].map(x=><group key={x}>{block([.08,.065,1.4],[x,1.55,-.4],'#333536')}
        {block([.22,.11,.13],[x,.365,-1.77],player.color)}</group>)}
      {block([.77,.32,.77],[0,1.68,-.18],'#a59073')}
      {block([.42,.14,.21],[0,1.72,.25],'#383632')}
      <group ref={barrel}><mesh position={[0,1.73,.85]} rotation-x={Math.PI/2}><cylinderGeometry args={[.075,.105,1.26,8]}/><meshToonMaterial color="#292a29"/></mesh>
      <mesh ref={muzzle} visible={false} position={[0,1.73,1.76]} rotation-x={Math.PI/2}><coneGeometry args={[.17,.67,5]}/><meshBasicMaterial color="#ffcf40"/></mesh></group>
      {[-1,1].flatMap((side,i)=>[-1.05,1.01].map((z,j)=><group key={i*2+j} position={[side*.82,.33,z]} ref={g=>{wheels.current[i*2+j]=g;}}>
        <mesh rotation-z={Math.PI/2}><cylinderGeometry args={[.365,.365,.29,14]}/><meshToonMaterial color="#202020"/></mesh>
        <mesh position-x={side*.15} rotation-z={Math.PI/2}><cylinderGeometry args={[.235,.235,.035,10]}/><meshToonMaterial color={player.color}/></mesh>
        {block([.025,.07,.32],[side*.175,0,0],'#302d2a')}
      </group>))}
      <group ref={blood} visible={false}>{[-1,1].map(side=><mesh key={side} position={[side*.874,.64,.83]} rotation-y={side*Math.PI/2}>
        <planeGeometry args={[1.1,.46]}/><meshBasicMaterial map={assets.splatter} transparent depthWrite={false}/>
      </mesh>)}</group>
    </group>
    <group ref={driver} visible={false} scale={.65}><AvatarMesh player={player} pose="die"/></group>
    {readTrail && <group ref={trail} position={[0,.24,-1.45]} visible={false}>{[-.6,.6].map(x=><mesh key={x} position={[x,0,-.24]} rotation-x={-Math.PI/2}>
      <coneGeometry args={[.13,.65,6]}/><meshBasicMaterial color="#00c2ff"/>
    </mesh>)}</group>}
    <group ref={droplets} visible={false}>{Array.from({length:9},(_,i)=>
      <mesh key={i} position={[Math.sin(i*2.4)*1.1,.25+Math.cos(i)*.45,Math.cos(i*2.4)*.95]} scale={[.07,.05,.14]}>
        <icosahedronGeometry args={[1,0]}/><meshBasicMaterial color={i%2?'#bc1835':'#8d0c23'}/>
      </mesh>)}</group>
    <mesh ref={trackStain} visible={false} rotation-x={-Math.PI/2} position-y={.025}><planeGeometry args={[4,3]}/><meshBasicMaterial map={assets.splatter} transparent depthWrite={false}/></mesh>
    <mesh ref={shield} visible={false} position-y={.8} scale={[1.18,1.15,1.95]}><icosahedronGeometry args={[1,1]}/><meshBasicMaterial wireframe color="#00c2ff"/></mesh>
    <sprite ref={rival} visible={false} position={[0,2.55,0]} scale={[.65,.65,1]}><spriteMaterial map={assets.skull} depthTest={false}/></sprite>
  </group>;
}
