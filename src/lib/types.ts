import type { SmashCourtSnapshot, SmashSession, SmashAction } from '@/game/smash/types';
import type { TiltInput, TiltSession, TiltGauntletSnapshot } from '@/game/tilt/types';
import type { CombatView } from '@/game/drift/combat';
import type {ArcherySession,ArcherySnapshot} from '@/game/archery/types';
import type { BowlingSession, BowlingSnapshot } from '@/game/bowling/types';
import type { PlayerProfile } from './personalization';
export interface PlayerJoinRequest {
  roomCode?: string;
  nickname?: string;
  sessionToken?: string;
  preferredColor?: string;
  profile?: PlayerProfile;
}

export interface PlayerData {
  profile?: PlayerProfile;
  id: string;
  number: number;
  name: string;
  color: string;
  colorName: string;
  connected: boolean;
}

export type ItemType = 'mushroom' | 'shockwave' | 'banana' | 'rocket' | null;
export type TransmissionMode = 'auto' | 'manual';

export interface SensorInput {
  smashCourtState?: SmashAction;
  tiltGauntletState?: TiltInput;
  // Kart Racer Controls (DRIFT_GP)
  steer: number;     // -1.0 (hard left) to +1.0 (hard right)
  throttle: number;  // 0.0 to 1.0
  drift: boolean;    // true when drift / brake button is engaged
  fire?: boolean;
  useItem?: boolean; // true when triggering held item (via button or flick gesture)
  transmissionMode?: TransmissionMode; // 'auto' | 'manual'

  // Plaza Controls (PLAZA)
  moveX?: number;    // -1.0 (left) to 1.0 (right)
  moveZ?: number;    // -1.0 (forward) to 1.0 (backward)
  jump?: boolean;    // jump / shove impulse
  emote?: boolean;   // 360-spin wave emote

  // Fishing Derby Controls (BASS_DERBY)
  fishingAction?: { id:number; action:string; power?:number; aim?:number };
  castTrigger?: boolean;  // one-shot whip/tap cast trigger
  castPower?: number;    // 0.0 to 1.0 sweeping cast meter power
  yankTrigger?: boolean;  // one-shot upward yank trigger on bite
  reelVelocity?: number; // 0.0 to 1.0 continuous rotary crank / rapid tap speed
  aimSteer?: number;     // -1.0 to 1.0 aim angle for cast trajectory
  pullSteer?: number;    // -1.0 to 1.0 tug-of-war counter-pull steering
  jigTrigger?: boolean;  // one-shot pulse to attract nearby fish
  lookBack?: boolean;    // true when holding rear-view mirror peek button

  // Sumo Island Controls (SUMO_ISLAND)
  ramBoost?: boolean;    // true when holding Hot Pink Ram Boost / Shunt button
  shockwave?: boolean;   // true when triggering electric shockwave pulse
}

export interface PlayerInputPacket extends SensorInput {
  playerId: string;
}

export type AppState = 'plaza' | 'game';
export type RaceState = 'lobby' | 'countdown' | 'racing' | 'podium';

export interface PlazaAvatarState {
  isParachuting?: boolean;
  parachuteSway?: number;
  spawnX?: number;
  id: string;
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  vy: number;
  isGrounded: boolean;
  isJumping: boolean;
  waddlePhase: number;
  emoteTimer: number;
  targetMoveX: number;
  targetMoveZ: number;
}

export interface RacePlayerRanking {
  wrecks?: number;
  defeats?: Record<string,number>;
  combatCall?: string;
  playerId: string;
  playerNumber: number;
  name: string;
  color: string;
  colorName: string;
  rank: number;
  lap: number;
  totalLaps: number;
  finished: boolean;
  finishTime: number; // seconds with 2 decimals
  progressScore: number;
  heldItem: ItemType;
  isWrongWay: boolean;
  isStuck: boolean;
  isRecovering: boolean;
  x?: number;
  z?: number;
  heading?: number;
}

export interface RaceUpdatePayload {
  raceState: RaceState;
  raceTime: number;
  rankings: RacePlayerRanking[];
  countdownNumber?: number; // 3, 2, 1, 0 (0 = GO!)
  mercyTimer?: number;      // 10s countdown triggered when 1st place finishes
}

export interface PlayerRaceStatus {
  raceState: RaceState;
  rank: number;
  totalRacers: number;
  lap: number;
  totalLaps: number;
  finished: boolean;
  finishTime: number;
  countdownNumber?: number;
  heldItem: ItemType;
  mercyTimer?: number;
  isWrongWay?: boolean;
  isRecovering?: boolean;
}

