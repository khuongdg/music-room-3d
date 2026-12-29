import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getFirestore,
  onSnapshot,
  setDoc,
  type Firestore,
} from 'firebase/firestore';
import type { UserPlaylist, VinylTrack } from '../types/room';
import type { SpotifySessionSnapshot } from './spotifyAuth';

export interface CloudUser {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
}

export interface CloudUserData {
  userPlaylists?: UserPlaylist[];
  listeningHistory?: VinylTrack[];
  spotifyRecentSearches?: VinylTrack[];
  youtubeRecentSearches?: VinylTrack[];
  spotifySession?: SpotifySessionSnapshot | null;
  updatedAt?: number;
}

function getFirebaseConfig() {
  const apiKey = import.meta.env.FIREBASE_API_KEY?.trim() ?? '';
  const authDomain = import.meta.env.FIREBASE_AUTH_DOMAIN?.trim() ?? '';
  const projectId = import.meta.env.FIREBASE_PROJECT_ID?.trim() ?? '';
  const storageBucket =
    import.meta.env.FIREBASE_STORAGE_BUCKET?.trim() ?? '';
  const messagingSenderId =
    import.meta.env.FIREBASE_MESSAGING_SENDER_ID?.trim() ?? '';
  const appId = import.meta.env.FIREBASE_APP_ID?.trim() ?? '';

  return {
    apiKey,
    authDomain,
    projectId,
    storageBucket,
    messagingSenderId,
    appId,
  };
}

export function isFirebaseConfigured(): boolean {
  const cfg = getFirebaseConfig();
  return Boolean(
    cfg.apiKey &&
    cfg.projectId &&
    cfg.apiKey !== 'your_firebase_api_key_here' &&
    cfg.projectId !== 'your-project-id'
  );
}

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

function ensureFirebase(): { auth: Auth; db: Firestore } | null {
  if (!isFirebaseConfigured()) return null;
  if (!appInstance) {
    appInstance = initializeApp(getFirebaseConfig());
    authInstance = getAuth(appInstance);
    dbInstance = getFirestore(appInstance);
  }
  if (!authInstance || !dbInstance) return null;
  return { auth: authInstance, db: dbInstance };
}

function mapUser(user: User | null): CloudUser | null {
  if (!user) return null;
  return {
    uid: user.uid,
    displayName: user.displayName,
    email: user.email,
    photoURL: user.photoURL,
  };
}

