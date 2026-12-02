import type { PlayerData } from '@/lib/types';
export type Team = 0 | 1;
export type TennisMatchState = 'warmup' | 'serve' | 'rally' | 'point_scored' | 'podium';
export type Spin = 'topspin' | 'slice' | 'flat';
export type Stroke = 'forehand' | 'backhand';
export interface Swing {
  power: number;
  spin: Spin;
  stroke: Stroke;
}
export interface TennisScore {
  points: [string, string];
  games: [number, number];
  server: Team;
}
export interface Vec {
  x: number;
  y: number;
  z: number;
}
export interface BallPhysics extends Vec {
  vx: number;
  vy: number;
  vz: number;
  spin: Vec;
  bounces: number;
  lastHitterId: string;
}
export interface TennisPlayerState extends Vec {
  id: string;
  team: Team;
  targetPos: Vec;
  racketPose: Stroke | 'ready' | 'serve';
  swingAt: number;
  pendingSwing?: { swing: Swing; contactSerial: number };
  diveUntil: number;
  nextDive: number;
  isServing: boolean;
  isBot: boolean;
}
export interface SmashSeat extends PlayerData {
  cpu: boolean;
}
export interface SmashSession {
  revision: number;
  playing: boolean;
  mode: 'singles' | 'doubles';
  seats: SmashSeat[];
  ready: string[];
  winner?: Team;
}
export interface SmashAction {
  revision: number;
  id: string;
  kind: 'swing' | 'toss' | 'dive';
  swing?: Swing;
}
export interface SmashCourtSnapshot {
  revision: number;
  stage: TennisMatchState;
  clock: number;
  score: TennisScore;
  counts: [number, number];
  tieBreak: boolean;
  ball: BallPhysics;
  players: TennisPlayerState[];
  serverIndex: number;
  pointNumber: number;
  serviceAttempt: number;
  tossed: boolean;
  serveFlight: boolean;
  letCord: boolean;
  rally: number;
  speed: number;
  call: string;
  until: number;
  winner?: Team;
  contactSerial: number;
  bounceSerial: number;
  mark: Vec;
  botReactAt: number;
  botChoice: number;
  shotSpin: Spin;
}
