'use client';
import type { TutorialState } from '@/lib/tutorial';
import { TutorialLobby } from '@/components/game/TutorialLobby';
import {ContentModeContext, RoomModeSetting} from '@/components/ui/RoomContentMode';
import type {ContentMode} from '@/lib/types';

import type { SmashSession } from '@/game/smash/types';
import { SmashCourtDeck } from '@/components/game/smash/SmashCourtDeck';
import type { TiltSession } from '@/game/tilt/types';
import { TiltGauntletDeck } from '@/components/game/tilt/TiltGauntletDeck';
import type {ArcherySession,ArcheryAim} from '@/game/archery/types';
import {ArcheryDeck} from '@/components/game/archery/ArcheryDeck';
import type {BowlingSession} from '@/game/bowling/types';
import {BowlingDeck} from '@/components/game/bowling/BowlingDeck';
import { prefersReducedMotion } from '@/lib/accessibility';
import { GameFeedback, type Feedback } from '@/lib/gameFeedback';
import { ControllerTutorial } from '@/components/game/ControllerTutorial';
import { ConsoleBrand, CartridgeTray } from '@/components/ui/ConsoleControls';
import { CartridgeIdentity } from '@/components/ui/CartridgeIdentity';
import { AVATAR_STYLES, CELEBRATIONS, sanitizeProfile, type PlayerProfile } from '@/lib/personalization';
import { ArcadeIcon } from '@/components/ui/ArcadeIcon';
import type { DerbySession } from '@/lib/types';
import { FishingLobby } from '@/components/game/FishingLobby';
import { FishingDeck } from '@/components/game/FishingDeck';

