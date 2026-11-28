import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  Award,
  KeyRound,
  LogIn,
  LogOut,
  PlusSquare,
  RefreshCw,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { CHARACTERS, type CharacterId, type LeaderboardRecord } from '../shared/gameTypes';
import { HeroStage3D } from './HeroStage3D';
import { BrandLogoSvg, StepIllustration } from './HowToPlayIcons';
import { soundEngine } from '../audio/soundEngine';
import { fetchFirestoreLeaderboard } from '../firebase';

interface HomePageProps {
  user: User | null;
  authLoading: boolean;
  initialRoomCode: string;
  muted: boolean;
  connected: boolean;
  onToggleMute: () => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onQuickPlay: (name: string, charId: CharacterId) => void;
  onCreateRoom: (name: string, charId: CharacterId) => void;
  onJoinRoom: (code: string, name: string, charId: CharacterId) => void;
}

const HOW_TO_PLAY_STEPS = [
  {
    step: 1,
    title: 'Roll the dice',
    desc: 'Take turns rolling the 3D arcade dice on your device in real-time multiplayer.',
  },
  {
    step: 2,
    title: 'Get a SIX',
    desc: 'Land a glowing SIX to unlock the next modular component and roll again.',
  },
  {
    step: 3,
    title: 'Unlock character parts',
    desc: 'Assemble in order: Head, Body, First Arm, Cyber Legs, Toy Blaster, and Ammo.',
  },
  {
    step: 4,
    title: 'Complete your character',
    desc: 'Reach 6/6 completion to bring your full 3D anime fighter to life in the arena.',
  },
  {
    step: 5,
    title: 'Unlock your blaster',
    desc: 'Your sixth SIX loads colorful paintball ammo into your futuristic toy blaster.',
  },
  {
    step: 6,
    title: 'Challenge opponents and win',
    desc: 'Take turns blasting rivals with paintballs until you are the last fighter standing!',
  },
];