export async function loginWithGoogle(): Promise<CloudUser> {
  const fb = ensureFirebase();
  if (!fb) {
    throw new Error(
      'Chưa cấu hình Firebase trong file .env (cần FIREBASE_API_KEY, FIREBASE_PROJECT_ID...).'
    );
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(fb.auth, provider);
  const mapped = mapUser(cred.user);
  if (!mapped) throw new Error('Không thể lấy thông tin tài khoản Google.');
  return mapped;
}

export async function logoutGoogle(): Promise<void> {
  const fb = ensureFirebase();
  if (!fb) return;
  await signOut(fb.auth);
}

export function subscribeAuthState(
  cb: (user: CloudUser | null) => void
): () => void {
  const fb = ensureFirebase();
  if (!fb) {
    cb(null);
    return () => undefined;
  }
  return onAuthStateChanged(fb.auth, (user) => {
    cb(mapUser(user));
  });
}

const DEFAULT_SYNTH_CHORDS: number[][] = [[220, 261.63, 329.63, 392]];

/**
 * Firestore does NOT support nested arrays (like `synthChords: number[][]`) or `undefined`.
 * Strip `synthChords` and `undefined` before writing, and restore `synthChords` on read.
 */
function sanitizeTrackForFirestore(
  track: VinylTrack
): Omit<VinylTrack, 'synthChords'> {
  const { synthChords: _ignored, ...rest } = track;
  return JSON.parse(JSON.stringify(rest)) as Omit<VinylTrack, 'synthChords'>;
}

function restoreTrackFromFirestore(raw: Partial<VinylTrack>): VinylTrack {
  return {
    ...(raw as VinylTrack),
    synthChords:
      Array.isArray(raw.synthChords) && raw.synthChords.length > 0
        ? raw.synthChords
        : DEFAULT_SYNTH_CHORDS,
  };
}

function sanitizeCloudPayload(
  patch: Partial<CloudUserData>
): Record<string, unknown> {
  const out: Record<string, unknown> = { updatedAt: Date.now() };
  if (patch.userPlaylists !== undefined) {
    out.userPlaylists = patch.userPlaylists.map((pl) => ({
      id: pl.id,
      name: pl.name,
      createdAt: pl.createdAt,
      tracks: (pl.tracks ?? []).map(sanitizeTrackForFirestore),
    }));
  }
  if (patch.listeningHistory !== undefined) {
    out.listeningHistory = patch.listeningHistory.map(sanitizeTrackForFirestore);
  }
  if (patch.spotifyRecentSearches !== undefined) {
    out.spotifyRecentSearches = patch.spotifyRecentSearches.map(
      sanitizeTrackForFirestore
    );
  }
  if (patch.youtubeRecentSearches !== undefined) {
    out.youtubeRecentSearches = patch.youtubeRecentSearches.map(
      sanitizeTrackForFirestore
    );
  }
  if (patch.spotifySession !== undefined) {
    out.spotifySession = patch.spotifySession
      ? JSON.parse(JSON.stringify(patch.spotifySession))
      : null;
  }
  return out;
}

function restoreCloudData(raw: Record<string, unknown>): CloudUserData {
  const data: CloudUserData = {
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : undefined,
    spotifySession:
      (raw.spotifySession as SpotifySessionSnapshot | null | undefined) ?? null,
  };
  if (Array.isArray(raw.userPlaylists)) {
    data.userPlaylists = (raw.userPlaylists as UserPlaylist[]).map((pl) => ({
      ...pl,
      tracks: Array.isArray(pl.tracks)
        ? pl.tracks.map(restoreTrackFromFirestore)
        : [],
    }));
  }
  if (Array.isArray(raw.listeningHistory)) {
    data.listeningHistory = (raw.listeningHistory as Partial<VinylTrack>[]).map(
      restoreTrackFromFirestore
    );
  }
  if (Array.isArray(raw.spotifyRecentSearches)) {
    data.spotifyRecentSearches = (
      raw.spotifyRecentSearches as Partial<VinylTrack>[]
    ).map(restoreTrackFromFirestore);
  }
  if (Array.isArray(raw.youtubeRecentSearches)) {
    data.youtubeRecentSearches = (
      raw.youtubeRecentSearches as Partial<VinylTrack>[]
    ).map(restoreTrackFromFirestore);
  }
  return data;
}

export async function loadUserCloudData(
  uid: string
): Promise<CloudUserData | null> {
  const fb = ensureFirebase();
  if (!fb) return null;
  const ref = doc(fb.db, 'users', uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  return restoreCloudData(snap.data() as Record<string, unknown>);
}

export async function saveUserCloudData(
  uid: string,
  patch: Partial<CloudUserData>
): Promise<void> {
  const fb = ensureFirebase();
  if (!fb) return;
  const ref = doc(fb.db, 'users', uid);
  const payload = sanitizeCloudPayload(patch);
  await setDoc(ref, payload, { merge: true });
}

export function subscribeUserCloudData(
  uid: string,
  cb: (data: CloudUserData | null) => void,
  onError?: (err: Error) => void
): () => void {
  const fb = ensureFirebase();
  if (!fb) return () => undefined;
  const ref = doc(fb.db, 'users', uid);
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.metadata.hasPendingWrites) return;
      if (snap.exists()) {
        cb(restoreCloudData(snap.data() as Record<string, unknown>));
      } else {
        cb(null);
      }
    },
    (err) => {
      console.error('[FirebaseSync] Snapshot error:', err);
      onError?.(err);
    }
  );
}
