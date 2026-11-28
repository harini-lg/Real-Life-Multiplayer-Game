import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  getDocs,
  serverTimestamp,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type { CharacterId, LeaderboardRecord } from './shared/gameTypes';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export type OperationType = 'create' | 'update' | 'delete' | 'list' | 'get' | 'write';

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration: Firestore client is offline.');
    }
  }
}
void testConnection();

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  const user = result.user;
  if (user && user.emailVerified) {
    await ensureUserProfile(user, 'nova');
  }
  return user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export function subscribeAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

export async function ensureUserProfile(user: User, preferredAvatar: CharacterId): Promise<void> {
  if (!user.emailVerified) return;
  const userPath = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const displayName = (user.displayName || 'Player').slice(0, 32).trim() || 'Player';
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        avatarId: preferredAvatar,
        wins: 0,
        matchesPlayed: 0,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, 'write', userPath);
  }
}

export async function recordUserMatchInFirestore(
  user: User,
  displayName: string,
  avatarId: CharacterId,
  didWin: boolean
): Promise<void> {
  if (!user.emailVerified) return;
  const cleanName = displayName.slice(0, 32).trim() || 'Player';
  const userPath = `users/${user.uid}`;
  const lbPath = `leaderboard/${user.uid}`;

  try {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);
    const prevWins = snap.exists() ? Number(snap.data().wins || 0) : 0;
    const prevMatches = snap.exists() ? Number(snap.data().matchesPlayed || 0) : 0;
    const nextWins = prevWins + (didWin ? 1 : 0);
    const nextMatches = prevMatches + 1;

    await setDoc(userRef, {
      uid: user.uid,
      displayName: cleanName,
      avatarId,
      wins: nextWins,
      matchesPlayed: nextMatches,
      updatedAt: serverTimestamp(),
    });

    const lbRef = doc(db, 'leaderboard', user.uid);
    await setDoc(lbRef, {
      uid: user.uid,
      playerName: cleanName,
      avatarId,
      wins: nextWins,
      matchesPlayed: nextMatches,
      isPublic: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, 'write', `${userPath} / ${lbPath}`);
  }
}

export async function fetchFirestoreLeaderboard(): Promise<LeaderboardRecord[]> {
  const path = 'leaderboard';
  try {
    const q = query(
      collection(db, 'leaderboard'),
      where('isPublic', '==', true),
      orderBy('wins', 'desc'),
      limit(25)
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => {
      const data = d.data();
      const wins = Number(data.wins || 0);
      const matchesPlayed = Number(data.matchesPlayed || 0);
      return {
        id: d.id,
        playerName: String(data.playerName || 'Player'),
        avatarId: (data.avatarId as CharacterId) || 'nova',
        wins,
        matchesPlayed,
        winRate: matchesPlayed > 0 ? Math.round((wins / matchesPlayed) * 100) : 0,
        updatedAt: Date.now(),
      };
    });
  } catch (err) {
    console.warn('Firestore leaderboard read fallback:', err);
    return [];
  }
}
