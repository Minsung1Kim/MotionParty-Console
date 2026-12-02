'use client';

import React from 'react';
import { SmashCourtScene } from './smash/SmashCourtScene';
import type { SmashSession,SmashAction } from '@/game/smash/types';
import { TiltGauntletScene } from './tilt/TiltGauntletScene';
import type { TiltSession, TiltInput } from '@/game/tilt/types';
import {ArcheryScene} from './archery/ArcheryScene';
import type {ArcherySession,ArcheryAim} from '@/game/archery/types';
import {BowlingScene} from './bowling/BowlingScene';
import type {BowlingSession} from '@/game/bowling/types';
import * as THREE from 'three';
import { Canvas, useThree } from '@react-three/fiber';
import { DriftRuntimeProvider, SceneReady, TrackSceneBoundary } from '@/game/drift/RuntimeContext';
import { getTrack } from '@/game/drift/tracks';
import { GameScene } from './GameScene';
import { PlazaScene } from './PlazaScene';
import { DRIFT_CORE_ASSETS, SUMO_CORE_ASSETS } from '@/lib/assetLoader';
import { BassDerbyScene } from './BassDerbyScene';
import { SumoIslandScene } from './SumoIslandScene';
import {
  DerbySession,
  SumoSession,
  PlayerData,
  RaceState,
  RacePlayerRanking,
  SensorInput,
  WorldStatePacket,
  CameraDirectorMode,
  CameraDirectorState,
} from '@/lib/types';

interface CanvasContainerProps {
  cameraMode?: 'flyover'|'stadium';
  arrivals: React.RefObject<Set<string>>;
 smashSession:SmashSession|null; smashActions:React.RefObject<SmashAction[]>;
 tiltSession:TiltSession|null; tiltInputs:React.RefObject<Record<string,TiltInput>>;
 archerySession?:ArcherySession|null;
 archeryAimRef:React.MutableRefObject<ArcheryAim>;
 onArcheryReady:(revision:number,failed?:boolean)=>void;
 onArcheryResult:React.ComponentProps<typeof ArcheryScene>['onResult'];
 bowlingSession?:BowlingSession|null;
 bowlingPreviewRef:React.ComponentProps<typeof BowlingScene>['previewRef'];
 onBowlingReady:(revision:number,failed?:boolean)=>void;
 onBowlingResult:React.ComponentProps<typeof BowlingScene>['onResult'];
  derbySession:DerbySession;
  sumoSession: SumoSession;
  onSumoReady?:()=>void;
  onSumoFailure?:()=>void;
  trackId: string;
  trackRevision: number;
  onTrackReady?: () => void;
  onTrackFailure?: () => void;
  players: PlayerData[];
  inputsRef: React.MutableRefObject<Record<string, SensorInput>>;
  raceState: RaceState;
  raceTimeRef: React.MutableRefObject<number>;
  resetSignal: number;
  activeGame: string | null;
  hostPlayerId?: string | null;
  onRankingsCalculated: (rankings: RacePlayerRanking[], mercyTimer?: number) => void;
  onAllFinished: (podium: RacePlayerRanking[]) => void;
  onWorldState?: (packet: WorldStatePacket) => void;
  botsEnabled?: boolean;
  countdownStep?: number | null;
  cameraDirectorMode?: CameraDirectorMode;
  onDirectorStateChange?: (state: CameraDirectorState) => void;
}

function ViewportSafetySync({ activeGame }: { activeGame: string | null }) {
  const { gl, size } = useThree();
  React.useLayoutEffect(() => {
    gl.setScissorTest(false);
    gl.setViewport(0, 0, size.width, size.height);
  }, [activeGame, gl, size]);
  return null;
}

