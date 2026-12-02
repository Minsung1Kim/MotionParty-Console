import type { PlayerData } from '@/lib/types';

export type TiltGauntletStage = 'lobby' | 'countdown' | 'racing' | 'podium';
export interface TiltInput {
  tiltX: number;
  tiltZ: number;
  hop: boolean;
}
export interface MarbleState {
  id: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotZ: number;
  isGrounded: boolean;
  checkpoint: number;
  finished: boolean;
  finishTime: number;
  rank: number;
  isBot: boolean;
  respawn: number;
  nextHop: number;
  nextHit: number;
}
export interface ObstacleEntity {
  kind: 'pendulum' | 'sweeper' | 'mushroom' | 'bumper';
  x: number;
  z: number;
  phase: number;
}
export interface TiltGauntletSnapshot {
  revision: number;
  stage: TiltGauntletStage;
  elapsed: number;
  countdown: number;
  marbles: MarbleState[];
}
export interface TiltSession {
  revision: number;
  stage: TiltGauntletStage;
  racers: PlayerData[];
  results?: { id: string; rank: number; finished: boolean; finishTime: number }[];
}
