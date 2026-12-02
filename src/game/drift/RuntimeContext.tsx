'use client';
import React, { createContext, useContext, useEffect, useMemo, useRef } from 'react';
import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { createDriftRuntime, DriftRuntime } from '@/lib/physics';
const Context = createContext<DriftRuntime | null>(null);
export function DriftRuntimeProvider({ trackId, children }: { trackId: string; children: React.ReactNode }) {
  const runtime = useMemo(() => createDriftRuntime(trackId), [trackId]);
  return <Context.Provider value={runtime}>{children}</Context.Provider>;
}
export function useDriftRuntime() {
  const runtime = useContext(Context);
  if (!runtime) throw new Error('Drift runtime provider missing');
  return runtime;
}
export function SceneReady({onReady, onFailure, assets = [], warmShaders = false}:{
  onReady?:()=>void; onFailure?:()=>void; assets?:string[]; warmShaders?:boolean;
}) {
  const frames=useRef(0);
  const mounted=useRef(true);
  useEffect(()=>{
    mounted.current=true;
    return ()=>{mounted.current=false;};
  },[]);
  useFrame(({gl,scene,camera})=>{
    if(++frames.current!==3)return;
    if(!warmShaders){onReady?.();return;}
    // Prepare materials beyond the starting grid while every screen is still in the lobby.
    gl.compileAsync(scene,camera).then(
      ()=>{if(mounted.current)onReady?.();},
      ()=>{if(mounted.current)onFailure?.();}
    );
  });
  return <>{assets.map(url=><RequiredAsset key={url} url={url}/>)}</>;
}
function RequiredAsset({url}:{url:string}) { useGLTF(url); return null; }

// Keep a failed asset load inside the canvas so the surrounding lobby can retry.
export class TrackSceneBoundary extends React.Component<{ children: React.ReactNode; onFailure?: () => void; assets?: string[] }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.assets?.forEach(url=>useGLTF.clear(url)); this.props.onFailure?.(); }
  render() { return this.state.failed ? null : this.props.children; }
}
