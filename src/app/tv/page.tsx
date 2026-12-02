'use client';
import type { TutorialState } from '@/lib/tutorial';
import { TutorialLobby } from '@/components/game/TutorialLobby';
import {ContentModeContext, RoomModeSetting} from '@/components/ui/RoomContentMode';
import type {ContentMode} from '@/lib/types';

import type { SmashSession,SmashAction,SmashCourtSnapshot } from '@/game/smash/types';
import { SmashCourtUI } from '@/components/game/smash/SmashCourtUI';
import type { TiltSession, TiltInput, TiltGauntletSnapshot } from '@/game/tilt/types';
import { TiltGauntletUI } from '@/components/game/tilt/TiltGauntletUI';
import type {ArcherySession,ArcheryAim} from '@/game/archery/types';
import {ArcheryPanel} from '@/components/game/archery/ArcheryUI';
import type {BowlingSession} from '@/game/bowling/types';
import {BowlingPanel} from '@/components/game/bowling/BowlingUI';
import { ArcadeIcon } from '@/components/ui/ArcadeIcon';
import type { DerbySession } from '@/lib/types';
import { FishingLobby } from '@/components/game/FishingLobby';

import { SumoLobby } from '@/components/game/SumoLobby';
import { SumoSession } from '@/lib/types';
import { TrackLobby } from '@/components/game/TrackLobby';
import { DriftSession } from '@/lib/types';
import React, { useEffect, useState, useRef, useMemo, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { io, Socket } from 'socket.io-client';
import { QRCodeSVG } from 'qrcode.react';
import {
  PlayerData,
  PlayerInputPacket,
  RaceState,
  RacePlayerRanking,
  SensorInput,
  WorldStatePacket,
  FishingDerbyState,
  SumoIslandState,
  CameraDirectorMode,
  TransmissionMode,
  TOTAL_LAPS,
} from '@/lib/types';
import { soundEngine } from '@/lib/sound';

import { ConsoleBootSplash } from '@/components/game/boot/ConsoleBootSplash';
import { TitleFlyoverOverlay } from '@/components/game/boot/TitleFlyoverOverlay';
import { ConsoleChannelGrid } from '@/components/ui/ConsoleChannelGrid';
import { ConsoleBrand, CartridgeTray } from '@/components/ui/ConsoleControls';
import { CartridgeIdentity } from '@/components/ui/CartridgeIdentity';
import { GAME_CARTRIDGES, roomCartridge } from '@/lib/games';
import { getTrack, getTrackSpline } from '@/game/drift/tracks';

// Dynamically import Canvas with SSR disabled for Three.js
const CanvasContainer = dynamic(
  () => import('@/components/game/CanvasContainer').then((mod) => mod.CanvasContainer),
  { ssr: false }
);

function CircuitRadarMap({
  trackId, rankings,
}: {
  trackId: string;
  rankings: RacePlayerRanking[];
  raceState: RaceState;
}) {
  const activeTrack = getTrack(trackId), activeTrackSpline = getTrackSpline(trackId);
function toSvgX(x: number) {
  const b = activeTrack.radarBounds;
  return 15 + ((x - b.minX) / (b.maxX - b.minX)) * 190;
}
function toSvgY(z: number) {
  const b = activeTrack.radarBounds;
  return 15 + ((z - b.minZ) / (b.maxZ - b.minZ)) * 130;
}

  const { pathD, arrows, finishLine } = useMemo(() => {
    const points = activeTrackSpline.getPoints(90);
    const d = points
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${toSvgX(p.x).toFixed(1)} ${toSvgY(p.z).toFixed(1)}`)
      .join(' ') + ' Z';

    // Strategic forward direction arrows along track path
    const uList = [0.08, 0.28, 0.52, 0.78];
    const mapArrows = uList.map((u) => {
      const p = activeTrackSpline.curve.getPointAt(u);
      const t = activeTrackSpline.curve.getTangentAt(u).normalize();
      const sx = toSvgX(p.x);
      const sy = toSvgY(p.z);
      const angleDeg = (Math.atan2(t.z, t.x) * 180) / Math.PI;
      return { sx, sy, angleDeg };
    });

    const startP = activeTrackSpline.curve.getPointAt(0.0); // Checkpoint 0 at Start / Finish line (19.04, -61.51)
    const sx = toSvgX(startP.x);
    const sy = toSvgY(startP.z);

    return {
      pathD: d,
      arrows: mapArrows,
      finishLine: {
        x1: sx.toFixed(1),
        y1: (sy - 8).toFixed(1),
        x2: sx.toFixed(1),
        y2: (sy + 8).toFixed(1),
      },
    };
  }, [trackId]);

  return (
    <div className="absolute bottom-6 right-6 z-20 bg-canvas border-[3.5px] border-black shadow-brutal-lg rounded-2xl p-3 flex flex-col items-center pointer-events-none">
      <div className="w-full flex items-center justify-between gap-3 mb-1.5 px-0.5">
        <span className="font-mono text-[11px] font-black uppercase tracking-wider text-black flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-arcade-green animate-ping" />
          CIRCUIT RADAR
        </span>
        <span className="font-mono text-[10px] font-bold text-black bg-arcade-yellow px-1.5 py-0.5 rounded border border-black">
          {TOTAL_LAPS} LAPS
        </span>
      </div>

      <svg width="190" height="145" viewBox="0 0 220 160" className="overflow-visible">
        {/* Outer dark asphalt road outline */}
        <path
          d={pathD}
          fill="none"
          stroke="#2B2D42"
          strokeWidth="20"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Inner road surface */}
        <path
          d={pathD}
          fill="none"
          stroke="#474A68"
          strokeWidth="14"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Dashed Yellow Centerline */}
        <path
          d={pathD}
          fill="none"
          stroke="#FFD600"
          strokeWidth="2.5"
          strokeDasharray="4,4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Start / Finish Checkered Bar */}
        <line
          x1={finishLine.x1}
          y1={finishLine.y1}
          x2={finishLine.x2}
          y2={finishLine.y2}
          stroke="#FFFFFF"
          strokeWidth="5"
          strokeDasharray="2.5,2.5"
        />
        <line
          x1={finishLine.x1}
          y1={finishLine.y1}
          x2={finishLine.x2}
          y2={finishLine.y2}
          stroke="#000000"
          strokeWidth="1.5"
        />

        {/* Directional Flow Chevrons */}
        {arrows.map((a, idx) => (
          <polygon
            key={idx}
            points="-3.5,-3.5 4.5,0 -3.5,3.5"
            fill="#FFFFFF"
            stroke="#000000"
            strokeWidth="1"
            transform={`translate(${a.sx}, ${a.sy}) rotate(${a.angleDeg})`}
          />
        ))}

        {/* Live Racer Position Blips */}
        {rankings.map((r) => {
          if (r.x === undefined || r.z === undefined) return null;
          const rx = toSvgX(r.x);
          const ry = toSvgY(r.z);
          return (
            <g key={r.playerId} transform={`translate(${rx}, ${ry})`}>
              <circle r="7.5" fill={r.color} stroke="#000000" strokeWidth="2.2" />
              <text
                y="2.6"
                textAnchor="middle"
                fill="#000000"
                fontSize="7.5"
                fontWeight="900"
                fontFamily="monospace"
              >
                {r.playerNumber}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function formatRaceTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const centis = Math.floor((seconds % 1) * 100);
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${centis.toString().padStart(2, '0')}`;
}

function CombatAwards({results}:{results:RacePlayerRanking[]}) {
  const high=Math.max(0,...results.map(row=>row.wrecks??0));
  if (!high) return null;
  const leaders=results.filter(row=>row.wrecks===high).map(row=>row.name).join(' & ');
  let rivalry='', count=0;
  for(const [index,a] of results.entries()) for(const b of results.slice(index+1)) {
    const total=(a.defeats?.[b.playerId]??0)+(b.defeats?.[a.playerId]??0);
    if(total>count){count=total;rivalry=a.name+' / '+b.name;}
  }
  return <div className="blood-awards"><b>MOST WRECKS · {leaders} ({high})</b><span>BIGGEST RIVALRY · {rivalry} ({count})</span></div>;
}

export default function TvHostPage() {
  const [contentMode,setContentMode]=useState<ContentMode>('clean');
  const changeContentMode=(mode:ContentMode)=>socketRef.current?.emit('host:set_content_mode',mode);
  const [tutorial,setTutorial]=useState<TutorialState|null>(null);
  const [roomCode, setRoomCode] = useState<string>('');
  const [lanIp, setLanIp] = useState<string>('');
  const [tunnelUrl, setTunnelUrl] = useState<string>('');
  const [preferredQrMode, setQrMode] = useState<'tunnel' | 'lan' | null>(null);
  const qrMode = preferredQrMode ?? (tunnelUrl ? 'tunnel' : 'lan');
  const [players, setPlayers] = useState<PlayerData[]>([]);
  const [entry,setEntry] = useState<'boot'|'title'|'plaza'>('boot');
  const [channels,setChannels] = useState(false);
  const finishBoot = useCallback(()=>setEntry('title'),[]);
  const closeChannels = useCallback(()=>setChannels(false),[]);
  const arrivals = useRef(new Set<string>());
  const [snaps,setSnaps] = useState<PlayerData[]>([]);
  const snap = snaps[0];
  useEffect(()=>{
    if (!snap) return;
    soundEngine?.playSnapSound();
    const timer=window.setTimeout(()=>setSnaps(queue=>queue.slice(1)),1800);
    return ()=>window.clearTimeout(timer);
  },[snap]);
  const [soundActive, setSoundActive] = useState<boolean>(false);
  const [originUrl, setOriginUrl] = useState<string>('');
  const [connected, setConnected] = useState<boolean>(false);

  // Social Console OS Persistent Session State
  const [activeGame, setActiveGame] = useState<string | null>(null);
  const [hostPlayerId, setHostPlayerId] = useState<string | null>(null);
  const [sessionRoster,setSessionRoster]=useState<Record<string,PlayerData>>({});
  const [sessionScores, setSessionScores] = useState<Record<string, number>>({});

  // Race State Machine (For activeGame === 'DRIFT_GP')
  const [derbySession,setDerbySession]=useState<DerbySession>({derbyDuration:90,derbyRevision:0,derbyPhase:'lobby'});
  const derbySessionRef=useRef(derbySession);derbySessionRef.current=derbySession;
  const [sumoSession,setSumoSession]=useState<SumoSession>({selectedSumoMapId:'island-ring',sumoRevision:0,sumoLoading:false,sumoMessage:'',sumoPhase:'lobby'});
  const sumoSessionRef=useRef(sumoSession);sumoSessionRef.current=sumoSession;
  const [trackSession, setTrackSession] = useState<DriftSession>({ selectedTrackId: 'track-1', trackRevision: 0, trackLoading: false, trackMessage: '' });
  const { selectedTrackId, trackRevision } = trackSession;
  const trackSessionRef = useRef(trackSession);
  trackSessionRef.current = trackSession;
  const [raceState, setRaceState] = useState<RaceState>('lobby');
  const [countdownStep, setCountdownStep] = useState<number | null>(null); // 3, 2, 1, 0 (0 = GO!)
  const [activeMercyTimer, setActiveMercyTimer] = useState<number | null>(null);
  const [rankings, setRankings] = useState<RacePlayerRanking[]>([]);
  const [podiumResults, setPodiumResults] = useState<RacePlayerRanking[]>([]);
  const [resetSignal, setResetSignal] = useState<number>(0);
  const [displayRaceTime, setDisplayRaceTime] = useState<string>('00:00.00');
  const [derbyState, setDerbyState] = useState<FishingDerbyState | null>(null);
  const [sumoState, setSumoState] = useState<SumoIslandState | null>(null);
  const lastDerbyUiUpdateRef = useRef<number>(0);
  const lastSumoUiUpdateRef = useRef<number>(0);
  const [botsEnabled, setBotsEnabled] = useState<boolean>(true);
  const [transmissionMode, setTransmissionMode] = useState<TransmissionMode>('auto');
  const transmissionModeRef = useRef<TransmissionMode>('auto');

  // 3-Game Party Tourney State
  const [tourneyInterlude, setTourneyInterlude] = useState<{
    currentRound: number;
    totalRounds: number;
    nextGame: string;
    countdown: number;
    sessionScores: Record<string, number>;
  } | null>(null);
  const [tourneyGrandFinish, setTourneyGrandFinish] = useState<{
    sessionScores: Record<string, number>;
  } | null>(null);

  // Camera Director Mode for TV Broadcast (Smart Director, Split-Screen, Stadium Overview)
  const [cameraDirectorMode, setCameraDirectorMode] = useState<CameraDirectorMode>('smart');
  const [directorLabel, setDirectorLabel] = useState<string>('LIVE: SMART BROADCAST');

  // Keyboard Hotkeys for TV Broadcast Director: [C] Cycle Camera Mode, [V] Toggle Split-Screen
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyC') {
        setCameraDirectorMode((prev) => (prev === 'smart' ? 'splitscreen' : prev === 'splitscreen' ? 'stadium' : 'smart'));
      } else if (e.code === 'KeyV') {
        setCameraDirectorMode((prev) => (prev === 'splitscreen' ? 'smart' : 'splitscreen'));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Collapsible & Draggable HUD Panels State + 1-Click Scoreboard Dock
  const [isQrMinimized, setIsQrMinimized] = useState<boolean>(false);
  const [isLeaderboardMinimized, setIsLeaderboardMinimized] = useState<boolean>(false);
  const [isLeaderboardDocked, setIsLeaderboardDocked] = useState<boolean>(false);
  const [isHudHidden, setIsHudHidden] = useState<boolean>(false);
  const [qrCorner, setQrCorner] = useState<'top-right' | 'bottom-right' | 'bottom-left' | 'top-left'>('top-right');
  const [leaderboardCorner, setLeaderboardCorner] = useState<'top-left' | 'top-right' | 'bottom-right' | 'bottom-left'>('top-left');

  // Auto-minimize HUD cards when entering minigames (Drift GP, Bass Derby, Sumo Island)
  useEffect(() => {
    if (activeGame) {
      setIsQrMinimized(true);
      setIsLeaderboardMinimized(true);
    } else {
      setIsQrMinimized(false);
      setIsLeaderboardMinimized(false);
    }
  }, [activeGame]);

  // Keyboard Hotkeys: 'Q' (QR toggle), 'L' (Leaderboard toggle / dock cycle), 'H' (Hide all HUD)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'q' || e.key === 'Q') {
        setIsQrMinimized((prev) => !prev);
      } else if (e.key === 'l' || e.key === 'L') {
        if (!isLeaderboardMinimized && !isLeaderboardDocked) {
          setIsLeaderboardDocked(true);
        } else if (isLeaderboardDocked) {
          setIsLeaderboardDocked(false);
          setIsLeaderboardMinimized(true);
        } else {
          setIsLeaderboardMinimized(false);
          setIsLeaderboardDocked(false);
        }
      } else if (e.key === 'h' || e.key === 'H') {
        setIsHudHidden((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isLeaderboardMinimized, isLeaderboardDocked]);

  const getCornerClasses = (corner: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right', isLeaderboard = false) => {
    switch (corner) {
      case 'top-left': return isLeaderboard ? 'top-24 left-6' : 'top-6 left-6';
      case 'top-right': return isLeaderboard ? 'top-24 right-6' : 'top-6 right-6';
      case 'bottom-left': return 'bottom-6 left-6';
      case 'bottom-right': return 'bottom-6 right-6';
    }
  };

  const cycleCorner = (cur: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'): 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' => {
    const corners: ('top-right' | 'bottom-right' | 'bottom-left' | 'top-left')[] = ['top-right', 'bottom-right', 'bottom-left', 'top-left'];
    const nextIdx = (corners.indexOf(cur) + 1) % corners.length;
    return corners[nextIdx];
  };

  // Mutable refs for 60Hz physics & race time
  const inputsRef = useRef<Record<string, SensorInput>>({});
  const [smashSession,setSmashSession]=useState<SmashSession|null>(null);
  const smashActions=useRef<SmashAction[]>([]);
  const smashSnapshot=useRef<SmashCourtSnapshot|null>(null);
  const smashRevision=useRef(-1);
  const [tiltSession,setTiltSession]=useState<TiltSession|null>(null);
  const tiltInputs=useRef<Record<string,TiltInput>>({});
  const tiltSnapshot=useRef<TiltGauntletSnapshot|null>(null);
  const tiltRevision=useRef(-1);
  const [archerySession,setArcherySession]=useState<ArcherySession|null>(null);
  const archerySessionRef=useRef<ArcherySession|null>(null);
  const archeryAimRef=useRef<ArcheryAim>({x:0,y:0,power:.35,drawing:false});
  const bowlingPreviewRef=useRef({position:0,aim:0,spin:0,power:.65});
  const bowlingSessionRef=useRef<BowlingSession|null>(null);
  const [bowlingSession,setBowlingSession]=useState<BowlingSession|null>(null);
  const socketRef = useRef<Socket | null>(null);
  const raceTimeRef = useRef<number>(0);
  const countdownTimerRef = useRef<NodeJS.Timeout[]>([]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setOriginUrl(window.location.origin);
    }

    const socket = io({
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;
    socket.on('bowling:session',(s:BowlingSession)=>{if(s.turn!==bowlingSessionRef.current?.turn||s.revision!==bowlingSessionRef.current?.revision)bowlingPreviewRef.current={position:0,aim:0,spin:0,power:.65};bowlingSessionRef.current=s;setBowlingSession(s);});
    socket.on('bowling:aim',(p:{position:number;aim:number;spin:number;power:number;revision:number;turn:number})=>{if(p.revision===bowlingSessionRef.current?.revision&&p.turn===bowlingSessionRef.current?.turn)bowlingPreviewRef.current=p;});
    socket.on('archery:session',(s:ArcherySession)=>{if(s.turn!==archerySessionRef.current?.turn||s.revision!==archerySessionRef.current?.revision)archeryAimRef.current={x:0,y:0,power:.35,drawing:false};archerySessionRef.current=s;setArcherySession(s);});
    socket.on('smash:session',(s:SmashSession)=>{
      if(smashRevision.current!==s.revision){smashActions.current=[];smashSnapshot.current=null;}
      smashRevision.current=s.revision;setSmashSession(s);
    });
    socket.on('smash:action',(a:SmashAction)=>{if(a.revision===smashRevision.current)smashActions.current.push(a);});
    socket.on('tilt:session',(s:TiltSession)=>{
      if(tiltRevision.current!==s.revision){tiltInputs.current={};tiltSnapshot.current=null;}
      tiltRevision.current=s.revision;setTiltSession(s);
    });
    socket.on('tilt:control',(p:TiltInput&{id:string;revision:number})=>{
      if(p.revision===tiltRevision.current)tiltInputs.current[p.id]={...p,hop:p.hop||!!tiltInputs.current[p.id]?.hop};
    });
    socket.on('archery:aim',(p:ArcheryAim&{revision:number;turn:number})=>{if(p.revision===archerySessionRef.current?.revision&&p.turn===archerySessionRef.current?.turn)archeryAimRef.current=p;});
    socket.on('room:derby_update',(data:DerbySession)=>{derbySessionRef.current=data;setDerbySession(data);});
    socket.on('room:sumo_update',(data:SumoSession)=>{
      sumoSessionRef.current=data;setSumoSession(data);
      if(data.sumoPhase==='lobby')resetRaceState();
    });
    socket.on('room:track_update', (data: DriftSession & { raceState?: RaceState }) => {
      const changed=data.trackRevision!==trackSessionRef.current.trackRevision;
      trackSessionRef.current = data;
      setTrackSession(data);
      if (data.raceState === 'lobby' && changed) resetRaceState();
    });


    socket.on('room:content_mode',setContentMode);
    socket.on('connect', () => {
      setConnected(true);
      socket.emit('host:create');
    });

    socket.on('host:created', ({ roomCode: code, localIp, tunnelUrl: tUrl, contentMode }: { contentMode:ContentMode; roomCode: string; localIp?: string; tunnelUrl?: string }) => {
      setContentMode(contentMode??'clean');
      setRoomCode(code);
      if (localIp) setLanIp(localIp);
      if (tUrl) setTunnelUrl(tUrl);
    });

    socket.on('host:tunnel_ready', ({ tunnelUrl: tUrl }: { tunnelUrl: string }) => {
      if (tUrl) setTunnelUrl(tUrl);
    });

    socket.on('room:session_update',(data:{sessionRoster?:Record<string,PlayerData>})=>{if(data.sessionRoster)setSessionRoster(data.sessionRoster);});
    socket.on('launcher:input',(command:string)=>window.dispatchEvent(new CustomEvent('launcher-input',{detail:command})));
    socket.on('host:player_connected', ({ freshPair, player, hostPlayerId: hostId, sessionScores: scores }: {
      freshPair?: boolean; player: PlayerData;
      hostPlayerId?: string | null;
      sessionScores?: Record<string, number>;
    }) => {
      setSessionRoster(prev=>({...prev,[player.id]:player}));
      setPlayers((prev) => {
        if (prev.some((p) => p.id === player.id)) return prev.map(p=>p.id===player.id?player:p);
        return [...prev, player];
      });
      if (hostId !== undefined) setHostPlayerId(hostId);
      if (scores) setSessionScores(scores);

      inputsRef.current[player.id] = {
        steer: 0,
        throttle: 0,
        drift: false,
        useItem: false,
        moveX: 0,
        moveZ: 0,
        jump: false,
        emote: false,
      };
      if (freshPair) {
        arrivals.current.add(player.id);
        setSnaps(queue=>[...queue,player]);
      }
    });

    socket.on('player:profile_updated', ({player}:{player:PlayerData})=>setPlayers(prev=>prev.map(p=>p.id===player.id?player:p)));

    socket.on('host:player_disconnected', ({ playerId, hostPlayerId: hostId, sessionScores: scores }: {
      playerId: string;
      hostPlayerId?: string | null;
      sessionScores?: Record<string, number>;
    }) => {
      setPlayers((prev) => prev.filter((p) => p.id !== playerId));
      delete inputsRef.current[playerId];
      if (hostId !== undefined) setHostPlayerId(hostId);
      if (scores) setSessionScores(scores);
    });

    // High frequency 60Hz input relay (steer/throttle + plaza walk/jump/emote + fishing)
    socket.on('player:input', (packet: PlayerInputPacket) => {
      const existing = inputsRef.current[packet.playerId];
      inputsRef.current[packet.playerId] = {
        fishingAction:existing?.fishingAction,
        steer: packet.steer ?? 0,
        throttle: packet.throttle ?? 0,
        drift: !!packet.drift,
        ramBoost: !!packet.ramBoost || !!existing?.ramBoost,
        shockwave: !!packet.shockwave || !!existing?.shockwave,
        castPower: packet.castPower ?? existing?.castPower,
        aimSteer: packet.aimSteer ?? 0,
        pullSteer: packet.pullSteer ?? 0,
        jigTrigger: !!packet.jigTrigger || !!existing?.jigTrigger,
        fire: !!packet.fire,
        useItem: !!packet.useItem || !!existing?.useItem,
        moveX: packet.moveX ?? 0,
        moveZ: packet.moveZ ?? 0,
        jump: !!packet.jump,
        emote: !!packet.emote || !!existing?.emote,
        castTrigger: !!packet.castTrigger || !!existing?.castTrigger,
        yankTrigger: !!packet.yankTrigger || !!existing?.yankTrigger,
        reelVelocity: packet.reelVelocity !== undefined ? packet.reelVelocity : (existing?.reelVelocity ?? 0),
      };
    });

    // Dedicated item activation trigger
    socket.on('player:use_item', ({ playerId }: { playerId: string }) => {
      if (inputsRef.current[playerId]) {
        inputsRef.current[playerId].useItem = true;
      }
    });

    // Fishing discrete action (cast, yank, reel)
    socket.on('player:fishing_action', ({playerId,...action}:{playerId:string;id:number;action:string;power?:number;aim?:number})=>{inputsRef.current[playerId]??={steer:0,throttle:0,drift:false};inputsRef.current[playerId].fishingAction=action;});

    // Plaza Emote Trigger
    socket.on('plaza:player_emote', ({ playerId }: { playerId: string }) => {
      if (inputsRef.current[playerId]) {
        inputsRef.current[playerId].emote = true;
      }
      soundEngine?.playEmoteSound();
    });

    // Mobile Host toggles CPU bots
    socket.on('host:toggle_bots', () => {
      setBotsEnabled((prev) => !prev);
    });

    // OS Cartridge Launcher
    socket.on('room:tutorial',setTutorial);
    socket.on('game:launched', ({ gameId }: { gameId: string }) => {
      setEntry('plaza'); setChannels(false); arrivals.current.clear();
      setActiveGame(gameId);
      resetRaceState();
    });

    // OS Return to Plaza
    socket.on('game:return_plaza', ({ sessionScores: scores }: { sessionScores?: Record<string, number> }) => {
      arrivals.current.clear();
      setActiveGame(null);
      resetRaceState();
      if (scores) setSessionScores(scores);
    });

    // Persistent Room Session Sync
    socket.on('room:session_update', (data: {
      hostPlayerId: string | null;
      activeGame: string | null;
      sessionScores: Record<string, number>;
      transmissionMode?: TransmissionMode;
    }) => {
      if (data.hostPlayerId !== undefined) setHostPlayerId(data.hostPlayerId);
      if (data.activeGame !== undefined) setActiveGame(data.activeGame);
      if (data.sessionScores) setSessionScores(data.sessionScores);
      if (data.transmissionMode) {
        setTransmissionMode(data.transmissionMode);
        transmissionModeRef.current = data.transmissionMode;
      }
    });

    // Synced countdown trigger
    socket.on('race:countdown_start', () => {
      startCountdownSequence();
    });

    // Race reset trigger
    socket.on('race:reset', () => {
      resetRaceState();
    });

    // Fishing derby reset trigger
    socket.on('derby:reset', () => {
      resetRaceState();
    });

    // Sumo island reset trigger
    socket.on('sumo:reset', () => {
      resetRaceState();
    });

    // Tourney round interlude
    socket.on('tourney:round_interlude', (data: any) => {
      setTourneyInterlude(data);
      soundEngine?.playJoinChime();
      let cd = data.countdown;
      const interval = setInterval(() => {
        cd -= 1;
        if (cd <= 0) {
          clearInterval(interval);
          setTourneyInterlude(null);
        } else {
          setTourneyInterlude((prev) => (prev ? { ...prev, countdown: cd } : null));
        }
      }, 1000);
    });

    // Tourney grand finish
    socket.on('tourney:grand_finish', (data: any) => {
      setTourneyGrandFinish(data);
      soundEngine?.playPodiumFanfare();
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    return () => {
      socket.disconnect();
      countdownTimerRef.current.forEach(clearTimeout);
    };
  }, []);

  // Update timer display at ~10Hz
  useEffect(() => {
    if (raceState !== 'racing') return;

    const interval = setInterval(() => {
      setDisplayRaceTime(formatRaceTime(raceTimeRef.current));
    }, 100);

    return () => clearInterval(interval);
  }, [raceState]);

  // Audio toggle
  const toggleAudio = async () => {
    if (!soundEngine) return;
    if (soundActive) {
      soundEngine.dispose();
      setSoundActive(false);
    } else {
      const ok = await soundEngine.enable();
      if (ok) setSoundActive(true);
    }
  };

  // Reset race state back to lobby / starting grid
  const resetRaceState = useCallback(() => {
    countdownTimerRef.current.forEach(clearTimeout);
    countdownTimerRef.current = [];
    setRaceState('lobby');
    setCountdownStep(null);
    setActiveMercyTimer(null);
    raceTimeRef.current = 0;
    setDisplayRaceTime('00:00.00');
    setPodiumResults([]);
    setResetSignal((s) => s + 1);
  }, []);

  // Launch Cartridge
  const handleLaunchGame = useCallback((gameId: string) => {
    if (socketRef.current) {
      socketRef.current.emit('host:launch_game', { gameId });
    } else {
      setActiveGame(gameId);
      resetRaceState();
    }
  }, [resetRaceState]);

  // Return to Plaza Town Square
  const handleReturnPlaza = useCallback(() => {
    setActiveGame(null);
    resetRaceState();
    if (socketRef.current) {
      socketRef.current.emit('host:return_plaza');
    }
  }, [resetRaceState]);

  // Start 3 - 2 - 1 - GO! Countdown Sequence
  const startCountdownSequence = useCallback(() => {
    countdownTimerRef.current.forEach(clearTimeout);
    countdownTimerRef.current = [];

    setRaceState('countdown');
    raceTimeRef.current = 0;
    setDisplayRaceTime('00:00.00');

    // Step 3
    setCountdownStep(3);
    soundEngine?.playCountdownTone(false);
    socketRef.current?.emit('host:race_update', {
      raceState: 'countdown',
      raceTime: 0,
      countdownNumber: 3,
      rankings: [],
    });

    // Step 2 (after 1000ms)
    const t2 = setTimeout(() => {
      setCountdownStep(2);
      soundEngine?.playCountdownTone(false);
      socketRef.current?.emit('host:race_update', {
        raceState: 'countdown',
        raceTime: 0,
        countdownNumber: 2,
        rankings: [],
      });
    }, 1000);
    countdownTimerRef.current.push(t2);

    // Step 1 (after 2000ms)
    const t1 = setTimeout(() => {
      setCountdownStep(1);
      soundEngine?.playCountdownTone(false);
      socketRef.current?.emit('host:race_update', {
        raceState: 'countdown',
        raceTime: 0,
        countdownNumber: 1,
        rankings: [],
      });
    }, 2000);
    countdownTimerRef.current.push(t1);

    // Step GO! (after 3000ms)
    const tGo = setTimeout(() => {
      setCountdownStep(0); // 0 means GO!
      soundEngine?.playCountdownTone(true);
      setRaceState('racing');

      socketRef.current?.emit('host:race_update', {
        raceState: 'racing',
        raceTime: 0,
        countdownNumber: 0,
        rankings: [],
      });
    }, 3000);
    countdownTimerRef.current.push(tGo);

    // Clear countdown visual (after 4200ms)
    const tClear = setTimeout(() => {
      setCountdownStep(null);
    }, 4200);
    countdownTimerRef.current.push(tClear);
  }, []);

  // Host triggers Start Race button
  const handleHostStartRace = () => {
    socketRef.current?.emit('host:start_race');
  };

  // Host triggers Play Again
  const handlePlayAgain = () => {
    if (socketRef.current) {
      if (activeGame === 'BASS_DERBY') {
        socketRef.current.emit('host:reset_derby');
      } else if (activeGame === 'SUMO_ISLAND') {
        socketRef.current.emit('host:reset_sumo');
      } else {
        socketRef.current.emit('host:reset_race');
      }
    } else {
      resetRaceState();
    }
  };

  // Rankings callback from 60Hz physics loop
  const handleRankingsCalculated = useCallback(
    (newRankings: RacePlayerRanking[], mercySecs?: number) => {
      setRankings(newRankings);
      setActiveMercyTimer(mercySecs ?? null);

      if (socketRef.current && raceState === 'racing') {
        socketRef.current.emit('host:race_update', {
          raceState: 'racing',
          raceTime: raceTimeRef.current,
          countdownNumber: undefined,
          mercyTimer: mercySecs,
          rankings: newRankings,
        });
      }
    },
    [raceState]
  );

  // All racers finished callback -> Trigger Podium
  const handleAllFinished = useCallback((finalResults: RacePlayerRanking[]) => {
    setPodiumResults(finalResults);
    setRaceState('podium');
    soundEngine?.playPodiumFanfare();

    if (socketRef.current) {
      if (activeGame === 'BASS_DERBY') {
        socketRef.current.emit('host:derby_finished', {
          podium: finalResults,
        });
      } else if (activeGame === 'SUMO_ISLAND') {
        socketRef.current.emit('host:sumo_finished', {
          podium: finalResults,
        });
      } else {
        socketRef.current.emit('host:race_finished', {
          podium: finalResults,
        });
      }
    }
  }, [activeGame]);

  const handleToggleTransmission = useCallback(() => {
    const next: TransmissionMode = transmissionModeRef.current === 'auto' ? 'manual' : 'auto';
    setTransmissionMode(next);
    transmissionModeRef.current = next;
    socketRef.current?.emit('host:set_transmission_mode', { transmissionMode: next });
    soundEngine?.playTactileThump('medium');
  }, []);

  const handleWorldState = useCallback((packet: WorldStatePacket) => {
    if(packet.smashCourtState)smashSnapshot.current=packet.smashCourtState;
    if(packet.tiltGauntletState)tiltSnapshot.current=packet.tiltGauntletState;
    packet.transmissionMode = transmissionModeRef.current;
    socketRef.current?.emit('host:world_state', packet);

    // Throttle React HUD overlay re-renders to 4Hz (every 250ms) or when round finishes
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (packet.fishingState) {
      if (now - lastDerbyUiUpdateRef.current >= 250 || packet.fishingState.timeLeft <= 0) {
        lastDerbyUiUpdateRef.current = now;
        setDerbyState(packet.fishingState);
      }
    }
    if (packet.sumoState) {
      if (now - lastSumoUiUpdateRef.current >= 250 || packet.sumoState.aliveCount <= 1) {
        lastSumoUiUpdateRef.current = now;
        setSumoState(packet.sumoState);
      }
    }
  }, []);

  // Construct mobile join URL with HTTPS Cloudflare tunnel or LAN IP auto-detection
  const playUrl = useMemo(() => {
    if (!roomCode) return '';
    const port = typeof window !== 'undefined' && window.location.port ? `:${window.location.port}` : ':3000';
    const lanUrl = lanIp ? `http://${lanIp}${port}/play?room=${roomCode}` : `${originUrl}/play?room=${roomCode}`;
    const httpsUrl = tunnelUrl ? `${tunnelUrl}/play?room=${roomCode}` : '';

    if (qrMode === 'tunnel' && httpsUrl) {
      return httpsUrl;
    }
    return lanUrl;
  }, [originUrl, lanIp, tunnelUrl, roomCode, qrMode]);

  const fullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(()=>{});
    else void document.documentElement.requestFullscreen?.().catch(()=>{});
  };
  useEffect(()=>{
    if (activeGame || entry==='boot') return;
    const remote=(e:Event)=>{if((e as CustomEvent<string>).detail==='open')setChannels(true);};
    const key=(e:KeyboardEvent)=>{
      if(e.repeat || channels || e.altKey || e.ctrlKey || e.metaKey) return;
      if(e.code==='KeyM'){e.preventDefault();setChannels(true);}
      if(e.code==='Space' && entry==='title' && !(e.target instanceof HTMLButtonElement)){e.preventDefault();setEntry('plaza');}
      if(e.code==='KeyF')fullscreen();
      if(e.code==='KeyS')void toggleAudio();
    };
    window.addEventListener('launcher-input',remote);
    window.addEventListener('keydown',key);
    return ()=>{window.removeEventListener('launcher-input',remote);window.removeEventListener('keydown',key);};
  },[activeGame,entry,channels,soundActive]);

  // Ranked players for Plaza session scoreboard
  const sessionRankings = useMemo(() => {
    return Object.values(sessionRoster).sort((a, b) => {
      const scoreA = sessionScores[a.id] || 0;
      const scoreB = sessionScores[b.id] || 0;
      return scoreB - scoreA;
    });
  }, [sessionRoster, sessionScores]);

  const crownedPlayer = useMemo(() => {
    return players.find((p) => p.id === hostPlayerId);
  }, [players, hostPlayerId]);

  return (
    <ContentModeContext.Provider value={contentMode}><div data-content-mode={contentMode} data-plaza={!activeGame} className="host-shell relative w-screen h-screen overflow-hidden bg-[#74C660] font-display select-none">

      {tutorial && tutorial.gameId===activeGame && !tutorial.allReady && <TutorialLobby state={tutorial} roomCode={roomCode} joinUrl={playUrl} onExit={handleReturnPlaza}/>}
      {activeGame === 'DRIFT_GP' && (raceState === 'lobby' || trackSession.trackLoading) && <TrackLobby session={trackSession} canChoose={true} compact={false} onSelect={trackId => socketRef.current?.emit('host:select_track', { trackId })} onStart={() => socketRef.current?.emit('host:start_race')} onExit={() => socketRef.current?.emit('host:return_plaza')} />}
      {activeGame === 'DRIFT_GP' && raceState === 'podium' && true && <div className="absolute z-[90] bottom-4 left-1/2 -translate-x-1/2 flex gap-2 bg-[#FFFDF7] border-4 border-black p-3 shadow-[4px_4px_0_#000]">
        <button className="font-black bg-[#00E676] border-2 border-black p-2" onClick={() => socketRef.current?.emit('host:replay_race')}>REPLAY</button>
        <button className="font-black bg-[#FFD600] border-2 border-black p-2" onClick={() => socketRef.current?.emit('host:reset_race')}>CHANGE TRACK</button>
        <button className="font-black border-2 border-black p-2" onClick={() => socketRef.current?.emit('host:return_plaza')}>PLAZA</button>
      </div>}
      {activeGame==='BASS_DERBY' && derbySession.derbyPhase==='lobby' && <FishingLobby session={derbySession} host={true} onDuration={duration=>socketRef.current?.emit('host:set_derby_duration',{duration})} onStart={()=>socketRef.current?.emit('host:start_derby')} onExit={()=>socketRef.current?.emit('host:return_plaza')}/>}
      {activeGame==='SUMO_ISLAND' && (sumoSession.sumoPhase==='lobby'||sumoSession.sumoLoading) && <SumoLobby session={sumoSession} host={true} compact={false} onSelect={mapId=>socketRef.current?.emit('host:select_sumo_map',{mapId})} onStart={()=>socketRef.current?.emit('host:start_sumo')} onExit={()=>socketRef.current?.emit('host:return_plaza')}/>}
      {activeGame==='SUMO_ISLAND' && sumoSession.sumoPhase==='podium' && true && <div className="absolute z-[90] bottom-4 left-1/2 -translate-x-1/2 flex gap-2 bg-[#FFFDF7] border-4 border-black p-3">
        <button className="bg-[#00E676] p-2 font-black border-2 border-black" onClick={()=>socketRef.current?.emit('host:start_sumo')}>REPLAY</button>
        <button className="bg-[#FFD600] p-2 font-black border-2 border-black" onClick={()=>socketRef.current?.emit('host:reset_sumo')}>CHANGE MAP</button>
        <button className="p-2 border-2 border-black" onClick={()=>socketRef.current?.emit('host:return_plaza')}>PLAZA</button>
      </div>}
      {activeGame==='SMASH_COURT' && smashSession && <SmashCourtUI key={smashSession.revision} session={smashSession} snapshot={smashSnapshot} emit={(event,payload)=>socketRef.current?.emit(event,payload)}/>}
      {activeGame==='TILT_GAUNTLET' && tiltSession && <TiltGauntletUI key={tiltSession.revision} session={tiltSession} snapshot={tiltSnapshot} bots={botsEnabled} emit={(event,payload)=>socketRef.current?.emit(event,payload)}/>}
      {activeGame==='ARCHERY_GROVE'&&archerySession&&<div className="absolute top-24 left-4 z-30"><ArcheryPanel session={archerySession} host emit={(e,p)=>socketRef.current?.emit(e,p)}/></div>}
      {activeGame==='BOWLING_CLUB'&&bowlingSession&&<div className="absolute top-24 left-4 z-30"><BowlingPanel session={bowlingSession} host emit={(event,payload)=>socketRef.current?.emit(event,payload)}/></div>}
      {/* 1. 3D Game / Plaza Canvas Viewport */}
      <div className="absolute inset-0 z-0">
        <CanvasContainer
          cameraMode={entry==='title'?'flyover':'stadium'} arrivals={arrivals}
            smashSession={smashSession} smashActions={smashActions}
            tiltSession={tiltSession} tiltInputs={tiltInputs}
            archerySession={archerySession} archeryAimRef={archeryAimRef}
            onArcheryReady={(revision,failed)=>socketRef.current?.emit('archery:scene_ready',{revision,failed})}
            onArcheryResult={(payload,ack)=>{if(!socketRef.current?.connected){ack(false);return;}socketRef.current.timeout(2000).emit('archery:result',payload,(error:Error|null,r?:{ok:boolean})=>ack(!error&&!!r?.ok));}}
            bowlingSession={bowlingSession} bowlingPreviewRef={bowlingPreviewRef}
            onBowlingReady={(revision,failed)=>socketRef.current?.emit('bowling:scene_ready',{revision,failed})}
            onBowlingResult={(payload,ack)=>{if(!socketRef.current?.connected){ack(false);return;}socketRef.current.timeout(2000).emit('bowling:result',payload,(error:Error|null,result?:{ok:boolean})=>ack(!error&&!!result?.ok));}}
            derbySession={derbySession}
            sumoSession={sumoSession}
            onSumoReady={()=>socketRef.current?.emit('sumo:scene_ready',{mapId:sumoSession.selectedSumoMapId,revision:sumoSession.sumoRevision})}
            onSumoFailure={()=>socketRef.current?.emit('sumo:scene_ready',{mapId:sumoSession.selectedSumoMapId,revision:sumoSession.sumoRevision,failed:true})}
          trackId={selectedTrackId}
          trackRevision={trackRevision}
          onTrackReady={() => socketRef.current?.emit('race:scene_ready', { trackId: selectedTrackId, revision: trackRevision })}
            onTrackFailure={() => socketRef.current?.emit('race:scene_ready', { trackId: selectedTrackId, revision: trackRevision, failed: true })}
          players={players}
          inputsRef={inputsRef}
          raceState={raceState}
          raceTimeRef={raceTimeRef}
          resetSignal={resetSignal}
          activeGame={activeGame}
          hostPlayerId={hostPlayerId}
          onRankingsCalculated={handleRankingsCalculated}
          onAllFinished={handleAllFinished}
          onWorldState={handleWorldState}
          botsEnabled={botsEnabled}
          countdownStep={countdownStep}
          cameraDirectorMode={cameraDirectorMode}
          onDirectorStateChange={(s) => {
            if (s.label) setDirectorLabel(s.label);
          }}
        />
      </div>

      {!activeGame && entry==='boot' && <ConsoleBootSplash onComplete={finishBoot} onAudio={setSoundActive}/>}
      {!activeGame && entry==='title' && !channels && <TitleFlyoverOverlay modeSetting={<RoomModeSetting onChange={changeContentMode}/>} players={players} hostId={hostPlayerId} room={roomCode} url={playUrl} collapsed={isQrMinimized}
        onQr={()=>setIsQrMinimized(value=>!value)} onChannels={()=>setChannels(true)} onEnter={()=>setEntry('plaza')} onFullscreen={fullscreen} onSound={toggleAudio} sound={soundActive}/>}
      {!activeGame && channels && <ConsoleChannelGrid onClose={closeChannels} onLaunch={handleLaunchGame}/>}
      {snap && <div key={snap.id} role="status" className="console-snap" style={{'--team':snap.color} as React.CSSProperties}><b>SNAP!</b> CONTROLLER CONNECTED · P{snap.number} {snap.name} {snap.id===hostPlayerId?'♛':''}</div>}
      {(activeGame || (entry==='plaza' && !channels)) && <>
      {contentMode==='mature' && activeGame==='DRIFT_GP' && raceState==='racing' && rankings.some(row=>row.combatCall) &&
        <div className="blood-circuit-call" role="status">{rankings.find(row=>row.combatCall)?.combatCall}</div>}
      {/* 1B. Mario Kart WebGL Split-Screen Crosshair Grid Lines */}
      {activeGame === 'DRIFT_GP' && cameraDirectorMode === 'splitscreen' && (
        <div className="absolute inset-0 pointer-events-none z-10">
          <div className="absolute top-0 bottom-0 left-1/2 w-1.5 -translate-x-1/2 bg-black shadow-[0_0_10px_rgba(0,0,0,0.5)]" />
          {(players.length + (botsEnabled ? Math.min(3, Math.max(0, 4 - players.length)) : 0)) > 2 && (
            <div className="absolute left-0 right-0 top-1/2 h-1.5 -translate-y-1/2 bg-black shadow-[0_0_10px_rgba(0,0,0,0.5)]" />
          )}
        </div>
      )}

      {/* 2. Top Header Bar: Unified Neo-Arcade Broadcast Control Bar */}
      <div className="host-header absolute top-4 left-4 right-4 z-20 flex flex-wrap items-center justify-between gap-2.5 pointer-events-auto box-border bg-[#FFFDF7] border-[3.5px] border-black shadow-[4px_4px_0_#000] p-2.5 px-3.5 rounded-2xl">
        {/* Left Group: Brand + Sound + Bots + Mode Live Telemetry */}
        <div className="host-primary flex flex-wrap items-center gap-2 shrink-0">
          <RoomModeSetting onChange={changeContentMode}/>
          <div className="host-identity">
            <h1><ConsoleBrand /></h1>
            <span className="mode-label">
              <ArcadeIcon name={activeGame ? GAME_CARTRIDGES[activeGame]?.iconName ?? 'plaza' : 'plaza'} />{' '}
              {activeGame ? GAME_CARTRIDGES[activeGame]?.title ?? 'PLAZA' : 'PLAZA'}
            </span>
          </div>

          {/* Audio Toggle */}
          <button
            aria-pressed={soundActive}
            onClick={toggleAudio}
            className={`btn-arcade px-3 py-1.5 border-[2.5px] border-black shadow-brutal-xs rounded-xl flex items-center gap-1.5 font-bold text-xs tracking-wide transition-all shrink-0 active:translate-y-[2px] active:shadow-none ${
              soundActive
                ? 'bg-arcade-green text-black'
                : 'bg-arcade-yellow text-black hover:bg-yellow-300'
            }`}
          >
            {soundActive ? (
              <>
                <ArcadeIcon name="volume-on" size={24} className="w-4 h-4 text-black" />
                <span className="font-mono font-black text-[11px]">AUDIO ON</span>
              </>
            ) : (
              <>
                <ArcadeIcon name="volume-x" size={24} className="w-4 h-4 text-black" />
                <span className="font-mono font-black text-[11px]">ENABLE AUDIO</span>
              </>
            )}
          </button>

          {/* CPU Bots Toggle Pill */}
          {activeGame!=='SMASH_COURT'&&activeGame!=='BOWLING_CLUB'&&activeGame!=='ARCHERY_GROVE'&&<button
            aria-pressed={botsEnabled}
            onClick={() => setBotsEnabled(!botsEnabled)}
            className={`btn-arcade px-2.5 py-1.5 border-[2.5px] border-black shadow-brutal-xs rounded-xl flex items-center gap-1.5 font-mono font-black text-[11px] uppercase tracking-wide transition-all shrink-0 active:translate-y-[2px] active:shadow-none ${
              botsEnabled
                ? 'bg-arcade-pink text-black'
                : 'bg-neutral-200 text-neutral-600'
            }`}
          >
            <span><ArcadeIcon name="bot" /> BOTS: {botsEnabled ? 'ON' : 'OFF'}</span>
          </button>}

          {activeGame==='BOWLING_CLUB'&&<span className="font-black text-sm">BOWLING CLUB · {bowlingSession?.frames??5} FRAMES</span>}
          {/* SUMO ISLAND MODE: Arena Info */}
          {activeGame === 'SUMO_ISLAND' && (
            <div className="bg-arcade-green border-[2.5px] border-black shadow-brutal-xs rounded-xl px-3 py-1.5 flex items-center gap-2 shrink-0">
              <span className="font-mono text-xs font-black text-black">
                {sumoState && sumoState.timeLeft <= 0 ? 'SUDDEN DEATH' : `${Math.ceil(sumoState?.timeLeft ?? 60)}s`} • SAFE: {Math.round((sumoState?.safeScale ?? 1)*100)}% • ALIVE: {sumoState?.aliveCount ?? 0}/{sumoState?.totalCount ?? 0}
              </span>
            </div>
          )}

          {/* BASS DERBY MODE: Derby Timer */}
          {activeGame === 'BASS_DERBY' && (
            <div className="bg-arcade-cyan border-[2.5px] border-black shadow-brutal-xs rounded-xl px-3 py-1.5 flex items-center gap-2 shrink-0">
              <ArcadeIcon name="fish" size={24} className="w-4 h-4 text-black" />
              <span className="font-mono text-sm font-extrabold text-black">
                DERBY: {derbyState ? `${Math.ceil(derbyState.timeLeft)}S` : '60S'}
              </span>
            </div>
          )}

          {/* DRIFT GP MODE: Telemetry */}
          {activeGame === 'DRIFT_GP' && (raceState === 'racing' || raceState === 'countdown') && (
            <div className="flex items-center gap-2 shrink-0">
              <div className="bg-arcade-yellow border-[2.5px] border-black shadow-brutal-xs rounded-xl px-3 py-1.5 flex items-center gap-1.5">
                <ArcadeIcon name="flag" size={24} className="w-4 h-4 text-black" />
                <span className="font-mono text-sm font-black text-black">
                  LAP {rankings[0]?.lap || 1}/{TOTAL_LAPS}
                </span>
              </div>
              <div className="bg-white border-[2.5px] border-black shadow-brutal-xs rounded-xl px-3 py-1.5 flex items-center gap-1.5">
                <ArcadeIcon name="timer" size={24} className="w-4 h-4 text-arcade-orange" />
                <span className="font-mono text-base font-black tracking-widest text-black">
                  {displayRaceTime}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Right Group: Context Actions + Standings Dock + Cam Director + PINNED EXIT TO PLAZA */}
        <div className="flex items-center gap-2 shrink-0 ml-auto">
          {/* DRIFT GP LOBBY: Warmup notice, Transmission setting & Start Button */}
          {activeGame === 'DRIFT_GP' && raceState === 'lobby' && (
            <>
              <div className="hidden lg:flex bg-arcade-yellow border-[2.5px] border-black shadow-brutal-xs rounded-xl px-2.5 py-1.5 items-center gap-1 font-mono text-[11px] font-black text-black uppercase">
                <span className="w-2 h-2 rounded-full bg-arcade-green animate-ping" />
                <span>FREE DRIVE / WARM-UP</span>
              </div>
              <button
                onClick={handleToggleTransmission}
                className="btn-arcade bg-white hover:bg-neutral-100 border-[2.5px] border-black shadow-brutal-xs rounded-xl px-3 py-1.5 flex items-center gap-1.5 font-mono text-xs font-black uppercase shrink-0 active:translate-y-[2px]"
              >
                <span>TRANSMISSION:</span>
                <span className={transmissionMode === 'auto' ? 'text-arcade-orange' : 'text-neutral-700'}>
                  {transmissionMode === 'auto' ? <><ArcadeIcon name="zap" /> AUTO-GAS</> : <><ArcadeIcon name="gas" /> MANUAL GAS</>}
                </span>
              </button>
              <button
                onClick={handleHostStartRace}
                disabled={!trackSession.drivers?.some(p=>p.connected) || trackSession.drivers.some(p=>p.connected&&!p.ready) || trackSession.trackLoading}
                className="btn-arcade bg-arcade-orange text-white px-4 py-1.5 border-[2.5px] border-black shadow-brutal-xs rounded-xl flex items-center gap-1.5 font-extrabold text-sm tracking-wider uppercase disabled:opacity-50 disabled:cursor-not-allowed hover:bg-orange-600 transition-colors animate-pulse shrink-0 active:translate-y-[2px]"
              >
                <ArcadeIcon name="play" size={24} className="w-4 h-4 fill-white" />
                <span>START RACE</span>
              </button>
            </>
          )}

          {/* Standings Dock */}
          {isLeaderboardDocked && (
            <div className="bg-white border-[2.5px] border-black shadow-brutal-xs rounded-xl px-2.5 py-1 flex items-center gap-1.5 shrink-0">
              <ArcadeIcon name="trophy" size={24} className="w-3.5 h-3.5 text-arcade-yellow fill-arcade-yellow" />
              <span className="font-mono text-[11px] font-black text-black">STANDINGS:</span>
              <div className="hidden sm:flex items-center gap-1.5">
                {sessionRankings.slice(0, 3).map((p, idx) => (
                  <div key={p.id} className="flex items-center gap-1 bg-[#FFFDF7] border border-black px-1.5 py-0.5 text-[10px] font-mono font-bold rounded-sm">
                    <span>{idx + 1}.</span>
                    <div className="w-2 h-2 rounded-xs border border-black" style={{ backgroundColor: p.color }} />
                    <span className="truncate max-w-[60px]">{p.name}</span>
                    <span className="font-black text-arcade-orange">{sessionScores[p.id] || 0}P</span>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setIsLeaderboardDocked(false)}
                className="p-0.5 hover:bg-neutral-200 border border-black rounded-xs bg-white text-[9px] font-mono font-black"
                title="Undock Standings [L]"
              >
                ✕
              </button>
            </div>
          )}

          {/* Camera Director Pill for Drift GP */}
          {activeGame === 'DRIFT_GP' && (
            <button
              onClick={() =>
                setCameraDirectorMode((prev) =>
                  prev === 'smart' ? 'splitscreen' : prev === 'splitscreen' ? 'stadium' : 'smart'
                )
              }
              className="btn-arcade bg-white hover:bg-neutral-100 text-black px-3 py-1.5 border-[2.5px] border-black shadow-brutal-xs rounded-xl flex items-center gap-1.5 font-mono text-xs font-black uppercase tracking-wider shrink-0 active:translate-y-[2px]"
              title="Toggle Camera Director [C] / Split-Screen [V]"
            >
              <ArcadeIcon name="camera" size={24} className="w-3.5 h-3.5 text-arcade-pink" />
              <span>
                {cameraDirectorMode === 'smart'
                  ? 'DIRECT [C]'
                  : cameraDirectorMode === 'splitscreen'
                  ? 'SPLIT [V]'
                  : 'STADIUM [C]'}
              </span>
            </button>
          )}

          {/* PINNED EXIT TO PLAZA BUTTON - Always visible whenever any cartridge is active */}
          {activeGame && (
            <button
              onClick={handleReturnPlaza}
              className="btn-arcade bg-canvas text-black px-3.5 py-1.5 border-[2.5px] border-black shadow-brutal-xs rounded-xl flex items-center gap-1.5 font-extrabold text-xs tracking-wider uppercase hover:bg-neutral-100 shrink-0 active:translate-y-[2px]"
              title="Exit to Plaza Town Square"
            >
              <ArcadeIcon name="left" size={24} className="w-3.5 h-3.5 text-black" />
              <span>EXIT TO PLAZA</span>
            </button>
          )}
        </div>
      </div>

      {/* 3. 10-Second Finish Mercy Countdown Banner (DRIFT GP racing) */}
      {activeGame === 'DRIFT_GP' && raceState === 'racing' && activeMercyTimer !== null && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center">
          <div className="bg-arcade-pink text-white border-[3px] border-black shadow-brutal px-5 py-1.5 flex items-center gap-2 animate-bounce">
            <ArcadeIcon name="trophy" size={24} className="w-5 h-5 text-white" />
            <span className="font-mono text-sm font-extrabold tracking-wider uppercase">
              1ST PLACE FINISHED! RACE ENDS IN: {activeMercyTimer}S
            </span>
          </div>
        </div>
      )}

      {/* 3B. DRIFT GP SMART BROADCAST DIRECTOR LOWER-THIRD TICKER */}
      {activeGame === 'DRIFT_GP' && cameraDirectorMode === 'smart' && raceState === 'racing' && (
        <div className="absolute bottom-6 left-6 z-20 flex items-center gap-2.5 bg-black border-[3.5px] border-white text-white px-4 py-2 shadow-brutal font-mono text-xs font-black uppercase tracking-wider rounded-xl pointer-events-none animate-in slide-in-from-bottom duration-200">
          <span className="w-2.5 h-2.5 rounded-full bg-arcade-pink animate-ping" />
          <ArcadeIcon name="camera" />
          <span>{directorLabel}</span>
        </div>
      )}

      {/* 4. Collapsible & Draggable Onboarding & QR Card */}
      {!isHudHidden && (
        isQrMinimized ? (
          <div className={`absolute ${getCornerClasses(qrCorner, true)} z-20 transition-all`}>
            <div className="bg-canvas border-[3px] border-black shadow-brutal flex items-center gap-2 px-3 py-1.5 font-mono text-xs">
              <ArcadeIcon name="radio" size={24} className="w-3.5 h-3.5 text-arcade-orange animate-pulse" />
              <span className="font-extrabold text-black tracking-wider">
                <ArcadeIcon name="smartphone" /> {roomCode || '....'}
              </span>
              <div className="flex items-center gap-1 ml-1 border-l-2 border-black pl-1.5">
                <button
                  type="button"
                  onClick={() => setIsQrMinimized(false)}
                  title="Expand QR Code [Q]"
                  className="p-1 hover:bg-arcade-yellow border border-black rounded-xs transition-colors flex items-center justify-center bg-white"
                >
                  <ArcadeIcon name="plus" size={24} className="w-3.5 h-3.5 text-black" />
                </button>
                <button
                  type="button"
                  onClick={() => setQrCorner(cycleCorner(qrCorner))}
                  title="Move Corner"
                  className="p-1 hover:bg-neutral-200 border border-black rounded-xs transition-colors flex items-center justify-center bg-white"
                >
                  <ArcadeIcon name="move" size={24} className="w-3.5 h-3.5 text-black" />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className={`absolute ${getCornerClasses(qrCorner, true)} z-20 transition-all`}>
            <div className="join-ticket bg-canvas border-[4px] border-black shadow-brutal-md p-5 w-80">
              <div className="flex items-center justify-between border-b-2 border-black pb-3 mb-3">
                <span className="text-xs font-mono font-bold uppercase tracking-wider text-neutral-600 flex items-center gap-1.5">
                  <ArcadeIcon name="radio" size={24} className="w-3.5 h-3.5 text-arcade-orange animate-pulse" />
                  ROOM CODE
                </span>
                <div className="flex items-center gap-1.5">
                  <div className="bg-black text-white font-mono font-extrabold text-xs px-2 py-0.5 rounded-sm">
                    {players.length}/8 PLAYERS
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsQrMinimized(true)}
                    title="Minimize QR Card [Q]"
                    className="p-1 hover:bg-neutral-200 border border-black rounded-xs transition-colors flex items-center justify-center bg-white"
                  >
                    <ArcadeIcon name="minus" size={24} className="w-3.5 h-3.5 text-black" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setQrCorner(cycleCorner(qrCorner))}
                    title="Move Corner"
                    className="p-1 hover:bg-neutral-200 border border-black rounded-xs transition-colors flex items-center justify-center bg-white"
                  >
                    <ArcadeIcon name="move" size={24} className="w-3.5 h-3.5 text-black" />
                  </button>
                </div>
              </div>

              {/* Big Room Code Readout */}
              <div className="bg-arcade-yellow border-[3px] border-black shadow-brutal-sm py-2 px-3 text-center mb-3">
                <span className="font-mono text-4xl font-extrabold tracking-widest text-black">
                  {roomCode || '....'}
                </span>
              </div>

              {/* Connection Mode Toggle: HTTPS (iOS Gyro) vs WI-FI LAN */}
              <div className="flex items-center gap-1.5 mb-2.5 bg-neutral-200 p-1 border-2 border-black">
                <button
                  type="button"
                  aria-pressed={qrMode === 'tunnel'}
                  onClick={() => setQrMode('tunnel')}
                  className={`flex-1 py-1.5 px-2 text-[10px] font-black uppercase font-mono tracking-wider border-2 border-black transition-all ${
                    qrMode === 'tunnel'
                      ? 'bg-arcade-green text-black shadow-brutal-xs translate-x-[-1px] translate-y-[-1px]'
                      : 'bg-white text-neutral-600 hover:bg-neutral-50'
                  }`}
                  title={tunnelUrl ? 'Secure HTTPS tunnel (iOS motion gyro active)' : 'Waiting for tunnel or tap Wi-Fi'}
                >
                  <ArcadeIcon name="zap" /> HTTPS (iOS)
                </button>
                <button
                  type="button"
                  aria-pressed={qrMode === 'lan'}
                  onClick={() => setQrMode('lan')}
                  className={`flex-1 py-1.5 px-2 text-[10px] font-black uppercase font-mono tracking-wider border-2 border-black transition-all ${
                    qrMode === 'lan'
                      ? 'bg-arcade-cyan text-black shadow-brutal-xs translate-x-[-1px] translate-y-[-1px]'
                      : 'bg-white text-neutral-600 hover:bg-neutral-50'
                  }`}
                  title="Direct Wi-Fi LAN (<2ms latency, no DNS delay)"
                >
                  <ArcadeIcon name="wifi" /> WI-FI (LAN)
                </button>
              </div>

              {/* QR Code */}
              {qrMode === 'tunnel' && !tunnelUrl ? (
                <div className="h-[218px] bg-neutral-100 border-[3px] border-black p-4 flex flex-col items-center justify-center shadow-brutal-sm mb-2.5 text-center">
                  <div className="w-9 h-9 rounded-full border-4 border-arcade-orange border-t-transparent animate-spin mb-3" />
                  <span className="font-mono text-xs font-black uppercase text-black">
                    Waiting for the secure link…
                  </span>
                  <span className="font-mono text-[10px] text-neutral-600 mt-1 leading-tight">
                    Select Wi-Fi to join from the same network.
                  </span>
                </div>
              ) : playUrl ? (
                <div className="bg-white border-[3px] border-black p-3.5 flex flex-col items-center justify-center shadow-brutal-sm mb-2.5">
                  <QRCodeSVG value={playUrl} size={168} level="M" includeMargin={false} />
                  <span className="font-mono text-[11px] font-bold text-black mt-2 text-center break-all">
                    Scan with your phone to join
                  </span>
                </div>
              ) : (
                <div className="h-44 flex items-center justify-center font-mono text-sm">
                  Generating room...
                </div>
              )}

              {/* Controller join URL & Mode Badge */}
              <div className="bg-neutral-100 border-2 border-black px-2 py-1.5 text-center flex flex-col items-center gap-1">
                <span className="font-mono text-xs text-neutral-800 font-bold truncate max-w-full block">
                  {playUrl ? playUrl.replace(/^https?:\/\//, '') : 'Connecting...'}
                </span>
                {qrMode === 'tunnel' && tunnelUrl ? (
                  <span className="font-mono text-[9px] font-black text-black bg-arcade-green px-1.5 py-0.5 border border-black rounded-xs">
                    <ArcadeIcon name="zap" /> SECURE HTTPS (iOS Gyro Enabled)
                  </span>
                ) : (
                  <span className="font-mono text-[9px] font-black text-black bg-arcade-cyan px-1.5 py-0.5 border border-black rounded-xs">
                    <ArcadeIcon name="wifi" /> DIRECT WI-FI LAN
                  </span>
                )}
              </div>
            </div>
          </div>
        )
      )}

      {/* 5. Collapsible & Draggable Standings & Leaderboard */}
      {!isHudHidden && !isLeaderboardDocked && (
        ((!activeGame && players.length > 0) ||
         (activeGame === 'DRIFT_GP' && raceState === 'racing' && rankings.length > 0) ||
         (activeGame === 'BASS_DERBY' && raceState !== 'podium' && !!derbyState) ||
         (activeGame === 'SUMO_ISLAND' && !!sumoState)) && (
          isLeaderboardMinimized ? (
            <div className={`absolute ${getCornerClasses(leaderboardCorner, true)} z-20 transition-all`}>
              <div className="bg-canvas border-[3px] border-black shadow-brutal flex items-center gap-2 px-3 py-1.5 font-mono text-xs">
                <ArcadeIcon name="trophy" size={24} className="w-3.5 h-3.5 text-arcade-yellow fill-arcade-yellow" />
                <span className="font-extrabold text-black uppercase tracking-wider truncate max-w-[150px]">
                  {!activeGame
                    ? `TROPHIES (${players.length})`
                    : activeGame === 'DRIFT_GP'
                    ? `1ST: ${rankings[0]?.name || '...'}`
                    : activeGame === 'BASS_DERBY'
                    ? `1ST: ${
                        (() => {
                          const top = derbyState ? Object.entries(derbyState.anglers).sort(([, a], [, b]) => b.score - a.score)[0] : null;
                          return top ? (players.find((p) => p.id === top[0])?.name || top[0]) : '...';
                        })()
                      }`
                    : `ALIVE: ${sumoState?.aliveCount || 1}/${sumoState?.totalCount || 1}`}
                </span>
                <div className="flex items-center gap-1 ml-1 border-l-2 border-black pl-1.5">
                  <button
                    type="button"
                    onClick={() => setIsLeaderboardDocked(true)}
                    title="Dock Standings to Header Bar [L]"
                    className="p-1 hover:bg-arcade-yellow border border-black rounded-xs transition-colors flex items-center justify-center bg-white"
                  >
                    <ArcadeIcon name="pin" size={24} className="w-3.5 h-3.5 text-black" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsLeaderboardMinimized(false)}
                    title="Expand Standings [L]"
                    className="p-1 hover:bg-arcade-yellow border border-black rounded-xs transition-colors flex items-center justify-center bg-white"
                  >
                    <ArcadeIcon name="plus" size={24} className="w-3.5 h-3.5 text-black" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setLeaderboardCorner(cycleCorner(leaderboardCorner))}
                    title="Move Corner"
                    className="p-1 hover:bg-neutral-200 border border-black rounded-xs transition-colors flex items-center justify-center bg-white"
                  >
                    <ArcadeIcon name="move" size={24} className="w-3.5 h-3.5 text-black" />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className={`absolute ${getCornerClasses(leaderboardCorner, true)} z-20 w-80 transition-all`}>
              {/* Case A: Plaza Session Trophies */}
              {!activeGame && players.length > 0 && (
                <div className="bg-canvas border-[3.5px] border-black shadow-brutal-md p-3.5">
                  <div className="flex items-center justify-between border-b-2 border-black pb-2 mb-2.5">
                    <span className="font-extrabold text-xs uppercase tracking-wider text-black flex items-center gap-1.5">
                      <ArcadeIcon name="trophy" size={24} className="w-4 h-4 text-arcade-yellow fill-arcade-yellow" />
                      SESSION TROPHIES
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[10px] font-bold text-neutral-500 uppercase">
                        {players.length} IN PLAZA
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsLeaderboardDocked(true)}
                        title="Dock Standings to Header Bar [L]"
                        className="p-1 hover:bg-arcade-yellow border border-black rounded-xs transition-colors flex items-center justify-center bg-white"
                      >
                        <ArcadeIcon name="pin" size={24} className="w-3.5 h-3.5 text-black" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsLeaderboardMinimized(true)}
                        title="Minimize Standings [L]"
                        className="p-1 hover:bg-neutral-200 border border-black rounded-xs transition-colors flex items-center justify-center bg-white"
                      >
                        <ArcadeIcon name="minus" size={24} className="w-3.5 h-3.5 text-black" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setLeaderboardCorner(cycleCorner(leaderboardCorner))}
                        title="Move Corner"
                        className="p-1 hover:bg-neutral-200 border border-black rounded-xs transition-colors flex items-center justify-center bg-white"
                      >
                        <ArcadeIcon name="move" size={24} className="w-3.5 h-3.5 text-black" />
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {sessionRankings.map((p, idx) => {
                      const pts = sessionScores[p.id] || 0;
                      const isHost = p.id === hostPlayerId;
                      return (
                        <div
                          key={p.id}
                          className="flex items-center justify-between px-2.5 py-1.5 border-2 border-black bg-white text-xs font-mono font-bold"
                        >
                          <div className="flex items-center gap-2">
                            <span className="text-neutral-500 font-black">{idx + 1}.</span>
                            <div className="w-3.5 h-3.5 border border-black rounded-sm" style={{ backgroundColor: p.color }} />
                            <span className="truncate max-w-[110px]">{p.name}</span>
                            {isHost && <ArcadeIcon name="crown" size={24} className="w-3.5 h-3.5 text-arcade-yellow fill-arcade-yellow shrink-0" />}
                          </div>
                          <span className="bg-arcade-yellow/40 px-1.5 py-0.5 border border-black text-[11px] font-black">
                            {pts} PTS
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Case B: Drift GP Race Leaderboard */}
              {activeGame === 'DRIFT_GP' && raceState === 'racing' && rankings.length > 0 && (
                <div className="bg-canvas border-[4px] border-black shadow-brutal-md p-4">
                  <div className="flex items-center justify-between border-b-2 border-black pb-2 mb-3">
                    <span className="font-extrabold text-sm uppercase tracking-wider text-black flex items-center gap-2">
                      <ArcadeIcon name="trophy" size={24} className="w-4 h-4 text-arcade-yellow" />
                      LEADERBOARD
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-xs font-bold text-neutral-600">
                        3-LAP SPRINT
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsLeaderboardMinimized(true)}
                        title="Minimize Standings [L]"
                        className="p-1 hover:bg-neutral-200 border border-black rounded-xs transition-colors flex items-center justify-center bg-white"
                      >
                        <ArcadeIcon name="minus" size={24} className="w-3.5 h-3.5 text-black" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setLeaderboardCorner(cycleCorner(leaderboardCorner))}
                        title="Move Corner"
                        className="p-1 hover:bg-neutral-200 border border-black rounded-xs transition-colors flex items-center justify-center bg-white"
                      >
                        <ArcadeIcon name="move" size={24} className="w-3.5 h-3.5 text-black" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {rankings.map((r) => {
                      const isLeader = r.rank === 1;
                      const isFinalLap = r.lap === TOTAL_LAPS;

                      return (
                        <div
                          key={r.playerId}
                          className={`border-2 border-black p-2 flex items-center justify-between transition-all ${
                            isLeader
                              ? 'bg-arcade-yellow/30 shadow-brutal-sm font-bold'
                              : 'bg-white'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <div
                              className={`w-7 h-7 rounded-sm border-2 border-black flex items-center justify-center font-mono font-extrabold text-xs shadow-brutal-sm ${
                                r.rank === 1
                                  ? 'bg-arcade-yellow text-black'
                                  : r.rank === 2
                                  ? 'bg-arcade-cyan text-black'
                                  : r.rank === 3
                                  ? 'bg-arcade-orange text-white'
                                  : 'bg-neutral-200 text-black'
                              }`}
                            >
                              {r.rank}
                            </div>

                            <div
                              className="w-4 h-4 rounded-sm border border-black"
                              style={{ backgroundColor: r.color }}
                            />
                            <span className="font-mono text-sm font-extrabold text-black">
                              {r.name}
                            </span>
                          </div>

                          <div>
                            {r.finished ? (
                              <span className="font-mono text-xs font-extrabold text-arcade-green bg-green-100 border border-black px-1.5 py-0.5 rounded-sm">
                                {formatRaceTime(r.finishTime)}
                              </span>
                            ) : isFinalLap ? (
                              <span className="font-mono text-xs font-extrabold text-arcade-pink bg-pink-100 border border-black px-1.5 py-0.5 rounded-sm animate-pulse">
                                FINAL LAP!
                              </span>
                            ) : (
                              <span className="font-mono text-xs font-bold text-neutral-600">
                                LAP {r.lap}/{TOTAL_LAPS}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Case C: Bass Derby Standings */}
              {activeGame === 'BASS_DERBY' && raceState !== 'podium' && derbyState && (
                <div className="bg-canvas border-[4px] border-black shadow-brutal-md p-4">
                  <div className="flex items-center justify-between border-b-2 border-black pb-2 mb-3">
                    <span className="font-extrabold text-sm uppercase tracking-wider text-black flex items-center gap-2">
                      <ArcadeIcon name="fish" size={24} className="w-4 h-4 text-arcade-cyan fill-arcade-cyan" />
                      DERBY STANDINGS
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-xs font-bold text-neutral-600 uppercase">
                        {derbySession.derbyDuration}S • BEST 3
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsLeaderboardMinimized(true)}
                        title="Minimize Standings [L]"
                        className="p-1 hover:bg-neutral-200 border border-black rounded-xs transition-colors flex items-center justify-center bg-white"
                      >
                        <ArcadeIcon name="minus" size={24} className="w-3.5 h-3.5 text-black" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setLeaderboardCorner(cycleCorner(leaderboardCorner))}
                        title="Move Corner"
                        className="p-1 hover:bg-neutral-200 border border-black rounded-xs transition-colors flex items-center justify-center bg-white"
                      >
                        <ArcadeIcon name="move" size={24} className="w-3.5 h-3.5 text-black" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {Object.entries(derbyState.anglers)
                      .sort(([, a], [, b]) => b.score - a.score)
                      .map(([id, a], idx) => {
                        const p = players.find((item) => item.id === id);
                        const isLeader = idx === 0;

                        return (
                          <div
                            key={id}
                            className={`border-2 border-black p-2 flex items-center justify-between transition-all ${
                              isLeader ? 'bg-arcade-yellow/30 shadow-brutal-sm font-bold' : 'bg-white'
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <div
                                className={`w-7 h-7 rounded-sm border-2 border-black flex items-center justify-center font-mono font-extrabold text-xs shadow-brutal-sm ${
                                  idx === 0
                                    ? 'bg-arcade-yellow text-black'
                                    : idx === 1
                                    ? 'bg-arcade-cyan text-black'
                                    : idx === 2
                                    ? 'bg-arcade-orange text-white'
                                    : 'bg-neutral-200 text-black'
                                }`}
                              >
                                {idx + 1}
                              </div>
                              <div
                                className="w-4 h-4 rounded-sm border border-black"
                                style={{ backgroundColor: p?.color || '#00C2FF' }}
                              />
                              <span className="font-mono text-sm font-extrabold text-black truncate max-w-[110px]">
                                {p?.name || id}
                                <span className="flex gap-1 text-[9px] mt-1">{[0,1,2].map(slot=><span key={slot} className="border border-black px-1 bg-white">{a.bestCatches?.[slot] ? `${a.bestCatches[slot].weight}lb / ${a.bestCatches[slot].points}` : '—'}</span>)}</span>
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 font-mono text-xs font-black">
                              <span className="bg-arcade-cyan/20 border border-black px-2 py-0.5 rounded-sm">
                                {a.score} PTS
                              </span>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* Case D: Sumo Island Standings */}
              {activeGame === 'SUMO_ISLAND' && sumoState && (
                <div className="bg-canvas border-[4px] border-black shadow-brutal-md p-4">
                  <div className="flex items-center justify-between border-b-2 border-black pb-2 mb-3">
                    <span className="font-extrabold text-sm uppercase tracking-wider text-black flex items-center gap-2">
                      <ArcadeIcon name="flame" size={24} className="w-4 h-4 text-arcade-pink fill-arcade-pink" />
                      SUMO DERBY
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-xs font-bold text-neutral-600 uppercase">
                        SAFE {Math.round((sumoState.safeScale ?? 1)*100)}%
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsLeaderboardDocked(true)}
                        title="Dock Standings to Header Bar [L]"
                        className="p-1 hover:bg-arcade-yellow border border-black rounded-xs transition-colors flex items-center justify-center bg-white"
                      >
                        <ArcadeIcon name="pin" size={24} className="w-3.5 h-3.5 text-black" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsLeaderboardMinimized(true)}
                        title="Minimize Standings [L]"
                        className="p-1 hover:bg-neutral-200 border border-black rounded-xs transition-colors flex items-center justify-center bg-white"
                      >
                        <ArcadeIcon name="minus" size={24} className="w-3.5 h-3.5 text-black" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setLeaderboardCorner(cycleCorner(leaderboardCorner))}
                        title="Move Corner"
                        className="p-1 hover:bg-neutral-200 border border-black rounded-xs transition-colors flex items-center justify-center bg-white"
                      >
                        <ArcadeIcon name="move" size={24} className="w-3.5 h-3.5 text-black" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {Object.values(sumoState.karts).map((k, idx) => (
                      <div
                        key={k.id}
                        className={`flex items-center justify-between px-2.5 py-1.5 border-2 border-black text-xs font-mono font-bold ${
                          k.isAlive ? 'bg-white' : 'bg-neutral-200 text-neutral-500 line-through opacity-70'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-neutral-500">{idx + 1}.</span>
                          <div className="w-3.5 h-3.5 border border-black rounded-xs" style={{ backgroundColor: k.color }} />
                          <span className="truncate max-w-[110px]">{k.name}</span>
                        </div>
                        <span
                          className={`px-1.5 py-0.5 border border-black text-[10px] font-black ${
                            k.isAlive ? 'bg-arcade-green text-black' : 'bg-arcade-pink text-white'
                          }`}
                        >
                          {k.isAlive ? (k.isRamming ? <><ArcadeIcon name="zap" /> RAMMING</> : '● ALIVE') : <><ArcadeIcon name="out" /> OUT</>}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )
        )
      )}

      {/* 5.5 3-Game Party Tourney Interlude Overlay */}
      {tourneyInterlude && (
        <div className="absolute inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-8 select-none">
          <div className="bg-canvas border-[6px] border-black shadow-brutal-lg p-8 max-w-2xl w-full flex flex-col items-center animate-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 mb-2">
              <ArcadeIcon name="trophy" size={24} className="w-8 h-8 text-arcade-yellow fill-arcade-yellow animate-bounce" />
              <h2 className="font-extrabold text-3xl uppercase tracking-wider text-black">
                ROUND {tourneyInterlude.currentRound}/{tourneyInterlude.totalRounds} COMPLETED!
              </h2>
            </div>
            <div className="bg-arcade-yellow border-2 border-black px-4 py-1.5 font-mono font-black text-sm uppercase mb-4 shadow-brutal-xs">
              <ArcadeIcon name="zap" /> NEXT UP: {(contentMode==='mature'?roomCartridge(tourneyInterlude.nextGame,true)?.subtitle:tourneyInterlude.nextGame.replace('_', ' '))} IN {tourneyInterlude.countdown}S...
            </div>
            <div className="w-full space-y-2 mb-4">
              {Object.entries(tourneyInterlude.sessionScores)
                .sort(([, a], [, b]) => b - a)
                .map(([pid, pts], idx) => {
                  const p = players.find((item) => item.id === pid);
                  return (
                    <div key={pid} className="flex items-center justify-between px-3 py-2 border-2 border-black bg-white font-mono font-bold text-sm">
                      <div className="flex items-center gap-2.5">
                        <span className="text-neutral-500 font-black">{idx + 1}.</span>
                        <div className="w-4 h-4 border border-black rounded-xs" style={{ backgroundColor: p?.color || '#FFD600' }} />
                        <span className="font-extrabold text-black">{p?.name || pid}</span>
                      </div>
                      <span className="bg-arcade-yellow/40 border border-black px-2 py-0.5 font-black">
                        {pts} PTS
                      </span>
                    </div>
                  );
                })}
            </div>
            <div className="w-full bg-neutral-200 border-2 border-black h-3 overflow-hidden">
              <div
                className="bg-arcade-green h-full transition-all duration-1000"
                style={{ width: `${((6 - tourneyInterlude.countdown) / 6) * 100}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* 5.6 3-Game Party Tourney Grand Champions Podium */}
      {tourneyGrandFinish && (
        <div className="absolute inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-8 select-none">
          <div className="bg-canvas border-[6px] border-black shadow-brutal-lg p-8 max-w-3xl w-full flex flex-col items-center animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3 mb-2">
              <ArcadeIcon name="trophy" size={24} className="w-12 h-12 text-arcade-yellow fill-arcade-yellow animate-bounce" />
              <h1 className="font-extrabold text-4xl uppercase tracking-tight text-black">
                {contentMode==='mature'?'LAST RITES GRAND CHAMPION!':'PARTY NIGHT GRAND CHAMPION!'}
              </h1>
              <ArcadeIcon name="trophy" size={24} className="w-12 h-12 text-arcade-yellow fill-arcade-yellow animate-bounce" />
            </div>
            <p className="font-mono text-sm font-extrabold text-neutral-600 uppercase tracking-widest mb-6">
              Cumulative Trophy Standings Across All 3 Gauntlet Games
            </p>
            <div className="w-full space-y-2.5 mb-6">
              {Object.entries(tourneyGrandFinish.sessionScores)
                .sort(([, a], [, b]) => b - a)
                .map(([pid, pts], idx) => {
                  const p = players.find((item) => item.id === pid);
                  const isWinner = idx === 0;
                  return (
                    <div
                      key={pid}
                      className={`flex items-center justify-between px-4 py-3 border-[3px] border-black shadow-brutal-xs font-mono font-bold text-base ${
                        isWinner ? 'bg-arcade-yellow' : 'bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-extrabold text-lg">{idx + 1}.</span>
                        <div className="w-6 h-6 border-2 border-black rounded-sm" style={{ backgroundColor: p?.color || '#FFD600' }} />
                        <span className="font-extrabold text-black text-lg">{p?.name || pid}</span>
                        {isWinner && <ArcadeIcon name="crown" size={24} className="w-5 h-5 text-arcade-orange fill-arcade-orange" />}
                      </div>
                      <span className="bg-black text-white px-3 py-1 font-extrabold text-base border border-black">
                        {pts} TROPHY PTS
                      </span>
                    </div>
                  );
                })}
            </div>
            <button
              onClick={() => {
                setTourneyGrandFinish(null);
                handleReturnPlaza();
              }}
              className="btn-arcade bg-arcade-green text-black border-[4px] border-black shadow-brutal-lg py-4 px-8 font-extrabold text-xl tracking-wider uppercase flex items-center gap-2 hover:bg-emerald-400"
            >
              <span><ArcadeIcon name="home" /> RETURN TO PLAZA</span>
            </button>
          </div>
        </div>
      )}

      {/* 6. Synced 3 - 2 - 1 - GO! Countdown Overlay */}
      {countdownStep !== null && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center pointer-events-none select-none">
          <div className="animate-bounce">
            {countdownStep === 3 && (
              <div className="bg-arcade-orange text-white font-mono font-extrabold text-9xl px-12 py-6 border-[8px] border-black shadow-brutal-lg -rotate-3 scale-110">
                3
              </div>
            )}
            {countdownStep === 2 && (
              <div className="bg-arcade-yellow text-black font-mono font-extrabold text-9xl px-12 py-6 border-[8px] border-black shadow-brutal-lg rotate-2 scale-115">
                2
              </div>
            )}
            {countdownStep === 1 && (
              <div className="bg-arcade-cyan text-black font-mono font-extrabold text-9xl px-12 py-6 border-[8px] border-black shadow-brutal-lg -rotate-1 scale-120">
                1
              </div>
            )}
            {countdownStep === 0 && (
              <div className="bg-arcade-green text-black font-mono font-extrabold text-9xl px-16 py-6 border-[8px] border-black shadow-brutal-lg scale-125 animate-pulse">
                GO!
              </div>
            )}
          </div>
        </div>
      )}

      {/* 7. Full-Screen Grand Prix / Derby Podium Overlay */}
      {raceState === 'podium' && (
        <div className="absolute inset-0 z-50 bg-[#FFFDF7] flex items-center justify-center p-8 select-none">
          <div className="bg-canvas border-[6px] border-black shadow-brutal-lg p-8 max-w-3xl w-full flex flex-col items-center animate-in fade-in zoom-in-95 duration-200">
            {activeGame&&<CartridgeIdentity gameId={activeGame} victory/>}
            {/* Podium Header */}
            <div className="flex items-center gap-3 mb-2">
              <ArcadeIcon name="trophy" size={24} className="w-10 h-10 text-arcade-yellow fill-arcade-yellow animate-bounce" />
              <h2 className="font-extrabold text-4xl tracking-tight text-black uppercase">
                {activeGame === 'BASS_DERBY'
                  ? 'BASS DERBY PODIUM'
                  : activeGame === 'SUMO_ISLAND'
                  ? 'SUMO DERBY PODIUM'
                  : 'GRAND PRIX PODIUM'}
              </h2>
              <ArcadeIcon name="trophy" size={24} className="w-10 h-10 text-arcade-yellow fill-arcade-yellow animate-bounce" />
            </div>
            <p className="font-mono text-sm font-bold text-neutral-600 uppercase tracking-widest mb-8">
              {activeGame === 'BASS_DERBY'
                ? 'Fishing Derby Monster Catch Championship'
                : activeGame === 'SUMO_ISLAND'
                ? 'Last Kart Standing Vehicular Bumper Derby'
                : '3-Lap Championship Final Results'}
            </p>

            {/* 3 Pedestal Blocks */}
            <div className="flex items-end justify-center gap-4 w-full mb-8">
              {/* 2nd Place Pedestal (Silver) */}
              <div className="flex-1 flex flex-col items-center">
                {podiumResults[1] && (
                  <div className="flex flex-col items-center mb-2">
                    <div
                      className="w-12 h-12 rounded-xl border-[3px] border-black shadow-brutal-sm flex items-center justify-center font-mono font-extrabold text-lg text-black mb-1"
                      style={{ backgroundColor: podiumResults[1].color }}
                    >
                      {podiumResults[1].name.slice(0,2)}
                    </div>
                    <span className="font-extrabold text-sm text-black">
                      {podiumResults[1].name}
                    </span>
                    <span className="font-mono text-xs font-bold text-neutral-600">
                      {activeGame === 'BASS_DERBY'
                        ? `${podiumResults[1].progressScore} PTS`
                        : activeGame === 'SUMO_ISLAND'
                        ? `RANK ${podiumResults[1].rank}`
                        : formatRaceTime(podiumResults[1].finishTime)}
                    </span>
                  </div>
                )}
                <div className="w-full h-36 bg-arcade-cyan border-[4px] border-black shadow-brutal-md flex flex-col items-center justify-center">
                  <ArcadeIcon name="medal" size={24} className="w-8 h-8 text-black mb-1" />
                  <span className="font-mono font-extrabold text-3xl text-black">
                    {activeGame==='SUMO_ISLAND' ? `#${podiumResults[1]?.rank || 2}` : '2ND'}
                  </span>
                </div>
              </div>

              {/* 1st Place Pedestal (Gold - Highest) */}
              <div className="flex-1 flex flex-col items-center">
                {podiumResults[0] && (
                  <div className="flex flex-col items-center mb-2">
                    <ArcadeIcon name="trophy" size={24} className="w-7 h-7 text-arcade-yellow fill-arcade-yellow mb-1 animate-pulse" />
                    <div
                      className="w-14 h-14 rounded-xl border-[3px] border-black shadow-brutal flex items-center justify-center font-mono font-extrabold text-xl text-black mb-1"
                      style={{ backgroundColor: podiumResults[0].color }}
                    >
                      {podiumResults[0].name.slice(0,2)}
                    </div>
                    <span className="font-extrabold text-base text-black">
                      {podiumResults[0].name}
                    </span>
                    <span className="font-mono text-sm font-bold text-neutral-800">
                      {activeGame === 'BASS_DERBY'
                        ? `${podiumResults[0].progressScore} PTS`
                        : activeGame === 'SUMO_ISLAND'
                        ? (podiumResults.filter(r=>r.rank===1).length>1 ? 'SHARED VICTORY' : 'LAST KART STANDING')
                        : formatRaceTime(podiumResults[0].finishTime)}
                    </span>
                  </div>
                )}
                <div className="w-full h-48 bg-arcade-yellow border-[4px] border-black shadow-brutal-md flex flex-col items-center justify-center">
                  <ArcadeIcon name="award" size={24} className="w-10 h-10 text-black mb-1" />
                  <span className="font-mono font-extrabold text-4xl text-black">
                    {activeGame==='SUMO_ISLAND' ? `#${podiumResults[0]?.rank || 1}` : '1ST'}
                  </span>
                </div>
              </div>

              {/* 3rd Place Pedestal (Bronze) */}
              <div className="flex-1 flex flex-col items-center">
                {podiumResults[2] && (
                  <div className="flex flex-col items-center mb-2">
                    <div
                      className="w-12 h-12 rounded-xl border-[3px] border-black shadow-brutal-sm flex items-center justify-center font-mono font-extrabold text-lg text-black mb-1"
                      style={{ backgroundColor: podiumResults[2].color }}
                    >
                      {podiumResults[2].name.slice(0,2)}
                    </div>
                    <span className="font-extrabold text-sm text-black">
                      {podiumResults[2].name}
                    </span>
                    <span className="font-mono text-xs font-bold text-neutral-600">
                      {activeGame === 'BASS_DERBY'
                        ? `${podiumResults[2].progressScore} PTS`
                        : activeGame === 'SUMO_ISLAND'
                        ? '3RD PLACE'
                        : formatRaceTime(podiumResults[2].finishTime)}
                    </span>
                  </div>
                )}
                <div className="w-full h-28 bg-arcade-orange border-[4px] border-black shadow-brutal-md flex flex-col items-center justify-center">
                  <ArcadeIcon name="medal" size={24} className="w-7 h-7 text-white mb-1" />
                  <span className="font-mono font-extrabold text-2xl text-white">
                    {activeGame==='SUMO_ISLAND' ? `#${podiumResults[2]?.rank || 3}` : '3RD'}
                  </span>
                </div>
              </div>
            </div>

            {/* Remaining Finishers list (if > 3 players) */}
            {contentMode==='mature' && activeGame==='DRIFT_GP' && <CombatAwards results={podiumResults}/>}
            {podiumResults.length > 3 && (
              <div className="w-full border-2 border-black p-3 bg-neutral-100 mb-6 flex flex-wrap gap-4 justify-center">
                {podiumResults.slice(3).map((r) => (
                  <div key={r.playerId} className="flex items-center gap-2 font-mono text-xs font-bold">
                    <span>{r.rank}th:</span>
                    <div className="w-3 h-3 border border-black" style={{ backgroundColor: r.color }} />
                    <span>
                      {r.name} (
                      {activeGame === 'BASS_DERBY'
                        ? `${r.progressScore} PTS`
                        : activeGame === 'SUMO_ISLAND'
                        ? `RANK ${r.rank}`
                        : formatRaceTime(r.finishTime)}
                      )
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Action Buttons: Play Again & Back to Plaza */}
            <div className="flex items-center gap-4">
              <button
                onClick={handlePlayAgain}
                className="btn-arcade bg-arcade-green text-black border-[4px] border-black shadow-brutal-lg py-4 px-8 font-extrabold text-xl tracking-wider uppercase flex items-center gap-3 hover:bg-emerald-400"
              >
                <ArcadeIcon name="recovery" size={24} className="w-6 h-6" />
                <span>PLAY AGAIN</span>
              </button>

              <button
                onClick={handleReturnPlaza}
                className="btn-arcade bg-arcade-yellow text-black border-[4px] border-black shadow-brutal-lg py-4 px-8 font-extrabold text-xl tracking-wider uppercase flex items-center gap-3 hover:bg-yellow-300"
              >
                <ArcadeIcon name="left" size={24} className="w-6 h-6" />
                <span>BACK TO PLAZA</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7.5 Live 2D Circuit Radar Mini-Map (During DRIFT GP Racing & Countdown) */}
      {activeGame === 'DRIFT_GP' && (raceState === 'racing' || raceState === 'countdown') && (
        <CircuitRadarMap trackId={selectedTrackId} rankings={rankings} raceState={raceState} />
      )}

      {/* 8. Bottom Status Bar */}
      {/* 8A. PLAZA MODE: Instruction Banner + Connected Racers */}
      {!activeGame && (
        <footer className="host-dock">
          <div className="host-roster">
            <strong><ArcadeIcon name="gamepad" size={18} /> Players <span>{players.length}/8</span></strong>
            {players.length === 0 ? <p>Scan the QR code to join the plaza.</p> : (
              <div className="roster-members">{players.map(player => (
                <span key={player.id}><i style={{ backgroundColor: player.color }} />{player.name}
                  {player.id === crownedPlayer?.id && <ArcadeIcon name="crown" aria-label="Host" size={16} />}
                </span>
              ))}</div>
            )}
          </div>
          <button className="host-channel-button" onClick={()=>setChannels(true)}>[M] GAME LIBRARY</button>
          <CartridgeTray onLaunch={handleLaunchGame} />
        </footer>
      )}
      </>}
    </div></ContentModeContext.Provider>
  );
}
