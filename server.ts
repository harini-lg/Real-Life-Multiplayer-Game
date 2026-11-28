import express from 'express';
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { WebSocketServer, type WebSocket } from 'ws';
import type {
  CharacterId,
  ClientMessage,
  LeaderboardRecord,
  PlayerState,
  RoomEvent,
  RoomState,
  ServerMessage,
} from './src/shared/gameTypes.ts';
import { CHARACTERS } from './src/shared/gameTypes.ts';

const PORT = Number(process.env.PORT || 3000);
const VALID_CHARACTERS = new Set<string>(CHARACTERS.map((c) => c.id));
const DATA_DIR = path.resolve(process.cwd(), 'data');
const LEADERBOARD_FILE = path.join(DATA_DIR, 'leaderboard.json');

interface ServerPlayer extends PlayerState {
  token: string;
  disconnectTimer: ReturnType<typeof setTimeout> | null;
}

interface ServerRoom {
  code: string;
  isPublic: boolean;
  hostId: string;
  phase: 'lobby' | 'playing' | 'finished';
  players: ServerPlayer[];
  turnOrder: string[];
  currentTurnPlayerId: string | null;
  turnSeq: number;
  lastRoll: RoomState['lastRoll'];
  lastBlast: RoomState['lastBlast'];
  winnerId: string | null;
  events: RoomEvent[];
  createdAt: number;
  recordedMatch: boolean;
}

interface ClientSession {
  ws: WebSocket;
  playerId: string | null;
  playerToken: string | null;
  roomCode: string | null;
  isAlive: boolean;
}

