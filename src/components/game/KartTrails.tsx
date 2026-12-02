'use client';
import {useMemo,useRef} from 'react';
import {useFrame} from '@react-three/fiber';
import * as THREE from 'three';

const count=36;
export function KartTrails({driftTier,boosting}:{driftTier:()=>number;boosting:()=>boolean}){
  const sparks=useRef<THREE.Points<THREE.BufferGeometry,THREE.PointsMaterial>>(null);
  const exhaust=useRef<THREE.Group>(null);
  const positions=useMemo(()=>new Float32Array(count*3),[]);
  const heat=useRef(0);
  useFrame(({clock},dt)=>{
    if(!sparks.current||!exhaust.current)return;
    const tier=driftTier();
    sparks.current.visible=tier>0;
    if(tier>0){
      sparks.current.material.color.set(tier===2?'#ffae22':'#00c2ff');
      for(let i=0;i<count;i++){
        const age=(clock.elapsedTime*2.8+i*.618)%1;
        positions[i*3]=(i%2?1:-1)*(.65+age*(.25+(i%5)*.08));
        positions[i*3+1]=.12+Math.sin(age*Math.PI)*(.18+(i%7)*.055);
        positions[i*3+2]=-1.1-age*(1.4+(i%3)*.35);
      }
      sparks.current.geometry.attributes.position.needsUpdate=true;
    }
    heat.current=THREE.MathUtils.damp(heat.current,boosting()?1:0,21,dt);
    exhaust.current.visible=heat.current>.015;
    const length=heat.current*(1+.12*Math.sin(clock.elapsedTime*35));
    exhaust.current.scale.set(1,Math.sqrt(heat.current),length);
  });
  return <>
    <points ref={sparks} visible={false} frustumCulled={false}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions,3]}/></bufferGeometry>
      <pointsMaterial size={.17} transparent opacity={.9} depthWrite={false}/>
    </points>
    <group ref={exhaust} position={[0,.26,-1.3]} visible={false}>
      {[-.42,.42].map(x=><group key={x} position-x={x}>
        <mesh position-z={-.45} rotation-x={-Math.PI/2}><coneGeometry args={[.21,.9,8]}/><meshBasicMaterial color="#ff4d00"/></mesh>
        <mesh position-z={-.23} rotation-x={-Math.PI/2}><coneGeometry args={[.23,.49,8]}/><meshBasicMaterial color="#ffd600"/></mesh>
      </group>)}
    </group>
  </>;
}