export interface DriftSession {
  driverReady?: Record<string, boolean>;
  drivers?: {id:string;name:string;ready:boolean;connected:boolean}[];
  raceState?: RaceState;
  selectedTrackId: string;
  trackRevision: number;
  trackLoading: boolean;
  trackMessage: string;
}

export interface SumoSession {
  selectedSumoMapId: string;
  sumoRevision: number;
  sumoLoading: boolean;
  sumoMessage: string;
  sumoPhase: SumoPhase;
}
export type ContentMode = 'clean' | 'mature';

export interface RoomState extends DerbySession, DriftSession, SumoSession {
  contentMode: ContentMode;
  smash?: SmashSession;
  tilt?: TiltSession;
  bowling?: BowlingSession;
  archery?:ArcherySession;
  code: string;
  hostSocketId: string;
  players: Record<string, PlayerData>;
  sessionRoster: Record<string, PlayerData>;
  createdAt: number;
  activeGame: string | null; // null = PLAZA, 'DRIFT_GP' = Kart Racer
  hostPlayerId: string | null; // socket ID of Crowned Host (P1)
  sessionScores: Record<string, number>; // cumulative trophy points across games
  raceState: RaceState;
  transmissionMode?: TransmissionMode; // 'auto' (default) | 'manual'
  tourneyState?: TourneyState;
}

export const TROPHY_POINTS = {
  FIRST_PLACE: 10,
  SECOND_PLACE: 7,
  THIRD_PLACE: 5,
  PARTICIPATION: 2,
};

export const TOTAL_LAPS = 3;

export interface PlayerWorldSnapshot {
  airPose?: 'jump'|'fall';
  combat?: CombatView;
  rival?: string;
  number?: number;
  isParachuting?: boolean;
  boosting?: boolean; impact?: boolean; impactSerial?:number; finished?: boolean;
  profile?: PlayerProfile;
  id: string;
  nickname: string;
  color: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  speed: number;
  isHost: boolean;
  emoted?: boolean;
  lap?: number;
  rank?: number;
  heldItem?: ItemType | null;
  drifting?: boolean;
  driftCharge?: 0 | 1 | 2;
  steer?: number;
  isBot?: boolean;
  drafting?: boolean;
  rocketBoost?: boolean;
  burnout?: boolean;
  aimAngle?: number;
}

export type FishTier = 'MINNOW' | 'BASS' | 'LUNKER' | 'BOOT';
export type AnglerState = 'IDLE' | 'CASTING' | 'WAITING' | 'BITE' | 'REELING' | 'CAUGHT';
export type DerbyPhase = 'lobby' | 'countdown' | 'fishing' | 'podium';

export interface FishCatchInfo {
  species?: string;
  weight?: number;
  sizeTier?: string;
  name: string;
  tier: FishTier;
  points: number;
  color: string;
}

export interface AnglerWorldState {
  bestCatches?: FishCatchInfo[];
  message?: string;
  nibbleSerial?: number;
  surgeWarning?: boolean;
  slackTime?: number;
  lureY?: number;
  presentation?: number;
  state: AnglerState;
  bobberX: number;
  bobberZ: number;
  lureSpeed?: number;
  lureHeading?: number;
  tension: number;       // 0.0 to 1.0 (danger zone >= 0.85; snaps at 1.0)
  reelProgress: number;  // 0.0 to 1.0 (lands fish at 1.0)
  score: number;
  targetFishId?: string | null;
  targetFishTier?: FishTier | null;
  isBreaching?: boolean;
  breachHeight?: number;
  thrashAngle?: number;
  isThrashing?: boolean;
  isSurging?: boolean;
  pullDirection?: 'left' | 'right' | 'none';
  fishPullAngle?: number; // angular sweet spot target from -45° to +45°
  isFishDiving?: boolean; // true during 1.2s high-tension diving surge
  targetLandingX?: number; // 3D targeted casting landing coordinate X
  targetLandingZ?: number; // 3D targeted casting landing coordinate Z
  aimAngle?: number;
  castPower?: number;
  isBot?: boolean;
  dragLockout?: boolean;
  snapReason?: string;
  lastCatch?: FishCatchInfo;
  missedBite?: boolean;
}

export interface FishShadowState {
  species?: string;
  behavior?: string;
  id: string;
  x: number;
  z: number;
  tier: FishTier;
  heading: number;
  speed: number;
  isChasing?: boolean;
  targetAnglerId?: string | null;
}

