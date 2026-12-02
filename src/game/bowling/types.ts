import type {BowlingAim} from './trajectory';
import type { PlayerData } from '@/lib/types';

export type BowlingStage = 'setup' | 'match' | 'podium';
export type DeliveryPhase = 'aiming' | 'rolling' | 'result';
export interface BowlingFrame { rolls: number[] }
export interface BowlingBowler {
  player: PlayerData; participating: boolean; practiced: boolean; ready: boolean;
  bumpers: boolean; withdrawn: boolean; frames: BowlingFrame[];
}
export interface SwingEvidence { duration: number; back: number; forward: number; peak: number }
export interface BowlingThrow {
  throwId: string; revision: number; turn: number;
  position: number; aim: number; spin: number; power: number; swing: SwingEvidence;
}
export interface BowlingSession {
  revision: number; frames: 5 | 10; stage: BowlingStage; phase: DeliveryPhase;
  bowlers: BowlingBowler[]; playerId: string | null; frame: number; turn: number;
  standing: number[]; throw?: BowlingThrow;
  result?: { pins: number; label: string; fallen: number[] };
  tvReady: boolean; error: string; awarded: boolean;
}
export type BodyPose = [number, number, number, number, number, number, number];
export interface BowlingSnapshot {
  revision: number; turn: number; ball: BodyPose | null;
  pins: {id:number;pose:BodyPose}[]; preview?:BowlingAim; elapsed: number; impact: number; gutter: boolean;
}
export const FULL_RACK = Array.from({length:10},(_,i)=>i);
