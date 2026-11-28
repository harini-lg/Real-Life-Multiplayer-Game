export type CharacterId = 'nova' | 'blaze' | 'volt' | 'echo' | 'crimson' | 'jade';

export interface CharacterDefinition {
  id: CharacterId;
  name: string;
  title: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  hairColor: string;
  skinColor: string;
  eyeColor: string;
  blasterColor: string;
  personality: string;
}

export const CHARACTERS: CharacterDefinition[] = [
  {
    id: 'nova',
    name: 'Nova',
    title: 'Cyber Striker',
    primaryColor: '#00E5FF',
    secondaryColor: '#131A3D',
    accentColor: '#9B5CFF',
    hairColor: '#38BDF8',
    skinColor: '#FFE0CC',
    eyeColor: '#00E5FF',
    blasterColor: '#00E5FF',
    personality: 'Precision tactician with twin cyber-crests and neon visor.',
  },
  {
    id: 'blaze',
    name: 'Blaze',
    title: 'Solar Ace',
    primaryColor: '#FF8A24',
    secondaryColor: '#251738',
    accentColor: '#FFD166',
    hairColor: '#FF6B1A',
    skinColor: '#FAD2B8',
    eyeColor: '#FF8A24',
    blasterColor: '#FF8A24',
    personality: 'Fearless frontliner with fiery hair and turbo bandana.',
  },
  {
    id: 'volt',
    name: 'Volt',
    title: 'Arc Prodigy',
    primaryColor: '#9B5CFF',
    secondaryColor: '#141B38',
    accentColor: '#00E5FF',
    hairColor: '#C084FC',
    skinColor: '#FFE5D9',
    eyeColor: '#A855F7',
    blasterColor: '#9B5CFF',
    personality: 'Rhythm-powered rebel sporting glowing cat-ear headphones.',
  },
  {
    id: 'echo',
    name: 'Echo',
    title: 'Prism Star',
    primaryColor: '#FF4D9D',
    secondaryColor: '#1B1536',
    accentColor: '#00E5FF',
    hairColor: '#F472B6',
    skinColor: '#FFE4D6',
    eyeColor: '#EC4899',
    blasterColor: '#FF4D9D',
    personality: 'Showstopping idol with holo-goggles and starlight bob.',
  },
  {
    id: 'crimson',
    name: 'Crimson',
    title: 'Vanguard Ronin',
    primaryColor: '#FF4757',
    secondaryColor: '#12152C',
    accentColor: '#FF8A24',
    hairColor: '#E11D48',
    skinColor: '#F7CEB4',
    eyeColor: '#FF4757',
    blasterColor: '#FF4757',
    personality: 'Cool-headed duelist in an armored scarf and windswept coat.',
  },
  {
    id: 'jade',
    name: 'Jade',
    title: 'Aero Ninja',
    primaryColor: '#00F5A0',
    secondaryColor: '#102033',
    accentColor: '#00E5FF',
    hairColor: '#10B981',
    skinColor: '#FFE1CC',
    eyeColor: '#00F5A0',
    blasterColor: '#00F5A0',
    personality: 'High-speed phantom with a sleek cyber ponytail and stealth trim.',
  },
];

export const ASSEMBLY_PARTS = [
  { step: 1, key: 'head', label: 'Anime Head', shortLabel: 'Head' },
  { step: 2, key: 'body', label: 'Armored Body', shortLabel: 'Body' },
  { step: 3, key: 'leftArm', label: 'First Arm', shortLabel: 'Arm 1' },
  { step: 4, key: 'legs', label: 'Cyber Legs', shortLabel: 'Legs' },
  { step: 5, key: 'rightArmBlaster', label: 'Blaster Arm', shortLabel: 'Blaster' },
  { step: 6, key: 'ammo', label: 'Paintball Ammo', shortLabel: 'Ammo' },
] as const;

export type RoomPhase = 'lobby' | 'playing' | 'finished';

export interface PlayerState {
  id: string;
  name: string;
  characterId: CharacterId;
  ready: boolean;
  connected: boolean;
  partsUnlocked: number; // 0 to 6
  hp: number; // 100 -> 50 -> 0
  eliminated: boolean;
  eliminations: number;
  uid?: string | null;
}

export interface RoomEvent {
  id: string;
  type: 'info' | 'roll' | 'unlock' | 'blast' | 'eliminate' | 'victory';
  message: string;
  actorId?: string;
  targetId?: string;
  diceValue?: number;
  color?: string;
  timestamp: number;
}

export interface RoomState {
  code: string;
  isPublic: boolean;
  hostId: string;
  phase: RoomPhase;
  players: PlayerState[];
  turnOrder: string[];
  currentTurnPlayerId: string | null;
  turnSeq: number;
  lastRoll: {
    playerId: string;
    value: number;
    unlockedPart: number | null;
    timestamp: number;
    seq: number;
  } | null;
  lastBlast: {
    shooterId: string;
    targetId: string;
    damage: number;
    eliminated: boolean;
    color: string;
    timestamp: number;
    seq: number;
  } | null;
  winnerId: string | null;
  events: RoomEvent[];
}

export interface LeaderboardRecord {
  id: string;
  playerName: string;
  avatarId: CharacterId;
  wins: number;
  matchesPlayed: number;
  winRate: number;
  updatedAt: number;
}

export type ClientMessage =
  | { type: 'create_room'; playerName: string; characterId: CharacterId; isPublic: boolean; playerToken: string; uid?: string | null }
  | { type: 'join_room'; code: string; playerName: string; characterId: CharacterId; playerToken: string; uid?: string | null }
  | { type: 'quick_play'; playerName: string; characterId: CharacterId; playerToken: string; uid?: string | null }
  | { type: 'reconnect_room'; code: string; playerToken: string }
  | { type: 'select_character'; characterId: CharacterId }
  | { type: 'toggle_ready' }
  | { type: 'start_game' }
  | { type: 'roll_dice'; turnSeq: number }
  | { type: 'fire_paintball'; targetId: string; turnSeq: number }
  | { type: 'play_again' }
  | { type: 'leave_room' }
  | { type: 'ping' };

export type ServerMessage =
  | { type: 'room_joined'; room: RoomState; playerId: string; playerToken: string }
  | { type: 'room_state'; room: RoomState }
  | { type: 'room_left' }
  | { type: 'error'; message: string }
  | { type: 'pong' };