export interface FishingDerbyState {
  revision?: number;
  duration?: 90 | 120;
  phase: DerbyPhase;
  timeLeft: number;
  countdownStep?: number | null;
  anglers: Record<string, AnglerWorldState>;
  fishShadows: FishShadowState[];
}

export interface ShellProjectile {
  id: string;
  x: number;
  y: number;
  z: number;
  heading: number;
  targetId: string;
}

export interface TrackItemEntity {
  id: string;
  type: 'BANANA' | 'ROCKET' | 'SHOCKWAVE';
  x: number;
  y: number;
  z: number;
  rotY?: number;
  ownerId?: string;
  age: number;
  radius?: number;
}

export interface ItemBoxEntity {
  id: number;
  x: number;
  z: number;
  active: boolean;
}

export type SumoPhase = 'lobby' | 'countdown' | 'brawling' | 'podium';

export interface SumoKartWorldState {
  profile?: PlayerProfile;
  impactSerial?: number;
  id: string;
  name: string;
  color: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  speed: number;
  isAlive: boolean;
  fallTimer: number; // for tumble into ocean
  isRamming: boolean; // nitrous glow / ram shield
  ramCharge: number; // 0.0 to 1.0 (cooldown / recharge)
  eliminationRank?: number; // 1 = 1st, 2 = 2nd, etc.
  isBot?: boolean;
  isMegaMass?: boolean;
  megaMassTimer?: number;
  shockwaveCooldown?: number;
}

export interface SumoPowerUpCrate {
  id: number;
  x: number;
  z: number;
  active: boolean;
}

export interface SumoShockwaveRing {
  id: string;
  x: number;
  z: number;
  progress: number;
  color: string;
}

export interface SumoIslandState {
  mapId?: string;
  revision?: number;
  safeScale?: number;
  phase: SumoPhase;
  timeLeft: number;
  arenaRadius: number; // starts 65m -> 50m -> 36m -> 22m
  ringDropWarning: boolean; // outer ring flashing hazard red
  ringWarningTimer: number; // countdown until current ring drops
  karts: Record<string, SumoKartWorldState>;
  aliveCount: number;
  totalCount: number;
  winnerId?: string | null;
  countdownStep?: number | null;
  sweeperAngle?: number;
  shockwaves?: SumoShockwaveRing[];
  splashes?: {x:number; z:number; age:number; maxRadius:number}[];
  crates?: SumoPowerUpCrate[];
}

export interface TourneyState {
  active: boolean;
  currentGameIndex: number; // 0: DRIFT_GP, 1: BASS_DERBY, 2: SUMO_ISLAND
  playlist: string[]; // ['DRIFT_GP', 'BASS_DERBY', 'SUMO_ISLAND']
  interludeCountdown: number; // 6..5..4..3..2..1 next game starts
  finalPodium: boolean;
}

export type CameraDirectorMode = 'smart' | 'splitscreen' | 'stadium';

export interface CameraDirectorState {
  mode: CameraDirectorMode;
  label?: string;
  targetKartId?: string;
  battleKartIds?: [string, string];
}

export interface WorldStatePacket {
  smashCourtState?: SmashCourtSnapshot;
  tiltGauntletState?: TiltGauntletSnapshot;
  bowlingState?: BowlingSnapshot;
  archeryState?:ArcherySnapshot;
  selectedTrackId?: string;
  trackRevision?: number;
  activeGame: string | null;
  raceState: RaceState;
  players: PlayerWorldSnapshot[];
  ball?: { x: number; y: number; z: number };
  fishingState?: FishingDerbyState;
  sumoState?: SumoIslandState;
  tourneyState?: TourneyState;
  shells?: ShellProjectile[];
  trackItems?: TrackItemEntity[];
  itemBoxes?: ItemBoxEntity[];
  transmissionMode?: TransmissionMode;
  cameraDirectorState?: CameraDirectorState;
}

export const PLAYER_PALETTE: Array<{ color: string; colorName: string }> = [
  { color: '#FF4D00', colorName: 'Arcade Orange' },
  { color: '#00C2FF', colorName: 'Sky Cyan' },
  { color: '#FFD600', colorName: 'Trophy Yellow' },
  { color: '#00E676', colorName: 'Neon Green' },
  { color: '#FF1493', colorName: 'Hot Pink' },
  { color: '#9D00FF', colorName: 'Electric Purple' },
  { color: '#00F5D4', colorName: 'Aqua Marine' },
  { color: '#FF9100', colorName: 'Flame Amber' },
];

export interface DerbySession { derbyDuration:90|120; derbyRevision:number; derbyPhase:"lobby"|"countdown"|"podium"; }
