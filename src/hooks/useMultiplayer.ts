import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import type { CharacterId, ClientMessage, RoomState, ServerMessage } from '../shared/gameTypes';
import { soundEngine } from '../audio/soundEngine';
import { recordUserMatchInFirestore } from '../firebase';

function getOrCreatePlayerToken(): string {
  try {
    const existing = window.sessionStorage.getItem('bb_player_token');
    if (existing && existing.length >= 8) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
    window.sessionStorage.setItem('bb_player_token', generated);
    return generated;
  } catch {
    return `${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
  }
}

export function useMultiplayer(user: User | null) {
  const [connected, setConnected] = useState(false);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const tokenRef = useRef<string>(getOrCreatePlayerToken());
  const userRef = useRef<User | null>(user);
  userRef.current = user;

  const lastRollSeqRef = useRef<number>(-1);
  const lastBlastSeqRef = useRef<number>(-1);
  const lastRecordedWinnerSeqRef = useRef<string | null>(null);
  const playerIdRef = useRef<string | null>(null);
  playerIdRef.current = playerId;

  const send = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    } else {
      setErrorMessage('Connecting to multiplayer server... please try again in a moment.');
    }
  }, []);

  useEffect(() => {
    let active = true;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;

    const connect = () => {
      if (!active) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!active) return;
        setConnected(true);
        setErrorMessage(null);

        try {
          const savedCode = window.sessionStorage.getItem('bb_room_code');
          if (savedCode) {
            ws.send(
              JSON.stringify({
                type: 'reconnect_room',
                code: savedCode,
                playerToken: tokenRef.current,
              } satisfies ClientMessage)
            );
          }
        } catch {
          // ignore
        }

        pingTimer = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' } satisfies ClientMessage));
          }
        }, 20000);
      };

      ws.onmessage = (event) => {
        if (!active) return;
        let msg: ServerMessage;
        try {
          msg = JSON.parse(event.data as string) as ServerMessage;
        } catch {
          return;
        }

        if (msg.type === 'room_joined') {
          tokenRef.current = msg.playerToken;
          setPlayerId(msg.playerId);
          setRoom(msg.room);
          setErrorMessage(null);
          lastRollSeqRef.current = msg.room.lastRoll?.seq ?? -1;
          lastBlastSeqRef.current = msg.room.lastBlast?.seq ?? -1;
          try {
            window.sessionStorage.setItem('bb_room_code', msg.room.code);
            window.sessionStorage.setItem('bb_player_token', msg.playerToken);
          } catch {
            // ignore
          }
        } else if (msg.type === 'room_state') {
          const nextRoom = msg.room;
          setRoom(nextRoom);

          // Sound effects for dice roll
          if (nextRoom.lastRoll && nextRoom.lastRoll.seq !== lastRollSeqRef.current) {
            lastRollSeqRef.current = nextRoom.lastRoll.seq;
            soundEngine.playDiceRoll();
            setTimeout(() => {
              soundEngine.playDiceResult(nextRoom.lastRoll!.value);
              if (nextRoom.lastRoll!.unlockedPart) {
                setTimeout(() => {
                  soundEngine.playPartUnlock(nextRoom.lastRoll!.unlockedPart!);
                }, 180);
              }
            }, 520);
          }

          // Sound effects for paintball blast
          if (nextRoom.lastBlast && nextRoom.lastBlast.seq !== lastBlastSeqRef.current) {
            lastBlastSeqRef.current = nextRoom.lastBlast.seq;
            soundEngine.playPaintballFire();
            setTimeout(() => {
              if (nextRoom.lastBlast!.eliminated) {
                soundEngine.playElimination();
              } else {
                soundEngine.playPaintballHit();
              }
            }, 280);
          }

          // Victory sound & Firestore profile sync
          if (nextRoom.phase === 'finished' && nextRoom.winnerId) {
            const winKey = `${nextRoom.code}_${nextRoom.turnSeq}_${nextRoom.winnerId}`;
            if (lastRecordedWinnerSeqRef.current !== winKey) {
              lastRecordedWinnerSeqRef.current = winKey;
              soundEngine.playVictory();
              const currentUser = userRef.current;
              const me = nextRoom.players.find((p) => p.id === playerIdRef.current);
              if (currentUser && me) {
                void recordUserMatchInFirestore(
                  currentUser,
                  me.name,
                  me.characterId,
                  me.id === nextRoom.winnerId
                ).catch((e) => console.warn('Firestore stat sync skipped:', e));
              }
            }
          }
        } else if (msg.type === 'room_left') {
          setRoom(null);
          setPlayerId(null);
          try {
            window.sessionStorage.removeItem('bb_room_code');
          } catch {
            // ignore
          }
        } else if (msg.type === 'error') {
          setErrorMessage(msg.message);
        }
      };

      ws.onclose = () => {
        if (pingTimer) clearInterval(pingTimer);
        if (!active) return;
        setConnected(false);
        reconnectTimer = setTimeout(connect, 1800);
      };
    };

    connect();

    return () => {
      active = false;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (pingTimer) clearInterval(pingTimer);
      wsRef.current?.close();
    };
  }, []);

  const createRoom = useCallback(
    (playerName: string, characterId: CharacterId, isPublic: boolean) => {
      send({
        type: 'create_room',
        playerName,
        characterId,
        isPublic,
        playerToken: tokenRef.current,
        uid: userRef.current?.uid ?? null,
      });
    },
    [send]
  );

  const quickPlay = useCallback(
    (playerName: string, characterId: CharacterId) => {
      send({
        type: 'quick_play',
        playerName,
        characterId,
        playerToken: tokenRef.current,
        uid: userRef.current?.uid ?? null,
      });
    },
    [send]
  );

  const joinRoom = useCallback(
    (code: string, playerName: string, characterId: CharacterId) => {
      send({
        type: 'join_room',
        code: code.trim().toUpperCase(),
        playerName,
        characterId,
        playerToken: tokenRef.current,
        uid: userRef.current?.uid ?? null,
      });
    },
    [send]
  );

  const selectCharacter = useCallback(
    (characterId: CharacterId) => {
      send({ type: 'select_character', characterId });
    },
    [send]
  );

  const toggleReady = useCallback(() => {
    send({ type: 'toggle_ready' });
  }, [send]);

  const startGame = useCallback(() => {
    send({ type: 'start_game' });
  }, [send]);

  const rollDice = useCallback(
    (turnSeq: number) => {
      send({ type: 'roll_dice', turnSeq });
    },
    [send]
  );

  const firePaintball = useCallback(
    (targetId: string, turnSeq: number) => {
      send({ type: 'fire_paintball', targetId, turnSeq });
    },
    [send]
  );

  const playAgain = useCallback(() => {
    send({ type: 'play_again' });
  }, [send]);

  const leaveRoom = useCallback(() => {
    send({ type: 'leave_room' });
    setRoom(null);
    setPlayerId(null);
    try {
      window.sessionStorage.removeItem('bb_room_code');
    } catch {
      // ignore
    }
  }, [send]);

  const clearError = useCallback(() => setErrorMessage(null), []);

  return {
    connected,
    room,
    playerId,
    errorMessage,
    clearError,
    createRoom,
    quickPlay,
    joinRoom,
    selectCharacter,
    toggleReady,
    startGame,
    rollDice,
    firePaintball,
    playAgain,
    leaveRoom,
  };
}
