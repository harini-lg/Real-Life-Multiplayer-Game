import { useState } from 'react';
import { Check, Copy, Crown, LogOut, Play, ShieldCheck, Users, Volume2, VolumeX } from 'lucide-react';
import { CHARACTERS, type CharacterId, type RoomState } from '../shared/gameTypes';
import { CharacterPreview3D } from './CharacterPreview3D';
import { soundEngine } from '../audio/soundEngine';

interface LobbyScreenProps {
  room: RoomState;
  playerId: string;
  muted: boolean;
  onToggleMute: () => void;
  onSelectCharacter: (id: CharacterId) => void;
  onToggleReady: () => void;
  onStartGame: () => void;
  onLeaveRoom: () => void;
}

export function LobbyScreen({
  room,
  playerId,
  muted,
  onToggleMute,
  onSelectCharacter,
  onToggleReady,
  onStartGame,
  onLeaveRoom,
}: LobbyScreenProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const me = room.players.find((p) => p.id === playerId);
  const isHost = room.hostId === playerId;
  const connectedCount = room.players.filter((p) => p.connected).length;
  const allNonHostReady = room.players.every((p) => p.id === room.hostId || p.ready);
  const canStart = isHost && connectedCount >= 2 && allNonHostReady;

  const selectedChar = CHARACTERS.find((c) => c.id === (me?.characterId || 'nova')) || CHARACTERS[0];
  const takenCharacters = new Map(
    room.players.filter((p) => p.id !== playerId).map((p) => [p.characterId, p.name])
  );

  const handleCopyCode = async () => {
    soundEngine.playClick();
    try {
      await navigator.clipboard.writeText(room.code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleCopyLink = async () => {
    soundEngine.playClick();
    try {
      const url = `${window.location.origin}/?room=${room.code}`;
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="min-h-screen bg-[#080B1F] text-white flex flex-col">
      {/* Top Lobby Header */}
      <header className="border-b border-white/10 bg-[#0D1230] px-4 sm:px-8 py-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onLeaveRoom();
            }}
            className="min-h-[44px] px-3.5 py-2 rounded-lg border border-white/15 bg-[#131A42] hover:border-[#00E5FF]/60 text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-4 h-4 text-[#FF8A24]" />
            <span>Leave</span>
          </button>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold font-['Chakra_Petch'] tracking-wide truncate">
              Multiplayer Lobby
            </h1>
            <p className="text-xs text-slate-400 truncate">
              {room.isPublic ? 'Public Quick-Play Match' : 'Private Friend Room'} · 2–6 Players
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            className="min-h-[44px] min-w-[44px] rounded-lg border border-white/15 bg-[#131A42] hover:border-[#00E5FF]/60 flex items-center justify-center transition-colors"
          >
            {muted ? <VolumeX className="w-5 h-5 text-slate-400" /> : <Volume2 className="w-5 h-5 text-[#00E5FF]" />}
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Room Invite + Connected Players */}
        <section className="lg:col-span-5 space-y-5">
          {/* Room Code Card */}
          <div className="bg-[#0F1538] border border-[#00E5FF]/35 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-slate-400">Room Invite Code</p>
                <p className="text-3xl font-bold font-['JetBrains_Mono'] tracking-widest text-[#00E5FF] tabular-nums mt-1">
                  {room.code}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-400">Connected</p>
                <p className="text-xl font-bold font-['JetBrains_Mono'] tabular-nums text-white flex items-center justify-end gap-1.5 mt-1">
                  <Users className="w-4 h-4 text-[#9B5CFF]" />
                  <span>{room.players.length}/6</span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleCopyCode}
                className="flex-1 min-h-[44px] px-4 py-2 rounded-lg bg-[#161F4E] hover:bg-[#1E2964] border border-white/15 text-sm font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                {copiedCode ? <Check className="w-4 h-4 text-[#00F5A0]" /> : <Copy className="w-4 h-4 text-[#00E5FF]" />}
                <span>{copiedCode ? 'Code Copied' : 'Copy Code'}</span>
              </button>
              <button
                type="button"
                onClick={handleCopyLink}
                className="flex-1 min-h-[44px] px-4 py-2 rounded-lg bg-[#161F4E] hover:bg-[#1E2964] border border-white/15 text-sm font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                {copiedLink ? <Check className="w-4 h-4 text-[#00F5A0]" /> : <Copy className="w-4 h-4 text-[#9B5CFF]" />}
                <span>{copiedLink ? 'Link Copied' : 'Copy Invite Link'}</span>
              </button>
            </div>
          </div>

          {/* Player Slots (2-6) */}
          <div className="bg-[#0F1538] border border-white/10 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold font-['Chakra_Petch']">Players in Room</h2>
              <span className="text-xs text-slate-400 tabular-nums">Min 2 to start</span>
            </div>

            <div className="space-y-2.5">
              {room.players.map((p) => {
                const cDef = CHARACTERS.find((c) => c.id === p.characterId) || CHARACTERS[0];
                const isSelf = p.id === playerId;
                const isRoomHost = p.id === room.hostId;
                return (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between gap-3 p-3 rounded-lg border ${
                      isSelf
                        ? 'bg-[#172052] border-[#00E5FF]/50'
                        : 'bg-[#12183C] border-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-4 h-4 rounded-full shrink-0 border border-white/30"
                        style={{ backgroundColor: cDef.primaryColor }}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-sm truncate">
                            {p.name}
                            {isSelf ? ' (You)' : ''}
                          </span>
                          {isRoomHost && (
                            <Crown className="w-3.5 h-3.5 text-[#FF8A24] shrink-0" aria-label="Host" />
                          )}
                        </div>
                        <p className="text-xs text-slate-400 truncate">
                          {cDef.name} · {p.connected ? 'Online' : 'Reconnecting...'}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`text-xs font-semibold px-2.5 py-1 rounded-md whitespace-nowrap shrink-0 ${
                        isRoomHost || p.ready
                          ? 'bg-[#00F5A0]/15 text-[#00F5A0] border border-[#00F5A0]/30'
                          : 'bg-slate-800 text-slate-300 border border-white/10'
                      }`}
                    >
                      {isRoomHost ? 'Host Ready' : p.ready ? 'Ready' : 'Not Ready'}
                    </span>
                  </div>
                );
              })}

              {Array.from({ length: Math.max(0, 2 - room.players.length) }).map((_, idx) => (
                <div
                  key={`empty_${idx}`}
                  className="p-3 rounded-lg border border-dashed border-white/15 text-xs text-slate-400 text-center"
                >
                  Waiting for another player to join...
                </div>
              ))}
            </div>

            {/* Ready / Start Controls */}
            <div className="pt-2 space-y-2.5">
              {!isHost && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    onToggleReady();
                  }}
                  className={`w-full min-h-[48px] px-5 py-3 rounded-xl font-bold font-['Chakra_Petch'] text-base flex items-center justify-center gap-2 transition-all ${
                    me?.ready
                      ? 'bg-[#1B2559] border border-[#00F5A0]/50 text-[#00F5A0]'
                      : 'bg-gradient-to-r from-[#00E5FF] to-[#9B5CFF] text-[#080B1F] shadow-[0_0_20px_rgba(0,229,255,0.3)]'
                  }`}
                >
                  <ShieldCheck className="w-5 h-5" />
                  <span>{me?.ready ? 'Ready! (Click to Cancel)' : 'Mark as Ready'}</span>
                </button>
              )}

              {isHost && (
                <button
                  type="button"
                  disabled={!canStart}
                  onClick={() => {
                    soundEngine.playClick();
                    onStartGame();
                  }}
                  className={`w-full min-h-[50px] px-6 py-3 rounded-xl font-bold font-['Chakra_Petch'] text-base flex items-center justify-center gap-2 transition-all ${
                    canStart
                      ? 'bg-gradient-to-r from-[#FF8A24] to-[#9B5CFF] text-white shadow-[0_0_25px_rgba(255,138,36,0.4)] hover:brightness-110'
                      : 'bg-slate-800/80 text-slate-400 border border-white/10 cursor-not-allowed'
                  }`}
                >
                  <Play className="w-5 h-5" />
                  <span>
                    {connectedCount < 2
                      ? 'Need at Least 2 Players'
                      : !allNonHostReady
                        ? 'Waiting for Players to Ready Up'
                        : 'Start Match Now'}
                  </span>
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Right Column: 3D Anime Character Selector */}
        <section className="lg:col-span-7 bg-[#0F1538] border border-[#9B5CFF]/35 rounded-xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold font-['Chakra_Petch']">Select Your 3D Anime Fighter</h2>
              <p className="text-xs text-slate-400">
                Each fighter features unique hair, outfit, accessories, and paintball blaster
              </p>
            </div>
            <div className="text-right">
              <span
                className="text-sm font-bold font-['Chakra_Petch']"
                style={{ color: selectedChar.primaryColor }}
              >
                {selectedChar.name}
              </span>
              <p className="text-xs text-slate-400">{selectedChar.title}</p>
            </div>
          </div>

          {/* 3D Preview Stage */}
          <div className="relative h-[300px] sm:h-[340px] w-full rounded-xl bg-[#080B1F] border border-white/10 overflow-hidden">
            <CharacterPreview3D characterId={selectedChar.id} partsUnlocked={6} />
            <div className="absolute bottom-3 left-3 right-3 bg-[#080B1F]/90 border border-white/10 rounded-lg px-3.5 py-2 flex items-center justify-between gap-3 pointer-events-none">
              <span className="text-xs text-slate-300 truncate">{selectedChar.personality}</span>
            </div>
          </div>

          {/* 6 Character Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {CHARACTERS.map((char) => {
              const isMine = me?.characterId === char.id;
              const takenBy = takenCharacters.get(char.id);
              const disabled = Boolean(takenBy);
              return (
                <button
                  key={char.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    soundEngine.playClick();
                    onSelectCharacter(char.id);
                  }}
                  className={`min-h-[68px] p-3 rounded-xl border text-left transition-all flex flex-col justify-between ${
                    isMine
                      ? 'bg-[#19235A] border-[#00E5FF] shadow-[0_0_16px_rgba(0,229,255,0.25)]'
                      : disabled
                        ? 'bg-[#0B0F26] border-white/5 opacity-50 cursor-not-allowed'
                        : 'bg-[#12183C] border-white/10 hover:border-white/30'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="w-3.5 h-3.5 rounded-full shrink-0"
                      style={{ backgroundColor: char.primaryColor }}
                    />
                    <span className="text-[11px] font-medium text-slate-400 truncate">
                      {takenBy ? `Picked: ${takenBy}` : isMine ? 'Selected' : char.title}
                    </span>
                  </div>
                  <div className="font-bold font-['Chakra_Petch'] text-sm text-white mt-1.5">
                    {char.name}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
