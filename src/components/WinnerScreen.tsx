import { useEffect } from 'react';
import confetti from 'canvas-confetti';
import { Home, RotateCcw, Trophy } from 'lucide-react';
import { CHARACTERS, type RoomState } from '../shared/gameTypes';
import { CharacterPreview3D } from './CharacterPreview3D';
import { soundEngine } from '../audio/soundEngine';

interface WinnerScreenProps {
  room: RoomState;
  playerId: string;
  onPlayAgain: () => void;
  onBackHome: () => void;
}

export function WinnerScreen({ room, playerId, onPlayAgain, onBackHome }: WinnerScreenProps) {
  const winner = room.players.find((p) => p.id === room.winnerId) || room.players[0];
  const winnerChar = CHARACTERS.find((c) => c.id === winner?.characterId) || CHARACTERS[0];
  const isHost = room.hostId === playerId;

  useEffect(() => {
    const colors = ['#00E5FF', '#9B5CFF', '#FF8A24', '#FFFFFF'];
    confetti({
      particleCount: 90,
      spread: 75,
      origin: { y: 0.6 },
      colors,
    });
    const timer = setTimeout(() => {
      confetti({
        particleCount: 65,
        angle: 60,
        spread: 60,
        origin: { x: 0.15, y: 0.65 },
        colors,
      });
      confetti({
        particleCount: 65,
        angle: 120,
        spread: 60,
        origin: { x: 0.85, y: 0.65 },
        colors,
      });
    }, 420);

    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="min-h-screen bg-[#080B1F] text-white flex items-center justify-center p-4 sm:p-8">
      <div className="max-w-3xl w-full bg-[#0F1538] border border-[#FF8A24]/50 rounded-2xl p-6 sm:p-10 shadow-[0_0_60px_rgba(155,92,255,0.25)] space-y-6 text-center">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#FF8A24]/15 border border-[#FF8A24]/40 text-[#FF8A24] text-sm font-bold font-['Chakra_Petch']">
          <Trophy className="w-4 h-4" />
          <span>ARENA CHAMPION</span>
        </div>

        <div className="space-y-2">
          <h1 className="text-4xl sm:text-5xl font-bold font-['Chakra_Petch'] tracking-wide bg-gradient-to-r from-[#00E5FF] via-white to-[#FF8A24] bg-clip-text text-transparent">
            WINNER!
          </h1>
          <p className="text-2xl sm:text-3xl font-bold text-white">{winner?.name || 'Champion'}</p>
          <p className="text-sm text-slate-300">
            {winnerChar.name} · {winnerChar.title} · {winner?.eliminations ?? 0} Eliminations
          </p>
        </div>

        {/* 3D Celebrating Character Showcase */}
        <div className="h-[290px] sm:h-[340px] w-full rounded-xl bg-[#080B1F] border border-white/10 overflow-hidden">
          <CharacterPreview3D characterId={winnerChar.id} celebrate={true} partsUnlocked={6} />
        </div>

        {/* Match Standings */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-left">
          <div className="bg-[#12183C] border border-white/10 rounded-xl p-3.5">
            <span className="text-xs text-slate-400 block">Room Code</span>
            <span className="text-base font-bold font-['JetBrains_Mono'] tabular-nums text-[#00E5FF]">
              {room.code}
            </span>
          </div>
          <div className="bg-[#12183C] border border-white/10 rounded-xl p-3.5">
            <span className="text-xs text-slate-400 block">Players</span>
            <span className="text-base font-bold font-['JetBrains_Mono'] tabular-nums">
              {room.players.length} Fighters
            </span>
          </div>
          <div className="bg-[#12183C] border border-white/10 rounded-xl p-3.5">
            <span className="text-xs text-slate-400 block">Winner Build</span>
            <span className="text-base font-bold font-['JetBrains_Mono'] tabular-nums text-[#00F5A0]">
              {winner?.partsUnlocked ?? 6}/6 Parts
            </span>
          </div>
          <div className="bg-[#12183C] border border-white/10 rounded-xl p-3.5">
            <span className="text-xs text-slate-400 block">Turns Played</span>
            <span className="text-base font-bold font-['JetBrains_Mono'] tabular-nums text-[#FF8A24]">
              {room.turnSeq}
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-2">
          <button
            type="button"
            disabled={!isHost}
            onClick={() => {
              soundEngine.playClick();
              onPlayAgain();
            }}
            className={`min-h-[48px] px-7 py-3 rounded-xl font-bold font-['Chakra_Petch'] text-base flex items-center justify-center gap-2 transition-all ${
              isHost
                ? 'bg-gradient-to-r from-[#00E5FF] to-[#9B5CFF] text-[#080B1F] shadow-[0_0_24px_rgba(0,229,255,0.35)] hover:brightness-110'
                : 'bg-[#12183C] text-slate-400 border border-white/10 cursor-not-allowed'
            }`}
          >
            <RotateCcw className="w-5 h-5" />
            <span>{isHost ? 'Play Again' : 'Waiting for Host Rematch...'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onBackHome();
            }}
            className="min-h-[48px] px-7 py-3 rounded-xl bg-[#141B43] hover:bg-[#1C265B] border border-white/15 text-white font-semibold text-base flex items-center justify-center gap-2 transition-colors"
          >
            <Home className="w-5 h-5 text-[#FF8A24]" />
            <span>Back to Home</span>
          </button>
        </div>
      </div>
    </div>
  );
}