const rooms = new Map<string, ServerRoom>();
const clientSessions = new Map<WebSocket, ClientSession>();

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadLeaderboard(): LeaderboardRecord[] {
  try {
    ensureDataDir();
    if (!fs.existsSync(LEADERBOARD_FILE)) {
      return [];
    }
    const raw = fs.readFileSync(LEADERBOARD_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch {
    return [];
  }
}

function saveLeaderboard(records: LeaderboardRecord[]): void {
  try {
    ensureDataDir();
    fs.writeFileSync(LEADERBOARD_FILE, JSON.stringify(records, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to persist leaderboard:', err);
  }
}

function recordMatchToLeaderboard(room: ServerRoom): void {
  if (room.recordedMatch || !room.winnerId) return;
  room.recordedMatch = true;

  const records = loadLeaderboard();
  const byKey = new Map<string, LeaderboardRecord>();
  for (const r of records) {
    byKey.set(r.id, r);
  }

  for (const player of room.players) {
    const key = player.uid
      ? `uid_${player.uid}`
      : `name_${player.name.toLowerCase().replace(/[^a-z0-9_-]/g, '_')}`;
    const existing = byKey.get(key);
    const won = player.id === room.winnerId;
    const wins = (existing?.wins ?? 0) + (won ? 1 : 0);
    const matchesPlayed = (existing?.matchesPlayed ?? 0) + 1;
    byKey.set(key, {
      id: key,
      playerName: player.name,
      avatarId: player.characterId,
      wins,
      matchesPlayed,
      winRate: Math.round((wins / matchesPlayed) * 100),
      updatedAt: Date.now(),
    });
  }

  const sorted = Array.from(byKey.values())
    .sort((a, b) => b.wins - a.wins || b.winRate - a.winRate || b.matchesPlayed - a.matchesPlayed)
    .slice(0, 100);
  saveLeaderboard(sorted);
}

function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Player';
  const cleaned = raw.replace(/[\u0000-\u001F\u007F<>]/g, '').trim().slice(0, 20);
  return cleaned.length >= 1 ? cleaned : 'Player';
}

function sanitizeCharacter(raw: unknown): CharacterId {
  if (typeof raw === 'string' && VALID_CHARACTERS.has(raw)) {
    return raw as CharacterId;
  }
  return 'nova';
}

function sanitizeCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 25; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[crypto.randomInt(0, chars.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return `BB${crypto.randomInt(1000, 9999)}`;
}

function pickAvailableCharacter(room: ServerRoom, preferred: CharacterId): CharacterId {
  const taken = new Set(room.players.map((p) => p.characterId));
  if (!taken.has(preferred)) return preferred;
  for (const c of CHARACTERS) {
    if (!taken.has(c.id)) return c.id;
  }
  return preferred;
}

function serializeRoom(room: ServerRoom): RoomState {
  return {
    code: room.code,
    isPublic: room.isPublic,
    hostId: room.hostId,
    phase: room.phase,
    players: room.players.map(({ token: _t, disconnectTimer: _d, ...rest }) => rest),
    turnOrder: room.turnOrder,
    currentTurnPlayerId: room.currentTurnPlayerId,
    turnSeq: room.turnSeq,
    lastRoll: room.lastRoll,
    lastBlast: room.lastBlast,
    winnerId: room.winnerId,
    events: room.events.slice(-18),
  };
}

function pushEvent(room: ServerRoom, event: Omit<RoomEvent, 'id' | 'timestamp'>): void {
  room.events.push({
    ...event,
    id: crypto.randomUUID(),
    timestamp: Date.now(),
  });
  if (room.events.length > 30) {
    room.events.splice(0, room.events.length - 30);
  }
}

function sendMsg(ws: WebSocket, msg: ServerMessage): void {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcastRoom(room: ServerRoom): void {
  const payload: ServerMessage = {
    type: 'room_state',
    room: serializeRoom(room),
  };
  const encoded = JSON.stringify(payload);
  for (const session of clientSessions.values()) {
    if (session.roomCode === room.code && session.ws.readyState === session.ws.OPEN) {
      session.ws.send(encoded);
    }
  }
}

function advanceTurn(room: ServerRoom): void {
  const aliveIds = new Set(room.players.filter((p) => !p.eliminated).map((p) => p.id));
  if (aliveIds.size <= 1) {
    const survivor = room.players.find((p) => !p.eliminated);
    if (survivor) {
      room.phase = 'finished';
      room.winnerId = survivor.id;
      room.currentTurnPlayerId = null;
      pushEvent(room, {
        type: 'victory',
        actorId: survivor.id,
        message: `${survivor.name} is the last player standing and wins the match!`,
      });
      recordMatchToLeaderboard(room);
    }
    return;
  }

  if (!room.currentTurnPlayerId || room.turnOrder.length === 0) {
    room.currentTurnPlayerId = Array.from(aliveIds)[0] ?? null;
    room.turnSeq += 1;
    return;
  }

  const startIdx = room.turnOrder.indexOf(room.currentTurnPlayerId);
  for (let offset = 1; offset <= room.turnOrder.length; offset++) {
    const candidateId = room.turnOrder[(Math.max(0, startIdx) + offset) % room.turnOrder.length];
    if (aliveIds.has(candidateId)) {
      room.currentTurnPlayerId = candidateId;
      room.turnSeq += 1;
      return;
    }
  }
}

function checkWinner(room: ServerRoom): boolean {
  const alive = room.players.filter((p) => !p.eliminated);
  if (alive.length <= 1 && room.phase === 'playing') {
    const winner = alive[0] ?? room.players[0];
    room.phase = 'finished';
    room.winnerId = winner ? winner.id : null;
    room.currentTurnPlayerId = null;
    if (winner) {
      pushEvent(room, {
        type: 'victory',
        actorId: winner.id,
        message: `${winner.name} wins the BUILD & BLAST arena!`,
      });
      recordMatchToLeaderboard(room);
    }
    return true;
  }
  return false;
}

function removePlayerFromRoom(room: ServerRoom, playerId: string, reason: string): void {
  const idx = room.players.findIndex((p) => p.id === playerId);
  if (idx === -1) return;
  const player = room.players[idx];
  if (player.disconnectTimer) {
    clearTimeout(player.disconnectTimer);
    player.disconnectTimer = null;
  }

  if (room.phase === 'lobby') {
    room.players.splice(idx, 1);
    pushEvent(room, { type: 'info', message: `${player.name} ${reason}.` });
    if (room.players.length === 0) {
      rooms.delete(room.code);
      return;
    }
    if (room.hostId === playerId) {
      room.hostId = room.players[0].id;
      room.players[0].ready = true;
      pushEvent(room, { type: 'info', message: `${room.players[0].name} is now the room host.` });
    }
    broadcastRoom(room);
    return;
  }

  // During active play, eliminate disconnected player and advance turn
  if (room.phase === 'playing' && !player.eliminated) {
    player.eliminated = true;
    player.hp = 0;
    player.connected = false;
    pushEvent(room, {
      type: 'eliminate',
      targetId: player.id,
      message: `${player.name} ${reason} and was eliminated.`,
    });
    if (room.hostId === playerId) {
      const nextHost = room.players.find((p) => p.id !== playerId && p.connected);
      if (nextHost) room.hostId = nextHost.id;
    }
    if (!checkWinner(room) && room.currentTurnPlayerId === playerId) {
      advanceTurn(room);
    }
    broadcastRoom(room);
    return;
  }

  if (room.phase === 'finished') {
    room.players.splice(idx, 1);
    if (room.players.length === 0) {
      rooms.delete(room.code);
      return;
    }
    if (room.hostId === playerId) {
      room.hostId = room.players[0].id;
    }
    broadcastRoom(room);
  }
}

function leaveCurrentRoom(session: ClientSession, explicit: boolean): void {
  if (!session.roomCode || !session.playerId) return;
  const room = rooms.get(session.roomCode);
  const pid = session.playerId;
  session.roomCode = null;
  session.playerId = null;
  if (!room) return;

  const player = room.players.find((p) => p.id === pid);
  if (!player) return;

  if (explicit) {
    removePlayerFromRoom(room, pid, 'left the match');
    return;
  }

  player.connected = false;
  broadcastRoom(room);
  const graceMs = room.phase === 'playing' ? 15000 : 5000;
  player.disconnectTimer = setTimeout(() => {
    const activeRoom = rooms.get(room.code);
    if (!activeRoom) return;
    const p = activeRoom.players.find((item) => item.id === pid);
    if (p && !p.connected) {
      removePlayerFromRoom(activeRoom, pid, 'disconnected');
    }
  }, graceMs);
}

function handleMessage(session: ClientSession, rawData: string): void {
  let msg: ClientMessage;
  try {
    msg = JSON.parse(rawData) as ClientMessage;
  } catch {
    sendMsg(session.ws, { type: 'error', message: 'Invalid message format.' });
    return;
  }

  if (!msg || typeof msg.type !== 'string') return;

  if (msg.type === 'ping') {
    sendMsg(session.ws, { type: 'pong' });
    return;
  }

  if (msg.type === 'create_room' || msg.type === 'quick_play') {
    leaveCurrentRoom(session, true);
    const playerName = sanitizeName(msg.playerName);
    const preferredChar = sanitizeCharacter(msg.characterId);
    const token = typeof msg.playerToken === 'string' && msg.playerToken.length >= 8
      ? msg.playerToken.slice(0, 64)
      : crypto.randomUUID();
    const uid = typeof msg.uid === 'string' ? msg.uid.slice(0, 128) : null;

    if (msg.type === 'quick_play') {
      const openRoom = Array.from(rooms.values()).find(
        (r) => r.isPublic && r.phase === 'lobby' && r.players.length < 6
      );
      if (openRoom) {
        const playerId = crypto.randomUUID();
        const chosenChar = pickAvailableCharacter(openRoom, preferredChar);
        openRoom.players.push({
          id: playerId,
          token,
          name: playerName,
          characterId: chosenChar,
          ready: false,
          connected: true,
          partsUnlocked: 0,
          hp: 100,
          eliminated: false,
          eliminations: 0,
          uid,
          disconnectTimer: null,
        });
        session.playerId = playerId;
        session.playerToken = token;
        session.roomCode = openRoom.code;
        pushEvent(openRoom, { type: 'info', message: `${playerName} joined Quick Play!` });
        sendMsg(session.ws, {
          type: 'room_joined',
          room: serializeRoom(openRoom),
          playerId,
          playerToken: token,
        });
        broadcastRoom(openRoom);
        return;
      }
    }

    const code = generateRoomCode();
    const playerId = crypto.randomUUID();
    const isPublic = msg.type === 'quick_play' ? true : Boolean(msg.isPublic);
    const room: ServerRoom = {
      code,
      isPublic,
      hostId: playerId,
      phase: 'lobby',
      players: [
        {
          id: playerId,
          token,
          name: playerName,
          characterId: preferredChar,
          ready: true,
          connected: true,
          partsUnlocked: 0,
          hp: 100,
          eliminated: false,
          eliminations: 0,
          uid,
          disconnectTimer: null,
        },
      ],
      turnOrder: [],
      currentTurnPlayerId: null,
      turnSeq: 0,
      lastRoll: null,
      lastBlast: null,
      winnerId: null,
      events: [],
      createdAt: Date.now(),
      recordedMatch: false,
    };
    pushEvent(room, {
      type: 'info',
      message: `${playerName} created ${isPublic ? 'public' : 'private'} room ${code}.`,
    });
    rooms.set(code, room);
    session.playerId = playerId;
    session.playerToken = token;
    session.roomCode = code;
    sendMsg(session.ws, {
      type: 'room_joined',
      room: serializeRoom(room),
      playerId,
      playerToken: token,
    });
    return;
  }

  if (msg.type === 'join_room') {
    const code = sanitizeCode(msg.code);
    const room = rooms.get(code);
    if (!room) {
      sendMsg(session.ws, { type: 'error', message: `Room "${code || '???'}" not found.` });
      return;
    }

    const token = typeof msg.playerToken === 'string' && msg.playerToken.length >= 8
      ? msg.playerToken.slice(0, 64)
      : crypto.randomUUID();

    // Check reconnection first
    const existingByToken = room.players.find((p) => p.token === token);
    if (existingByToken) {
      if (existingByToken.disconnectTimer) {
        clearTimeout(existingByToken.disconnectTimer);
        existingByToken.disconnectTimer = null;
      }
      existingByToken.connected = true;
      session.playerId = existingByToken.id;
      session.playerToken = token;
      session.roomCode = room.code;
      sendMsg(session.ws, {
        type: 'room_joined',
        room: serializeRoom(room),
        playerId: existingByToken.id,
        playerToken: token,
      });
      broadcastRoom(room);
      return;
    }

    if (room.phase !== 'lobby') {
      sendMsg(session.ws, { type: 'error', message: 'This match is already in progress.' });
      return;
    }
    if (room.players.length >= 6) {
      sendMsg(session.ws, { type: 'error', message: 'Room is full (maximum 6 players).' });
      return;
    }

    leaveCurrentRoom(session, true);
    const playerName = sanitizeName(msg.playerName);
    const preferredChar = sanitizeCharacter(msg.characterId);
    const chosenChar = pickAvailableCharacter(room, preferredChar);
    const uid = typeof msg.uid === 'string' ? msg.uid.slice(0, 128) : null;
    const playerId = crypto.randomUUID();

    room.players.push({
      id: playerId,
      token,
      name: playerName,
      characterId: chosenChar,
      ready: false,
      connected: true,
      partsUnlocked: 0,
      hp: 100,
      eliminated: false,
      eliminations: 0,
      uid,
      disconnectTimer: null,
    });
    session.playerId = playerId;
    session.playerToken = token;
    session.roomCode = room.code;

    pushEvent(room, { type: 'info', message: `${playerName} joined the lobby.` });
    sendMsg(session.ws, {
      type: 'room_joined',
      room: serializeRoom(room),
      playerId,
      playerToken: token,
    });
    broadcastRoom(room);
    return;
  }

  if (msg.type === 'reconnect_room') {
    const code = sanitizeCode(msg.code);
    const room = rooms.get(code);
    if (!room) {
      sendMsg(session.ws, { type: 'room_left' });
      return;
    }
    const existing = room.players.find((p) => p.token === msg.playerToken);
    if (!existing) {
      sendMsg(session.ws, { type: 'room_left' });
      return;
    }
    if (existing.disconnectTimer) {
      clearTimeout(existing.disconnectTimer);
      existing.disconnectTimer = null;
    }
    existing.connected = true;
    session.playerId = existing.id;
    session.playerToken = existing.token;
    session.roomCode = room.code;
    sendMsg(session.ws, {
      type: 'room_joined',
      room: serializeRoom(room),
      playerId: existing.id,
      playerToken: existing.token,
    });
    broadcastRoom(room);
    return;
  }

  if (msg.type === 'leave_room') {
    leaveCurrentRoom(session, true);
    sendMsg(session.ws, { type: 'room_left' });
    return;
  }

  // Room-scoped actions below require active room membership
  if (!session.roomCode || !session.playerId) {
    sendMsg(session.ws, { type: 'error', message: 'Not currently in a room.' });
    return;
  }
  const room = rooms.get(session.roomCode);
  if (!room) {
    session.roomCode = null;
    session.playerId = null;
    sendMsg(session.ws, { type: 'room_left' });
    return;
  }
  const actor = room.players.find((p) => p.id === session.playerId);
  if (!actor) {
    sendMsg(session.ws, { type: 'error', message: 'Player record missing.' });
    return;
  }

  if (msg.type === 'select_character') {
    if (room.phase !== 'lobby') return;
    const desired = sanitizeCharacter(msg.characterId);
    const conflict = room.players.find((p) => p.id !== actor.id && p.characterId === desired);
    if (conflict) {
      sendMsg(session.ws, {
        type: 'error',
        message: `${conflict.name} already selected that fighter.`,
      });
      return;
    }
    actor.characterId = desired;
    broadcastRoom(room);
    return;
  }

  if (msg.type === 'toggle_ready') {
    if (room.phase !== 'lobby') return;
    actor.ready = !actor.ready;
    broadcastRoom(room);
    return;
  }

  if (msg.type === 'start_game') {
    if (room.phase !== 'lobby') return;
    if (room.hostId !== actor.id) {
      sendMsg(session.ws, { type: 'error', message: 'Only the room host can start the match.' });
      return;
    }
    const connectedPlayers = room.players.filter((p) => p.connected);
    if (connectedPlayers.length < 2) {
      sendMsg(session.ws, {
        type: 'error',
        message: 'Minimum 2 connected players required to start.',
      });
      return;
    }
    const notReady = room.players.filter((p) => p.id !== room.hostId && !p.ready);
    if (notReady.length > 0) {
      sendMsg(session.ws, {
        type: 'error',
        message: `Waiting for ${notReady.map((p) => p.name).join(', ')} to ready up.`,
      });
      return;
    }

    room.phase = 'playing';
    room.winnerId = null;
    room.lastRoll = null;
    room.lastBlast = null;
    room.recordedMatch = false;
    room.turnSeq = 1;
    room.turnOrder = room.players.map((p) => p.id);
    for (const p of room.players) {
      p.partsUnlocked = 0;
      p.hp = 100;
      p.eliminated = false;
      p.eliminations = 0;
    }
    room.currentTurnPlayerId = room.turnOrder[0] ?? null;
    pushEvent(room, {
      type: 'info',
      message: 'Match started! Roll a SIX to start assembling your anime fighter!',
    });
    broadcastRoom(room);
    return;
  }

  if (msg.type === 'roll_dice') {
    if (room.phase !== 'playing') return;
    if (room.currentTurnPlayerId !== actor.id) {
      sendMsg(session.ws, { type: 'error', message: 'Wait for your turn to roll.' });
      return;
    }
    if (msg.turnSeq !== room.turnSeq) {
      // Duplicate or stale action guard
      return;
    }
    if (actor.eliminated) return;
    if (actor.partsUnlocked >= 6) {
      sendMsg(session.ws, {
        type: 'error',
        message: 'Your character is complete! Select an opponent to blast.',
      });
      return;
    }

    const rollValue = crypto.randomInt(1, 7);
    let unlockedPart: number | null = null;
    room.turnSeq += 1;

    if (rollValue === 6) {
      actor.partsUnlocked = Math.min(6, actor.partsUnlocked + 1);
      unlockedPart = actor.partsUnlocked;
      const partNames = [
        'Head',
        'Armored Body',
        'First Arm',
        'Cyber Legs',
        'Toy Blaster Arm',
        'Paintball Ammo',
      ];
      const unlockedName = partNames[unlockedPart - 1] ?? 'Component';
      pushEvent(room, {
        type: 'unlock',
        actorId: actor.id,
        diceValue: 6,
        message:
          unlockedPart === 6
            ? `${actor.name} rolled a SIX and unlocked ${unlockedName}! Battle Mode READY!`
            : `${actor.name} rolled a SIX and unlocked ${unlockedName} (${unlockedPart}/6)! Roll again!`,
      });
    } else {
      pushEvent(room, {
        type: 'roll',
        actorId: actor.id,
        diceValue: rollValue,
        message: `${actor.name} rolled a ${rollValue}. Turn passes.`,
      });
      advanceTurn(room);
    }

    room.lastRoll = {
      playerId: actor.id,
      value: rollValue,
      unlockedPart,
      timestamp: Date.now(),
      seq: room.turnSeq,
    };

    broadcastRoom(room);
    return;
  }

  if (msg.type === 'fire_paintball') {
    if (room.phase !== 'playing') return;
    if (room.currentTurnPlayerId !== actor.id) {
      sendMsg(session.ws, { type: 'error', message: 'Wait for your turn to blast.' });
      return;
    }
    if (msg.turnSeq !== room.turnSeq) return;
    if (actor.eliminated) return;
    if (actor.partsUnlocked < 6) {
      sendMsg(session.ws, {
        type: 'error',
        message: 'Complete all 6 character parts before blasting opponents.',
      });
      return;
    }

    const target = room.players.find((p) => p.id === msg.targetId);
    if (!target || target.id === actor.id || target.eliminated) {
      sendMsg(session.ws, { type: 'error', message: 'Invalid paintball target.' });
      return;
    }

    const charDef = CHARACTERS.find((c) => c.id === actor.characterId) ?? CHARACTERS[0];
    const damage = 50;
    target.hp = Math.max(0, target.hp - damage);
    const wasEliminated = target.hp === 0;
    if (wasEliminated) {
      target.eliminated = true;
      actor.eliminations += 1;
      pushEvent(room, {
        type: 'eliminate',
        actorId: actor.id,
        targetId: target.id,
        color: charDef.blasterColor,
        message: `${actor.name} splashed ${target.name} with a direct paintball hit — ELIMINATED!`,
      });
    } else {
      pushEvent(room, {
        type: 'blast',
        actorId: actor.id,
        targetId: target.id,
        color: charDef.blasterColor,
        message: `${actor.name} hit ${target.name} with paintball blast! (${target.hp} HP left)`,
      });
    }

    room.turnSeq += 1;
    room.lastBlast = {
      shooterId: actor.id,
      targetId: target.id,
      damage,
      eliminated: wasEliminated,
      color: charDef.blasterColor,
      timestamp: Date.now(),
      seq: room.turnSeq,
    };

    if (!checkWinner(room)) {
      advanceTurn(room);
    }

    broadcastRoom(room);
    return;
  }

  if (msg.type === 'play_again') {
    if (room.phase !== 'finished') return;
    if (room.hostId !== actor.id) {
      sendMsg(session.ws, { type: 'error', message: 'Only the host can reset the match.' });
      return;
    }
    room.phase = 'lobby';
    room.winnerId = null;
    room.lastRoll = null;
    room.lastBlast = null;
    room.currentTurnPlayerId = null;
    room.turnOrder = [];
    room.turnSeq = 0;
    room.recordedMatch = false;
    for (const p of room.players) {
      p.partsUnlocked = 0;
      p.hp = 100;
      p.eliminated = false;
      p.eliminations = 0;
      p.ready = p.id === room.hostId;
    }
    pushEvent(room, { type: 'info', message: 'Returned to lobby for a rematch!' });
    broadcastRoom(room);
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size });
  });

  app.get('/api/rooms/open', (_req, res) => {
    const open = Array.from(rooms.values())
      .filter((r) => r.isPublic && r.phase === 'lobby' && r.players.length < 6)
      .map((r) => ({
        code: r.code,
        playerCount: r.players.length,
        maxPlayers: 6,
      }));
    res.json({ openRooms: open });
  });

  app.get('/api/leaderboard', (_req, res) => {
    res.json({ entries: loadLeaderboard() });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const session: ClientSession = {
      ws,
      playerId: null,
      playerToken: null,
      roomCode: null,
      isAlive: true,
    };
    clientSessions.set(ws, session);

    ws.on('pong', () => {
      session.isAlive = true;
    });

    ws.on('message', (data) => {
      handleMessage(session, data.toString());
    });

    ws.on('close', () => {
      leaveCurrentRoom(session, false);
      clientSessions.delete(ws);
    });
  });

  const heartbeatInterval = setInterval(() => {
    for (const [ws, session] of clientSessions.entries()) {
      if (!session.isAlive) {
        ws.terminate();
        continue;
      }
      session.isAlive = false;
      ws.ping();
    }
  }, 25000);

  wss.on('close', () => {
    clearInterval(heartbeatInterval);
  });

  const distPath = path.resolve(process.cwd(), 'dist');
  const isProd = process.env.NODE_ENV !== 'development' && fs.existsSync(path.join(distPath, 'index.html'));

  if (isProd) {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`BUILD & BLAST server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