import { castLanding } from '@/game/fishing/cast';
import { SumoLobby } from '@/components/game/SumoLobby';
import { SumoSession } from '@/lib/types';
import { TrackLobby } from '@/components/game/TrackLobby';
import { DriftSession, RaceState } from '@/lib/types';
import React, { useEffect, useState, useRef, useCallback, startTransition, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { io, Socket } from 'socket.io-client';
import {
  PlayerData,
  SensorInput,
  PlayerRaceStatus,
  TOTAL_LAPS, PLAYER_PALETTE,
  ItemType,
  TransmissionMode,
  WorldStatePacket,
  PlayerWorldSnapshot,
} from '@/lib/types';
import { RemoteDriveDeck } from '@/components/game/RemoteDriveDeck';
import { MobilePovCanvas } from '@/components/game/MobilePovCanvas';
import { GAME_CARTRIDGES } from '@/lib/games';
import { soundEngine } from '@/lib/sound';

function PlayController() {
  const searchParams = useSearchParams();
  const roomParam = searchParams.get('room');

  // Connection state
  const [contentMode,setContentMode]=useState<ContentMode>('clean');
  const changeContentMode=(mode:ContentMode)=>socketRef.current?.emit('host:set_content_mode',mode);
  const [roomCode, setRoomCode] = useState<string>(roomParam ? roomParam.toUpperCase() : '');
  const [nickname, setNickname] = useState<string>('');
  const [preferredColor,setPreferredColor] = useState(PLAYER_PALETTE[0].color);
  const [pairProfile,setPairProfile] = useState<PlayerProfile>(sanitizeProfile(null));
  useEffect(() => {
    try {
      setNickname((localStorage.getItem('motionparty:nickname') ?? '').toUpperCase().slice(0,10));
      const saved = localStorage.getItem('motionparty:color');
      if (PLAYER_PALETTE.some(entry => entry.color === saved)) setPreferredColor(saved!);
      setPairProfile(sanitizeProfile(JSON.parse(localStorage.getItem('motionparty:profile') ?? 'null')));
    } catch {}
  }, []);
  const [joinedPlayer, setJoinedPlayer] = useState<PlayerData | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const feedbackDetector=useRef(new GameFeedback());
  const shakeTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const feedbackTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const [,setFeedback]=useState<Feedback|null>(null);
  const feedbackLast=useRef(0);
  const [connectionEpoch,setConnectionEpoch]=useState(0);
  const [connectionState, setConnectionState] = useState('connecting');
  const recoveryRef = useRef<{roomCode:string;sessionToken:string}|null>(null);
  const [isJoining, setIsJoining] = useState<boolean>(false);
  const [showProfile,setShowProfile]=useState(false);
  const [autoGas, setAutoGas] = useState<boolean>(false);
  const autoGasRef = useRef(false); autoGasRef.current = autoGas;
  const [screenShake, setScreenShake] = useState<boolean>(false);

  // Social Console OS Persistent Session State
  const [smashSession,setSmashSession]=useState<SmashSession|null>(null);
  const [tiltSession,setTiltSession]=useState<TiltSession|null>(null);
  const [archerySession,setArcherySession]=useState<ArcherySession|null>(null);
  const archeryPreviewRef=useRef<ArcheryAim>({x:0,y:0,power:.35,drawing:false});
  const [bowlingSession,setBowlingSession]=useState<BowlingSession|null>(null);
  const bowlingPreviewRef=useRef({position:0,aim:0,spin:0});
  const [activeGame, setActiveGame] = useState<string | null>(null);
  const [tutorial,setTutorial]=useState<TutorialState|null>(null);
  const [tutorialOpen,setTutorialOpen]=useState(false);
  const gate=tutorial?.gameId===activeGame?tutorial:null;
  const learner=gate?.players.find(p=>p.id===joinedPlayer?.id);
  const tutorialRef=useRef(false);tutorialRef.current=tutorialOpen || !!(gate && !gate.allReady);
  useEffect(()=>setTutorialOpen(false),[activeGame,gate?.revision]);
  const [hostPlayerId, setHostPlayerId] = useState<string | null>(null);
  const [sessionRoster,setSessionRoster]=useState<Record<string,PlayerData>>({});
  const [sessionScores, setSessionScores] = useState<Record<string, number>>({});

  // Race status from TV Host / Server (DRIFT_GP)
  const [derbySession,setDerbySession]=useState<DerbySession>({derbyDuration:90,derbyRevision:0,derbyPhase:'lobby'});
  const derbySessionRef=useRef(derbySession);derbySessionRef.current=derbySession;
  const [sumoSession,setSumoSession]=useState<SumoSession>({selectedSumoMapId:'island-ring',sumoRevision:0,sumoLoading:false,sumoMessage:'',sumoPhase:'lobby'});
  const sumoSessionRef=useRef(sumoSession);sumoSessionRef.current=sumoSession;
  const [trackSession, setTrackSession] = useState<DriftSession>({ selectedTrackId: 'track-1', trackRevision: 0, trackLoading: false, trackMessage: '' });
  const { selectedTrackId, trackRevision } = trackSession;
  const trackSessionRef = useRef(trackSession);
  trackSessionRef.current = trackSession;
  const [raceStatus, setRaceStatus] = useState<PlayerRaceStatus>({
    raceState: 'lobby',
    rank: 1,
    totalRacers: 1,
    lap: 1,
    totalLaps: TOTAL_LAPS,
    finished: false,
    finishTime: 0,
    countdownNumber: undefined,
    heldItem: null,
    mercyTimer: undefined,
    isWrongWay: false,
    isRecovering: false,
  });
  const [countdownDisplay, setCountdownDisplay] = useState<number | null>(null);

  // Raw and smoothed sensor telemetry
  const [currentSteerDisplay, setCurrentSteerDisplay] = useState<number>(0);
  const [isDriftingDisplay, setIsDriftingDisplay] = useState<boolean>(false);
  const [driftChargeDisplay, setDriftChargeDisplay] = useState<0 | 1 | 2>(0);
  const [isGasDisplay, setIsGasDisplay] = useState<boolean>(false);
  const [isLookingBackDisplay, setIsLookingBackDisplay] = useState<boolean>(false);
  const [showHostMenu, setShowHostMenu] = useState<boolean>(false);
  const [motionStatus, setMotionStatus] = useState<'idle' | 'active' | 'denied' | 'insecure_http' | 'unsupported'>('idle');
  const [liveTiltDeg, setLiveTiltDeg] = useState<number>(0);
  const [plazaThumbPos, setPlazaThumbPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [connectedPlayers, setConnectedPlayers] = useState<PlayerWorldSnapshot[]>([]);
  const playerKeysRef = useRef<string>('');
  const [, setWorldUiRevision] = useState(0);
  const lastWorldUiRef = useRef(0);

  // Mutable refs for high-frequency 60Hz loop
  const socketRef = useRef<Socket | null>(null);
  const worldStateRef = useRef<WorldStatePacket | null>(null);

  const currentGammaRef = useRef<number>(0);
  const currentBetaRef = useRef<number>(0);
  const neutralGammaRef = useRef<number>(0);
  const orientationCountRef = useRef<number>(0);
  const motionCountRef = useRef<number>(0);

  // Drift Kart inputs & Transmission
  const smoothedSteerRef = useRef<number>(0);
  const touchSteerRef = useRef<number>(0);
  const throttleRef = useRef<number>(0);
  const brakeRef = useRef<boolean>(false);
  const driftRef = useRef<number>(0); // 0 or 1
  const driftStartTimeRef = useRef<number>(0);
  const lookBackRef = useRef<boolean>(false);
  const firingRef = useRef(false);
  const useItemRef = useRef<boolean>(false);
  const [sessionTransmissionMode, setSessionTransmissionMode] = useState<TransmissionMode>('auto');
  const lastUiUpdateRef = useRef<number>(0);

  // Diff tracking refs to prevent redundant React re-renders in telemetry loops
  const prevSteerDisplayRef = useRef<number>(0);
  const prevLiveTiltDegRef = useRef<number>(0);
  const prevIsDriftingRef = useRef<boolean>(false);
  const prevIsGasRef = useRef<boolean>(false);
  const prevDriftChargeRef = useRef<number>(0);
  const prevRaceStatusRef = useRef<PlayerRaceStatus | null>(null);

  // Sumo Island inputs & Scoreboard Sheet
  const ramBoostRef = useRef<boolean>(false);
  const shockwaveRef = useRef<boolean>(false);
  const [showStandingsSheet, setShowStandingsSheet] = useState<boolean>(false);

  // Synchronized state refs for rock-solid callbacks without recreation
  const activeGameRef = useRef<string | null>(activeGame);
  useEffect(() => {
    activeGameRef.current = activeGame;
  }, [activeGame]);

  const joinedPlayerRef = useRef<PlayerData | null>(joinedPlayer);
  useEffect(() => {
    joinedPlayerRef.current = joinedPlayer;
  }, [joinedPlayer]);

  const sensorsAttachedRef = useRef<boolean>(false);
  const neutralCalibratedRef = useRef<boolean>(false);

  // Plaza Avatar inputs
  const plazaTouchX = useRef<number>(0);
  const plazaTouchZ = useRef<number>(0);
  const jumpRef = useRef<boolean>(false);
  const emoteRef = useRef<boolean>(false);

  // Bass Derby Fishing inputs
  const castTriggerRef = useRef<boolean>(false);
  const castPowerRef = useRef<number>(0);
  const lastNibbleRef=useRef(0),lastSurgeRef=useRef(false);
  const chargingCastRef=useRef(false), fishingActionId=useRef(0);
  const yankTriggerRef = useRef<boolean>(false);
  const jigTriggerRef = useRef<boolean>(false);
  const reelVelocityRef = useRef<number>(0);
  const prevAnglerStateRef = useRef<string>('IDLE');
  const lastTensionHapticRef = useRef<number>(0);
  const reelWheelContainerRef = useRef<HTMLDivElement | null>(null);
  const reelSpoolElementRef = useRef<HTMLDivElement | null>(null);
  const reelWheelAngleRef = useRef<number>(0);
  const lastReelTouchAngleRef = useRef<number | null>(null);

  const keysDownRef = useRef<Set<string>>(new Set());
  const thumbpadContainerRef = useRef<HTMLDivElement | null>(null);

  // Authoritative Plaza Reset Handler (Wrapped in startTransition to prevent React 19 synchronous unmount collisions)
  const resetToPlaza = useCallback(() => {
    startTransition(() => {
      setActiveGame(null);
      setRaceStatus({
        raceState: 'lobby',
        rank: 1,
        totalRacers: 1,
        lap: 1,
        totalLaps: TOTAL_LAPS,
        finished: false,
        finishTime: 0,
        countdownNumber: undefined,
        heldItem: null,
        mercyTimer: undefined,
        isWrongWay: false,
        isRecovering: false,
      });
      setCountdownDisplay(null);
      setShowHostMenu(false);
      setShowStandingsSheet(false);
    });
    activeGameRef.current = null;
    // Zero out all transient control refs
    smoothedSteerRef.current = 0;
    touchSteerRef.current = 0;
    throttleRef.current = 0;
    brakeRef.current = false;
    driftRef.current = 0;
    lookBackRef.current = false;
    useItemRef.current = false;
    ramBoostRef.current = false;
    shockwaveRef.current = false;
    castTriggerRef.current = false;
    yankTriggerRef.current = false;
    reelVelocityRef.current = 0;
    plazaTouchX.current = 0;
    plazaTouchZ.current = 0;
    jumpRef.current = false;
    emoteRef.current = false;
    keysDownRef.current.clear(); firingRef.current=false;
  }, []);

  const resetToPlazaRef = useRef(resetToPlaza);
  useEffect(() => {
    resetToPlazaRef.current = resetToPlaza;
  }, [resetToPlaza]);

  // Update room param if search param changes
  useEffect(() => {
    if (roomParam) {
      setRoomCode(roomParam.toUpperCase());
    }
  }, [roomParam]);

  // Connect socket
  useEffect(() => {
    const socket = io({
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;
    socket.on('bowling:session',setBowlingSession);
    socket.on('smash:session',setSmashSession);
    socket.on('tilt:session',setTiltSession);
    socket.on('archery:session',setArcherySession);
    try { recoveryRef.current = JSON.parse(localStorage.getItem('motionparty:session') || 'null'); } catch {}
    socket.on('room:content_mode',setContentMode);
    socket.on('connect', () => {
      setConnectionState('connected');
      const saved = recoveryRef.current;
      if (saved && (!roomParam || saved.roomCode === roomParam.toUpperCase())) {
        setConnectionState('recovering');
        socket.emit('player:join', saved);
      }
    });
    socket.on('connect_error', () => setConnectionState('reconnecting'));

    socket.on('room:derby_update',(data:DerbySession)=>{derbySessionRef.current=data;setDerbySession(data);});
    socket.on('room:sumo_update',(data:SumoSession)=>{
      sumoSessionRef.current=data;setSumoSession(data);
      worldStateRef.current=null;setConnectedPlayers([]);playerKeysRef.current='';
    });
    socket.on('room:track_update', (data: DriftSession & { raceState?: RaceState }) => {
      if (data.trackRevision !== trackSessionRef.current.trackRevision) {
        worldStateRef.current = null;
        playerKeysRef.current = '';
        setConnectedPlayers([]);
      }
      trackSessionRef.current = data;
      setTrackSession(data);
      if (data.raceState) setRaceStatus(prev => ({ ...prev, raceState: data.raceState!, heldItem: null }));
    });


    socket.on('player:joined', (payload: {
      contentMode:ContentMode;
      player: PlayerData;
      sessionToken: string; roomCode: string; recovered?: boolean; sessionRoster?:Record<string,PlayerData>;
      hostPlayerId?: string | null;
      activeGame?: string | null;
      sessionScores?: Record<string, number>;
      transmissionMode?: TransmissionMode;
    }) => {
      setContentMode(payload.contentMode??'clean');
      setConnectionEpoch(n=>n+1);
      feedbackDetector.current.reset();
      joinedPlayerRef.current = payload.player;
      recoveryRef.current = {roomCode:payload.roomCode,sessionToken:payload.sessionToken};
      try { localStorage.setItem('motionparty:session', JSON.stringify(recoveryRef.current)); } catch {}
      try { const profile=localStorage.getItem('motionparty:profile'); if(profile) socket.emit('player:profile',sanitizeProfile(JSON.parse(profile))); } catch {}
      if(payload.sessionRoster)setSessionRoster(payload.sessionRoster);
      setRoomCode(payload.roomCode);
      setConnectionState(payload.recovered ? 'recovered' : 'connected');
      startTransition(() => {
        setJoinedPlayer(payload.player);
        if (payload.hostPlayerId !== undefined) setHostPlayerId(payload.hostPlayerId);
        if (payload.activeGame !== undefined) setActiveGame(payload.activeGame);
        if (payload.sessionScores) setSessionScores(payload.sessionScores);
        if (payload.transmissionMode) setSessionTransmissionMode(payload.transmissionMode);
      });
      setIsJoining(false);
      setErrorMessage('');
    });

    socket.on('player:profile_updated', ({player}:{player:PlayerData})=>{
      if(player.id===joinedPlayerRef.current?.id) {joinedPlayerRef.current=player;setJoinedPlayer(player);}
    });
    socket.on('player:error', ({ message, code }: { message: string; code?: string }) => {
      if (code !== 'DUPLICATE_TAB') {
        recoveryRef.current = null;
        try { localStorage.removeItem('motionparty:session'); } catch {}
      }
      joinedPlayerRef.current = null; setJoinedPlayer(null);
      setConnectionState(code === 'DUPLICATE_TAB' ? 'duplicate' : 'room-expired');
      setErrorMessage(message);
      setIsJoining(false);
    });

    // Authoritative 20Hz World Snapshot from TV Host
    socket.on('world:state', (packet: WorldStatePacket) => {
      if (packet.activeGame === 'DRIFT_GP' && (packet.selectedTrackId !== trackSessionRef.current.selectedTrackId || packet.trackRevision !== trackSessionRef.current.trackRevision)) return;
      if(packet.activeGame==='BASS_DERBY'&&packet.fishingState?.revision!==derbySessionRef.current.derbyRevision)return;
      if(packet.activeGame==='SUMO_ISLAND'&&(packet.sumoState?.mapId!==sumoSessionRef.current.selectedSumoMapId||packet.sumoState?.revision!==sumoSessionRef.current.sumoRevision))return;
      worldStateRef.current = packet;
      const events=feedbackDetector.current.sample(packet,joinedPlayerRef.current?.id??'');
      if(events.length && !tutorialRef.current && performance.now()-feedbackLast.current>250){
        const event=events[events.length-1];feedbackLast.current=performance.now();setFeedback(event);
        clearTimeout(feedbackTimer.current);feedbackTimer.current=setTimeout(()=>setFeedback(null),1500);
        const sounds={charge:()=>soundEngine?.playReelTick(),boost:()=>soundEngine?.playBoostSound(),impact:()=>soundEngine?.playBumpSound(),pulse:()=>soundEngine?.playShockwaveBurst(),warn:()=>soundEngine?.playAlertBeep(),win:()=>soundEngine?.playPodiumFanfare(),cast:()=>soundEngine?.playCastWhoosh(),snap:()=>soundEngine?.playLineSnap(),hook:()=>soundEngine?.playSweetSpotLock()};
        sounds[event.sound]();
        if(!prefersReducedMotion())navigator.vibrate?.(event.sound==='impact'?[30,25,30]:25);
      }

      // Refresh discrete fishing stages, Sumo cooldowns and HUD at 10Hz.
      // Mesh transforms continue independently in the R3F frame loop.
      const uiNow = performance.now();
      if ((packet.sumoState || packet.fishingState) && uiNow - lastWorldUiRef.current >= 100) {
        lastWorldUiRef.current = uiNow;
        setWorldUiRevision((revision) => revision + 1);
      }

      // Haptic vibration & acoustic rumble pulse immediately when fish strikes bobber
      if (packet.fishingState && joinedPlayerRef.current) {
        const curAngler = packet.fishingState.anglers[joinedPlayerRef.current!.id];
        if (curAngler) {
          if((curAngler.nibbleSerial??0)>lastNibbleRef.current){navigator.vibrate?.(25);soundEngine?.playReelTick();}lastNibbleRef.current=curAngler.nibbleSerial??0;
          if(curAngler.surgeWarning&&!lastSurgeRef.current){navigator.vibrate?.([45,35,45]);soundEngine?.playTactileThump('medium');}lastSurgeRef.current=!!curAngler.surgeWarning;
          if (curAngler.state === 'BITE' && prevAnglerStateRef.current !== 'BITE') {
            soundEngine?.playBiteAlarm();
            soundEngine?.playTactileThump('heavy');
            setScreenShake(!prefersReducedMotion());
            clearTimeout(shakeTimer.current);shakeTimer.current=setTimeout(() => setScreenShake(false), 550);
            if (typeof navigator !== 'undefined' && navigator.vibrate) {
              navigator.vibrate([140, 70, 140]);
            }
          } else if (curAngler.state === 'CAUGHT' && prevAnglerStateRef.current !== 'CAUGHT') {
            soundEngine?.playCatchFanfare();
            soundEngine?.playTactileThump('medium');
            if (typeof navigator !== 'undefined' && navigator.vibrate) {
              navigator.vibrate([100, 50, 100, 50, 250]);
            }
          }

          // Line tension warning pulse when surging into danger zone (>= 0.85)
          if (curAngler.state === 'REELING' && curAngler.tension >= 0.85) {
            const now = Date.now();
            if (now - lastTensionHapticRef.current > 1200) {
              lastTensionHapticRef.current = now;
              soundEngine?.playTactileThump('light');
              if (typeof navigator !== 'undefined' && navigator.vibrate) {
                navigator.vibrate(40);
              }
            }
          }

          prevAnglerStateRef.current = curAngler.state;
        }
      }

      // Only trigger React state update when player IDs change (join/leave), never every frame
      if (Array.isArray(packet.players)) {
        const currentKeys = packet.players.map((p) => p.id+JSON.stringify(p.profile)+p.emoted+p.isParachuting+p.isHost+(p.id===joinedPlayerRef.current?.id && p.combat ? [p.combat.health,!!p.combat.shieldTime,!!p.combat.wreckTime].join('/'):'')).join(',');
        if (currentKeys !== playerKeysRef.current) {
          playerKeysRef.current = currentKeys;
          startTransition(() => {
            setConnectedPlayers(packet.players);
          });
        }
      }

      // Authoritative Game sync if server packet activeGame is set while client is not in that game
      if (packet.activeGame && activeGameRef.current !== packet.activeGame) {
        startTransition(() => {
          setActiveGame(packet.activeGame);
          setRaceStatus((prev) => ({ ...prev, raceState: 'lobby' }));
        });
      }

      // Authoritative Plaza reset if server packet activeGame is null while client is still in a game
      if (packet.activeGame === null && activeGameRef.current !== null) {
        resetToPlazaRef.current();
      }
    });

    // OS Cartridge Launcher
    socket.on('room:tutorial',setTutorial);
    socket.on('game:launched', ({ gameId }: { gameId: string }) => {
      startTransition(() => {
        setActiveGame(gameId);
        setRaceStatus((prev) => ({ ...prev, raceState: 'lobby' }));
      });
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate([100, 50, 150]);
      }
    });

    // OS Return to Plaza
    socket.on('game:return_plaza', ({ sessionScores: scores }: { sessionScores?: Record<string, number> }) => {
      resetToPlazaRef.current();
      if (scores) {
        startTransition(() => {
          setSessionScores(scores);
        });
      }
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate([80, 40, 80]);
      }
    });

    // Persistent Room Session Sync
    socket.on('room:session_update', (data: {
      hostPlayerId: string | null;
      activeGame: string | null;
      sessionRoster?:Record<string,PlayerData>;
      sessionScores: Record<string, number>;
      transmissionMode?: TransmissionMode;
    }) => {
      if (data.hostPlayerId !== undefined) setHostPlayerId(data.hostPlayerId);
      if (data.activeGame === null && activeGameRef.current !== null) {
        resetToPlazaRef.current();
      } else if (data.activeGame !== undefined) {
        startTransition(() => {
          setActiveGame(data.activeGame);
        });
      }
      if(data.sessionRoster)setSessionRoster(data.sessionRoster);
      if (data.sessionScores) {
        startTransition(() => {
          setSessionScores(data.sessionScores);
        });
      }
      if (data.transmissionMode) setSessionTransmissionMode(data.transmissionMode);
    });

    // Synced countdown trigger
    socket.on('race:countdown_start', () => {
      startTransition(() => {
        setRaceStatus((prev) => ({ ...prev, raceState: 'countdown' }));
      });
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(80);
      }
    });

    // Live race update from TV host
    socket.on('player:race_update', (status: PlayerRaceStatus) => {
      const prev = prevRaceStatusRef.current;
      if (
        !prev ||
        prev.raceState !== status.raceState ||
        prev.rank !== status.rank ||
        prev.lap !== status.lap ||
        prev.totalLaps !== status.totalLaps ||
        prev.finished !== status.finished ||
        prev.heldItem !== status.heldItem ||
        prev.isWrongWay !== status.isWrongWay ||
        prev.mercyTimer !== status.mercyTimer ||
        prev.countdownNumber !== status.countdownNumber
      ) {
        prevRaceStatusRef.current = status;
        startTransition(() => {
          setRaceStatus(status);
        });
      }

      if (status.countdownNumber !== undefined) {
        setCountdownDisplay(status.countdownNumber);
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          if (status.countdownNumber === 0) {
            navigator.vibrate([150, 50, 200]);
          } else {
            navigator.vibrate(70);
          }
        }
        if (status.countdownNumber === 0) {
          setTimeout(() => setCountdownDisplay(null), 1200);
        }
      } else {
        setCountdownDisplay(null);
      }

      if (status.isWrongWay && typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate([100, 50, 100]);
      }
    });

    // Race finished (podium)
    socket.on('race:finished', (payload?: { sessionScores?: Record<string, number> }) => {
      setRaceStatus((prev) => ({ ...prev, raceState: 'podium' }));
      if (payload?.sessionScores) setSessionScores(payload.sessionScores);
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate([100, 50, 100, 50, 250]);
      }
    });

    // Race reset to lobby
    socket.on('race:reset', () => {
      setRaceStatus({
        raceState: 'lobby',
        rank: 1,
        totalRacers: 1,
        lap: 1,
        totalLaps: TOTAL_LAPS,
        finished: false,
        finishTime: 0,
        countdownNumber: undefined,
        heldItem: null,
        mercyTimer: undefined,
        isWrongWay: false,
        isRecovering: false,
      });
      setCountdownDisplay(null);
    });

    // Fishing derby finished (podium)
    socket.on('derby:finished', (payload?: { sessionScores?: Record<string, number> }) => {
      setRaceStatus((prev) => ({ ...prev, raceState: 'podium' }));
      if (payload?.sessionScores) setSessionScores(payload.sessionScores);
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate([100, 50, 100, 50, 250]);
      }
    });

    // Fishing derby reset to lobby
    socket.on('derby:reset', () => {
      setRaceStatus((prev) => ({ ...prev, raceState: 'lobby' }));
    });

    // Sumo island finished (podium)
    socket.on('sumo:finished', (payload?: { sessionScores?: Record<string, number> }) => {
      setRaceStatus((prev) => ({ ...prev, raceState: 'podium' }));
      if (payload?.sessionScores) setSessionScores(payload.sessionScores);
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate([100, 50, 100, 50, 250]);
      }
    });

    // Sumo island reset to lobby
    socket.on('sumo:reset', () => {
      startTransition(() => {
        setRaceStatus((prev) => ({ ...prev, raceState: 'lobby' }));
      });
    });

    socket.on('disconnect', () => {
      setConnectionState('reconnecting');
      throttleRef.current=0; brakeRef.current=false; driftRef.current=0; touchSteerRef.current=0;
      plazaTouchX.current=0; plazaTouchZ.current=0; keysDownRef.current.clear(); firingRef.current=false;
      ramBoostRef.current=false; shockwaveRef.current=false; useItemRef.current=false;
      jumpRef.current=false; emoteRef.current=false; reelVelocityRef.current=0;
      castTriggerRef.current=false; yankTriggerRef.current=false; jigTriggerRef.current=false;
      chargingCastRef.current=false; setAutoGas(false);
    });

    return () => {
      clearTimeout(shakeTimer.current);clearTimeout(feedbackTimer.current);socket.removeAllListeners(); socket.disconnect();
    };
  }, []);

  // Trigger Item Activation in Kart
  const triggerItemUse = useCallback(() => {
    if(tutorialRef.current)return;
    useItemRef.current = true;
    if (socketRef.current?.connected) {
      socketRef.current.emit('player:use_item');
    }
    setRaceStatus((prev) => ({ ...prev, heldItem: null }));
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate([40, 20, 80]);
    }
  }, []);

  const updateProfile = (patch:Partial<PlayerProfile>) => {
    const player=joinedPlayerRef.current;if(!player)return;
    const profile=sanitizeProfile({...player.profile,...patch});
    joinedPlayerRef.current={...player,profile};setJoinedPlayer(joinedPlayerRef.current);
    try{localStorage.setItem('motionparty:profile',JSON.stringify(profile));}catch{}
    socketRef.current?.emit('player:profile',profile);
  };

  // Trigger Plaza Emote
  const triggerPlazaEmote = useCallback(() => {
    emoteRef.current = true;
    if (socketRef.current?.connected) {
      socketRef.current.emit('plaza:emote');
    }
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate([60, 40, 100]);
    }
  }, []);

  // Trigger Plaza Jump/Shove
  const triggerPlazaJump = useCallback(() => {
    jumpRef.current = true;
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(35);
    }
  }, []);

  // Trigger Fishing Cast (Bass Derby)
  const triggerFishingCast = useCallback((power?: number) => {
    if(tutorialRef.current)return;
    if (soundEngine && !soundEngine.active) soundEngine.init();
    const p = power !== undefined ? power : castPowerRef.current;
    castPowerRef.current = p;
    soundEngine?.playTactileThump('light');
    castTriggerRef.current = !socketRef.current?.connected;
    if (socketRef.current?.connected) {
      socketRef.current.emit('fishing:action', { action: 'cast', castPower: p, aim:smoothedSteerRef.current, id:++fishingActionId.current,revision:derbySessionRef.current.derbyRevision });
    }
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(45);
    }
  }, []);

  // Trigger Fishing Yank (Bass Derby)
  const triggerFishingYank = useCallback(() => {
    if(tutorialRef.current)return;
    if (soundEngine && !soundEngine.active) soundEngine.init();
    soundEngine?.playTactileThump('heavy');
    setScreenShake(!prefersReducedMotion());
    clearTimeout(shakeTimer.current);shakeTimer.current=setTimeout(() => setScreenShake(false), 350);
    yankTriggerRef.current = !socketRef.current?.connected;
    if (socketRef.current?.connected) {
      socketRef.current.emit('fishing:action', { action: 'yank',id:++fishingActionId.current,revision:derbySessionRef.current.derbyRevision });
    }
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate([80, 40, 100]);
    }
  }, []);

  // Trigger Fishing Reel (Bass Derby)
  const triggerFishingReel = useCallback((velocity: number = 0.8) => {
    if (soundEngine && !soundEngine.active) soundEngine.init();
    soundEngine?.playReelTick();
    soundEngine?.playTactileThump('light');
    reelVelocityRef.current = Math.min(1.0, velocity);
    reelWheelAngleRef.current += 35;
    if (reelSpoolElementRef.current) {
      reelSpoolElementRef.current.style.transform = `rotate(${reelWheelAngleRef.current}deg)`;
    }

    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(15);
    }
  }, []);

  // Trigger Fishing Jig / Attract (Bass Derby)
  const triggerFishingJig = useCallback(() => {
    if (soundEngine && !soundEngine.active) soundEngine.init();
    soundEngine?.playTactileThump('light');
    jigTriggerRef.current = !socketRef.current?.connected;
    if (socketRef.current?.connected) {
      socketRef.current.emit('fishing:action', { action: 'jig',id:++fishingActionId.current,revision:derbySessionRef.current.derbyRevision });
    }
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(35);
    }
  }, []);

  // Trigger Ram Boost in Sumo Island
  const triggerRamBoost = useCallback(() => {
    if (tutorialRef.current) return;
    ramBoostRef.current = true;
  }, []);

  // Trigger Shockwave in Sumo Island
  const triggerShockwave = useCallback(() => {
    if (tutorialRef.current) return;
    shockwaveRef.current = true;
  }, []);

  // Keyboard controls fallback for desktop testing
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (tutorialRef.current) return;
      keysDownRef.current.add(e.code);
      const curGame = activeGameRef.current;
      const curPlayer = joinedPlayerRef.current;

      if (e.code === 'KeyQ') {
        if (curGame === 'SUMO_ISLAND') {
          triggerShockwave();
        }
      }
      if (e.code === 'KeyE' || e.code === 'KeyF') {
        if (curGame === 'DRIFT_GP') {
          if(e.code==='KeyE') triggerItemUse();
        } else if (curGame === 'SUMO_ISLAND') {
          triggerShockwave();
        } else if (!curGame) {
          triggerPlazaEmote();
        }
      }
      if (e.code === 'Space') {
        if (!curGame) {
          triggerPlazaJump();
        } else if (curGame === 'SUMO_ISLAND') {
          triggerRamBoost();
        } else if (curGame === 'BASS_DERBY') {
          const localAngler = worldStateRef.current?.fishingState?.anglers[curPlayer?.id || ''];
          if (localAngler?.state === 'IDLE' && !e.repeat) {castPowerRef.current=0;chargingCastRef.current=true;}
          else if (localAngler?.state === 'BITE') triggerFishingYank();
          else if (localAngler?.state === 'REELING') triggerFishingReel(1.0);
        }
      }
      if (curGame === 'BASS_DERBY' && (e.code === 'KeyR' || e.code === 'ArrowUp')) {
        triggerFishingReel(1.0);
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      keysDownRef.current.delete(e.code);
      if(activeGameRef.current==='BASS_DERBY'){if(e.code==='Space'&&chargingCastRef.current){chargingCastRef.current=false;triggerFishingCast();}if(['Space','KeyR','ArrowUp'].includes(e.code))reelVelocityRef.current=0;}
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [triggerItemUse, triggerPlazaEmote, triggerPlazaJump, triggerFishingCast, triggerFishingYank, triggerFishingReel, triggerRamBoost]);

  // Dynamic flick recognition for Kart Items & Bass Derby Rod Motion
  const gravityBaselineRef = useRef<{ x: number; y: number; z: number }>({ x: 0, y: 9.8, z: 0 });
  const lastFlickTimeRef = useRef<number>(0);

  const handleDeviceMotion = useCallback((e: DeviceMotionEvent) => {
    motionCountRef.current += 1;
    const now = Date.now();
    if (now - lastFlickTimeRef.current < 650) return;

    let ax = 0;
    let ay = 0;
    let az = 0;

    const acc = e.acceleration;
    const hasLinear = acc && typeof acc.x === 'number' && acc.x !== null;

    if (hasLinear) {
      ax = acc.x || 0;
      ay = acc.y || 0;
      az = acc.z || 0;
    } else if (e.accelerationIncludingGravity) {
      const gx = e.accelerationIncludingGravity.x || 0;
      const gy = e.accelerationIncludingGravity.y || 0;
      const gz = e.accelerationIncludingGravity.z || 0;

      const alpha = 0.82;
      gravityBaselineRef.current.x = alpha * gravityBaselineRef.current.x + (1 - alpha) * gx;
      gravityBaselineRef.current.y = alpha * gravityBaselineRef.current.y + (1 - alpha) * gy;
      gravityBaselineRef.current.z = alpha * gravityBaselineRef.current.z + (1 - alpha) * gz;

      ax = gx - gravityBaselineRef.current.x;
      ay = gy - gravityBaselineRef.current.y;
      az = gz - gravityBaselineRef.current.z;
    } else {
      return;
    }

    const mag = Math.sqrt(ax * ax + ay * ay + az * az);

    // Responsive flick recognition threshold (6.5 m/s²)
    if (mag > 6.5) {
      const curGame = activeGameRef.current;
      const curPlayer = joinedPlayerRef.current;
      if (curGame === 'DRIFT_GP') {
        lastFlickTimeRef.current = now;
        triggerItemUse();
      } else if (curGame === 'BASS_DERBY') {
        const localAngler = worldStateRef.current?.fishingState?.anglers[curPlayer?.id || ''];
        if (!localAngler) return;

        // In IDLE: Forward whip or downward thrust casts the line
        if (localAngler.state === 'IDLE') {
          if (az < -3.5 || ay < -3.5 || mag > 7.5) {
            lastFlickTimeRef.current = now;
            if(chargingCastRef.current){chargingCastRef.current=false;triggerFishingCast();}
          }
        }
        // In BITE: Upward jerk or backward pull (pulling the rod) hooks the fish
        else if (localAngler.state === 'BITE') {
          if (ay > 3.5 || az > 3.5 || mag > 6.5) {
            lastFlickTimeRef.current = now;
            triggerFishingYank();
          }
        }
      }
    }
  }, [triggerItemUse, triggerFishingCast, triggerFishingYank]);

  // Clean device orientation motion listener (raw uncorrupted angles with Euler unwrapping)
  const handleDeviceOrientation = useCallback((e: DeviceOrientationEvent) => {
    if (typeof e.gamma === 'number' && e.gamma !== null) {
      let g = e.gamma;
      // Handle Euler angle wrapping around 90-degree pitch
      if (g > 90) g = 180 - g;
      else if (g < -90) g = -180 - g;
      currentGammaRef.current = g;

      // Auto-calibrate neutral tilt on first orientation packet
      if (!neutralCalibratedRef.current) {
        neutralCalibratedRef.current = true;
        if (Math.abs(g) < 15) {
          neutralGammaRef.current = g;
        } else {
          neutralGammaRef.current = 0;
        }
      }
    }
    if (typeof e.beta === 'number' && e.beta !== null) {
      currentBetaRef.current = e.beta;
    }
    orientationCountRef.current += 1;
  }, []);

  // Permanent sensor listener attachment (idempotent, never removes during gameplay)
  const attachSensorListeners = useCallback(() => {
    if (typeof window === 'undefined') return;
    window.removeEventListener('deviceorientation', handleDeviceOrientation);
    window.removeEventListener('devicemotion', handleDeviceMotion);

    window.addEventListener('deviceorientation', handleDeviceOrientation);
    window.addEventListener('devicemotion', handleDeviceMotion);
    sensorsAttachedRef.current = true;
    setMotionStatus('idle');
  }, [handleDeviceOrientation, handleDeviceMotion]);

  // Request iOS 13+ Motion & Orientation Permissions synchronously in direct user gesture
  const requestMotionPermissions = useCallback((): Promise<boolean> => {
    if(typeof DeviceOrientationEvent==='undefined'&&typeof DeviceMotionEvent==='undefined'){
      setMotionStatus('unsupported');return Promise.resolve(false);
    }
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      if (/iPhone|iPad|iPod/.test(navigator.userAgent)) {
        setMotionStatus('insecure_http');
        return Promise.resolve(false);
      }
    }

    let orientPromise: Promise<string> | null = null;
    let motionPromise: Promise<string> | null = null;

    if (
      typeof DeviceOrientationEvent !== 'undefined' &&
      typeof (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }).requestPermission === 'function'
    ) {
      try {
        orientPromise = (DeviceOrientationEvent as unknown as { requestPermission: () => Promise<string> }).requestPermission();
      } catch (err) {
        console.warn('DeviceOrientationEvent.requestPermission error:', err);
      }
    }

    if (
      typeof DeviceMotionEvent !== 'undefined' &&
      typeof (DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> }).requestPermission === 'function'
    ) {
      try {
        motionPromise = (DeviceMotionEvent as unknown as { requestPermission: () => Promise<string> }).requestPermission();
      } catch (err) {
        console.warn('DeviceMotionEvent.requestPermission error:', err);
      }
    }

    if (!orientPromise && !motionPromise) {
      attachSensorListeners();
      return Promise.resolve(true);
    }

    return Promise.all([
      orientPromise || Promise.resolve('granted'),
      motionPromise || Promise.resolve('granted'),
    ])
      .then(([oState, mState]) => {
        if (oState === 'granted' || mState === 'granted') {
          attachSensorListeners();
          return true;
        } else {
          window.removeEventListener('deviceorientation',handleDeviceOrientation);
          window.removeEventListener('devicemotion',handleDeviceMotion);
          orientationCountRef.current=0;currentGammaRef.current=0;sensorsAttachedRef.current=false;
          setMotionStatus('denied');
          return false;
        }
      })
      .catch((err) => {
        console.warn('Sensor permission error:', err);
        setMotionStatus('denied');return false;
      });
  }, [attachSensorListeners]);

  // Direct button trigger callable at any time while playing
  const requestMotionPermissionsDirect = useCallback(() => {
    requestMotionPermissions().then((granted) => {
      if (granted) {
        if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(50);
      }
      if (!granted) {
        setFeedback({label:'MOTION UNAVAILABLE · TOUCH CONTROLS READY',sound:'warn'});
        clearTimeout(feedbackTimer.current);feedbackTimer.current=setTimeout(()=>setFeedback(null),2500);
      }
    });
  }, [requestMotionPermissions, motionStatus]);

  // Auto-attach listeners on mount for non-iOS or desktop; unmount cleanup only
  useEffect(() => {
    if (
      typeof DeviceOrientationEvent !== 'undefined' &&
      typeof (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }).requestPermission !== 'function'
    ) {
      attachSensorListeners();
    }

    return () => {
      window.removeEventListener('deviceorientation', handleDeviceOrientation);
      window.removeEventListener('devicemotion', handleDeviceMotion);
      sensorsAttachedRef.current = false;
    };
  }, [attachSensorListeners, handleDeviceOrientation, handleDeviceMotion]);

  // Tap to Enable Motion & Join (Synchronous user gesture execution)
  const handleJoinWithMotion = () => {
    if (isJoining) return;
    if (!roomCode || roomCode.length < 4) {
      setErrorMessage('Please enter a 4-letter room code.');
      return;
    }

    setIsJoining(true);
    setErrorMessage('');

    // 1. Invoke permission requests synchronously in direct user gesture
    void requestMotionPermissions();
    void soundEngine?.enable().then(() => soundEngine?.playSnapSound());
    try {
      localStorage.setItem('motionparty:nickname',nickname.trim());
      localStorage.setItem('motionparty:profile',JSON.stringify(pairProfile));
    } catch {}
    neutralGammaRef.current = currentGammaRef.current || 0;
    socketRef.current?.emit('player:join', {
      roomCode:roomCode.toUpperCase(), nickname:nickname.trim().toUpperCase(), preferredColor, profile:pairProfile,
      ...(recoveryRef.current?.roomCode===roomCode.toUpperCase()?{sessionToken:recoveryRef.current.sessionToken}:{}),
    });
  };

  // Calibrate current tilt as zero baseline
  const handleRecenter = () => {
    neutralGammaRef.current = currentGammaRef.current || 0;
    neutralCalibratedRef.current = true;
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(30);
    }
  };

  // Toggle Auto-Gas in Kart
  const toggleAutoGas = () => {
    setAutoGas((prev) => !prev);
  };

  // Player clicks Play Again on phone
  const handlePlayAgain = () => {
    if (socketRef.current) {
      socketRef.current.emit('player:request_play_again');
    }
  };

  // Virtual Thumbpad Handlers for Plaza Avatar movement
  const handleThumbTouchMove = useCallback((clientX: number, clientY: number) => {
    if (!thumbpadContainerRef.current) return;
    const rect = thumbpadContainerRef.current.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const radius = rect.width / 2;

    const dx = clientX - centerX;
    const dy = clientY - centerY;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const clampedDist = Math.min(dist, radius);
    const angle = Math.atan2(dy, dx);

    const nx = (Math.cos(angle) * clampedDist) / radius;
    const ny = (Math.sin(angle) * clampedDist) / radius;

    plazaTouchX.current = nx;
    plazaTouchZ.current = ny;
    setPlazaThumbPos({ x: nx * (radius - 18), y: ny * (radius - 18) });
  }, []);

  const handleThumbEnd = useCallback(() => {
    plazaTouchX.current = 0;
    plazaTouchZ.current = 0;
    setPlazaThumbPos({ x: 0, y: 0 });
  }, []);

  // 60Hz Packet Streaming Loop
  useEffect(() => {
    if (!joinedPlayer) return;

    let animFrameId: number;

    let lastStreamTime = performance.now();
    const streamLoop = () => {
      if(activeGameRef.current==='TILT_GAUNTLET'||activeGameRef.current==='SMASH_COURT'){
        animFrameId=requestAnimationFrame(streamLoop);
        return;
      }
      const streamNow=performance.now();
      const streamDt=Math.min(0.1,(streamNow-lastStreamTime)/1000);lastStreamTime=streamNow;
      // 1. DRIFT GP KART & FISHING TILT INPUTS (Natural steering tilt polarity: tilt left -> negative, tilt right -> positive)
      const angleDelta = currentGammaRef.current - neutralGammaRef.current;
      const MAX_TILT_DEGREES = 24.0;
      const rawNormalized = Math.max(-1.0, Math.min(1.0, angleDelta / MAX_TILT_DEGREES));
      let targetSteer = 0;
      if (Math.abs(rawNormalized) >= 0.04) {
        // Progressive S-curve tilt response: gentle micro-corrections near deadzone, progressive smooth full lock
        const normAbs = Math.abs(rawNormalized);
        const curved = 0.6 * normAbs + 0.4 * Math.pow(normAbs, 2.0);
        targetSteer = Math.sign(rawNormalized) * curved;
      }

      if (touchSteerRef.current !== 0) {
        targetSteer = touchSteerRef.current;
      } else if (keysDownRef.current.has('ArrowLeft') || keysDownRef.current.has('KeyA')) {
        targetSteer = -1.0;
      } else if (keysDownRef.current.has('ArrowRight') || keysDownRef.current.has('KeyD')) {
        targetSteer = 1.0;
      }

      // Responsive fishing rod alignment (0.65), smooth progressive arcade damping for racing (0.28 turn-in, 0.35 return to center)
      let lerpRate = 0.65;
      if (activeGameRef.current !== 'BASS_DERBY') {
        lerpRate = Math.abs(targetSteer) > Math.abs(smoothedSteerRef.current) ? 0.28 : 0.35;
      }
      smoothedSteerRef.current += lerpRate * (targetSteer - smoothedSteerRef.current);

      const transMode = worldStateRef.current?.transmissionMode || sessionTransmissionMode;
      let targetThrottle = 0;
      if (activeGameRef.current === 'SUMO_ISLAND') {
        // GTA Sumo Car Throttle & Instant Hard Reverse
        if (brakeRef.current) {
          targetThrottle = -1.0;
        } else if (throttleRef.current > 0) {
          targetThrottle = 1.0;
        } else if (autoGasRef.current) {
          targetThrottle = 1.0;
        } else if (keysDownRef.current.has('ArrowUp') || keysDownRef.current.has('KeyW')) {
          targetThrottle = 1.0;
        } else if (keysDownRef.current.has('ArrowDown') || keysDownRef.current.has('KeyS')) {
          targetThrottle = -1.0;
        }
      } else {
        if (brakeRef.current) {
          targetThrottle = -0.7;
        } else if (transMode === 'auto') {
          targetThrottle = 1.0;
        } else {
          if (throttleRef.current > 0 || keysDownRef.current.has('ArrowUp') || keysDownRef.current.has('KeyW')) {
            targetThrottle = 1.0;
          } else if (keysDownRef.current.has('ArrowDown') || keysDownRef.current.has('KeyS')) {
            targetThrottle = -0.6;
          }
        }
      }

      let targetDrift = driftRef.current > 0;
      if (keysDownRef.current.has('Space') || keysDownRef.current.has('ShiftLeft')) {
        targetDrift = true;
      }

      const itemTrigger = useItemRef.current;
      useItemRef.current = false;

      // 2. PLAZA AVATAR INPUTS (Absolute Compass: Mario / Fall Guys Style)
      let targetMoveX = 0;
      let targetMoveZ = 0;

      if (!activeGameRef.current) {
        const jx = plazaTouchX.current;
        const jz = plazaTouchZ.current;
        const stickMag = Math.sqrt(jx * jx + jz * jz);

        if (stickMag > 0.08) {
          targetMoveX = jx;
          targetMoveZ = jz;
        }

        // Keyboard fallback for Plaza
        if (keysDownRef.current.has('KeyA') || keysDownRef.current.has('ArrowLeft')) targetMoveX = -1;
        if (keysDownRef.current.has('KeyD') || keysDownRef.current.has('ArrowRight')) targetMoveX = 1;
        if (keysDownRef.current.has('KeyW') || keysDownRef.current.has('ArrowUp')) targetMoveZ = -1;
        if (keysDownRef.current.has('KeyS') || keysDownRef.current.has('ArrowDown')) targetMoveZ = 1;
      }

      const jumpTrigger = jumpRef.current;
      jumpRef.current = false;

      const emoteTrigger = emoteRef.current;
      emoteRef.current = false;

      // 3. BASS DERBY FISHING INPUTS
      const castTrigger = castTriggerRef.current;
      castTriggerRef.current = false;

      const yankTrigger = yankTriggerRef.current;
      yankTriggerRef.current = false;

      const jigTrigger = jigTriggerRef.current;
      jigTriggerRef.current = false;

      const reelVel = reelVelocityRef.current;
      if(chargingCastRef.current)castPowerRef.current=Math.min(1,castPowerRef.current+streamDt*14/30);

      // Aim steer for casting trajectory
      const aimSteer = Math.round(smoothedSteerRef.current * 1000) / 1000;

      // Sumo Island Ram Boost & Shockwave
      const ramTrigger = ramBoostRef.current;
      ramBoostRef.current = false;

      const shockwaveTrigger = shockwaveRef.current;
      shockwaveRef.current = false;

      // Emit 60Hz input packet to server
      if (socketRef.current && socketRef.current.connected) {
        const packet: SensorInput = {
          steer: Math.round(smoothedSteerRef.current * 1000) / 1000,
          throttle: targetThrottle,
          drift: targetDrift,
          fire: activeGameRef.current==='DRIFT_GP' && (firingRef.current || keysDownRef.current.has('KeyF')),
          useItem: itemTrigger,
          moveX: Math.round(targetMoveX * 1000) / 1000,
          moveZ: Math.round(targetMoveZ * 1000) / 1000,
          jump: jumpTrigger,
          emote: emoteTrigger,
          castTrigger,
          castPower: activeGameRef.current === 'BASS_DERBY' ? castPowerRef.current : undefined,
          yankTrigger,
          jigTrigger,
          aimSteer,
          pullSteer: Math.round(smoothedSteerRef.current * 1000) / 1000,
          reelVelocity: Math.round(reelVel * 100) / 100,
          ramBoost: ramTrigger,
          shockwave: shockwaveTrigger,
        };
        socketRef.current.volatile.emit('sensor:update', tutorialRef.current ? {steer:0,throttle:0,drift:false,moveX:0,moveZ:0,reelVelocity:0} : packet);
      }

      // Throttle React state telemetry updates to ~10Hz (100ms) to prevent 60fps re-render overhead on phone
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (now - lastUiUpdateRef.current >= 95) {
        lastUiUpdateRef.current = now;

        // Deadband checks to prevent calling setState when values haven't changed meaningfully
        const nextSteer = smoothedSteerRef.current;
        if (Math.abs(nextSteer - prevSteerDisplayRef.current) >= 0.04) {
          prevSteerDisplayRef.current = nextSteer;
          setCurrentSteerDisplay(nextSteer);
        }

        if (prevIsDriftingRef.current !== targetDrift) {
          prevIsDriftingRef.current = targetDrift;
          setIsDriftingDisplay(targetDrift);
        }

        const nextIsGas = targetThrottle > 0.1;
        if (prevIsGasRef.current !== nextIsGas) {
          prevIsGasRef.current = nextIsGas;
          setIsGasDisplay(nextIsGas);
        }

        const roundedAngle = Math.round(angleDelta);
        if (Math.abs(roundedAngle - prevLiveTiltDegRef.current) >= 2) {
          prevLiveTiltDegRef.current = roundedAngle;
          setLiveTiltDeg(roundedAngle);
        }

        // Update drift charge tier for Neo-Arcade charge meter (Level 1 at 0.6s, Level 2 at 1.2s)
        let charge: 0 | 1 | 2 = 0;
        if (targetDrift && driftStartTimeRef.current > 0) {
          const elapsed = (Date.now() - driftStartTimeRef.current) / 1000;
          charge = elapsed >= 1.2 ? 2 : elapsed >= 0.6 ? 1 : 0;
        }
        if (prevDriftChargeRef.current !== charge) {
          prevDriftChargeRef.current = charge;
          setDriftChargeDisplay(charge);
        }

        if (orientationCountRef.current > 0 || Math.abs(currentGammaRef.current) > 0.1) {
          setMotionStatus((prev) => (prev === 'insecure_http' ? prev : 'active'));
        }
      }

      animFrameId = requestAnimationFrame(streamLoop);
    };

    animFrameId = requestAnimationFrame(streamLoop);
    return () => cancelAnimationFrame(animFrameId);
  }, [joinedPlayer]);

  // Touch handlers for DRIFT (Left Thumb)
  const handleDriftStart = (e: React.TouchEvent | React.MouseEvent) => {
    e.preventDefault();
    if ('blur' in e.currentTarget) {
      (e.currentTarget as HTMLElement).blur();
    }
    driftRef.current = 1;
    driftStartTimeRef.current = Date.now();
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(25);
    }
  };
  const handleDriftEnd = (e: React.TouchEvent | React.MouseEvent) => {
    e.preventDefault();
    if ('blur' in e.currentTarget) {
      (e.currentTarget as HTMLElement).blur();
    }
    const elapsed = driftStartTimeRef.current > 0 ? (Date.now() - driftStartTimeRef.current) / 1000 : 0;
    driftRef.current = 0;
    driftStartTimeRef.current = 0;
    setDriftChargeDisplay(0);
    // Haptic turbo release kick
    if (elapsed >= 0.6 && typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(elapsed >= 1.2 ? [40, 25, 75] : [25, 15, 45]);
    }
  };

  // Touch handlers for GAS (Right Thumb)
  const handleGasStart = (e: React.TouchEvent | React.MouseEvent) => {
    e.preventDefault();
    if ('blur' in e.currentTarget) {
      (e.currentTarget as HTMLElement).blur();
    }
    brakeRef.current = false;
    throttleRef.current = 1.0;
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(15);
    }
  };
  const handleGasEnd = (e: React.TouchEvent | React.MouseEvent) => {
    e.preventDefault();
    if ('blur' in e.currentTarget) {
      (e.currentTarget as HTMLElement).blur();
    }
    throttleRef.current = 0.0;
  };

  // Touch handlers for BRAKE/REVERSE
  const handleBrakeStart = (e: React.TouchEvent | React.MouseEvent) => {
    e.preventDefault();
    if ('blur' in e.currentTarget) {
      (e.currentTarget as HTMLElement).blur();
    }
    brakeRef.current = true;
    throttleRef.current = -0.6;
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(20);
    }
  };
  const handleBrakeEnd = (e: React.TouchEvent | React.MouseEvent) => {
    e.preventDefault();
    if ('blur' in e.currentTarget) {
      (e.currentTarget as HTMLElement).blur();
    }
    brakeRef.current = false;
    throttleRef.current = 0.0;
  };

  // 1. Join / Lobby View (Before entering controller)
  useEffect(() => {
    const release = () => {
      throttleRef.current = 0; brakeRef.current = false; driftRef.current = 0;
      touchSteerRef.current = 0; lookBackRef.current = false;
      plazaTouchX.current = 0; plazaTouchZ.current = 0;
      keysDownRef.current.clear(); firingRef.current=false;
    };
    const hidden = () => { if (document.hidden) release(); };
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', hidden);
    return () => { release(); window.removeEventListener('blur', release); document.removeEventListener('visibilitychange', hidden); };
  }, []);

  if (!joinedPlayer) {
    return (
      <main data-connection={connectionState} className="remote-join min-h-[100dvh] w-full bg-canvas flex flex-col items-center justify-center p-6 select-none font-display">
        <form className="controller-ticket" onSubmit={event => { event.preventDefault(); handleJoinWithMotion(); }}>
          <header className="ticket-header"><ConsoleBrand /><span className="pair-led"><ArcadeIcon name="wifi" size={15}/> GAMEPAD</span></header>
          <div className="ticket-hero">
            <h1>Pair your pad<span>.</span></h1>
            <p>Enter the room code shown on your TV.</p>
          </div>
          <div className="ticket-fields">
          <div className="mb-4">
            <label htmlFor="join-room" className="font-mono text-xs uppercase font-bold text-neutral-600 mb-2 block tracking-wider">
              Room code
            </label>
            <div className="room-entry"><div aria-hidden="true" className="room-cells">{Array.from({length:4},(_,i)=><b key={i}>{roomCode[i] || '·'}</b>)}</div>
            <input
              type="text"
              id="join-room" autoCapitalize="characters" spellCheck={false} maxLength={4}
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z2-9]/g,'').slice(0, 4))}
              placeholder="XXXX"
              className="w-full text-center font-mono font-extrabold text-4xl tracking-widest py-2.5 border-[3px] border-black bg-white shadow-brutal-sm focus:outline-none focus:ring-4 focus:ring-arcade-cyan uppercase"
            /></div>
          </div>

          <div className="mb-5">
            <label htmlFor="join-name" className="font-mono text-xs uppercase font-bold text-neutral-600 mb-2 block tracking-wider">
              Nickname <span className="field-note">Optional · 10 characters</span>
            </label>
            <input
              type="text"
              id="join-name" autoComplete="nickname" maxLength={10}
              value={nickname}
              onChange={(e) => setNickname(e.target.value.toUpperCase().replace(/[^A-Z0-9 _-]/g, '').slice(0, 10))}
              placeholder="E.g. Turbo"
              className="w-full text-center font-mono font-extrabold text-xl tracking-wider py-2.5 border-[3px] border-black bg-white shadow-brutal-sm focus:outline-none focus:ring-4 focus:ring-arcade-yellow uppercase"
            />
          </div>

          <fieldset className="pair-options"><legend>Team color</legend><div className="pair-swatches">{PLAYER_PALETTE.map(entry =>
            <button key={entry.color} type="button" aria-label={entry.colorName} aria-pressed={preferredColor===entry.color} style={{background:entry.color}}
              onClick={()=>{setPreferredColor(entry.color);try {localStorage.setItem('motionparty:color',entry.color);} catch {}}}>{preferredColor===entry.color?'✓':''}</button>
          )}</div></fieldset>
          <fieldset className="pair-options"><legend>Avatar</legend><div className="pair-styles">{AVATAR_STYLES.map((style,avatar)=>
            <button key={style} type="button" aria-pressed={pairProfile.avatar===avatar} onClick={()=>setPairProfile({...pairProfile,avatar})}>{style}</button>
          )}</div></fieldset>
          {errorMessage && (
            <div className="mb-4 bg-arcade-pink/15 border-2 border-black p-3 flex items-center gap-2">
              <ArcadeIcon name="warning" size={24} className="w-5 h-5 text-arcade-pink shrink-0" />
              <p className="font-mono text-xs font-bold text-black">{errorMessage}</p>
            </div>
          )}

          {typeof window !== 'undefined' && !window.isSecureContext && /iPhone|iPad|iPod/.test(navigator.userAgent) && (
            <div className="mb-4 bg-arcade-yellow/20 border-2 border-black p-3 flex items-start gap-2">
              <ArcadeIcon name="warning" size={24} className="w-5 h-5 text-arcade-pink shrink-0 mt-0.5" />
              <div className="font-mono text-[11px] text-black leading-tight">
                <span className="font-bold uppercase block mb-0.5">iOS Safari Notice</span>
                iOS blocks motion sensors on plain HTTP. Connect via the HTTPS tunnel for gyro tilt, or use on-screen touch buttons!
              </div>
            </div>
          )}

          <button
            type="submit"
            onPointerDown={event=>{if(event.isPrimary && event.button===0){event.preventDefault();handleJoinWithMotion();}}}
            onClick={event=>{if(event.detail>0)event.preventDefault();}}
            disabled={isJoining}
            className="w-full btn-arcade bg-arcade-orange text-black border-[3px] border-black shadow-brutal py-4 px-6 font-extrabold text-lg tracking-wider uppercase flex items-center justify-center gap-3 active:bg-orange-600 disabled:opacity-50 mb-4"
          >
            <ArcadeIcon name="gamepad" size={24} className="w-6 h-6" />
            <span>{isJoining ? 'CONNECTING...' : 'PAIR CONTROLLER'}</span>
          </button>

          </div>
          <p role="status" className="ticket-status"><ArcadeIcon name="radio" size={16} />{connectionState==='recovering'?'RECOVERING YOUR CONTROLLER…':connectionState==='reconnecting'?'CONNECTING TO CONSOLE…':connectionState==='duplicate'?'CONTROLLER ALREADY OPEN':connectionState==='room-expired'?'REJOIN WITH THE TV ROOM CODE':connectionState==='connecting'?'CONNECTING TO CONSOLE…':'CONSOLE CONNECTION READY'}</p>
        </form>
      </main>
    );
  }

  const isHost = joinedPlayer.id === hostPlayerId;
  const userScore = sessionScores[joinedPlayer.id] || 0;
  const wheelRotationDeg = currentSteerDisplay * 45;
  const rankOrdinal =
    raceStatus.rank === 1
      ? '1ST'
      : raceStatus.rank === 2
      ? '2ND'
      : raceStatus.rank === 3
      ? '3RD'
      : `${raceStatus.rank}TH`;

  return (
    <ContentModeContext.Provider value={contentMode}><div data-content-mode={contentMode}
      className={`remote-shell fixed inset-0 w-screen h-[100dvh] overflow-hidden bg-canvas mobile-no-select flex flex-col font-display select-none transition-transform duration-75 ${
        screenShake ? 'haptic-shake ring-8 ring-arcade-yellow ring-inset' : ''
      }`}
    >
      {gate && !gate.allReady && learner?.ready && <TutorialLobby state={gate} roomCode={roomCode} onExit={isHost?()=>socketRef.current?.emit('host:return_plaza'):undefined}/>}
      {activeGame && ((gate && learner && !learner.ready) || ['DRIFT_GP','BASS_DERBY','SUMO_ISLAND'].includes(activeGame)) && <ControllerTutorial key={gate?.revision??activeGame} gameId={activeGame} requiredStep={learner && !learner.ready?learner.step:undefined} onAdvance={()=>gate && learner && socketRef.current?.emit('tutorial:advance',{revision:gate.revision,step:learner.step})} open={tutorialOpen || !!(learner && !learner.ready)} onClose={()=>setTutorialOpen(false)} onOpen={()=>setTutorialOpen(true)} onCalibrate={handleRecenter} steer={currentSteerDisplay} motionStatus={motionStatus}/>}
      {activeGame&&raceStatus.raceState==='podium'&&<div className="absolute top-20 inset-x-3 z-[70]"><CartridgeIdentity gameId={activeGame} victory compact/></div>}
      {!activeGame && <button className="absolute right-2 top-12 z-[99] bg-[#FFFDF7] border-2 border-black px-2 py-1 text-xs font-black" onClick={()=>setShowProfile(true)}>MY AVATAR</button>}
      {showProfile && <section role="dialog" aria-label="Personalize controller" className="absolute inset-3 z-[150] overflow-auto bg-[#FFFDF7] border-4 border-black p-4">
        <h2 className="text-xl font-black">YOUR PLAZA STYLE</h2><p className="text-xs my-2">Available to everyone. Saved on this device.</p>
        <div className="grid grid-cols-2 gap-2">{AVATAR_STYLES.map((name,i)=><button key={name} aria-pressed={joinedPlayer.profile?.avatar===i} className="border-[3px] border-black p-3 font-bold aria-pressed:bg-[#FFD600]" onClick={()=>{updateProfile({avatar:i});}}>{name}</button>)}</div>
        <h3 className="font-black mt-4 mb-2">CELEBRATION</h3><div className="flex gap-2">{CELEBRATIONS.map(name=><button key={name} aria-pressed={(joinedPlayer.profile?.celebration??'SPIN')===name} className="border-2 border-black p-2 aria-pressed:bg-[#00C2FF]" onClick={()=>{updateProfile({celebration:name});triggerPlazaEmote();}}>{name}</button>)}</div>
        <p className="my-4 font-mono"><ArcadeIcon name="trophy" size={18}/> {sessionScores[joinedPlayer.id]??0} SESSION POINTS</p>
        <button className="border-2 border-black bg-[#00E676] p-3 font-black" onClick={()=>setShowProfile(false)}>BACK TO PLAZA</button>
        <button className="block mt-4 underline text-xs" onClick={()=>{setShowProfile(false);socketRef.current?.emit('player:leave');}}>LEAVE ROOM</button>
      </section>}
      {connectionState === 'reconnecting' || connectionState === 'recovering' ? <div role="status" className="absolute inset-0 z-[200] bg-[#FFFDF7] flex flex-col items-center justify-center p-8 text-center"><ArcadeIcon name="wifi" size={40}/><h2 className="text-2xl font-black">RECONNECTING</h2><p>Your place and crown are held for 30 seconds. Keep this tab open.</p></div> : null}
      {connectionState === 'recovered' && <div role="status" className="absolute top-10 left-2 z-[100] bg-[#00E676] border-2 border-black text-xs px-2" onClick={()=>setConnectionState('connected')}>CONTROLLER RECOVERED · TAP TO DISMISS</div>}
      {activeGame === 'DRIFT_GP' && (raceStatus.raceState === 'lobby' || trackSession.trackLoading) && <TrackLobby session={trackSession} canChoose={isHost} compact={true} playerId={joinedPlayer.id} onReady={ready=>{if(ready)handleRecenter();socketRef.current?.emit('race:driver_ready',{ready,revision:trackRevision});}} onSelect={trackId => socketRef.current?.emit('host:select_track', { trackId })} onStart={() => socketRef.current?.emit('host:start_race')} onExit={() => socketRef.current?.emit('host:return_plaza')} />}
      {activeGame === 'DRIFT_GP' && raceStatus.raceState === 'podium' && isHost && <div className="absolute z-[90] bottom-4 inset-x-2 grid grid-cols-3 gap-2 text-xs bg-[#FFFDF7] border-4 border-black p-3 shadow-[4px_4px_0_#000]">
        <button className="font-black bg-[#00E676] border-2 border-black p-2" onClick={() => socketRef.current?.emit('host:replay_race')}>REPLAY</button>
        <button className="font-black bg-[#FFD600] border-2 border-black p-2" onClick={() => socketRef.current?.emit('host:reset_race')}>CHANGE TRACK</button>
        <button className="font-black border-2 border-black p-2" onClick={() => socketRef.current?.emit('host:return_plaza')}>PLAZA</button>
      </div>}
      {activeGame==='BASS_DERBY' && derbySession.derbyPhase==='lobby' && <FishingLobby session={derbySession} host={isHost} onDuration={duration=>socketRef.current?.emit('host:set_derby_duration',{duration})} onStart={()=>socketRef.current?.emit('host:start_derby')} onExit={()=>socketRef.current?.emit('host:return_plaza')}/>}
      {activeGame==='SUMO_ISLAND' && (sumoSession.sumoPhase==='lobby'||sumoSession.sumoLoading) && <SumoLobby session={sumoSession} host={isHost} compact={true} onSelect={mapId=>socketRef.current?.emit('host:select_sumo_map',{mapId})} onStart={()=>socketRef.current?.emit('host:start_sumo')} onExit={()=>socketRef.current?.emit('host:return_plaza')}/>}
      {activeGame==='SUMO_ISLAND' && sumoSession.sumoPhase==='podium' && isHost && <div className="absolute z-[90] bottom-4 inset-x-2 grid grid-cols-3 gap-2 text-xs bg-[#FFFDF7] border-4 border-black p-3">
        <button className="bg-[#00E676] p-2 font-black border-2 border-black" onClick={()=>socketRef.current?.emit('host:start_sumo')}>REPLAY</button>
        <button className="bg-[#FFD600] p-2 font-black border-2 border-black" onClick={()=>socketRef.current?.emit('host:reset_sumo')}>CHANGE MAP</button>
        <button className="p-2 border-2 border-black" onClick={()=>socketRef.current?.emit('host:return_plaza')}>PLAZA</button>
      </div>}
      <style jsx global>{`
        @keyframes hapticShake {
          0%, 100% { transform: translate(0, 0); }
          15% { transform: translate(-5px, 3px) rotate(-0.5deg); }
          30% { transform: translate(5px, -3px) rotate(0.5deg); }
          45% { transform: translate(-3px, 2px); }
          60% { transform: translate(3px, -2px); }
          75% { transform: translate(-1px, 1px); }
          90% { transform: translate(1px, -1px); }
        }
        .haptic-shake {
          animation: hapticShake 0.45s ease-in-out;
        }
      `}</style>
      {/* =========================================================================
          TOP HALF (45vh): PERSONAL 60FPS 3D POV VIEWPORT (Nintendo DS Style)
         ========================================================================= */}
      <div className="remote-screen w-full shrink-0 relative overflow-hidden bg-[#74C660]">
        <Suspense
          fallback={
            <div className="w-full h-full flex flex-col items-center justify-center font-mono font-bold text-xs text-black/60 bg-[#74C660]">
              <div className="w-6 h-6 border-3 border-black border-t-transparent rounded-full animate-spin mb-2" />
              <span>SYNCHRONIZING 3D POV...</span>
            </div>
          }
        >
          <MobilePovCanvas smashSession={smashSession} tiltSession={tiltSession} key={connectionEpoch} archerySession={archerySession} archeryPreviewRef={archeryPreviewRef} bowlingSession={bowlingSession} bowlingPreviewRef={bowlingPreviewRef}
            sumoSession={sumoSession}
            onSumoReady={()=>socketRef.current?.emit('sumo:scene_ready',{mapId:sumoSession.selectedSumoMapId,revision:sumoSession.sumoRevision})}
            onSumoFailure={()=>socketRef.current?.emit('sumo:scene_ready',{mapId:sumoSession.selectedSumoMapId,revision:sumoSession.sumoRevision,failed:true})}
            trackId={selectedTrackId}
            trackRevision={trackRevision}
            onTrackReady={() => socketRef.current?.emit('race:scene_ready', { trackId: selectedTrackId, revision: trackRevision })}
            onTrackFailure={() => socketRef.current?.emit('race:scene_ready', { trackId: selectedTrackId, revision: trackRevision, failed: true })}
            localPlayerId={joinedPlayer.id}
            localPlayer={joinedPlayer}
            isHost={isHost}
            activeGame={activeGame}
            worldStateRef={worldStateRef}
            connectedPlayers={connectedPlayers}
            raceStatus={raceStatus}
            localSteerRef={smoothedSteerRef}
            lookBackRef={lookBackRef}
          />
        </Suspense>

        {/* Synced 3 - 2 - 1 - GO! Countdown Banner on Phone */}
        {countdownDisplay !== null && (
          <div className="absolute inset-0 z-40 bg-black/40 backdrop-blur-sm flex items-center justify-center pointer-events-none">
            <div
              className={`font-mono font-extrabold text-7xl px-8 py-3 border-[5px] border-black shadow-brutal-lg animate-bounce ${
                countdownDisplay === 3
                  ? 'bg-arcade-orange text-white'
                  : countdownDisplay === 2
                  ? 'bg-arcade-yellow text-black'
                  : countdownDisplay === 1
                  ? 'bg-arcade-cyan text-black'
                  : 'bg-arcade-green text-black animate-pulse'
              }`}
            >
              {countdownDisplay === 0 ? 'GO!' : countdownDisplay}
            </div>
          </div>
        )}

        {/* Wrong-Way Alert Banner */}
        {raceStatus.isWrongWay && (
          <div className="absolute top-10 left-1/2 -translate-x-1/2 z-40 animate-bounce">
            <div className="bg-arcade-pink text-white border-[3px] border-black shadow-brutal px-4 py-1.5 flex items-center gap-1.5">
              <ArcadeIcon name="warning" size={24} className="w-5 h-5 animate-pulse" />
              <span className="font-mono font-extrabold text-xs tracking-wider uppercase">
                WRONG WAY! TURN AROUND
              </span>
            </div>
          </div>
        )}

        {/* Stuck / Auto-Recovery Alert Banner */}
        {raceStatus.isRecovering && (
          <div className="absolute top-10 left-1/2 -translate-x-1/2 z-40 animate-pulse">
            <div className="bg-arcade-yellow text-black border-[3px] border-black shadow-brutal px-4 py-1.5 flex items-center gap-1.5">
              <ArcadeIcon name="recovery" size={24} className="w-5 h-5 animate-spin" />
              <span className="font-mono font-extrabold text-xs tracking-wider uppercase">
                RECOVERING TO TRACK...
              </span>
            </div>
          </div>
        )}

        {/* 10-Second Finish Mercy Countdown Alert */}
        {raceStatus.mercyTimer !== undefined && raceStatus.mercyTimer > 0 && !raceStatus.finished && (
          <div className="absolute top-10 left-1/2 -translate-x-1/2 z-30 animate-pulse">
            <div className="bg-arcade-orange text-white border-[2.5px] border-black shadow-brutal px-3.5 py-1 flex items-center gap-1.5">
              <ArcadeIcon name="trophy" size={24} className="w-4 h-4 text-white" />
              <span className="font-mono font-extrabold text-[11px] tracking-wider uppercase">
                1ST PLACE FINISHED! {raceStatus.mercyTimer}S LEFT
              </span>
            </div>
          </div>
        )}
      </div>

      {/* =========================================================================
          BOLD 4PX SOLID BLACK DIVIDER (Hinge)
         ========================================================================= */}
      <div className="remote-hinge" />

      {/* =========================================================================
          BOTTOM HALF (55vh): TACTILE NEO-ARCADE CONTROL DECK
         ========================================================================= */}
      <div className="remote-deck flex-1 w-full bg-canvas flex flex-col overflow-hidden relative">
        <div className="remote-toolbar" style={{ borderColor: activeGame ? GAME_CARTRIDGES[activeGame]?.themeColor : undefined }}>
          <div><span className="remote-status-dot" /><strong>{activeGame ? GAME_CARTRIDGES[activeGame]?.title : 'PLAZA'}</strong><small>{roomCode} {contentMode==='mature'?'· MATURE':''}</small></div>
          <div>{motionStatus !== 'active' && <button onClick={requestMotionPermissionsDirect} aria-label="Enable motion controls"><ArcadeIcon name="zap" size={16}/></button>}<button onClick={() => setShowStandingsSheet(true)} aria-label="Open standings"><ArcadeIcon name="trophy" size={16}/></button>{isHost && <button onClick={() => setShowHostMenu(true)} aria-label="Open host controls"><ArcadeIcon name="settings" size={16}/></button>}</div>
        </div>
        {/* ================= MODE A: PLAZA CONTROL DECK ================= */}
        {!activeGame && (
          <div className="remote-mode w-full min-h-0 flex-1 flex flex-col justify-between">
            {/* Split Bottom: Left Joystick, Right Action Buttons */}
            <div className="flex-1 flex items-center justify-around py-2">
              {/* Left-Thumb Virtual Analog Joystick */}
              <div className="flex flex-col items-center">
                <div
                  ref={thumbpadContainerRef}
                  onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); handleThumbTouchMove(e.clientX, e.clientY); }}
                  onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) handleThumbTouchMove(e.clientX, e.clientY); }}
                  onPointerUp={handleThumbEnd}
                  onPointerCancel={handleThumbEnd}
                  onLostPointerCapture={handleThumbEnd}
                  className="remote-joystick rounded-full border-[4px] border-black bg-white shadow-brutal-md flex items-center justify-center relative touch-none cursor-grab active:cursor-grabbing"
                >
                  <div className="absolute w-full h-[2px] bg-neutral-200 pointer-events-none" />
                  <div className="absolute h-full w-[2px] bg-neutral-200 pointer-events-none" />
                  <ArcadeIcon name="up" size={24} className="w-4 h-4 text-neutral-400 absolute top-2.5 pointer-events-none" />
                  <ArcadeIcon name="down" size={24} className="w-4 h-4 text-neutral-400 absolute bottom-2.5 pointer-events-none" />
                  <ArcadeIcon name="left" size={24} className="w-4 h-4 text-neutral-400 absolute left-2.5 pointer-events-none" />
                  <ArcadeIcon name="right" size={24} className="w-4 h-4 text-neutral-400 absolute right-2.5 pointer-events-none" />

                  {/* Movable Thumb Handle */}
                  <div
                    className="w-14 h-14 rounded-full border-[3px] border-black shadow-brutal-sm flex items-center justify-center pointer-events-none transition-transform duration-75 will-change-transform"
                    style={{
                      backgroundColor: joinedPlayer.color,
                      transform: `translate(${plazaThumbPos.x}px, ${plazaThumbPos.y}px)`,
                    }}
                  >
                    <div className="w-4 h-4 rounded-full bg-white border-2 border-black" />
                  </div>
                </div>
                <span className="font-mono text-[10px] font-extrabold text-neutral-600 uppercase mt-1.5 tracking-wider">
                  MOVE
                </span>
              </div>

              {/* Right-Thumb Tactile Action Buttons */}
              <div className="plaza-actions">
                {/* JUMP / SHOVE Button (Vibrant Cyan) */}
                <button
                  onClick={triggerPlazaJump}
                  onTouchStart={(e) => {
                    e.preventDefault();
                    triggerPlazaJump();
                  }}
                  className="btn-arcade bg-arcade-cyan text-black border-[4px] border-black shadow-brutal-md py-4 px-2 rounded-2xl flex flex-col items-center justify-center active:translate-x-[2px] active:translate-y-[2px] will-change-transform"
                >
                  <ArcadeIcon name="zap" size={24} className="w-7 h-7 fill-black" />
                  <span className="font-extrabold text-base uppercase tracking-wider whitespace-nowrap">
                    JUMP
                  </span>
                  <span className="font-mono text-[9px] font-bold opacity-80 whitespace-nowrap">
                    HOP & BUMP
                  </span>
                </button>

                {/* WAVE / EMOTE Button (Electric Yellow) */}
                <button
                  onClick={triggerPlazaEmote}
                  onTouchStart={(e) => {
                    e.preventDefault();
                    triggerPlazaEmote();
                  }}
                  className="btn-arcade bg-arcade-yellow text-black border-[4px] border-black shadow-brutal-md py-4 px-2 rounded-2xl flex flex-col items-center justify-center active:translate-x-[2px] active:translate-y-[2px] will-change-transform"
                >
                  <ArcadeIcon name="smile" size={24} className="w-7 h-7" />
                  <span className="font-extrabold text-base uppercase tracking-wider whitespace-nowrap">
                    EMOTE
                  </span>
                  <span className="font-mono text-[9px] font-bold opacity-80 whitespace-nowrap">
                    {joinedPlayer.profile?.celebration ?? 'SPIN'} CELEBRATION
                  </span>
                </button>
              </div>
            </div>

            {/* Crowned Host Cartridge Launcher / Non-Host Chill Banner */}
            {isHost ? (
              <div className="flex flex-col gap-1.5 p-2 bg-[#FFFDF7] border-2 border-black rounded-xl shadow-brutal-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-black uppercase text-black flex items-center gap-1">
                    <ArcadeIcon name="crown" /> GAME CARTRIDGES
                  </span>
                  <span className="font-mono text-[9px] text-neutral-500 font-bold">TAP TO LAUNCH</span>
                </div>
                <CartridgeTray compact onLaunch={gameId => socketRef.current?.emit('host:launch_game', { gameId })} />
              </div>
            ) : (
              <div className="text-center py-1.5 bg-[#FFFDF7] border-2 border-black rounded-xl shadow-brutal-xs">
                <span className="font-mono text-[11px] font-extrabold text-neutral-800">
                  <ArcadeIcon name="plaza" /> Relax in the Plaza while the host selects a game!
                </span>
              </div>
            )}
          </div>
        )}

        {activeGame==='SMASH_COURT' && smashSession && <SmashCourtDeck key={connectionEpoch+':'+smashSession.revision} session={smashSession} world={worldStateRef} id={joinedPlayer.id} host={isHost} socket={socketRef.current} enableMotion={requestMotionPermissionsDirect}/>}
        {activeGame==='TILT_GAUNTLET'&&tiltSession&&<TiltGauntletDeck key={connectionEpoch+':'+tiltSession.revision} session={tiltSession} world={worldStateRef} playerId={joinedPlayer.id} host={isHost} socket={socketRef.current} enableMotion={requestMotionPermissionsDirect}/>}
        {activeGame==='ARCHERY_GROVE'&&archerySession&&<ArcheryDeck key={connectionEpoch} session={archerySession} playerId={joinedPlayer.id} socket={socketRef.current} previewRef={archeryPreviewRef} host={isHost}/>}
        {activeGame==='BOWLING_CLUB'&&bowlingSession&&<BowlingDeck key={connectionEpoch} session={bowlingSession} playerId={joinedPlayer.id} socket={socketRef.current} previewRef={bowlingPreviewRef} host={isHost}/>}
        {/* Shared driving deck: identical thumb positions across both car games. */}
        {(activeGame === 'DRIFT_GP' || activeGame === 'SUMO_ISLAND') && (() => {
          const sumoKart = worldStateRef.current?.sumoState?.karts[joinedPlayer.id];
          const sumo = activeGame === 'SUMO_ISLAND';
          const ramCharge = sumoKart?.ramCharge ?? 1;
          return <RemoteDriveDeck key={connectionEpoch}
            mode={activeGame}  autoGasLocked={!sumo && !isHost} autoGas={sumo ? autoGas : (worldStateRef.current?.transmissionMode || sessionTransmissionMode) === 'auto'}
            onAutoGas={() => { if (sumo) setAutoGas((v) => !v); else if (isHost) socketRef.current?.emit('host:set_transmission_mode', { transmissionMode: sessionTransmissionMode === 'auto' ? 'manual' : 'auto' }); }}
            combat={worldStateRef.current?.players.find(p=>p.id===joinedPlayer.id)?.combat}
            onFire={held=>{firingRef.current=held;}}
            onGas={(held) => { throttleRef.current = held ? 1 : 0; }}
            onBrake={(held) => { brakeRef.current = held; }}
            onDrift={(held) => { driftRef.current = held ? 1 : 0; driftStartTimeRef.current = held ? Date.now() : 0; }}
            onSteer={(value) => { touchSteerRef.current = value; }}
            onLookBack={(held) => { lookBackRef.current = held; setIsLookingBackDisplay(held); }}
            onAction={sumo ? triggerRamBoost : triggerItemUse}
            actionLabel={sumo ? 'RAM' : (raceStatus.heldItem?.toUpperCase() || 'ITEM')}
            actionDetail={sumo ? (ramCharge >= 0.99 ? 'READY' : `${((1 - ramCharge) * 2.5).toFixed(1)}s`) : (raceStatus.heldItem ? 'TAP TO USE' : 'FIND A BOX')}
            actionReady={sumo ? ramCharge >= 0.99 : !!raceStatus.heldItem}
            onShockwave={triggerShockwave} shockReady={(sumoKart?.shockwaveCooldown ?? 0) <= 0.05}
            onCalibrate={handleRecenter} onEnableMotion={requestMotionPermissionsDirect}
            motionReady={motionStatus === 'active'} steer={currentSteerDisplay}
            eliminated={sumo && (!sumoKart || !sumoKart.isAlive)} spectator={sumo && !sumoKart}
          />;
        })()}

        {/* ================= MODE C: BASS DERBY FISHING DECK ================= */}
        {activeGame==='BASS_DERBY' && <FishingDeck angler={worldStateRef.current?.fishingState?.anglers[joinedPlayer?.id||'']} enabled={worldStateRef.current?.fishingState?.phase==='fishing' && !!worldStateRef.current?.fishingState?.anglers[joinedPlayer?.id||'']} power={castPowerRef} charging={chargingCastRef} onCast={()=>triggerFishingCast()} onJig={triggerFishingJig} onHook={triggerFishingYank} onReel={v=>{reelVelocityRef.current=v;}} onAim={v=>{touchSteerRef.current=v;smoothedSteerRef.current=v;}}/>}

        {/* Podium Celebration Modal on Phone */}
        {activeGame && raceStatus.raceState === 'podium' && (
          <div className="absolute inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-canvas border-[4px] border-black shadow-brutal-lg p-5 max-w-xs w-full flex flex-col items-center text-center animate-in zoom-in-95 duration-150">
              <ArcadeIcon name="trophy" size={24} className="w-10 h-10 text-arcade-yellow fill-arcade-yellow mb-1 animate-bounce" />
              <h2 className="font-extrabold text-2xl uppercase tracking-tight text-black mb-1">
                {activeGame === 'BASS_DERBY' ? 'DERBY FINISHED!' : activeGame === 'SUMO_ISLAND' ? 'SUMO DERBY OVER!' : 'RACE FINISHED!'}
              </h2>
              <div className="bg-arcade-yellow border-2 border-black font-mono font-extrabold text-xl py-1.5 px-4 shadow-brutal-sm mb-3">
                {activeGame === 'BASS_DERBY'
                  ? `SCORE: ${worldStateRef.current?.fishingState?.anglers[joinedPlayer?.id || '']?.score || 0} PTS!`
                  : activeGame === 'SUMO_ISLAND'
                  ? (worldStateRef.current?.sumoState?.winnerId === joinedPlayer?.id ? 'WINNER! LAST KART STANDING!' : `YOU FINISHED ${rankOrdinal}!`)
                  : `YOU FINISHED ${rankOrdinal}!`}
              </div>
              {activeGame === 'DRIFT_GP' && raceStatus.finishTime > 0 && (
                <span className="font-mono text-xs font-bold text-neutral-700 mb-4 block">
                  Finish Time: {raceStatus.finishTime}s
                </span>
              )}
              <button
                onClick={handlePlayAgain}
                className="btn-arcade bg-arcade-green text-black border-[3px] border-black shadow-brutal py-2.5 px-6 font-extrabold text-base tracking-wider uppercase flex items-center gap-2"
              >
                <ArcadeIcon name="recovery" size={24} className="w-5 h-5" />
                <span>PLAY AGAIN</span>
              </button>
            </div>
          </div>
        )}
        {/* Crowned Host Quick Menu Modal */}
        {showHostMenu && isHost && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-canvas border-[4px] border-black shadow-brutal-lg w-full max-w-xs p-4 animate-in fade-in zoom-in-95 duration-100">
              <div className="flex items-center justify-between border-b-2 border-black pb-2 mb-3">
                <span className="font-extrabold text-sm uppercase tracking-wider text-black flex items-center gap-1.5">
                  <ArcadeIcon name="crown" size={24} className="w-4 h-4 text-arcade-yellow fill-arcade-yellow" />
                  HOST QUICK MENU
                </span>
                <button
                  type="button"
                  onClick={() => setShowHostMenu(false)}
                  className="p-1 hover:bg-neutral-200 border border-black rounded-xs transition-colors bg-white font-mono font-bold text-xs"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-2.5">
                {!activeGame && <div className="launcher-remote">{(['open','left','up','right','close','down','select'] as const).map(command=>
                  <button key={command} onClick={()=>socketRef.current?.emit('launcher:input',command)}>{({open:'GAME LIBRARY',left:'◀',up:'▲',right:'▶',close:'CLOSE',down:'▼',select:'SELECT'})[command]}</button>
                )}</div>}
                <RoomModeSetting onChange={changeContentMode}/>
                {/* Restart Round */}
                <button
                  type="button"
                  onClick={() => {
                    soundEngine?.playTactileThump('medium');
                    if (activeGame === 'DRIFT_GP') {
                      socketRef.current?.emit('host:start_race');
                    } else if (activeGame === 'BASS_DERBY') {
                      socketRef.current?.emit('host:reset_derby');
                    } else if (activeGame === 'SUMO_ISLAND') {
                      socketRef.current?.emit('host:reset_sumo');
                    }
                    setShowHostMenu(false);
                  }}
                  disabled={!activeGame}
                  className="w-full btn-arcade bg-arcade-orange text-white border-[3px] border-black shadow-brutal-sm py-2.5 px-3 font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-2 disabled:opacity-40"
                >
                  <ArcadeIcon name="recovery" size={24} className="w-4 h-4" />
                  <span>RESTART ROUND</span>
                </button>

                {/* Toggle CPU Bots */}
                <button
                  type="button"
                  onClick={() => {
                    soundEngine?.playTactileThump('medium');
                    socketRef.current?.emit('host:toggle_bots');
                    setShowHostMenu(false);
                  }}
                  className="w-full btn-arcade bg-arcade-pink text-white border-[3px] border-black shadow-brutal-sm py-2.5 px-3 font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-2"
                >
                  <span><ArcadeIcon name="bot" /> TOGGLE CPU BOTS</span>
                </button>

                {/* Return to Plaza */}
                <button
                  type="button"
                  onClick={() => {
                    soundEngine?.playTactileThump('medium');
                    socketRef.current?.emit('host:return_plaza');
                    setShowHostMenu(false);
                  }}
                  disabled={!activeGame}
                  className="w-full btn-arcade bg-arcade-yellow text-black border-[3px] border-black shadow-brutal-sm py-2.5 px-3 font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-2 disabled:opacity-40"
                >
                  <span><ArcadeIcon name="home" /> RETURN TO PLAZA</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowHostMenu(false)}
                className="mt-3 w-full py-1.5 border-2 border-black bg-neutral-200 font-mono text-xs font-bold text-black uppercase"
              >
                CLOSE
              </button>
            </div>
          </div>
        )}

        {/* Quick Standings Slide-Over Sheet on Mobile */}
        {showStandingsSheet && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-canvas border-[4px] border-black shadow-brutal-lg w-full max-w-xs p-4 animate-in fade-in zoom-in-95 duration-100">
              <div className="flex items-center justify-between border-b-2 border-black pb-2 mb-3">
                <span className="font-extrabold text-sm uppercase tracking-wider text-black flex items-center gap-1.5">
                  <ArcadeIcon name="trophy" size={24} className="w-4 h-4 text-arcade-yellow fill-arcade-yellow" />
                  SESSION STANDINGS
                </span>
                <button
                  type="button"
                  onClick={() => setShowStandingsSheet(false)}
                  className="p-1 hover:bg-neutral-200 border border-black rounded-xs transition-colors bg-white font-mono font-bold text-xs"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-2 max-h-60 overflow-y-auto mb-3">
                {Object.entries(sessionScores)
                  .sort(([, a], [, b]) => b - a)
                  .map(([pid, pts], idx) => {
                    const isMe = pid === joinedPlayer?.id;
                    const isHost = pid === hostPlayerId;
                    const pName = sessionRoster[pid]?.name || connectedPlayers.find((p) => p.id === pid)?.nickname || (isMe ? joinedPlayer?.name : `P${idx + 1}`);
                    const pColor = sessionRoster[pid]?.color || connectedPlayers.find((p) => p.id === pid)?.color || (isMe ? joinedPlayer?.color : '#FFD600');

                    return (
                      <div
                        key={pid}
                        className={`flex items-center justify-between px-2.5 py-1.5 border-2 border-black ${
                          isMe ? 'bg-arcade-yellow/30 font-black' : 'bg-white'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-neutral-500">{idx + 1}.</span>
                          <div className="w-3.5 h-3.5 border border-black rounded-xs" style={{ backgroundColor: pColor }} />
                          <span className="font-mono text-xs font-extrabold truncate max-w-[120px] text-black">
                            {pName} {isMe && '(YOU)'}
                          </span>
                          {isHost && <ArcadeIcon name="crown" size={24} className="w-3 h-3 text-arcade-yellow fill-arcade-yellow" />}
                        </div>
                        <span className="bg-arcade-yellow px-1.5 py-0.5 border border-black font-mono text-[11px] font-black">
                          {pts} PTS
                        </span>
                      </div>
                    );
                  })}
              </div>

              <button
                type="button"
                onClick={() => setShowStandingsSheet(false)}
                className="w-full py-2 border-2 border-black bg-neutral-200 font-mono text-xs font-bold text-black uppercase"
              >
                CLOSE
              </button>
            </div>
          </div>
        )}
      </div>
    </div></ContentModeContext.Provider>
  );
}

export default function PlayPage() {
  return (
    <Suspense
      fallback={
        <div className="w-screen h-screen flex items-center justify-center font-mono font-bold bg-canvas">
          Loading controller...
        </div>
      }
    >
      <PlayController />
    </Suspense>
  );
}