export function CanvasContainer({
  cameraMode, arrivals,
  smashSession,smashActions,tiltSession,tiltInputs,archerySession,archeryAimRef,onArcheryReady,onArcheryResult,
  bowlingSession,bowlingPreviewRef,onBowlingReady,onBowlingResult,
  derbySession, sumoSession, onSumoReady, onSumoFailure,
  trackId, trackRevision, onTrackReady, onTrackFailure,
  players,
  inputsRef,
  raceState,
  raceTimeRef,
  resetSignal,
  activeGame,
  hostPlayerId,
  onRankingsCalculated,
  onAllFinished,
  onWorldState,
  botsEnabled = true,
  countdownStep = null,
  cameraDirectorMode = 'smart',
  onDirectorStateChange,
}: CanvasContainerProps) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      shadows
      camera={{ position: [0, 26, 28], fov: 42, near: 0.5, far: 500 }}
      gl={{
        antialias: true,
        powerPreference: 'high-performance',
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 0.95,
      }}
      className="w-full h-full"
    >
      <ViewportSafetySync activeGame={activeGame} />
      {activeGame==='SMASH_COURT'?(smashSession && <SmashCourtScene key={smashSession.revision} session={smashSession} actions={smashActions} onWorldState={onWorldState}/>):activeGame==='TILT_GAUNTLET'?(tiltSession && <TiltGauntletScene key={tiltSession.revision} session={tiltSession} inputs={tiltInputs} onWorldState={onWorldState}/>):activeGame==='ARCHERY_GROVE'?(archerySession&&<TrackSceneBoundary key={archerySession.revision} onFailure={()=>onArcheryReady(archerySession.revision,true)}><ArcheryScene session={archerySession} aimRef={archeryAimRef} onReady={onArcheryReady} onResult={onArcheryResult} onWorldState={onWorldState??(()=>{})}/></TrackSceneBoundary>):activeGame === 'BOWLING_CLUB' ? (bowlingSession&&<BowlingScene previewRef={bowlingPreviewRef} session={bowlingSession} onReady={onBowlingReady} onResult={onBowlingResult} onWorldState={onWorldState??(()=>{})}/>) : activeGame === 'DRIFT_GP' ? (
        <TrackSceneBoundary assets={[...DRIFT_CORE_ASSETS,...(getTrack(trackId).sceneryGlb ? [getTrack(trackId).sceneryGlb!] : [])]} key={`${trackId}:${trackRevision}`} onFailure={onTrackFailure}><DriftRuntimeProvider trackId={trackId}><React.Suspense fallback={null}><SceneReady assets={DRIFT_CORE_ASSETS} warmShaders onFailure={onTrackFailure} onReady={onTrackReady} /><GameScene
          trackRevision={trackRevision}
          players={players}
          inputsRef={inputsRef}
          raceState={raceState}
          raceTimeRef={raceTimeRef}
          resetSignal={resetSignal}
          onRankingsCalculated={onRankingsCalculated}
          onAllFinished={onAllFinished}
          hostPlayerId={hostPlayerId}
          onWorldState={onWorldState}
          botsEnabled={botsEnabled}
          countdownStep={countdownStep}
          cameraDirectorMode={cameraDirectorMode}
          onDirectorStateChange={onDirectorStateChange}
        /></React.Suspense></DriftRuntimeProvider></TrackSceneBoundary>
      ) : activeGame === 'BASS_DERBY' ? (
        <BassDerbyScene derbySession={derbySession}
          players={players}
          inputsRef={inputsRef}
          resetSignal={resetSignal}
          hostPlayerId={hostPlayerId}
          onDerbyFinished={onAllFinished}
          onWorldState={onWorldState}
          botsEnabled={botsEnabled}
        />
      ) : activeGame === 'SUMO_ISLAND' ? (
        <TrackSceneBoundary assets={SUMO_CORE_ASSETS} key={`sumo:${sumoSession.sumoRevision}`} onFailure={onSumoFailure}><React.Suspense fallback={null}><SceneReady assets={SUMO_CORE_ASSETS} onReady={onSumoReady}/><SumoIslandScene
          mapId={sumoSession.selectedSumoMapId} revision={sumoSession.sumoRevision} phase={sumoSession.sumoPhase}
          players={players}
          inputsRef={inputsRef}
          resetSignal={resetSignal}
          hostPlayerId={hostPlayerId}
          onSumoFinished={onAllFinished}
          onWorldState={onWorldState}
          botsEnabled={botsEnabled}
        /></React.Suspense></TrackSceneBoundary>
      ) : (
        <PlazaScene cameraMode={cameraMode} arrivals={arrivals}
          players={players}
          inputsRef={inputsRef}
          hostPlayerId={hostPlayerId}
          onWorldState={onWorldState}
        />
      )}
    </Canvas>
  );
}