export function HomePage({
  user,
  authLoading,
  initialRoomCode,
  muted,
  connected,
  onToggleMute,
  onSignIn,
  onSignOut,
  onQuickPlay,
  onCreateRoom,
  onJoinRoom,
}: HomePageProps) {
  const [playerName, setPlayerName] = useState<string>(() => {
    if (user?.displayName) return user.displayName.slice(0, 20);
    try {
      return window.localStorage.getItem('bb_player_name') || '';
    } catch {
      return '';
    }
  });
  const [selectedChar, setSelectedChar] = useState<CharacterId>('nova');
  const [joinCode, setJoinCode] = useState<string>(initialRoomCode);
  const [formError, setFormError] = useState<string | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardRecord[]>([]);
  const [lbLoading, setLbLoading] = useState(true);
  const [infoModal, setInfoModal] = useState<'rules' | 'contact' | 'privacy' | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  useEffect(() => {
    if (user?.displayName && !playerName) {
      setPlayerName(user.displayName.slice(0, 20));
    }
  }, [user, playerName]);

  useEffect(() => {
    if (initialRoomCode) {
      setJoinCode(initialRoomCode);
    }
  }, [initialRoomCode]);

  const loadLeaderboard = async () => {
    setLbLoading(true);
    try {
      const [apiEntries, fbEntries] = await Promise.all([
        fetch('/api/leaderboard')
          .then((r) => (r.ok ? (r.json() as Promise<{ entries: LeaderboardRecord[] }>) : { entries: [] }))
          .then((d) => d.entries || [])
          .catch(() => [] as LeaderboardRecord[]),
        fetchFirestoreLeaderboard().catch(() => [] as LeaderboardRecord[]),
      ]);

      const merged = new Map<string, LeaderboardRecord>();
      for (const e of [...fbEntries, ...apiEntries]) {
        const key = e.id.startsWith('uid_') ? e.id.slice(4) : e.id;
        const existing = merged.get(key);
        if (!existing || e.wins >= existing.wins) {
          merged.set(key, e);
        }
      }
      const sorted = Array.from(merged.values()).sort(
        (a, b) => b.wins - a.wins || b.winRate - a.winRate || b.matchesPlayed - a.matchesPlayed
      );
      setLeaderboard(sorted);
    } finally {
      setLbLoading(false);
    }
  };

  useEffect(() => {
    void loadLeaderboard();
  }, []);

  const resolveName = (): string | null => {
    const cleaned = playerName.trim();
    if (!cleaned) {
      setFormError('Enter your player name before entering the arena.');
      return null;
    }
    setFormError(null);
    try {
      window.localStorage.setItem('bb_player_name', cleaned.slice(0, 20));
    } catch {
      // ignore
    }
    return cleaned.slice(0, 20);
  };

  const handleQuickPlay = () => {
    const name = resolveName();
    if (!name) return;
    soundEngine.playClick();
    onQuickPlay(name, selectedChar);
  };

  const handleCreateRoom = () => {
    const name = resolveName();
    if (!name) return;
    soundEngine.playClick();
    onCreateRoom(name, selectedChar);
  };

  const handleJoinRoom = () => {
    const name = resolveName();
    if (!name) return;
    const cleanedCode = joinCode.trim().toUpperCase();
    if (cleanedCode.length < 4) {
      setFormError('Enter a valid room code to join friends.');
      return;
    }
    soundEngine.playClick();
    onJoinRoom(cleanedCode, name, selectedChar);
  };

  const handleAuthAction = async () => {
    soundEngine.playClick();
    setAuthBusy(true);
    try {
      if (user) {
        await onSignOut();
      } else {
        await onSignIn();
      }
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <div id="home" className="min-h-screen bg-[#080B1F] text-white flex flex-col">
      {/* Top Bar Contract: [Brand] — [4 Nav Links] — [Primary Auth + Sound] */}
      <header className="sticky top-0 z-30 bg-[#080B1F]/95 border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand wordmark */}
          <a
            href="#home"
            className="flex items-center gap-2.5 text-lg sm:text-xl font-bold font-['Chakra_Petch'] tracking-wider text-white whitespace-nowrap shrink-0"
          >
            <BrandLogoSvg />
            <span>BUILD &amp; BLAST</span>
          </a>

          {/* Zone 2: Clean single-line text nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
            <a href="#home" className="hover:text-[#00E5FF] transition-colors whitespace-nowrap shrink-0">
              Home
            </a>
            <a href="#how-to-play" className="hover:text-[#00E5FF] transition-colors whitespace-nowrap shrink-0">
              How to Play
            </a>
            <a href="#leaderboard" className="hover:text-[#00E5FF] transition-colors whitespace-nowrap shrink-0">
              Leaderboard
            </a>
            <a href="#about" className="hover:text-[#00E5FF] transition-colors whitespace-nowrap shrink-0">
              About
            </a>
          </nav>

          {/* Zone 3: Login / Sign Up + Sound Toggle */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute game sounds' : 'Mute game sounds'}
              className="min-h-[40px] min-w-[40px] rounded-lg border border-white/15 bg-[#10163A] hover:border-[#00E5FF]/60 flex items-center justify-center transition-colors"
            >
              {muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4 text-[#00E5FF]" />}
            </button>
            <button
              type="button"
              disabled={authLoading || authBusy}
              onClick={handleAuthAction}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-[#131B4A] hover:bg-[#1B2666] border border-[#9B5CFF]/50 text-xs sm:text-sm font-semibold text-white flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              {user ? (
                <>
                  <LogOut className="w-4 h-4 text-[#FF8A24]" />
                  <span className="max-w-[110px] truncate">{user.displayName || 'Player'}</span>
                </>
              ) : (
                <>
                  <LogIn className="w-4 h-4 text-[#00E5FF]" />
                  <span>Login / Sign Up</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-white/10">
        {/* Generated Futuristic Arena Backdrop */}
        <img
          src="/src/assets/images/futuristic_anime_arena_1795873602465.jpg"
          alt="Futuristic BUILD & BLAST multiplayer arena"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-30 pointer-events-none"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#080B1F]/70 via-[#080B1F]/80 to-[#080B1F] pointer-events-none" />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-8 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left Hero Copy */}
          <div className="lg:col-span-6 space-y-6">
            <p className="text-xs sm:text-sm font-semibold tracking-wider text-[#00E5FF]">
              Roll · Build · Battle · Win! · 2–6 Players
            </p>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold font-['Chakra_Petch'] leading-[1.06] tracking-tight text-white [text-wrap:balance]">
              BUILD YOUR CHARACTER.{' '}
              <span className="bg-gradient-to-r from-[#00E5FF] via-[#9B5CFF] to-[#FF8A24] bg-clip-text text-transparent">
                OWN THE BATTLE!
              </span>
            </h1>
            <p className="text-base sm:text-lg text-slate-300 max-w-xl leading-relaxed">
              Roll the dice, build your anime character and challenge your friends in an exciting multiplayer battle.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <a
                href="#play-modes"
                onClick={() => soundEngine.playClick()}
                className="min-h-[48px] px-7 py-3.5 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#9B5CFF] text-[#080B1F] font-bold font-['Chakra_Petch'] text-base flex items-center gap-2 shadow-[0_0_28px_rgba(0,229,255,0.4)] hover:brightness-110 transition-all whitespace-nowrap"
              >
                <span>PLAY NOW</span>
                <ArrowRight className="w-5 h-5" />
              </a>
              <a
                href="#how-to-play"
                onClick={() => soundEngine.playClick()}
                className="min-h-[48px] px-6 py-3.5 rounded-xl bg-[#10163B] hover:bg-[#172052] border border-white/20 text-white font-semibold text-base flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <span>HOW TO PLAY</span>
              </a>
            </div>
          </div>

          {/* Right 3D Interactive Showcase (Dice + 3 Anime Characters) */}
          <div className="lg:col-span-6 h-[360px] sm:h-[430px] lg:h-[460px] rounded-2xl bg-[#0B102B]/85 border border-[#00E5FF]/30 shadow-[0_0_50px_rgba(155,92,255,0.2)] overflow-hidden relative">
            <HeroStage3D />
            <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs text-slate-300 pointer-events-none">
              <span>Interactive 3D Stage · Click dice to roll</span>
              <span className="font-['JetBrains_Mono'] text-[#00E5FF]">
                {connected ? 'Live Server Ready' : 'Connecting...'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Player Setup & Game Mode Cards */}
      <section id="play-modes" className="max-w-7xl w-full mx-auto px-4 sm:px-8 py-14 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold font-['Chakra_Petch'] text-white">
              Enter the Arena
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              Set your player callsign, pick a starting fighter, and choose a multiplayer mode.
            </p>
          </div>
        </div>

        {/* Player Name & Quick Fighter Strip */}
        <div className="bg-[#0F1538] border border-white/12 rounded-2xl p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-5 space-y-2">
            <label htmlFor="player-callsign" className="block text-xs font-semibold text-slate-300">
              Player Name
            </label>
            <input
              id="player-callsign"
              type="text"
              maxLength={20}
              value={playerName}
              onChange={(e) => {
                setPlayerName(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder="Enter your fighter name..."
              className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[#080B1F] border border-white/20 focus:border-[#00E5FF] focus:outline-none text-white placeholder:text-slate-500 text-base"
            />
          </div>

          <div className="lg:col-span-7 space-y-2">
            <span className="block text-xs font-semibold text-slate-300">
              Preferred Anime Fighter (customizable in lobby)
            </span>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {CHARACTERS.map((c) => {
                const active = selectedChar === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setSelectedChar(c.id);
                    }}
                    className={`min-h-[48px] px-2.5 py-2 rounded-xl border text-center transition-all ${
                      active
                        ? 'bg-[#19235A] border-[#00E5FF] text-white'
                        : 'bg-[#080B1F] border-white/10 text-slate-300 hover:border-white/30'
                    }`}
                  >
                    <span
                      className="block w-3 h-3 rounded-full mx-auto mb-1"
                      style={{ backgroundColor: c.primaryColor }}
                    />
                    <span className="text-xs font-bold font-['Chakra_Petch'] block truncate">
                      {c.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {formError && (
          <div className="bg-rose-500/15 border border-rose-400/50 text-rose-200 rounded-xl px-4 py-3 text-sm font-medium">
            {formError}
          </div>
        )}

        {/* 3 Game Mode Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
          {/* 1. Quick Play */}
          <div className="bg-[#0F1538] border border-[#00E5FF]/35 rounded-2xl p-6 flex flex-col justify-between gap-6 hover:border-[#00E5FF] transition-colors">
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-xl bg-[#00E5FF]/15 border border-[#00E5FF]/40 flex items-center justify-center">
                <Zap className="w-5 h-5 text-[#00E5FF]" />
              </div>
              <h3 className="text-xl font-bold font-['Chakra_Petch'] text-white">QUICK PLAY</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Join an available multiplayer match with live players across any device.
              </p>
            </div>
            <button
              type="button"
              onClick={handleQuickPlay}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#3B82F6] text-[#080B1F] font-bold font-['Chakra_Petch'] text-sm tracking-wide hover:brightness-110 transition-all"
            >
              FIND MATCH
            </button>
          </div>

          {/* 2. Create Room */}
          <div className="bg-[#0F1538] border border-[#9B5CFF]/35 rounded-2xl p-6 flex flex-col justify-between gap-6 hover:border-[#9B5CFF] transition-colors">
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-xl bg-[#9B5CFF]/15 border border-[#9B5CFF]/40 flex items-center justify-center">
                <PlusSquare className="w-5 h-5 text-[#9B5CFF]" />
              </div>
              <h3 className="text-xl font-bold font-['Chakra_Petch'] text-white">CREATE ROOM</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Create a private room and invite 2–6 friends using a unique room code.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCreateRoom}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-gradient-to-r from-[#9B5CFF] to-[#6366F1] text-white font-bold font-['Chakra_Petch'] text-sm tracking-wide hover:brightness-110 transition-all"
            >
              CREATE PRIVATE ROOM
            </button>
          </div>

          {/* 3. Join Room */}
          <div className="bg-[#0F1538] border border-[#FF8A24]/35 rounded-2xl p-6 flex flex-col justify-between gap-5 hover:border-[#FF8A24] transition-colors">
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-xl bg-[#FF8A24]/15 border border-[#FF8A24]/40 flex items-center justify-center">
                <KeyRound className="w-5 h-5 text-[#FF8A24]" />
              </div>
              <h3 className="text-xl font-bold font-['Chakra_Petch'] text-white">JOIN ROOM</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Enter a friend&apos;s 6-character room code to jump straight into their lobby.
              </p>
            </div>
            <div className="space-y-2.5">
              <input
                type="text"
                maxLength={8}
                value={joinCode}
                onChange={(e) => {
                  setJoinCode(e.target.value.toUpperCase());
                  if (formError) setFormError(null);
                }}
                placeholder="ROOM CODE (E.G. NEO482)"
                aria-label="Room Code"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#080B1F] border border-white/20 focus:border-[#FF8A24] focus:outline-none text-white font-['JetBrains_Mono'] uppercase tracking-widest text-sm placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-500"
              />
              <button
                type="button"
                onClick={handleJoinRoom}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-gradient-to-r from-[#FF8A24] to-[#FF4757] text-white font-bold font-['Chakra_Petch'] text-sm tracking-wide hover:brightness-110 transition-all"
              >
                JOIN WITH CODE
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* How to Play Section */}
      <section id="how-to-play" className="border-t border-white/10 bg-[#0A0F28]">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-14 space-y-8">
          <div className="max-w-2xl">
            <h2 className="text-2xl sm:text-3xl font-bold font-['Chakra_Petch'] text-white">
              How to Play
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              Six steps from your first dice roll to paintball arena victory.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {HOW_TO_PLAY_STEPS.map((item) => (
              <div
                key={item.step}
                className="bg-[#0F1538] border border-white/10 rounded-2xl p-5 flex items-start gap-4"
              >
                <div className="shrink-0 bg-[#080B1F] border border-white/10 rounded-xl p-2">
                  <StepIllustration step={item.step} />
                </div>
                <div className="space-y-1">
                  <div className="text-xs font-['JetBrains_Mono'] text-[#00E5FF] tabular-nums">
                    Step 0{item.step}
                  </div>
                  <h3 className="text-base font-bold font-['Chakra_Petch'] text-white">
                    {item.title}
                  </h3>
                  <p className="text-sm text-slate-300 leading-relaxed">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Leaderboard Section */}
      <section id="leaderboard" className="border-t border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-14 space-y-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold font-['Chakra_Petch'] text-white flex items-center gap-2.5">
                <Award className="w-7 h-7 text-[#FF8A24]" />
                <span>Global Leaderboard</span>
              </h2>
              <p className="text-sm text-slate-400 mt-1">
                Verified multiplayer wins, matches played, and rankings.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                void loadLeaderboard();
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F1538] border border-white/15 hover:border-[#00E5FF] text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-4 h-4 text-[#00E5FF] ${lbLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          <div className="bg-[#0F1538] border border-white/10 rounded-2xl overflow-hidden">
            {lbLoading ? (
              <div className="p-8 text-center text-sm text-slate-400">Loading rankings...</div>
            ) : leaderboard.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <p className="text-base font-semibold text-white">No completed matches recorded yet</p>
                <p className="text-sm text-slate-400">
                  Play a multiplayer match to claim the #1 rank on the BUILD &amp; BLAST leaderboard!
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/10 text-xs font-semibold text-slate-400 bg-[#0B102B]">
                      <th className="py-3.5 px-5">Rank</th>
                      <th className="py-3.5 px-5">Player Name</th>
                      <th className="py-3.5 px-5">Fighter</th>
                      <th className="py-3.5 px-5 text-right">Total Wins</th>
                      <th className="py-3.5 px-5 text-right">Matches</th>
                      <th className="py-3.5 px-5 text-right">Win %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10 text-sm">
                    {leaderboard.map((entry, idx) => {
                      const charDef = CHARACTERS.find((c) => c.id === entry.avatarId) || CHARACTERS[0];
                      return (
                        <tr key={entry.id} className="hover:bg-white/[0.03] transition-colors">
                          <td className="py-3.5 px-5 font-['JetBrains_Mono'] font-bold tabular-nums text-[#00E5FF]">
                            #{idx + 1}
                          </td>
                          <td className="py-3.5 px-5 font-semibold text-white">
                            {entry.playerName}
                          </td>
                          <td className="py-3.5 px-5 text-slate-300">{charDef.name}</td>
                          <td className="py-3.5 px-5 text-right font-['JetBrains_Mono'] font-bold tabular-nums text-[#FF8A24]">
                            {entry.wins}
                          </td>
                          <td className="py-3.5 px-5 text-right font-['JetBrains_Mono'] tabular-nums text-slate-300">
                            {entry.matchesPlayed}
                          </td>
                          <td className="py-3.5 px-5 text-right font-['JetBrains_Mono'] tabular-nums text-[#00F5A0]">
                            {entry.winRate}%
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* About & Footer */}
      <footer id="about" className="mt-auto border-t border-white/10 bg-[#060817]">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-lg">
            <div className="flex items-center gap-2 text-base font-bold font-['Chakra_Petch']">
              <BrandLogoSvg />
              <span>BUILD &amp; BLAST</span>
            </div>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              A real-time 2–6 player 3D anime arcade dice and paintball battle game. Server-authoritative rolls, modular 3D character assembly, and fair turn-based combat across desktop and mobile.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-sm text-slate-300">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setInfoModal('rules');
              }}
              className="hover:text-[#00E5FF] transition-colors"
            >
              Game Rules
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setInfoModal('contact');
              }}
              className="hover:text-[#00E5FF] transition-colors"
            >
              Contact
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setInfoModal('privacy');
              }}
              className="hover:text-[#00E5FF] transition-colors"
            >
              Privacy Policy
            </button>
          </div>
        </div>
        <div className="border-t border-white/5 py-4 px-4 sm:px-8 text-center text-xs text-slate-500">
          © 2026 BUILD &amp; BLAST. Roll · Build · Battle · Win!
        </div>
      </footer>

      {/* Footer Info Modal */}
      {infoModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="max-w-lg w-full bg-[#0F1538] border border-[#00E5FF]/40 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold font-['Chakra_Petch'] text-white">
                {infoModal === 'rules'
                  ? 'Official Game Rules'
                  : infoModal === 'contact'
                    ? 'Contact & Support'
                    : 'Privacy Policy'}
              </h3>
              <button
                type="button"
                onClick={() => setInfoModal(null)}
                aria-label="Close modal"
                className="min-h-[40px] min-w-[40px] rounded-lg bg-[#161F4E] flex items-center justify-center hover:text-[#00E5FF]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {infoModal === 'rules' && (
              <div className="text-sm text-slate-300 space-y-2 leading-relaxed">
                <p>1. Matches support 2 to 6 real players in public or private rooms.</p>
                <p>2. Each SIX rolled unlocks the next body part in order: Head, Body, First Arm, Legs, Second Arm with Toy Blaster, and Paintball Ammo.</p>
                <p>3. Rolling a SIX keeps your turn active; rolling 1–5 passes the turn to the next player.</p>
                <p>4. Once 6/6 parts are assembled, blast opponents on your turn (2 paintball hits eliminate a rival). Last surviving fighter wins!</p>
              </div>
            )}
            {infoModal === 'contact' && (
              <p className="text-sm text-slate-300 leading-relaxed">
                Need help hosting a tournament or reporting a room issue? Reach the BUILD &amp; BLAST arena team at support@buildandblast.example.
              </p>
            )}
            {infoModal === 'privacy' && (
              <p className="text-sm text-slate-300 leading-relaxed">
                BUILD &amp; BLAST stores only your chosen fighter callsign, selected anime avatar, and public match win/loss statistics. Email addresses from Google Sign-In are never published on public leaderboards.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
