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

/**
 * Strips undefined values recursively because Firestore rejects `undefined` fields.
 */
function stripUndefined<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export async function loadUserCloudData(
  uid: string
): Promise<CloudUserData | null> {
  const fb = ensureFirebase();
  if (!fb) return null;
  const ref = doc(fb.db, 'users', uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  return snap.data() as CloudUserData;
}

export async function saveUserCloudData(
  uid: string,
  patch: Partial<CloudUserData>
): Promise<void> {
  const fb = ensureFirebase();
  if (!fb) return;
  const ref = doc(fb.db, 'users', uid);
  const payload = stripUndefined({
    ...patch,
    updatedAt: Date.now(),
  });
  await setDoc(ref, payload, { merge: true });
}

export function subscribeUserCloudData(
  uid: string,
  cb: (data: CloudUserData) => void
): () => void {
  const fb = ensureFirebase();
  if (!fb) return () => undefined;
  const ref = doc(fb.db, 'users', uid);
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists() && !snap.metadata.hasPendingWrites) {
        cb(snap.data() as CloudUserData);
      }
    },
    () => {
      // ignore snapshot permission/offline errors silently
    }
  );
}
