import { beginTutorial, syncTutorial, endTutorial, tutorialReady, advanceTutorial } from './src/game/tutorial';
import { createSmashCourtNetwork } from './src/game/smash/network';
import { createTiltGauntletNetwork } from './src/game/tilt/network';
import {createArcheryNetwork} from './src/game/archery/network';
import { createBowlingNetwork } from './src/game/bowling/network';
import { sanitizeProfile } from './src/lib/personalization';
import { randomBytes, randomInt } from 'node:crypto';
import { SUMO_MAPS } from './src/game/sumo/maps';
import { TRACK_REGISTRY } from './src/game/drift/tracks';
import { createServer } from 'http';
import { parse } from 'url';
import os from 'os';
import fs from 'fs';
import path from 'path';
import next from 'next';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { RoomState, PlayerData, type PlayerJoinRequest, SensorInput, PLAYER_PALETTE, WorldStatePacket } from './src/lib/types';

const dev = process.env.NODE_ENV !== 'production';
const hostname = '0.0.0.0';
const port = parseInt(process.env.PORT || '3000', 10);

function getLocalIp(): string {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const net of interfaces[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return 'localhost';
}

let currentTunnelUrl: string | null = null;

async function checkTunnelUrl(): Promise<string | null> {
  // 1. Check environment variable
  if (process.env.TUNNEL_URL) {
    return process.env.TUNNEL_URL;
  }
  // 2. Check .tunnel_url file written by playtest runner once edge DNS is verified live
  // The playtest runner forwards its shared tunnel to port 3000.
  if (port !== 3000) return null;
  const tunnelFile = path.join(process.cwd(), '.tunnel_url');
  if (fs.existsSync(tunnelFile)) {
    try {
      const stats = fs.statSync(tunnelFile);
      // Ensure file was written within last 30 minutes (not a stale previous session)
      if (Date.now() - stats.mtimeMs < 30 * 60 * 1000) {
        const url = fs.readFileSync(tunnelFile, 'utf8').trim();
        if (url.startsWith('https://') && url.includes('trycloudflare.com')) {
          return url;
        }
      }
    } catch {}
  }
  return null;
}

async function getTunnelUrl(): Promise<string | null> {
  if (currentTunnelUrl) return currentTunnelUrl;
  currentTunnelUrl = await checkTunnelUrl();
  return currentTunnelUrl;
}

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

// In-memory rooms: roomCode -> RoomState
const rooms = new Map<string, RoomState>();
// Tokens never leave the owning controller. Player rooms route to the current transport.
const recovery = new Map<string, { roomCode: string; playerId: string; socketId: string | null; actionSerial?:number; timer?: ReturnType<typeof setTimeout> }>();
const graceMs = Math.max(100, Number(process.env.RECONNECT_GRACE_MS) || 30000);


// Lookup: socketId -> { type: 'host' | 'player', roomCode: string, playerId?: string }
const socketRegistry = new Map<string, { type: 'host' | 'player'; roomCode: string; playerId?: string }>();

// Alphabet excluding ambiguous characters: 0, O, I, 1, L
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += CODE_CHARS.charAt(randomInt(CODE_CHARS.length));
  }
  // Ensure unique
  if (rooms.has(code)) {
    return generateRoomCode();
  }
  return code;
}

