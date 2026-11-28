import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { X } from 'lucide-react';
import { signInWithGoogle, signOutUser, subscribeAuth } from './firebase';
import { useMultiplayer } from './hooks/useMultiplayer';
import { soundEngine } from './audio/soundEngine';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomePage } from './components/HomePage';
import { LobbyScreen } from './components/LobbyScreen';
import { GameplayScreen } from './components/GameplayScreen';
import { WinnerScreen } from './components/WinnerScreen';

function BuildAndBlastApp() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [muted, setMuted] = useState(() => soundEngine.isMuted());
  const [initialRoomCode] = useState(() => {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  });

  useEffect(() => {
    const unsub = subscribeAuth((u) => {
      setUser(u);
      setAuthLoading(false);
    });
    return unsub;
  }, []);

  const mp = useMultiplayer(user);

  const handleToggleMute = () => {
    const nextMuted = soundEngine.toggleMute();
    setMuted(nextMuted);
  };

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
    } catch (err) {
      console.warn('Sign-in cancelled or failed:', err);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
  };

  return (
    <>
      {/* Global Non-Blocking Error Toast */}
      {mp.errorMessage && (
        <div className="fixed top-20 right-4 z-50 max-w-sm bg-[#251226] border border-[#FF4757] text-white rounded-xl px-4 py-3 shadow-2xl flex items-start gap-3">
          <p className="text-xs sm:text-sm flex-1">{mp.errorMessage}</p>
          <button
            type="button"
            onClick={mp.clearError}
            aria-label="Dismiss error"
            className="text-slate-300 hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {!mp.room || !mp.playerId ? (
        <HomePage
          user={user}
          authLoading={authLoading}
          initialRoomCode={initialRoomCode}
          muted={muted}
          connected={mp.connected}
          onToggleMute={handleToggleMute}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          onQuickPlay={(name, charId) => mp.quickPlay(name, charId)}
          onCreateRoom={(name, charId) => mp.createRoom(name, charId, false)}
          onJoinRoom={(code, name, charId) => mp.joinRoom(code, name, charId)}
        />
      ) : mp.room.phase === 'lobby' ? (
        <LobbyScreen
          room={mp.room}
          playerId={mp.playerId}
          muted={muted}
          onToggleMute={handleToggleMute}
          onSelectCharacter={mp.selectCharacter}
          onToggleReady={mp.toggleReady}
          onStartGame={mp.startGame}
          onLeaveRoom={mp.leaveRoom}
        />
      ) : mp.room.phase === 'playing' ? (
        <GameplayScreen
          room={mp.room}
          playerId={mp.playerId}
          muted={muted}
          onToggleMute={handleToggleMute}
          onRollDice={mp.rollDice}
          onFirePaintball={mp.firePaintball}
          onLeaveRoom={mp.leaveRoom}
        />
      ) : (
        <WinnerScreen
          room={mp.room}
          playerId={mp.playerId}
          onPlayAgain={mp.playAgain}
          onBackHome={mp.leaveRoom}
        />
      )}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BuildAndBlastApp />
    </ErrorBoundary>
  );
}
