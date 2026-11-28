import { useEffect, useState } from 'react';
import { Crosshair, Dices, LogOut, Shield, Skull, Volume2, VolumeX } from 'lucide-react';
import { ASSEMBLY_PARTS, CHARACTERS, type RoomState } from '../shared/gameTypes';
import { ArenaStage3D } from './ArenaStage3D';
import { soundEngine } from '../audio/soundEngine';

interface GameplayScreenProps {
  room: RoomState;
  playerId: string;
  muted: boolean;
  onToggleMute: () => void;
  onRollDice: (turnSeq: number) => void;
  onFirePaintball: (targetId: string, turnSeq: number) => void;
  onLeaveRoom: () => void;
}

export function GameplayScreen({
  room,
  playerId,
  muted,
  onToggleMute,
  onRollDice,
  onFirePaintball,
  onLeaveRoom,
}: GameplayScreenProps) {
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null);
  const [actionLockSeq, setActionLockSeq] = useState<number>(-1);

  const me = room.players.find((p) => p.id === playerId);
  const activePlayer = room.players.find((p) => p.id === room.currentTurnPlayerId);
  const alivePlayers = room.players.filter((p) => !p.eliminated);
  const isMyTurn = room.currentTurnPlayerId === playerId && Boolean(me && !me.eliminated);
  const isBattleReady = Boolean(me && me.partsUnlocked >= 6);
  const canSelectTarget = isMyTurn && isBattleReady;
  const actionPending = actionLockSeq === room.turnSeq;

  useEffect(() => {
    if (actionLockSeq !== room.turnSeq) return;
    const t = setTimeout(() => setActionLockSeq(-1), 2500);
    return () => clearTimeout(t);
  }, [actionLockSeq, room.turnSeq]);

  // Clear target selection if turn or target eligibility changes
  useEffect(() => {
    if (!canSelectTarget) {
      setSelectedTargetId(null);
    } else if (selectedTargetId) {
      const target = room.players.find((p) => p.id === selectedTargetId);
      if (!target || target.eliminated || target.id === playerId) {
        setSelectedTargetId(null);
      }
    }
  }, [canSelectTarget, selectedTargetId, room.players, playerId]);

  const latestEvent = room.events[room.events.length - 1];
  const lastRollPlayer = room.lastRoll
    ? room.players.find((p) => p.id === room.lastRoll!.playerId)
    : null;

  const handleRoll = () => {
    if (!isMyTurn || isBattleReady || actionPending) return;
    setActionLockSeq(room.turnSeq);
    soundEngine.playClick();
    onRollDice(room.turnSeq);
  };

  const handleBlast = (targetId: string) => {
    if (!canSelectTarget || actionPending) return;
    setActionLockSeq(room.turnSeq);
    soundEngine.playClick();
    onFirePaintball(targetId, room.turnSeq);
    setSelectedTargetId(null);
  };

  return (
    <div className="relative w-full h-screen min-h-[640px] bg-[#080B1F] text-white overflow-hidden select-none">
      {/* Isolated 3D WebGL Arena Viewport */}
      <div className="absolute inset-0 z-0">
        <ArenaStage3D
          room={room}
          localPlayerId={playerId}
          canSelectTarget={canSelectTarget}
          selectedTargetId={selectedTargetId}
          onSelectTarget={(tid) => {
            soundEngine.playClick();
            setSelectedTargetId(tid);
          }}
        />
      </div>

      {/* Top HUD Cluster (No backdrop-blur over WebGL) */}
      <header className="relative z-10 pointer-events-none px-3 sm:px-6 pt-3 flex items-start justify-between gap-3">
        <div className="pointer-events-auto bg-[#0B102B]/90 border border-white/15 rounded-xl px-4 py-2.5 flex items-center gap-4">
          <div>
            <span className="text-[11px] font-medium text-slate-400 block">Room</span>
            <span className="text-sm font-bold font-['JetBrains_Mono'] text-[#00E5FF] tabular-nums">
              {room.code}
            </span>
          </div>
          <div className="h-7 w-px bg-white/10" />
          <div>
            <span className="text-[11px] font-medium text-slate-400 block">Remaining</span>
            <span className="text-sm font-bold font-['JetBrains_Mono'] text-white tabular-nums">
              {alivePlayers.length}/{room.players.length} Alive
            </span>
          </div>
        </div>

        {/* Turn Banner */}
        <div
          className={`pointer-events-auto rounded-xl px-5 py-2.5 border text-center transition-colors ${
            isMyTurn
              ? 'bg-[#17123D]/95 border-[#FF8A24] shadow-[0_0_24px_rgba(255,138,36,0.35)]'
              : 'bg-[#0B102B]/90 border-white/15'
          }`}
        >
          <p className="text-[11px] font-semibold text-slate-300">
            {isMyTurn ? (isBattleReady ? 'Battle Phase — Select Opponent' : 'Your Turn to Roll') : 'Active Turn'}
          </p>
          <p className="text-base font-bold font-['Chakra_Petch'] text-white truncate max-w-[200px] sm:max-w-xs">
            {isMyTurn ? (isBattleReady ? 'Fire Your Paintball Blaster!' : 'Roll the 3D Dice!') : `${activePlayer?.name || 'Player'}'s Turn`}
          </p>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-[#0B102B]/90 border border-white/15 hover:border-[#00E5FF] flex items-center justify-center transition-colors"
          >
            {muted ? <VolumeX className="w-5 h-5 text-slate-400" /> : <Volume2 className="w-5 h-5 text-[#00E5FF]" />}
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onLeaveRoom();
            }}
            aria-label="Leave match"
            className="min-h-[44px] px-3 rounded-xl bg-[#0B102B]/90 border border-white/15 hover:border-[#FF8A24] flex items-center gap-1.5 text-xs font-semibold transition-colors"
          >
            <LogOut className="w-4 h-4 text-[#FF8A24]" />
            <span className="hidden sm:inline">Exit</span>
          </button>
        </div>
      </header>

      {/* Live Event Toast + Last Dice Readout */}
      <div className="relative z-10 pointer-events-none px-4 mt-2 flex flex-col items-center gap-2">
        {room.lastRoll && (
          <div
            className={`px-4 py-1.5 rounded-lg border text-xs font-bold font-['JetBrains_Mono'] tabular-nums ${
              room.lastRoll.value === 6
                ? 'bg-[#2A1508]/95 border-[#FF8A24] text-[#FF8A24] shadow-[0_0_18px_rgba(255,138,36,0.4)]'
                : 'bg-[#0B102B]/90 border-[#00E5FF]/40 text-[#00E5FF]'
            }`}
          >
            {lastRollPlayer?.name} rolled {room.lastRoll.value}
            {room.lastRoll.value === 6 ? ' — SIX! PART UNLOCKED!' : ''}
          </div>
        )}
        {latestEvent && (
          <div className="bg-[#0B102B]/90 border border-white/10 rounded-lg px-4 py-1.5 text-xs text-slate-200 max-w-xl text-center truncate">
            {latestEvent.message}
          </div>
        )}
      </div>

      {/* Left Perimeter Player Roster & Battle Targets */}
      <aside className="absolute left-3 sm:left-5 top-28 sm:top-24 z-10 w-52 sm:w-64 space-y-2 max-h-[52vh] overflow-y-auto pr-1 pointer-events-none">
        {room.players.map((p) => {
          const cDef = CHARACTERS.find((c) => c.id === p.characterId) || CHARACTERS[0];
          const isTurn = p.id === room.currentTurnPlayerId;
          const isMe = p.id === playerId;
          const targetable = canSelectTarget && !isMe && !p.eliminated;
          const isSelected = selectedTargetId === p.id;

          return (
            <div
              key={p.id}
              className={`pointer-events-auto rounded-xl p-2.5 border transition-all ${
                p.eliminated
                  ? 'bg-[#0B0E22]/75 border-white/5 opacity-55'
                  : isSelected
                    ? 'bg-[#28123F]/95 border-[#FF8A24] shadow-[0_0_16px_rgba(255,138,36,0.4)]'
                    : isTurn
                      ? 'bg-[#121942]/95 border-[#00E5FF]'
                      : 'bg-[#0B102B]/90 border-white/12'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{ backgroundColor: cDef.primaryColor }}
                  />
                  <span className="text-xs font-bold truncate">
                    {p.name}
                    {isMe ? ' (You)' : ''}
                  </span>
                </div>
                {p.eliminated ? (
                  <span className="text-[10px] font-bold text-rose-400 flex items-center gap-1 shrink-0">
                    <Skull className="w-3 h-3" />
                    OUT
                  </span>
                ) : (
                  <span className="text-[11px] font-['JetBrains_Mono'] tabular-nums text-[#00E5FF] shrink-0">
                    {p.partsUnlocked}/6
                  </span>
                )}
              </div>

              {/* Shield HP Bar */}
              {!p.eliminated && (
                <div className="mt-1.5 space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-slate-300 font-['JetBrains_Mono'] tabular-nums">
                    <span className="flex items-center gap-1">
                      <Shield className="w-3 h-3 text-[#9B5CFF]" />
                      Shield
                    </span>
                    <span>{p.hp}/100</span>
                  </div>
                  <div className="h-1.5 w-full bg-[#070A18] rounded-full overflow-hidden">
                    <div
                      className="h-full transition-all duration-200"
                      style={{
                        width: `${p.hp}%`,
                        backgroundColor: p.hp > 50 ? '#00E5FF' : '#FF8A24',
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Target Button during Battle Turn */}
              {targetable && (
                <button
                  type="button"
                  disabled={actionPending}
                  onClick={() => handleBlast(p.id)}
                  className="mt-2 w-full min-h-[36px] rounded-lg bg-gradient-to-r from-[#FF8A24] to-[#FF4757] text-white text-xs font-bold font-['Chakra_Petch'] flex items-center justify-center gap-1.5 hover:brightness-110 transition-all"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  <span>Blast {p.name}</span>
                </button>
              )}
            </div>
          );
        })}
      </aside>

      {/* Bottom Dock: Character Assembly Progress + Primary Action */}
      <footer className="absolute bottom-3 sm:bottom-5 left-1/2 -translate-x-1/2 z-10 w-[94vw] max-w-3xl pointer-events-auto">
        <div className="bg-[#0B102B]/95 border border-white/15 rounded-2xl p-3.5 sm:p-4 space-y-3 shadow-[0_12px_40px_rgba(0,0,0,0.65)]">
          {/* Assembly Progress Row */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold font-['Chakra_Petch'] tracking-wide text-slate-200">
              CHARACTER COMPLETION:{' '}
              <span className="text-[#00E5FF] font-['JetBrains_Mono'] tabular-nums">
                {me?.partsUnlocked ?? 0}/6
              </span>
            </span>
            <span className="text-xs text-slate-400">
              {me?.eliminated
                ? 'Eliminated — Spectating Arena'
                : isBattleReady
                  ? 'Blaster & Paintball Ammo Unlocked!'
                  : 'Roll a SIX to unlock next component'}
            </span>
          </div>

          {/* 6 Modular Assembly Steps */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
            {ASSEMBLY_PARTS.map((part) => {
              const unlocked = (me?.partsUnlocked ?? 0) >= part.step;
              return (
                <div
                  key={part.key}
                  className={`px-2 py-1.5 rounded-lg border text-center transition-colors ${
                    unlocked
                      ? 'bg-[#172356] border-[#00E5FF]/60 text-white'
                      : 'bg-[#080B1F] border-white/10 text-slate-500'
                  }`}
                >
                  <div className="text-[10px] font-['JetBrains_Mono'] tabular-nums opacity-80">
                    SIX #{part.step}
                  </div>
                  <div className="text-xs font-semibold truncate">{part.shortLabel}</div>
                </div>
              );
            })}
          </div>

          {/* Primary Action Bar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
            {!isBattleReady ? (
              <button
                type="button"
                disabled={!isMyTurn || actionPending}
                onClick={handleRoll}
                className={`w-full min-h-[52px] px-6 py-3 rounded-xl font-bold font-['Chakra_Petch'] text-base sm:text-lg flex items-center justify-center gap-2.5 transition-all ${
                  isMyTurn && !actionPending
                    ? 'bg-gradient-to-r from-[#00E5FF] via-[#9B5CFF] to-[#FF8A24] text-white shadow-[0_0_28px_rgba(0,229,255,0.4)] hover:brightness-110 active:scale-[0.99]'
                    : 'bg-[#12183B] text-slate-400 border border-white/10 cursor-not-allowed'
                }`}
              >
                <Dices className="w-6 h-6" />
                <span>
                  {me?.eliminated
                    ? 'Spectating Match'
                    : isMyTurn
                      ? actionPending
                        ? 'Rolling...'
                        : 'ROLL DICE'
                      : `Waiting for ${activePlayer?.name || 'Opponent'}...`}
                </span>
              </button>
            ) : (
              <div className="w-full flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <div className="flex-1 text-xs sm:text-sm text-slate-300 bg-[#12183B] border border-white/10 rounded-xl px-4 py-3 flex items-center justify-between">
                  <span>
                    {isMyTurn
                      ? selectedTargetId
                        ? `Locked on: ${room.players.find((p) => p.id === selectedTargetId)?.name}`
                        : 'Click an opponent card or 3D fighter to fire!'
                      : `Battle Mode Armed — Waiting for ${activePlayer?.name}'s turn`}
                  </span>
                </div>
                {isMyTurn && selectedTargetId && (
                  <button
                    type="button"
                    disabled={actionPending}
                    onClick={() => handleBlast(selectedTargetId)}
                    className="min-h-[50px] px-7 py-3 rounded-xl bg-gradient-to-r from-[#FF8A24] to-[#FF4757] text-white font-bold font-['Chakra_Petch'] text-base flex items-center justify-center gap-2 shadow-[0_0_24px_rgba(255,138,36,0.45)] hover:brightness-110 whitespace-nowrap"
                  >
                    <Crosshair className="w-5 h-5" />
                    <span>FIRE PAINTBALL</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