app.prepare().then(() => {
  const httpServer = createServer(async (req, res) => {
    try {
      const parsedUrl = parse(req.url!, true);
      await handle(req, res, parsedUrl);
    } catch (err) {
      console.error('Error handling request:', err);
      res.statusCode = 500;
      res.end('Internal Server Error');
    }
  });

  const io = new SocketIOServer(httpServer, {
    // Browsers use the same origin for the TV, phone, and Socket.IO handshake.
    allowRequest: (request, accept) => {
      const origin = request.headers.origin;
      if (origin === undefined) return accept(null, true);
      try {
        const url = new URL(origin);
        accept(null, ['http:', 'https:'].includes(url.protocol) && url.host === request.headers.host);
      } catch {
        accept(null, false);
      }
    },
    // Low latency settings
    transports: ['websocket', 'polling'],
  });

  const loads = new Map<string, { revision: number; pending: Set<string>; timer: ReturnType<typeof setTimeout> }>();
  const driftState = (room: RoomState) => ({ drivers:Object.values(room.players).map(p=>({id:p.id,name:p.name,connected:p.connected,ready:!!room.driverReady?.[p.id]})), selectedTrackId: room.selectedTrackId, trackRevision: room.trackRevision, trackLoading: room.trackLoading, trackMessage: room.trackMessage, raceState: room.raceState });
  const broadcast = (room: RoomState, event: string, payload?: unknown) => {
    io.to(room.hostSocketId).emit(event, payload);
    for (const id of Object.keys(room.players)) io.to(id).emit(event, payload);
  };
  const smashNetwork=createSmashCourtNetwork(rooms,socketRegistry,broadcast,(room,event,data)=>io.to(room.hostSocketId).emit(event,data));
  const tiltNetwork=createTiltGauntletNetwork(rooms,socketRegistry,broadcast,(room,event,data)=>io.to(room.hostSocketId).emit(event,data));
  const archeryNetwork=createArcheryNetwork(rooms,socketRegistry,broadcast);
  const bowlingNetwork=createBowlingNetwork(rooms,socketRegistry,broadcast);
  const syncTrack = (room: RoomState) => broadcast(room, 'room:track_update', driftState(room));
  const cancelLoad = (room: RoomState, message = '') => {
    const load = loads.get(room.code);
    if (load) clearTimeout(load.timer);
    loads.delete(room.code);
    room.trackLoading = false;
    room.trackMessage = message;
  };
  const completeLoad = (room: RoomState) => {
    const load = loads.get(room.code);
    if (!load || load.pending.size) return;
    if (!tutorialReady(room)) { cancelLoad(room); syncTrack(room); return; }
    endTutorial(room,broadcast);
    cancelLoad(room);
    room.raceState = 'countdown';
    syncTrack(room);
    broadcast(room, 'race:countdown_start');
  };

  const beginRaceLoading = (room: RoomState) => {
        if (!tutorialReady(room)) return;
        const drivers=Object.values(room.players).filter(p=>p.connected);
        if(!drivers.length || drivers.some(p=>!room.driverReady?.[p.id])){
          room.trackMessage='Warm up and calibrate, then every connected driver must mark READY.';
          syncTrack(room);return;
        }
        room.trackLoading = true;
        room.trackMessage = 'Loading every screen…';
        room.trackRevision++;
        const pending = new Set([room.hostSocketId, ...Object.values(room.players).filter(p => p.connected).map(p => [...socketRegistry].find(([, e]) => e.playerId === p.id)?.[0]).filter((id): id is string => !!id)]);
        const timer = setTimeout(() => {
          if (!loads.has(room.code)) return;
          cancelLoad(room, 'A screen did not load within 20 seconds. Retry or disconnect that device.');
          room.raceState = 'lobby';
          syncTrack(room);
        }, 20000);
        loads.set(room.code, { revision: room.trackRevision, pending, timer });
        syncTrack(room);
  };

  const sumoLoads = new Map<string, { revision: number; pending: Set<string>; timer: ReturnType<typeof setTimeout> }>();
  const derbyState = (room: RoomState) => ({derbyDuration:room.derbyDuration,derbyRevision:room.derbyRevision,derbyPhase:room.derbyPhase});
  const syncDerby=(room:RoomState)=>broadcast(room,'room:derby_update',derbyState(room));
  const sumoState = (room: RoomState) => ({selectedSumoMapId:room.selectedSumoMapId,sumoRevision:room.sumoRevision,sumoLoading:room.sumoLoading,sumoMessage:room.sumoMessage,sumoPhase:room.sumoPhase});
  const syncSumo = (room: RoomState) => broadcast(room,'room:sumo_update',sumoState(room));
  const cancelSumo = (room: RoomState, message='') => {const l=sumoLoads.get(room.code);if(l)clearTimeout(l.timer);sumoLoads.delete(room.code);room.sumoLoading=false;room.sumoMessage=message;};
  const completeSumo = (room: RoomState) => {const l=sumoLoads.get(room.code);if(!l || l.pending.size)return; if(!tutorialReady(room)){cancelSumo(room);syncSumo(room);return;} endTutorial(room,broadcast);cancelSumo(room);room.sumoPhase='countdown';room.raceState='countdown';syncSumo(room);};
  const beginSumo = (room: RoomState) => {
    if(room.sumoPhase==='podium'){
      room.sumoPhase='lobby';room.raceState='lobby';beginTutorial(room,broadcast);syncSumo(room);broadcast(room,'sumo:reset');return;
    }
    if(!tutorialReady(room)) return;
    room.sumoRevision++;room.sumoLoading=true;room.sumoPhase='lobby';room.sumoMessage='Loading every screen…';
    const timer=setTimeout(()=>{cancelSumo(room,'A screen did not load within 20 seconds. Retry or disconnect that device.');syncSumo(room);},20000);
    sumoLoads.set(room.code,{revision:room.sumoRevision,pending:new Set([room.hostSocketId,...Object.values(room.players).filter(p => p.connected).map(p => [...socketRegistry].find(([, e]) => e.playerId === p.id)?.[0]).filter((id): id is string => !!id)]),timer});syncSumo(room);
  };

  // Poll for tunnel URL updates and notify TV hosts dynamically
  setInterval(async () => {
    const tunnel = await checkTunnelUrl();
    if (tunnel && tunnel !== currentTunnelUrl) {
      currentTunnelUrl = tunnel;
      console.log(`[Tunnel] Cloudflare HTTPS tunnel active: ${currentTunnelUrl}`);
      for (const [socketId, entry] of socketRegistry.entries()) {
        if (entry.type === 'host') {
          io.to(socketId).emit('host:tunnel_ready', { tunnelUrl: currentTunnelUrl });
        }
      }
    }
  }, 1500);

  io.on('connection', (socket: Socket) => {
    socket.on('tutorial:advance', input=>{
      const entry=socketRegistry.get(socket.id), room=entry && rooms.get(entry.roomCode);
      if(room && entry?.type==='player' && entry.playerId) advanceTutorial(room,entry.playerId,input,broadcast);
    });
    bowlingNetwork.attach(socket);archeryNetwork.attach(socket);tiltNetwork.attach(socket);smashNetwork.attach(socket);
    // TV Host creates a room
    socket.on('host:create', async () => {
      if(socketRegistry.has(socket.id))return;
      const roomCode = generateRoomCode();
      const newRoom: RoomState = {
        code: roomCode, contentMode:'clean',
        hostSocketId: socket.id,
        players: {}, sessionRoster: {},
        createdAt: Date.now(),
        activeGame: null, // Boot in PLAZA
        hostPlayerId: null, // First connected player becomes Crowned Host
        sessionScores: {},
        raceState: 'lobby',
        transmissionMode: 'auto',
        derbyDuration:90,derbyRevision:0,derbyPhase:'lobby',
        selectedTrackId: 'track-1', trackRevision: 0, trackLoading: false, trackMessage: '',
        selectedSumoMapId: 'island-ring', sumoRevision:0, sumoLoading:false, sumoMessage:'', sumoPhase:'lobby',
      };

      rooms.set(roomCode, newRoom);
      socketRegistry.set(socket.id, { type: 'host', roomCode });

      const localIp = getLocalIp();
      const tunnelUrl = await getTunnelUrl();
      console.log(`[Host] Created room ${roomCode} (socket: ${socket.id}, LAN IP: ${localIp}${tunnelUrl ? `, Tunnel: ${tunnelUrl}` : ''})`);
      socket.emit('host:created', { roomCode, localIp, tunnelUrl, contentMode:newRoom.contentMode });
    });

    // Mobile player attempts to join a room
    socket.on('player:join', ({ roomCode, nickname, sessionToken, preferredColor, profile }: PlayerJoinRequest = {}) => {
      if (socketRegistry.has(socket.id)) return;

      const cleanCode = (typeof roomCode === 'string' ? roomCode : '').toUpperCase().trim();
      const room = rooms.get(cleanCode);

      if (!room) {
        socket.emit('player:error', { message: `Room "${cleanCode}" expired. Enter the code shown on the TV.`, code: 'ROOM_EXPIRED' });
        return;
      }

      if (sessionToken !== undefined) {
        const saved = recovery.get(sessionToken);
        if (!saved || saved.roomCode !== cleanCode || !room.players[saved.playerId]) {
          socket.emit('player:error', { message: 'Recovery expired. Join again to create a new controller.', code: 'RECOVERY_EXPIRED' });
          return;
        }
        if (saved.socketId && io.sockets.sockets.has(saved.socketId)) {
          socket.emit('player:error', { message: 'This controller is open in another tab. Close it before recovering here.', code: 'DUPLICATE_TAB' });
          return;
        }
        clearTimeout(saved.timer);
        saved.socketId = socket.id;
        const player = room.players[saved.playerId];
        player.connected = true;
        if (!room.hostPlayerId) room.hostPlayerId = player.id;
        socket.join(player.id);
        socketRegistry.set(socket.id, { type: 'player', roomCode: cleanCode, playerId: player.id });
        if(room.trackLoading){cancelLoad(room,'A controller returned. Confirm readiness before starting.');room.raceState='lobby';}
        room.driverReady??={};room.driverReady[player.id]=false;
        if(room.activeGame==='DRIFT_GP')syncTrack(room);
        sumoLoads.get(room.code)?.pending.add(socket.id);
        bowlingNetwork.join(room,player);archeryNetwork.join(room,player);tiltNetwork.join(room,player);smashNetwork.join(room,player);
        socket.emit('player:joined', { player, contentMode:room.contentMode, sessionToken, recovered: true, roomCode: cleanCode, ...driftState(room), ...sumoState(room), ...derbyState(room), hostPlayerId: room.hostPlayerId, activeGame: room.activeGame, sessionScores: room.sessionScores,sessionRoster:room.sessionRoster });
        syncTutorial(room,broadcast);
        socket.emit('room:track_update', driftState(room)); socket.emit('room:sumo_update', sumoState(room)); socket.emit('room:derby_update', derbyState(room));
        io.to(room.hostSocketId).emit('host:player_connected', {player, hostPlayerId:room.hostPlayerId, sessionScores:room.sessionScores,sessionRoster:room.sessionRoster});
        broadcast(room,'room:session_update',{hostPlayerId:room.hostPlayerId,activeGame:room.activeGame,sessionScores:room.sessionScores,sessionRoster:room.sessionRoster});
        return;
      }
      const activePlayerCount = Object.keys(room.players).length;
      if (activePlayerCount >= 8) {
        socket.emit('player:error', { message: 'Room is full (max 8 players)!' });
        return;
      }

      // Find lowest available player number 1..8
      const usedNumbers = new Set(Object.values(room.players).map((p) => p.number));
      let playerNumber = 1;
      for (let n = 1; n <= 8; n++) {
        if (!usedNumbers.has(n)) {
          playerNumber = n;
          break;
        }
      }

      // Sanitize custom nickname (max 10 chars, uppercase, alphanumeric/spaces)
      let customName = (nickname || '').toString().trim().toUpperCase().replace(/[^A-Z0-9 _-]/g, '').slice(0, 10);
      if (!customName) {
        customName = `P${playerNumber}`;
      }

      const claimed = new Set(Object.values(room.players).map(player => player.color));
      const available = PLAYER_PALETTE.filter(entry => !claimed.has(entry.color));
      const palette = available.find(entry => entry.color === preferredColor) ?? available[0];
      const newPlayer: PlayerData = {
        id: socket.id,
        number: playerNumber,
        name: customName,
        color: palette.color,
        colorName: palette.colorName, profile:sanitizeProfile(profile ?? {avatar:(playerNumber-1)%4}),
        connected: true,
      };

      const token = randomBytes(32).toString('hex');
      recovery.set(token, {roomCode: cleanCode, playerId: newPlayer.id, socketId: socket.id});
      room.players[socket.id] = newPlayer;room.sessionRoster[newPlayer.id]=newPlayer;
      if(room.trackLoading){cancelLoad(room,'A new driver joined. Warm up together before starting.');room.raceState='lobby';}
      if(room.activeGame==='DRIFT_GP')syncTrack(room);
      sumoLoads.get(room.code)?.pending.add(socket.id);
      socketRegistry.set(socket.id, { type: 'player', roomCode: cleanCode, playerId: socket.id });

      // First player becomes Crowned Host
      if (!room.hostPlayerId) {
        room.hostPlayerId = socket.id;
      }
      if (room.sessionScores[socket.id] === undefined) {
        room.sessionScores[socket.id] = 0;
      }

      console.log(`[Player] ${newPlayer.name} joined room ${cleanCode} (${socket.id}, Host: ${room.hostPlayerId === socket.id ? 'YES' : 'NO'})`);

      bowlingNetwork.join(room,newPlayer);archeryNetwork.join(room,newPlayer);tiltNetwork.join(room,newPlayer);smashNetwork.join(room,newPlayer);
      // Confirm to player
      socket.emit('player:joined', {
        player: newPlayer, contentMode:room.contentMode, sessionToken: token, roomCode: cleanCode,
        ...driftState(room), ...sumoState(room), ...derbyState(room),
          hostPlayerId: room.hostPlayerId,
        activeGame: room.activeGame,
        sessionScores: room.sessionScores, sessionRoster:room.sessionRoster,
        transmissionMode: room.transmissionMode || 'auto',
      });

      socket.emit('room:track_update', driftState(room));
      socket.emit('room:sumo_update', sumoState(room)); socket.emit('room:derby_update',derbyState(room));

      syncTutorial(room,broadcast);
      // Notify TV host
      io.to(room.hostSocketId).emit('host:player_connected', {
        freshPair: true, player: newPlayer,
        ...driftState(room), ...sumoState(room), ...derbyState(room),
          hostPlayerId: room.hostPlayerId,
        sessionScores: room.sessionScores, sessionRoster:room.sessionRoster,
        transmissionMode: room.transmissionMode || 'auto',
      });

      // Sync updated session info to all racers in room
      for (const pid of Object.keys(room.players)) {
        io.to(pid).emit('room:session_update', {
          ...driftState(room), ...sumoState(room), ...derbyState(room),
          hostPlayerId: room.hostPlayerId,
          activeGame: room.activeGame,
          sessionScores: room.sessionScores, sessionRoster:room.sessionRoster,
          transmissionMode: room.transmissionMode || 'auto',
        });
      }
    });

    socket.on('player:profile', (value: unknown) => {
      const entry = socketRegistry.get(socket.id);
      const room = entry && rooms.get(entry.roomCode);
      const player = entry?.type === 'player' && room?.players[entry.playerId!];
      if (!player || !room) return;
      const profile = sanitizeProfile(value);
      if (JSON.stringify(player.profile) === JSON.stringify(profile)) return;
      player.profile = profile;
      broadcast(room, 'player:profile_updated', {player});
    });
    socket.on('player:leave', () => {
      const entry = socketRegistry.get(socket.id);
      if (!entry || entry.type !== 'player') return;
      const room = rooms.get(entry.roomCode), id = entry.playerId!;
      if (!room) return;
      for (const [token, saved] of recovery) if(saved.playerId===id) {clearTimeout(saved.timer);recovery.delete(token);}
      bowlingNetwork.depart(room,id,true);archeryNetwork.depart(room,id,true);tiltNetwork.depart(room,id,true);smashNetwork.depart(room,id,true);
      room.players[id].connected=false;
      delete room.players[id];
      syncTutorial(room,broadcast);
      if(room.hostPlayerId===id) room.hostPlayerId=Object.values(room.players).find(p=>p.connected)?.id??null;
      loads.get(room.code)?.pending.delete(socket.id);completeLoad(room);
      sumoLoads.get(room.code)?.pending.delete(socket.id);completeSumo(room);
      socketRegistry.delete(socket.id); socket.leave(id);
      io.to(room.hostSocketId).emit('host:player_disconnected',{playerId:id,hostPlayerId:room.hostPlayerId,sessionScores:room.sessionScores,sessionRoster:room.sessionRoster});
      broadcast(room,'room:session_update',{hostPlayerId:room.hostPlayerId,activeGame:room.activeGame,sessionScores:room.sessionScores,sessionRoster:room.sessionRoster});
      socket.emit('player:error',{code:'LEFT',message:'You left the room. Join again whenever you like.'});
    });

    // Mobile player streams 60Hz sensor inputs (Kart + Plaza)
    socket.on('sensor:update', (input: SensorInput) => {
      const entry = socketRegistry.get(socket.id);
      if (!entry || entry.type !== 'player') return;

      const room = rooms.get(entry.roomCode);
      if (!room) return;

      // Direct low-latency volatile relay to TV host (drops stale queued packets during Wi-Fi hiccups)
      io.to(room.hostSocketId).volatile.emit('player:input', {
        playerId: entry.playerId,
        steer: typeof input.steer === 'number' ? input.steer : 0,
        throttle: typeof input.throttle === 'number' ? input.throttle : 0,
        drift: !!input.drift,
        ramBoost: !!input.ramBoost,
        shockwave: !!input.shockwave,
        castPower: typeof input.castPower === 'number' ? Math.max(0, Math.min(1, input.castPower)) : undefined,
        aimSteer: typeof input.aimSteer === 'number' ? Math.max(-1, Math.min(1, input.aimSteer)) : 0,
        pullSteer: typeof input.pullSteer === 'number' ? Math.max(-1, Math.min(1, input.pullSteer)) : 0,
        jigTrigger: !!input.jigTrigger,
        fire: room.contentMode === 'mature' && room.activeGame === 'DRIFT_GP' && input.fire === true,
        useItem: !!input.useItem,
        moveX: typeof input.moveX === 'number' ? input.moveX : 0,
        moveZ: typeof input.moveZ === 'number' ? input.moveZ : 0,
        jump: !!input.jump,
        emote: !!input.emote,
        castTrigger: !!input.castTrigger,
        yankTrigger: !!input.yankTrigger,
        reelVelocity: typeof input.reelVelocity === 'number' ? input.reelVelocity : 0,
      });
    });

    // Mobile player triggers discrete fishing action (cast, yank, reel)
    let lastFishingAction=-1;
    socket.on('fishing:action', (payload) => {
      const entry=socketRegistry.get(socket.id);if(!entry||entry.type!=='player')return;
      const room=rooms.get(entry.roomCode);
      if(!room||room.activeGame!=='BASS_DERBY'||room.derbyPhase!=='countdown'||payload?.revision!==room.derbyRevision||!Number.isSafeInteger(payload.id)||payload.id<=lastFishingAction||!['cast','yank','jig'].includes(payload.action))return;
      lastFishingAction=payload.id;
      const saved=[...recovery.values()].find(r=>r.playerId===entry.playerId&&r.roomCode===room.code);
      if(!saved)return;
      saved.actionSerial=(saved.actionSerial??0)+1;
      const finite=(v:number,min:number,max:number)=>Number.isFinite(v)?Math.max(min,Math.min(max,v)):0;
      io.to(room.hostSocketId).emit('player:fishing_action',{playerId:entry.playerId,id:saved.actionSerial,action:payload.action,power:finite(payload.castPower,0,1),aim:finite(payload.aim,-1,1)});
    });
    socket.on('host:set_derby_duration', (payload) => {
      const entry=socketRegistry.get(socket.id);if(!entry)return;const room=rooms.get(entry.roomCode);
      if(!room||room.activeGame!=='BASS_DERBY'||(entry.type!=='host'&&room.hostPlayerId!==entry.playerId)||room.derbyPhase!=='lobby'||![90,120].includes(payload?.duration))return;
      room.derbyDuration=payload.duration;syncDerby(room);
    });
    socket.on('host:start_derby',()=>{
      const entry=socketRegistry.get(socket.id);if(!entry)return;const room=rooms.get(entry.roomCode);
      if(!room||room.activeGame!=='BASS_DERBY'||(entry.type!=='host'&&room.hostPlayerId!==entry.playerId)||room.derbyPhase==='countdown')return;
      if(room.derbyPhase==='podium'){
        room.derbyPhase='lobby';room.raceState='lobby';beginTutorial(room,broadcast);syncDerby(room);broadcast(room,'derby:reset');return;
      }
      if(!tutorialReady(room))return;
      endTutorial(room,broadcast);
      room.derbyRevision++;room.derbyPhase='countdown';room.raceState='countdown';syncDerby(room);
    });

    // Mobile player triggers wave/emote in Plaza
    socket.on('plaza:emote', () => {
      const entry = socketRegistry.get(socket.id);
      if (!entry || entry.type !== 'player') return;

      const room = rooms.get(entry.roomCode);
      if (!room) return;

      io.to(room.hostSocketId).emit('plaza:player_emote', { playerId: entry.playerId });
    });

    // Mobile player explicitly triggers item activation in Kart
    socket.on('player:use_item', () => {
      const entry = socketRegistry.get(socket.id);
      if (!entry || entry.type !== 'player') return;

      const room = rooms.get(entry.roomCode);
      if (!room) return;

      io.to(room.hostSocketId).emit('player:use_item', { playerId: entry.playerId });
    });

    // Game Library navigation from the crowned host controller
    socket.on('launcher:input', (command: string) => {
      const entry = socketRegistry.get(socket.id);
      if (entry?.type !== 'player') return;
      const room = rooms.get(entry.roomCode);
      if (!room || room.activeGame || entry.playerId !== room.hostPlayerId) return;
      if (['open','close','left','right','up','down','select'].includes(command)) {
        io.to(room.hostSocketId).emit('launcher:input', command);
      }
    });

    socket.on('host:launch_game', ({ gameId }: { gameId: string }) => {
      const entry = socketRegistry.get(socket.id);
      if (!entry) return;

      const room = rooms.get(entry.roomCode);
      if (!room) return;
      if (entry.type !== 'host' && room.hostPlayerId !== entry.playerId) return;
      cancelLoad(room);


      if (!['DRIFT_GP', 'BASS_DERBY', 'SUMO_ISLAND', 'BOWLING_CLUB', 'ARCHERY_GROVE', 'TILT_GAUNTLET', 'SMASH_COURT', 'PARTY_TOURNEY'].includes(gameId)) return;
      bowlingNetwork.clear(room);archeryNetwork.clear(room);tiltNetwork.clear(room);smashNetwork.clear(room);
      room.trackRevision++; room.driverReady={};
      syncTrack(room);
      if (gameId === 'PARTY_TOURNEY') {
        room.tourneyState = {
          active: true,
          currentGameIndex: 0,
          playlist: ['DRIFT_GP', 'BASS_DERBY', 'SUMO_ISLAND'],
          interludeCountdown: 0,
          finalPodium: false,
        };
        const firstGame = 'DRIFT_GP';
        room.activeGame = firstGame;
        beginTutorial(room,broadcast);
        room.raceState = 'lobby';
        console.log(`[OS] Launching 3-Game Party Night Tourney in room ${room.code}! Starting Game 1: ${firstGame}`);

        io.to(room.hostSocketId).emit('game:launched', { gameId: firstGame, tourneyState: room.tourneyState });
        for (const playerId of Object.keys(room.players)) {
          io.to(playerId).emit('game:launched', { gameId: firstGame, tourneyState: room.tourneyState });
        }
      } else {
        room.tourneyState = undefined;
        cancelSumo(room);room.sumoPhase='lobby';room.sumoRevision++;
        room.activeGame = gameId; if(gameId==='SMASH_COURT')smashNetwork.reset(room); if(gameId==='TILT_GAUNTLET')tiltNetwork.reset(room); if(gameId==='BOWLING_CLUB')bowlingNetwork.reset(room);if(gameId==='ARCHERY_GROVE')archeryNetwork.reset(room); room.derbyPhase='lobby';room.derbyRevision++;syncDerby(room);
        if (['DRIFT_GP','BASS_DERBY','SUMO_ISLAND'].includes(gameId)) beginTutorial(room,broadcast);
        syncSumo(room);
        room.raceState = 'lobby';
        console.log(`[OS] Launching cartridge "${gameId}" in room ${room.code}`);

        io.to(room.hostSocketId).emit('game:launched', { gameId });
        for (const playerId of Object.keys(room.players)) {
          io.to(playerId).emit('game:launched', { gameId });
        }

        // Broadcast session update to all screens
        const sessionUpdate = {
          ...driftState(room), ...sumoState(room), ...derbyState(room),
          hostPlayerId: room.hostPlayerId,
          activeGame: room.activeGame,
          sessionScores: room.sessionScores, sessionRoster:room.sessionRoster,
          transmissionMode: room.transmissionMode || 'auto',
        };
        io.to(room.hostSocketId).emit('room:session_update', sessionUpdate);
        for (const pid of Object.keys(room.players)) {
          io.to(pid).emit('room:session_update', sessionUpdate);
        }
      }
    });

    // OS Return to Plaza from Podium
    socket.on('host:return_plaza', () => {
      const entry = socketRegistry.get(socket.id);
      if (!entry) return;

      const room = rooms.get(entry.roomCode);
      if (!room) return;
      if (entry.type !== 'host' && room.hostPlayerId !== entry.playerId) return;
      cancelLoad(room);


      cancelSumo(room);room.sumoPhase='lobby';
      room.tourneyState = undefined;
      bowlingNetwork.clear(room);archeryNetwork.clear(room);tiltNetwork.clear(room);smashNetwork.clear(room);
      room.activeGame = null;
      endTutorial(room,broadcast);
      room.raceState = 'lobby';
      console.log(`[OS] Returning to Plaza town square in room ${room.code}`);

      io.to(room.hostSocketId).emit('game:return_plaza', { sessionScores: room.sessionScores,sessionRoster:room.sessionRoster });
      for (const playerId of Object.keys(room.players)) {
        io.to(playerId).emit('game:return_plaza', { sessionScores: room.sessionScores,sessionRoster:room.sessionRoster });
      }

      // Authoritative Session Update broadcast
      const sessionUpdate = {
        ...driftState(room), ...sumoState(room), ...derbyState(room),
          hostPlayerId: room.hostPlayerId,
        activeGame: null,
        sessionScores: room.sessionScores, sessionRoster:room.sessionRoster,
        transmissionMode: room.transmissionMode,
      };
      io.to(room.hostSocketId).emit('room:session_update', sessionUpdate);
      for (const playerId of Object.keys(room.players)) {
        io.to(playerId).emit('room:session_update', sessionUpdate);
      }
    });

    socket.on('race:driver_ready',(payload?:{ready:boolean;revision:number})=>{
      const entry=socketRegistry.get(socket.id),room=entry&&rooms.get(entry.roomCode);
      if(!room||entry?.type!=='player'||room.activeGame!=='DRIFT_GP'||room.raceState!=='lobby'||room.trackLoading||payload?.revision!==room.trackRevision||typeof payload.ready!=='boolean')return;
      room.driverReady??={};room.driverReady[entry.playerId!]=payload.ready;
      room.trackMessage='';syncTrack(room);
    });

    // TV Host or Crowned Host Player starts the race countdown
    socket.on('host:start_race', () => {
      const entry = socketRegistry.get(socket.id);
      if (!entry) return;

      const room = rooms.get(entry.roomCode);
      if (!room) return;

      // Allow TV Host or Crowned Host Player
      if (entry.type !== 'host' && room.hostPlayerId !== entry.playerId) return;

      if (room.activeGame === 'DRIFT_GP') {
        if (room.raceState !== 'lobby' || room.trackLoading) return;
        beginRaceLoading(room);
        return;
      }

      if (room.activeGame === 'SUMO_ISLAND') {
        if (!room.sumoLoading && room.sumoPhase === 'lobby') beginSumo(room);
        return;
      }
      if (room.activeGame !== 'BASS_DERBY' || room.derbyPhase!=='lobby' || !tutorialReady(room)) return;
      endTutorial(room,broadcast);
      room.derbyPhase='countdown';room.derbyRevision++;syncDerby(room);
      room.raceState = 'countdown';
      console.log(`[Race] Starting countdown in room ${room.code} (triggered by ${entry.type === 'host' ? 'TV Host' : 'Crowned Host Player'})`);

      // Broadcast countdown start to host and all players
      io.to(room.hostSocketId).emit('race:countdown_start');
      for (const playerId of Object.keys(room.players)) {
        io.to(playerId).emit('race:countdown_start');
      }
    });

    socket.on('host:select_sumo_map', (payload?: { mapId?: string }) => {
      const e=socketRegistry.get(socket.id), r=e&&rooms.get(e.roomCode);
      if(!e||!r||(e.type!=='host'&&r.hostPlayerId!==e.playerId)||r.activeGame!=='SUMO_ISLAND'||r.sumoPhase!=='lobby'||r.sumoLoading)return;
      if(typeof payload?.mapId!=='string'||!Object.hasOwn(SUMO_MAPS,payload.mapId))return;
      r.selectedSumoMapId=payload.mapId;r.sumoRevision++;r.sumoMessage='';syncSumo(r);
    });
    socket.on('host:start_sumo',()=>{
      const e=socketRegistry.get(socket.id),r=e&&rooms.get(e.roomCode);
      if(!e||!r||(e.type!=='host'&&r.hostPlayerId!==e.playerId)||r.activeGame!=='SUMO_ISLAND'||r.sumoLoading||!['lobby','podium'].includes(r.sumoPhase))return;
      beginSumo(r);
    });
    socket.on('sumo:scene_ready',(payload?:{mapId:string;revision:number;failed?:boolean})=>{
      const e=socketRegistry.get(socket.id),r=e&&rooms.get(e.roomCode);if(!r||!payload)return;
      const l=sumoLoads.get(r.code);if(!l||l.revision!==payload.revision||r.selectedSumoMapId!==payload.mapId||!l.pending.has(socket.id))return;
      if(payload.failed){cancelSumo(r,'Scene loading failed. Choose another map or retry.');syncSumo(r);return;}
      l.pending.delete(socket.id);completeSumo(r);
    });

    socket.on('host:replay_race', () => {
      const entry = socketRegistry.get(socket.id);
      const room = entry && rooms.get(entry.roomCode);
      if (!entry || !room || (entry.type !== 'host' && room.hostPlayerId !== entry.playerId)) return;
      if (room.activeGame !== 'DRIFT_GP' || room.raceState !== 'podium' || room.trackLoading) return;
      room.raceState = 'lobby'; room.driverReady={};room.trackRevision++;room.trackMessage='';syncTrack(room);
      beginTutorial(room,broadcast);
      broadcast(room,'race:reset');
    });

    socket.on('host:select_track', (payload?: { trackId?: string }) => {
      const entry = socketRegistry.get(socket.id);
      const room = entry && rooms.get(entry.roomCode);
      if (!room || !entry || (entry.type !== 'host' && room.hostPlayerId !== entry.playerId)) return;
      if (room.activeGame !== 'DRIFT_GP' || room.trackLoading || room.raceState !== 'lobby') return;
      if (!payload?.trackId || !Object.hasOwn(TRACK_REGISTRY, payload.trackId)) return;
      room.selectedTrackId = payload.trackId;
      room.trackRevision++; room.driverReady={};
      room.trackMessage = '';
      syncTrack(room);
    });

    socket.on('race:scene_ready', (payload?: { trackId: string; revision: number; failed?: boolean }) => {
      const entry = socketRegistry.get(socket.id);
      const room = entry && rooms.get(entry.roomCode);
      if (!room || !payload) return;
      const load = loads.get(room.code);
      if (!load || payload.revision !== load.revision || payload.trackId !== room.selectedTrackId) return;
      if (payload.failed) {
        cancelLoad(room, 'Scene loading failed. Choose another track or retry.');
        syncTrack(room);
        return;
      }
      load.pending.delete(socket.id);
      completeLoad(room);
    });

    // Mobile Crowned Host or TV Host toggles CPU Bots
    socket.on('host:toggle_bots', () => {
      const entry = socketRegistry.get(socket.id);
      if (!entry) return;

      const room = rooms.get(entry.roomCode);
      if (!room) return;

      if (entry.type !== 'host' && room.hostPlayerId !== entry.playerId) return;

      console.log(`[OS] Toggling CPU bots in room ${room.code}`);
      io.to(room.hostSocketId).emit('host:toggle_bots');
    });

    socket.on('host:set_content_mode', (mode:unknown) => {
      if (mode!=='clean' && mode!=='mature') return;
      const entry=socketRegistry.get(socket.id);
      if (!entry) return;
      const room=rooms.get(entry.roomCode);
      if (!room || (entry.type!=='host' && entry.playerId!==room.hostPlayerId)) return;
      room.contentMode=mode;
      broadcast(room,'room:content_mode',mode);
    });

    // Mobile Crowned Host or TV Host toggles room-wide transmission mode ('auto' | 'manual')
    socket.on('host:set_transmission_mode', ({ transmissionMode }: { transmissionMode: 'auto' | 'manual' }) => {
      const entry = socketRegistry.get(socket.id);
      if (!entry) return;

      const room = rooms.get(entry.roomCode);
      if (!room) return;

      if (entry.type !== 'host' && room.hostPlayerId !== entry.playerId) return;

      room.transmissionMode = transmissionMode;
      console.log(`[OS] Room ${room.code} set transmission mode to: ${transmissionMode}`);

      const payload = {
        ...driftState(room), ...sumoState(room), ...derbyState(room),
          hostPlayerId: room.hostPlayerId,
        activeGame: room.activeGame,
        sessionScores: room.sessionScores, sessionRoster:room.sessionRoster,
        transmissionMode: room.transmissionMode,
      };

      io.to(room.hostSocketId).emit('room:session_update', payload);
      for (const playerId of Object.keys(room.players)) {
        io.to(playerId).emit('room:session_update', payload);
      }
    });

    // TV Host periodically relays live race telemetry & rankings
    socket.on('host:race_update', (payload: { raceState: any; raceTime: number; countdownNumber?: number; mercyTimer?: number; rankings: any[] }) => {
      const entry = socketRegistry.get(socket.id);
      if (!entry || entry.type !== 'host') return;

      const room = rooms.get(entry.roomCode);
      if (!room) return;

      if (room.activeGame === 'DRIFT_GP' && (room.trackLoading || room.raceState === 'lobby')) return;
      room.raceState = payload.raceState;

      // Broadcast individual player status directly to each player socket
      const totalRacers = payload.rankings.length;
      for (const ranking of payload.rankings) {
        io.to(ranking.playerId).emit('player:race_update', {
          raceState: payload.raceState,
          rank: ranking.rank,
          totalRacers,
          lap: ranking.lap,
          totalLaps: ranking.totalLaps,
          finished: ranking.finished,
          finishTime: ranking.finishTime,
          countdownNumber: payload.countdownNumber,
          heldItem: ranking.heldItem,
          mercyTimer: payload.mercyTimer,
          isWrongWay: ranking.isWrongWay,
          isRecovering: ranking.isRecovering,
        });
      }
    });

    // Authoritative TV Host broadcasts 30Hz World State Snapshot to all players (volatile drops stale bursts)
    socket.on('host:world_state', (packet: WorldStatePacket) => {
      const entry = socketRegistry.get(socket.id);
      if (!entry || entry.type !== 'host') return;

      const room = rooms.get(entry.roomCode);
      if (!room) return;

      if (packet.activeGame !== room.activeGame) return;
      if(room.activeGame==='SMASH_COURT'&&!smashNetwork.accept(room,packet.smashCourtState))return;
      if(room.activeGame==='TILT_GAUNTLET'&&!tiltNetwork.accept(room,packet.tiltGauntletState))return;
      if(room.activeGame==='ARCHERY_GROVE'&&(packet.archeryState?.revision!==room.archery?.revision||packet.archeryState?.turn!==room.archery?.turn))return;
      if(room.activeGame==='BOWLING_CLUB' && (packet.bowlingState?.revision!==room.bowling?.revision||packet.bowlingState?.turn!==room.bowling?.turn))return;
      if (room.activeGame === 'DRIFT_GP' && (packet.selectedTrackId !== room.selectedTrackId || packet.trackRevision !== room.trackRevision)) return;
      if(room.activeGame==='BASS_DERBY'&&packet.fishingState?.revision!==room.derbyRevision)return;
      if(room.activeGame==='SUMO_ISLAND'){if(packet.sumoState?.mapId!==room.selectedSumoMapId||packet.sumoState?.revision!==room.sumoRevision)return;if(!room.sumoLoading && room.sumoPhase==='countdown' && packet.sumoState.phase==='brawling')room.sumoPhase='brawling';}
      if(packet.sumoState?.karts) for(const k of Object.values(packet.sumoState.karts)) k.profile=room.players[k.id]?.profile;
      if (Array.isArray(packet.players)) packet.players = packet.players.map(p=>({...p, profile:room.players[p.id]?.profile}));
      for (const playerId of Object.keys(room.players)) {
        io.to(playerId).volatile.emit('world:state', packet);
      }
    });

    // Helper to finish round, award session points, and advance 3-game party tourney if active
    const handleGameFinish = (room: RoomState, payload: { podium: any[] }, gameType: 'race' | 'derby' | 'sumo') => {
      if (room.raceState === 'podium') return;
      room.raceState = 'podium';

      // Award cumulative session trophy points
      if (Array.isArray(payload.podium)) {
        const awarded = new Set<string>();
        payload.podium.forEach((result, idx) => {
          if (!room.players[result.playerId] || awarded.has(result.playerId)) return;
          awarded.add(result.playerId);
          const place=gameType!=='race' ? Math.max(1, Number(result.rank)||idx+1) : idx+1;
          const pts = place === 1 ? 10 : place === 2 ? 7 : place === 3 ? 5 : 2;
          room.sessionScores[result.playerId] = (room.sessionScores[result.playerId] || 0) + pts;
        });
      }

      for (const playerId of Object.keys(room.players)) {
        io.to(playerId).emit(`${gameType}:finished`, {
          ...payload,
          sessionScores: room.sessionScores, sessionRoster:room.sessionRoster,
        });
      }

      io.to(room.hostSocketId).emit('room:session_update', {
        ...driftState(room), ...sumoState(room), ...derbyState(room),
          hostPlayerId: room.hostPlayerId,
        activeGame: room.activeGame,
        sessionScores: room.sessionScores, sessionRoster:room.sessionRoster,
        transmissionMode: room.transmissionMode || 'auto',
      });

      // 3-Game Party Night Tourney Gauntlet Progression
      if (room.tourneyState?.active) {
        if (room.tourneyState.currentGameIndex < room.tourneyState.playlist.length - 1) {
          room.tourneyState.currentGameIndex += 1;
          const nextGame = room.tourneyState.playlist[room.tourneyState.currentGameIndex];
          const currentRound = room.tourneyState.currentGameIndex;
          console.log(`[Tourney] Round ${currentRound} finished in room ${room.code}. Up next: ${nextGame} in 6s!`);

          io.to(room.hostSocketId).emit('tourney:round_interlude', {
            currentRound,
            totalRounds: room.tourneyState.playlist.length,
            nextGame,
            countdown: 6,
            sessionScores: room.sessionScores, sessionRoster:room.sessionRoster,
          });
          for (const pid of Object.keys(room.players)) {
            io.to(pid).emit('tourney:round_interlude', {
              currentRound,
              totalRounds: room.tourneyState.playlist.length,
              nextGame,
              countdown: 6,
              sessionScores: room.sessionScores, sessionRoster:room.sessionRoster,
            });
          }

          setTimeout(() => {
            if (rooms.get(room.code)!==room || !room.tourneyState?.active || room.raceState!=='podium') return;
            cancelLoad(room); cancelSumo(room);
            room.sumoPhase='lobby'; room.sumoRevision++; room.trackRevision++; room.driverReady={};
            room.derbyPhase='lobby';room.derbyRevision++;syncDerby(room);
            room.activeGame = nextGame;
            beginTutorial(room,broadcast);
            room.raceState = 'lobby';
            syncSumo(room); syncTrack(room);
            console.log(`[Tourney] Auto-launching Round ${currentRound + 1}: ${nextGame} in room ${room.code}`);
            io.to(room.hostSocketId).emit('game:launched', { gameId: nextGame, tourneyState: room.tourneyState });
            for (const pid of Object.keys(room.players)) {
              io.to(pid).emit('game:launched', { gameId: nextGame, tourneyState: room.tourneyState });
            }
          }, 6000);
        } else {
          // All 3 games finished! Grand Champion Ceremony
          room.tourneyState.finalPodium = true;
          console.log(`[Tourney] 3-Game Party Night Tourney completed in room ${room.code}!`);
          io.to(room.hostSocketId).emit('tourney:grand_finish', {
            sessionScores: room.sessionScores, sessionRoster:room.sessionRoster,
          });
          for (const pid of Object.keys(room.players)) {
            io.to(pid).emit('tourney:grand_finish', {
              sessionScores: room.sessionScores, sessionRoster:room.sessionRoster,
            });
          }
        }
      }
    };

    // TV Host triggers race completion / podium
    socket.on('host:race_finished', (payload: { podium: any[] }) => {
      const entry = socketRegistry.get(socket.id);
      if (!entry || entry.type !== 'host') return;

      const room = rooms.get(entry.roomCode);
      if (!room) return;
      if (room.activeGame !== 'DRIFT_GP' || room.trackLoading || !['countdown', 'racing'].includes(room.raceState)) return;

      console.log(`[Race] Race finished in room ${room.code}`);
      handleGameFinish(room, payload, 'race');
    });

    // TV Host triggers fishing derby completion / podium
    socket.on('host:derby_finished', (payload: { podium: any[] }) => {
      const entry = socketRegistry.get(socket.id);
      if (!entry || entry.type !== 'host') return;

      const room = rooms.get(entry.roomCode);
      if (!room) return;

      if(room.activeGame!=='BASS_DERBY'||room.derbyPhase!=='countdown')return;room.derbyPhase='podium';syncDerby(room);
      console.log(`[Derby] Fishing derby finished in room ${room.code}`);
      handleGameFinish(room, payload, 'derby');
    });

    // TV Host triggers sumo island derby completion / podium
    socket.on('host:sumo_finished', (payload: { podium: any[] }) => {
      const entry = socketRegistry.get(socket.id);
      if (!entry || entry.type !== 'host') return;

      const room = rooms.get(entry.roomCode);
      if (!room) return;

      if(room.activeGame!=='SUMO_ISLAND'||room.sumoLoading||!['countdown','brawling'].includes(room.sumoPhase))return;
      console.log(`[Sumo] Sumo Island derby finished in room ${room.code}`);
      room.sumoPhase='podium';syncSumo(room);
      handleGameFinish(room, payload, 'sumo');
    });

    // Reset sumo island back to lobby
    socket.on('host:reset_sumo', () => {
      const entry = socketRegistry.get(socket.id);
      if (!entry) return;

      const room = rooms.get(entry.roomCode);
      if (!room) return;

      if (entry.type !== 'host' && room.hostPlayerId !== entry.playerId) return;
      if(room.activeGame!=='SUMO_ISLAND')return;
      cancelSumo(room);room.sumoPhase='lobby';room.sumoRevision++;syncSumo(room);
      room.raceState = 'lobby';
      beginTutorial(room,broadcast);
      console.log(`[Sumo] Resetting Sumo Island in room ${room.code}`);

      io.to(room.hostSocketId).emit('sumo:reset');
      for (const playerId of Object.keys(room.players)) {
        io.to(playerId).emit('sumo:reset');
      }
    });

    // Reset derby or race back to lobby / starting state
    socket.on('host:reset_derby', () => {
      const entry = socketRegistry.get(socket.id);
      if (!entry) return;

      const room = rooms.get(entry.roomCode);
      if (!room) return;

      if ((entry.type!=='host' && room.hostPlayerId!==entry.playerId)||room.activeGame!=='BASS_DERBY') return;
      room.raceState = 'lobby';
      room.derbyPhase='lobby';room.derbyRevision++;syncDerby(room);
      beginTutorial(room,broadcast);
      console.log(`[Derby] Resetting fishing derby in room ${room.code}`);

      io.to(room.hostSocketId).emit('derby:reset');
      for (const playerId of Object.keys(room.players)) {
        io.to(playerId).emit('derby:reset');
      }
    });

    // Reset race back to lobby / starting grid
    socket.on('host:reset_race', () => {
      const entry = socketRegistry.get(socket.id);
      if (!entry) return;

      const room = rooms.get(entry.roomCode);
      if (room?.activeGame!=='DRIFT_GP') return;
      if (entry.type !== 'host' && room.hostPlayerId !== entry.playerId) return;
      cancelLoad(room);


      room.raceState = 'lobby';
      room.trackRevision++; room.driverReady={}; syncTrack(room);
      beginTutorial(room,broadcast);
      console.log(`[Race] Resetting race in room ${room.code}`);

      io.to(room.hostSocketId).emit('race:reset');
      for (const playerId of Object.keys(room.players)) {
        io.to(playerId).emit('race:reset');
      }
    });

    socket.on('player:request_play_again', () => {
      const entry = socketRegistry.get(socket.id);
      if (!entry || entry.type !== 'player') return;

      const room = rooms.get(entry.roomCode);
      if (!room) return;
      if (room.hostPlayerId !== entry.playerId) return;
      if(room.activeGame==='SUMO_ISLAND'){
        if(room.sumoPhase==='podium'&&!room.sumoLoading)beginSumo(room);
        return;
      }
      if(room.activeGame!=='DRIFT_GP' && room.activeGame!=='BASS_DERBY') return;
      cancelLoad(room);


      room.raceState = 'lobby';
      room.trackRevision++; room.driverReady={}; syncTrack(room);
      if(room.activeGame==='BASS_DERBY'){room.derbyPhase='lobby';room.derbyRevision++;syncDerby(room);}
      beginTutorial(room,broadcast);
      const eventName = room.activeGame === 'BASS_DERBY' ? 'derby:reset' : 'race:reset';
      io.to(room.hostSocketId).emit(eventName);
      for (const playerId of Object.keys(room.players)) {
        io.to(playerId).emit(eventName);
      }
    });

    // Handle disconnects
    socket.on('disconnect', () => {
      const entry = socketRegistry.get(socket.id);
      if (!entry) return;

      if (entry.type === 'host') {
        const room = rooms.get(entry.roomCode);
        if (room) {
          console.log(`[Host] Room ${entry.roomCode} disbanded`);
          // Notify any remaining players
          for (const playerId of Object.keys(room.players)) {
            io.to(playerId).emit('player:error', { message: 'Host disconnected. Room closed.' });
            for(const [sid,record] of socketRegistry) if(record.roomCode===entry.roomCode&&record.type==='player')socketRegistry.delete(sid);
          }
          cancelLoad(room);cancelSumo(room);
          bowlingNetwork.clear(room);archeryNetwork.clear(room);tiltNetwork.clear(room);smashNetwork.clear(room);
          rooms.delete(entry.roomCode);
          for (const [token, saved] of recovery) if(saved.roomCode===entry.roomCode) {clearTimeout(saved.timer); recovery.delete(token);}

        }
      } else if (entry.type === 'player') {
        const room = rooms.get(entry.roomCode);
        const player = room && room.players[entry.playerId!];
        if (room && player) {
          player.connected = false;
          syncTutorial(room,broadcast);
          bowlingNetwork.depart(room,player.id,false);archeryNetwork.depart(room,player.id,false);tiltNetwork.depart(room,player.id,false);smashNetwork.depart(room,player.id,false);
          if(room.driverReady)room.driverReady[player.id]=false;
          if(room.activeGame==='DRIFT_GP')syncTrack(room);
          // Stop every held input immediately. Keep the avatar/score and crown for 30s.
          io.to(room.hostSocketId).emit('player:input', {playerId:player.id,steer:0,throttle:0,drift:false,moveX:0,moveZ:0,reelVelocity:0,ramBoost:false,shockwave:false});
          io.to(room.hostSocketId).emit('host:player_connected',{player,hostPlayerId:room.hostPlayerId,sessionScores:room.sessionScores,sessionRoster:room.sessionRoster});
          loads.get(room.code)?.pending.delete(socket.id); completeLoad(room);
          sumoLoads.get(room.code)?.pending.delete(socket.id); completeSumo(room);
          const record = [...recovery.entries()].find(([, r]) => r.playerId === player.id && r.roomCode === room.code);
          if (record) {
            const [token, saved] = record;
            saved.socketId = null;
            saved.timer = setTimeout(() => {
              recovery.delete(token);
              if (rooms.get(room.code) !== room) return;
              bowlingNetwork.depart(room,player.id,true);archeryNetwork.depart(room,player.id,true);tiltNetwork.depart(room,player.id,true);smashNetwork.depart(room,player.id,true);
              delete room.players[player.id];
              if (room.hostPlayerId === player.id) room.hostPlayerId = Object.values(room.players).find(p=>p.connected)?.id ?? null;
              io.to(room.hostSocketId).emit('host:player_disconnected',{playerId:player.id,hostPlayerId:room.hostPlayerId,sessionScores:room.sessionScores,sessionRoster:room.sessionRoster});
              broadcast(room,'room:session_update',{hostPlayerId:room.hostPlayerId,activeGame:room.activeGame,sessionScores:room.sessionScores,sessionRoster:room.sessionRoster});
            }, graceMs);
          }
        }
      }

      socketRegistry.delete(socket.id);
    });
  });

  const startupFailed = (error: Error) => {
    console.error('Cannot start MotionParty on port ' + port + ': ' + error.message);
    process.exit(1);
  };
  httpServer.once('error', startupFailed);
  httpServer.listen(port, hostname, () => {
    httpServer.off('error', startupFailed);
    process.send?.('listening');
    const localIp = getLocalIp();
    console.log(`\n========================================================`);
    console.log(`   MOTIONPARTY DUAL-SCREEN PARTY CONSOLE OS`);
    console.log(`========================================================`);
    console.log(`  TV Host Screen:    http://localhost:${port}/tv`);
    console.log(`  Mobile Controller: http://${localIp}:${port}/play`);
    console.log(`  Local Wi-Fi IP:    ${localIp}`);
    console.log(`========================================================\n`);
  });
});
