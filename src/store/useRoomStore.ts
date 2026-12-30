import { create } from 'zustand';
import { VINYL_TRACKS } from '../data/vinylTracks';
import type {
  CameraPreset,
  CharacterAction,
  DanceMove,
  TurntablePhase,
  UserPlaylist,
  Vec3,
  VinylTrack,
} from '../types/room';
import {
  saveUserCloudData,
  type CloudUser,
  type CloudUserData,
} from '../utils/firebaseSync';

const USER_PLAYLISTS_STORAGE_KEY = 'vinyl_room_user_playlists_v1';
const LISTENING_HISTORY_STORAGE_KEY = 'vinyl_room_listening_history_v1';
const SPOTIFY_RECENT_SEARCHES_KEY = 'vinyl_room_spotify_recent_searches_v1';
const YOUTUBE_RECENT_SEARCHES_KEY = 'vinyl_room_youtube_recent_searches_v1';
const ACTIVE_PLAYBACK_STORAGE_KEY = 'vinyl_room_active_playback_v1';
const MAX_LISTENING_HISTORY = 50;
const MAX_RECENT_SEARCHES = 15;
export const FAVORITE_PLAYLIST_ID = 'favorites';

interface SavedActivePlayback {
  mountedTrackId: string;
  playlist: VinylTrack[];
  customTracks: Record<string, VinylTrack>;
  positionSec: number;
}

function loadActivePlayback(): SavedActivePlayback | null {
  try {
    const raw = localStorage.getItem(ACTIVE_PLAYBACK_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedActivePlayback;
    if (!parsed?.mountedTrackId) return null;
    return {
      mountedTrackId: parsed.mountedTrackId,
      playlist: Array.isArray(parsed.playlist) ? parsed.playlist : VINYL_TRACKS,
      customTracks:
        parsed.customTracks && typeof parsed.customTracks === 'object'
          ? parsed.customTracks
          : {},
      positionSec:
        typeof parsed.positionSec === 'number' && parsed.positionSec > 0
          ? parsed.positionSec
          : 0,
    };
  } catch {
    return null;
  }
}

export function saveActivePlaybackPosition(positionSec: number) {
  try {
    const raw = localStorage.getItem(ACTIVE_PLAYBACK_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as SavedActivePlayback;
    if (!parsed?.mountedTrackId) return;
    parsed.positionSec = Math.max(0, Math.floor(positionSec));
    localStorage.setItem(ACTIVE_PLAYBACK_STORAGE_KEY, JSON.stringify(parsed));
  } catch {
    // ignore storage errors
  }
}

function persistActivePlayback(
  mountedTrackId: string | null,
  playlist: VinylTrack[],
  customTracks: Record<string, VinylTrack>,
  positionSec = 0
) {
  try {
    if (!mountedTrackId) {
      localStorage.removeItem(ACTIVE_PLAYBACK_STORAGE_KEY);
      return;
    }
    const payload: SavedActivePlayback = {
      mountedTrackId,
      playlist,
      customTracks,
      positionSec: Math.max(0, Math.floor(positionSec)),
    };
    localStorage.setItem(ACTIVE_PLAYBACK_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore quota/storage errors
  }
}

const INITIAL_PLAYBACK = loadActivePlayback();

function loadSpotifyRecentSearches(): VinylTrack[] {
  try {
    const raw = localStorage.getItem(SPOTIFY_RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as VinylTrack[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveSpotifyRecentSearches(tracks: VinylTrack[]) {
  try {
    localStorage.setItem(SPOTIFY_RECENT_SEARCHES_KEY, JSON.stringify(tracks));
  } catch {
    // ignore quota/storage errors
  }
}

function loadYoutubeRecentSearches(): VinylTrack[] {
  try {
    const raw = localStorage.getItem(YOUTUBE_RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as VinylTrack[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveYoutubeRecentSearches(tracks: VinylTrack[]) {
  try {
    localStorage.setItem(YOUTUBE_RECENT_SEARCHES_KEY, JSON.stringify(tracks));
  } catch {
    // ignore quota/storage errors
  }
}

let cloudSaveTimer: number | null = null;
function scheduleCloudSync(
  uid: string | undefined,
  getState: () => {
    userPlaylists: UserPlaylist[];
    listeningHistory: VinylTrack[];
    spotifyRecentSearches: VinylTrack[];
    youtubeRecentSearches: VinylTrack[];
  }
) {
  if (!uid) return;
  if (cloudSaveTimer !== null) window.clearTimeout(cloudSaveTimer);
  cloudSaveTimer = window.setTimeout(() => {
    cloudSaveTimer = null;
    const s = getState();
    void saveUserCloudData(uid, {
      userPlaylists: s.userPlaylists,
      listeningHistory: s.listeningHistory,
      spotifyRecentSearches: s.spotifyRecentSearches,
      youtubeRecentSearches: s.youtubeRecentSearches,
    }).catch((err) => {
      console.error('[FirebaseSync] Save failed:', err);
    });
  }, 150);
}

function loadListeningHistory(): VinylTrack[] {
  try {
    const raw = localStorage.getItem(LISTENING_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as VinylTrack[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveListeningHistory(tracks: VinylTrack[]) {
  try {
    localStorage.setItem(LISTENING_HISTORY_STORAGE_KEY, JSON.stringify(tracks));
  } catch {
    // ignore quota/storage errors
  }
}

function appendListeningHistory(prev: VinylTrack[], track: VinylTrack): VinylTrack[] {
  const next = [track, ...prev.filter((t) => t.id !== track.id)].slice(
    0,
    MAX_LISTENING_HISTORY
  );
  saveListeningHistory(next);
  return next;
}

function loadUserPlaylists(): UserPlaylist[] {
  try {
    const raw = localStorage.getItem(USER_PLAYLISTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as UserPlaylist[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        // Ensure default "My Favorite" playlist always exists first
        const hasFav = parsed.some((p) => p.id === FAVORITE_PLAYLIST_ID);
        if (hasFav) {
          return parsed.map((p) =>
            p.id === FAVORITE_PLAYLIST_ID ? { ...p, name: 'My Favorite' } : p
          );
        }
        return [
          {
            id: FAVORITE_PLAYLIST_ID,
            name: 'My Favorite',
            tracks: [],
            createdAt: Date.now(),
          },
          ...parsed,
        ];
      }
    }
  } catch {
    // ignore storage errors
  }
  return [
    {
      id: FAVORITE_PLAYLIST_ID,
      name: 'My Favorite',
      tracks: [],
      createdAt: Date.now(),
    },
  ];
}

function saveUserPlaylists(playlists: UserPlaylist[]) {
  try {
    localStorage.setItem(USER_PLAYLISTS_STORAGE_KEY, JSON.stringify(playlists));
  } catch {
    // ignore quota/storage errors
  }
}

export interface QueuedInteraction {
  type:
  | 'pickup_vinyl'
  | 'place_vinyl'
  | 'open_turntable'
  | 'sit_sofa'
  | 'sit_chair'
  | 'toggle_lamp'
  | 'enter_dance_pad';
  targetPosition: Vec3;
  seatPosition?: Vec3;
  lookAtPosition?: Vec3;
  trackId?: string;
}

interface RoomState {
  // Model loading status
  glbLoaded: boolean;
  setGlbLoaded: (loaded: boolean) => void;

  // Camera
  cameraPreset: CameraPreset;
  setCameraPreset: (preset: CameraPreset) => void;

  // Room lighting
  lampOn: boolean;
  stringLightsOn: boolean;
  wallLightOn: boolean;
  toggleLamp: () => void;
  toggleStringLights: () => void;
  toggleWallLight: () => void;

  // Character state
  characterPosition: Vec3;
  characterTarget: Vec3 | null;
  characterAction: CharacterAction;
  isOnDancePad: boolean;
  isDanceWheelOpen: boolean;
  activeDanceMove: DanceMove | null;
  queuedInteraction: QueuedInteraction | null;
  setCharacterPosition: (pos: Vec3) => void;
  moveCharacterTo: (target: Vec3, interaction?: QueuedInteraction | null) => void;
  setCharacterAction: (action: CharacterAction) => void;
  setIsOnDancePad: (onPad: boolean) => void;
  setDanceWheelOpen: (open: boolean) => void;
  setActiveDanceMove: (move: DanceMove | null) => void;
  requestEnterDancePad: (padPos: Vec3, lookAtPos: Vec3) => void;
  clearQueuedInteraction: () => void;

  // Vinyl & Turntable state machine
  customTracks: Record<string, VinylTrack>;
  playlist: VinylTrack[];
  userPlaylists: UserPlaylist[];
  listeningHistory: VinylTrack[];
  spotifyRecentSearches: VinylTrack[];
  youtubeRecentSearches: VinylTrack[];
  cloudUser: CloudUser | null;
  isSyncingCloud: boolean;
  heldTrackId: string | null;
  mountedTrackId: string | null;
  resumePositionSec: number;
  turntablePhase: TurntablePhase;
  isVinylModalOpen: boolean;
  vinylModalTab: 'public' | 'spotify' | 'playlist' | 'history';
  spotifyAuthNotice: string | null;
  volume: number;
  isMuted: boolean;
  isShuffle: boolean;
  repeatMode: 'off' | 'one';

  setHeldTrackId: (id: string | null) => void;
  setMountedTrackId: (id: string | null) => void;
  consumeResumePositionSec: () => number;
  setTurntablePhase: (phase: TurntablePhase) => void;
  setVinylModalOpen: (open: boolean) => void;
  setVinylModalTab: (tab: 'public' | 'spotify' | 'playlist' | 'history') => void;
  setSpotifyAuthNotice: (notice: string | null) => void;
  requireSpotifyRelogin: (message?: string) => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  toggleRepeatMode: () => void;

  // High-level user actions
  requestPickVinyl: (trackId: string, shelfStandPos: Vec3, shelfPos: Vec3) => void;
  requestInteractTurntable: (turntableStandPos: Vec3, turntablePos: Vec3) => void;
  selectTrackForTurntable: (trackId: string) => void;
  selectCustomTrackForTurntable: (track: VinylTrack, queue?: VinylTrack[]) => void;
  createUserPlaylist: (name: string) => string;
  importUserPlaylist: (name: string, tracks: VinylTrack[]) => string;
  renameUserPlaylist: (playlistId: string, newName: string) => void;
  deleteUserPlaylist: (playlistId: string) => void;
  toggleFavoriteTrack: (track: VinylTrack) => void;
  toggleTrackInPlaylist: (playlistId: string, track: VinylTrack) => void;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => void;
  removeFromListeningHistory: (trackId: string) => void;
  clearListeningHistory: () => void;
  addSpotifyRecentSearch: (track: VinylTrack) => void;
  removeSpotifyRecentSearch: (trackId: string) => void;
  clearSpotifyRecentSearches: () => void;
  addYoutubeRecentSearch: (track: VinylTrack) => void;
  removeYoutubeRecentSearch: (trackId: string) => void;
  clearYoutubeRecentSearches: () => void;
  setCloudUser: (user: CloudUser | null) => void;
  setIsSyncingCloud: (syncing: boolean) => void;
  hydrateFromCloud: (data: CloudUserData) => void;
  resetUserDataOnLogout: () => void;
  playNextTrack: () => void;
  playPrevTrack: () => void;
  requestSitSofa: (sofaStandPos: Vec3, lookAtPos: Vec3, seatPos?: Vec3) => void;
  requestSitChair: (chairApproachPos: Vec3, seatPos: Vec3, lookAtPos: Vec3) => void;
  requestToggleLamp: (lampApproachPos: Vec3, lampPos: Vec3) => void;
  togglePlayPause: () => void;
  ejectRecord: () => void;

  // Status toast
  statusMessage: string;
  setStatusMessage: (msg: string) => void;
}

export const useRoomStore = create<RoomState>((set, get) => ({
  glbLoaded: false,
  setGlbLoaded: (loaded) => set({ glbLoaded: loaded }),

  cameraPreset: 'overview',
  setCameraPreset: (preset) => set({ cameraPreset: preset }),

  lampOn: true,
  stringLightsOn: true,
  wallLightOn: true,
  toggleLamp: () =>
    set((s) => ({
      lampOn: !s.lampOn,
      statusMessage: !s.lampOn ? 'Đã bật đèn bàn ấm cúng' : 'Đã tắt đèn bàn',
    })),
  toggleStringLights: () =>
    set((s) => ({
      stringLightsOn: !s.stringLightsOn,
      statusMessage: !s.stringLightsOn
        ? 'Đã bật dây đèn LED trang trí'
        : 'Đã tắt dây đèn LED',
    })),
  toggleWallLight: () =>
    set((s) => ({
      wallLightOn: !s.wallLightOn,
      statusMessage: !s.wallLightOn
        ? 'Đã bật đèn gắn tường'
        : 'Đã tắt đèn gắn tường',
    })),

  characterPosition: [0, 0, 1.3],
  characterTarget: null,
  characterAction: 'idle',
  isOnDancePad: false,
  isDanceWheelOpen: false,
  activeDanceMove: null,
  queuedInteraction: null,

  setCharacterPosition: (pos) => set({ characterPosition: pos }),

  moveCharacterTo: (target, interaction = null) =>
    set({
      characterTarget: target,
      characterAction: 'walking',
      isDanceWheelOpen: false,
      activeDanceMove: null,
      queuedInteraction: interaction,
    }),

  setCharacterAction: (action) => set({ characterAction: action }),

  setIsOnDancePad: (isOnDancePad) =>
    set((s) => ({
      isOnDancePad,
      isDanceWheelOpen: isOnDancePad ? true : false,
      activeDanceMove: isOnDancePad ? s.activeDanceMove : null,
      characterAction:
        !isOnDancePad && s.characterAction === 'dancing'
          ? 'idle'
          : s.characterAction,
    })),

  setDanceWheelOpen: (isDanceWheelOpen) => set({ isDanceWheelOpen }),

  setActiveDanceMove: (activeDanceMove) =>
    set((s) => ({
      activeDanceMove,
      isDanceWheelOpen: false,
      characterAction: activeDanceMove
        ? 'dancing'
        : s.characterAction === 'dancing'
          ? 'idle'
          : s.characterAction,
    })),

  requestEnterDancePad: (padPos, lookAtPos) => {
    set({
      statusMessage: 'Đang bước vào ô nhảy...',
    });
    get().moveCharacterTo(padPos, {
      type: 'enter_dance_pad',
      targetPosition: padPos,
      lookAtPosition: lookAtPos,
    });
  },

  clearQueuedInteraction: () =>
    set({ queuedInteraction: null, characterTarget: null }),

  customTracks: INITIAL_PLAYBACK?.customTracks ?? {},
  playlist: INITIAL_PLAYBACK?.playlist ?? VINYL_TRACKS,
  userPlaylists: loadUserPlaylists(),
  listeningHistory: loadListeningHistory(),
  spotifyRecentSearches: loadSpotifyRecentSearches(),
  youtubeRecentSearches: loadYoutubeRecentSearches(),
  cloudUser: null,
  isSyncingCloud: false,
  heldTrackId: null,
  mountedTrackId: INITIAL_PLAYBACK?.mountedTrackId ?? null,
  resumePositionSec: INITIAL_PLAYBACK?.positionSec ?? 0,
  turntablePhase: INITIAL_PLAYBACK ? 'paused' : 'idle',
  isVinylModalOpen: false,
  vinylModalTab: 'public',
  spotifyAuthNotice: null,
  volume: 0.7,
  isMuted: false,
  isShuffle: false,
  repeatMode: 'off',

  setHeldTrackId: (id) => set({ heldTrackId: id }),
  setMountedTrackId: (id) =>
    set((s) => {
      persistActivePlayback(id, s.playlist, s.customTracks, 0);
      return { mountedTrackId: id, resumePositionSec: 0 };
    }),
  consumeResumePositionSec: () => {
    const sec = get().resumePositionSec;
    if (sec > 0) set({ resumePositionSec: 0 });
    return sec;
  },
  setTurntablePhase: (phase) => set({ turntablePhase: phase }),
  setVinylModalOpen: (isVinylModalOpen) => set({ isVinylModalOpen }),
  setVinylModalTab: (vinylModalTab) => set({ vinylModalTab }),
  setSpotifyAuthNotice: (spotifyAuthNotice) => set({ spotifyAuthNotice }),
  requireSpotifyRelogin: (message) => {
    persistActivePlayback(null, VINYL_TRACKS, {});
    set({
      mountedTrackId: null,
      heldTrackId: null,
      resumePositionSec: 0,
      turntablePhase: 'idle',
      characterAction: 'idle',
      vinylModalTab: 'spotify',
      isVinylModalOpen: true,
      spotifyAuthNotice:
        message ??
        'Phiên Spotify đã hết hạn hoặc bị ngắt kết nối. Vui lòng đăng nhập lại.',
      statusMessage:
        message ?? 'Phiên Spotify hết hạn hoặc bị lỗi. Vui lòng đăng nhập lại.',
    });
  },
  setVolume: (volume) => set({ volume }),
  toggleMute: () => set((s) => ({ isMuted: !s.isMuted })),
  toggleShuffle: () =>
    set((s) => ({
      isShuffle: !s.isShuffle,
      statusMessage: !s.isShuffle
        ? 'Đã bật phát ngẫu nhiên'
        : 'Đã chuyển về phát theo thứ tự',
    })),
  toggleRepeatMode: () =>
    set((s) => ({
      repeatMode: s.repeatMode === 'one' ? 'off' : 'one',
      statusMessage:
        s.repeatMode === 'one' ? 'Đã tắt lặp lại' : 'Đã bật lặp lại 1 bài',
    })),

  requestPickVinyl: (trackId, shelfStandPos, shelfPos) => {
    set({
      statusMessage: 'Đang đi tới kệ đĩa than để lấy đĩa...',
    });
    get().moveCharacterTo(shelfStandPos, {
      type: 'pickup_vinyl',
      targetPosition: shelfStandPos,
      lookAtPosition: shelfPos,
      trackId,
    });
  },

  requestInteractTurntable: (turntableStandPos, turntablePos) => {
    const { heldTrackId } = get();
    if (heldTrackId) {
      set({
        statusMessage: 'Đang đi tới máy phát đĩa than...',
      });
      get().moveCharacterTo(turntableStandPos, {
        type: 'place_vinyl',
        targetPosition: turntableStandPos,
        lookAtPosition: turntablePos,
      });
      return;
    }

    set({
      cameraPreset: 'turntable',
      statusMessage: 'Đang đi tới máy phát đĩa để chọn nhạc...',
    });
    get().moveCharacterTo(turntableStandPos, {
      type: 'open_turntable',
      targetPosition: turntableStandPos,
      lookAtPosition: turntablePos,
    });
  },

  selectTrackForTurntable: (trackId) => {
    const found = VINYL_TRACKS.find((t) => t.id === trackId);
    set((s) => {
      const nextHistory = found
        ? appendListeningHistory(s.listeningHistory, found)
        : s.listeningHistory;
      if (found) {
        scheduleCloudSync(s.cloudUser?.uid, get);
      }
      return {
        playlist: VINYL_TRACKS,
        listeningHistory: nextHistory,
        isVinylModalOpen: false,
        heldTrackId: trackId,
        characterAction: 'operating_turntable',
        turntablePhase: 'opening',
        statusMessage: 'Đang đặt đĩa than lên mâm xoay...',
      };
    });
  },

  selectCustomTrackForTurntable: (track, queue) => {
    const nextQueue = queue && queue.length > 0 ? queue : [track];
    set((s) => {
      const mergedCustom = { ...s.customTracks, [track.id]: track };
      nextQueue.forEach((item) => {
        mergedCustom[item.id] = item;
      });
      const nextHistory = appendListeningHistory(s.listeningHistory, track);
      scheduleCloudSync(s.cloudUser?.uid, get);
      return {
        customTracks: mergedCustom,
        playlist: nextQueue,
        listeningHistory: nextHistory,
        isVinylModalOpen: false,
        heldTrackId: track.id,
        characterAction: 'operating_turntable',
        turntablePhase: 'opening',
        statusMessage: `Đang đặt đĩa "${track.title}" lên mâm xoay...`,
      };
    });
  },

  createUserPlaylist: (name) => {
    const cleaned = name.trim();
    const id = `pl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const newPlaylist: UserPlaylist = {
      id,
      name: cleaned || 'Playlist mới',
      tracks: [],
      createdAt: Date.now(),
    };
    set((s) => {
      const next = [...s.userPlaylists, newPlaylist];
      saveUserPlaylists(next);
      scheduleCloudSync(s.cloudUser?.uid, get);
      return { userPlaylists: next };
    });
    return id;
  },

  importUserPlaylist: (name, tracks) => {
    const cleaned = name.trim();
    const id = `pl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const seen = new Set<string>();
    const uniqueTracks = tracks.filter((t) => {
      if (seen.has(t.id)) return false;
      seen.add(t.id);
      return true;
    });
    const newPlaylist: UserPlaylist = {
      id,
      name: cleaned || 'Playlist mới',
      tracks: uniqueTracks,
      createdAt: Date.now(),
    };
    set((s) => {
      const mergedCustom = { ...s.customTracks };
      uniqueTracks.forEach((t) => {
        mergedCustom[t.id] = t;
      });
      const next = [...s.userPlaylists, newPlaylist];
      saveUserPlaylists(next);
      scheduleCloudSync(s.cloudUser?.uid, get);
      return {
        userPlaylists: next,
        customTracks: mergedCustom,
        statusMessage: `Đã lưu "${newPlaylist.name}" (${uniqueTracks.length} bài) vào tab Playlist!`,
      };
    });
    return id;
  },

  renameUserPlaylist: (playlistId, newName) => {
    if (playlistId === FAVORITE_PLAYLIST_ID) return;
    const cleaned = newName.trim();
    if (!cleaned) return;
    set((s) => {
      const next = s.userPlaylists.map((p) =>
        p.id === playlistId ? { ...p, name: cleaned } : p
      );
      saveUserPlaylists(next);
      scheduleCloudSync(s.cloudUser?.uid, get);
      return { userPlaylists: next };
    });
  },

  deleteUserPlaylist: (playlistId) => {
    if (playlistId === FAVORITE_PLAYLIST_ID) return;
    set((s) => {
      const next = s.userPlaylists.filter((p) => p.id !== playlistId);
      saveUserPlaylists(next);
      scheduleCloudSync(s.cloudUser?.uid, get);
      return { userPlaylists: next };
    });
  },

  toggleFavoriteTrack: (track) => {
    get().toggleTrackInPlaylist(FAVORITE_PLAYLIST_ID, track);
  },

  toggleTrackInPlaylist: (playlistId, track) => {
    set((s) => {
      const next = s.userPlaylists.map((pl) => {
        if (pl.id !== playlistId) return pl;
        const exists = pl.tracks.some((t) => t.id === track.id);
        return {
          ...pl,
          tracks: exists
            ? pl.tracks.filter((t) => t.id !== track.id)
            : [...pl.tracks, track],
        };
      });
      saveUserPlaylists(next);
      scheduleCloudSync(s.cloudUser?.uid, get);
      return {
        userPlaylists: next,
        customTracks: { ...s.customTracks, [track.id]: track },
      };
    });
  },

  removeTrackFromPlaylist: (playlistId, trackId) => {
    set((s) => {
      const next = s.userPlaylists.map((pl) =>
        pl.id === playlistId
          ? { ...pl, tracks: pl.tracks.filter((t) => t.id !== trackId) }
          : pl
      );
      saveUserPlaylists(next);
      scheduleCloudSync(s.cloudUser?.uid, get);
      return { userPlaylists: next };
    });
  },

  removeFromListeningHistory: (trackId) => {
    set((s) => {
      const next = s.listeningHistory.filter((t) => t.id !== trackId);
      saveListeningHistory(next);
      scheduleCloudSync(s.cloudUser?.uid, get);
      return { listeningHistory: next };
    });
  },

  clearListeningHistory: () => {
    saveListeningHistory([]);
    set((s) => {
      scheduleCloudSync(s.cloudUser?.uid, get);
      return { listeningHistory: [] };
    });
  },

  addSpotifyRecentSearch: (track) => {
    set((s) => {
      const next = [
        track,
        ...s.spotifyRecentSearches.filter((item) => item.id !== track.id),
      ].slice(0, MAX_RECENT_SEARCHES);
      saveSpotifyRecentSearches(next);
      scheduleCloudSync(s.cloudUser?.uid, get);
      return { spotifyRecentSearches: next };
    });
  },

  removeSpotifyRecentSearch: (trackId) => {
    set((s) => {
      const next = s.spotifyRecentSearches.filter((item) => item.id !== trackId);
      saveSpotifyRecentSearches(next);
      scheduleCloudSync(s.cloudUser?.uid, get);
      return { spotifyRecentSearches: next };
    });
  },

  clearSpotifyRecentSearches: () => {
    saveSpotifyRecentSearches([]);
    set((s) => {
      scheduleCloudSync(s.cloudUser?.uid, get);
      return { spotifyRecentSearches: [] };
    });
  },

  addYoutubeRecentSearch: (track) => {
    set((s) => {
      const next = [
        track,
        ...s.youtubeRecentSearches.filter((item) => item.id !== track.id),
      ].slice(0, MAX_RECENT_SEARCHES);
      saveYoutubeRecentSearches(next);
      scheduleCloudSync(s.cloudUser?.uid, get);
      return { youtubeRecentSearches: next };
    });
  },

  removeYoutubeRecentSearch: (trackId) => {
    set((s) => {
      const next = s.youtubeRecentSearches.filter((item) => item.id !== trackId);
      saveYoutubeRecentSearches(next);
      scheduleCloudSync(s.cloudUser?.uid, get);
      return { youtubeRecentSearches: next };
    });
  },

  clearYoutubeRecentSearches: () => {
    saveYoutubeRecentSearches([]);
    set((s) => {
      scheduleCloudSync(s.cloudUser?.uid, get);
      return { youtubeRecentSearches: [] };
    });
  },

  setCloudUser: (cloudUser) => set({ cloudUser }),
  setIsSyncingCloud: (isSyncingCloud) => set({ isSyncingCloud }),

  hydrateFromCloud: (data) => {
    set((s) => {
      let nextPlaylists = s.userPlaylists;
      if (Array.isArray(data.userPlaylists) && data.userPlaylists.length > 0) {
        const hasFav = data.userPlaylists.some(
          (p) => p.id === FAVORITE_PLAYLIST_ID
        );
        nextPlaylists = hasFav
          ? data.userPlaylists.map((p) =>
            p.id === FAVORITE_PLAYLIST_ID ? { ...p, name: 'My Favorite' } : p
          )
          : [
            {
              id: FAVORITE_PLAYLIST_ID,
              name: 'My Favorite',
              tracks: [],
              createdAt: Date.now(),
            },
            ...data.userPlaylists,
          ];
        saveUserPlaylists(nextPlaylists);
      }

      const nextHistory = Array.isArray(data.listeningHistory)
        ? data.listeningHistory.slice(0, MAX_LISTENING_HISTORY)
        : s.listeningHistory;
      if (Array.isArray(data.listeningHistory)) {
        saveListeningHistory(nextHistory);
      }

      const nextRecent = Array.isArray(data.spotifyRecentSearches)
        ? data.spotifyRecentSearches.slice(0, MAX_RECENT_SEARCHES)
        : s.spotifyRecentSearches;
      if (Array.isArray(data.spotifyRecentSearches)) {
        saveSpotifyRecentSearches(nextRecent);
      }

      const nextYoutubeRecent = Array.isArray(data.youtubeRecentSearches)
        ? data.youtubeRecentSearches.slice(0, MAX_RECENT_SEARCHES)
        : s.youtubeRecentSearches;
      if (Array.isArray(data.youtubeRecentSearches)) {
        saveYoutubeRecentSearches(nextYoutubeRecent);
      }

      return {
        userPlaylists: nextPlaylists,
        listeningHistory: nextHistory,
        spotifyRecentSearches: nextRecent,
        youtubeRecentSearches: nextYoutubeRecent,
      };
    });
  },

  resetUserDataOnLogout: () => {
    if (cloudSaveTimer !== null) {
      window.clearTimeout(cloudSaveTimer);
      cloudSaveTimer = null;
    }
    const defaultPlaylists: UserPlaylist[] = [
      {
        id: FAVORITE_PLAYLIST_ID,
        name: 'My Favorite',
        tracks: [],
        createdAt: Date.now(),
      },
    ];
    try {
      localStorage.removeItem(USER_PLAYLISTS_STORAGE_KEY);
      localStorage.removeItem(LISTENING_HISTORY_STORAGE_KEY);
      localStorage.removeItem(SPOTIFY_RECENT_SEARCHES_KEY);
      localStorage.removeItem(YOUTUBE_RECENT_SEARCHES_KEY);
    } catch {
      // ignore storage errors
    }
    set({
      userPlaylists: defaultPlaylists,
      listeningHistory: [],
      spotifyRecentSearches: [],
      youtubeRecentSearches: [],
      cloudUser: null,
      isSyncingCloud: false,
    });
  },

  playNextTrack: () => {
    const { playlist, mountedTrackId, isShuffle } = get();
    if (!mountedTrackId || playlist.length <= 1) return;
    let nextTrack: VinylTrack | undefined;
    if (isShuffle) {
      const candidates = playlist.filter((t) => t.id !== mountedTrackId);
      nextTrack =
        candidates[Math.floor(Math.random() * candidates.length)] ?? playlist[0];
    } else {
      const idx = playlist.findIndex((t) => t.id === mountedTrackId);
      nextTrack = playlist[(idx + 1 + playlist.length) % playlist.length];
    }
    if (!nextTrack) return;
    set((s) => {
      const nextHistory = appendListeningHistory(s.listeningHistory, nextTrack);
      scheduleCloudSync(s.cloudUser?.uid, get);
      persistActivePlayback(nextTrack.id, s.playlist, s.customTracks, 0);
      return {
        mountedTrackId: nextTrack.id,
        resumePositionSec: 0,
        turntablePhase: 'playing',
        listeningHistory: nextHistory,
        statusMessage: `Đang phát: ${nextTrack.title} — ${nextTrack.artist}`,
      };
    });
  },

  playPrevTrack: () => {
    const { playlist, mountedTrackId, isShuffle } = get();
    if (!mountedTrackId || playlist.length <= 1) return;
    let prevTrack: VinylTrack | undefined;
    if (isShuffle) {
      const candidates = playlist.filter((t) => t.id !== mountedTrackId);
      prevTrack =
        candidates[Math.floor(Math.random() * candidates.length)] ?? playlist[0];
    } else {
      const idx = playlist.findIndex((t) => t.id === mountedTrackId);
      prevTrack = playlist[(idx - 1 + playlist.length) % playlist.length];
    }
    if (!prevTrack) return;
    set((s) => {
      const nextHistory = appendListeningHistory(s.listeningHistory, prevTrack);
      scheduleCloudSync(s.cloudUser?.uid, get);
      persistActivePlayback(prevTrack.id, s.playlist, s.customTracks, 0);
      return {
        mountedTrackId: prevTrack.id,
        resumePositionSec: 0,
        turntablePhase: 'playing',
        listeningHistory: nextHistory,
        statusMessage: `Đang phát: ${prevTrack.title} — ${prevTrack.artist}`,
      };
    });
  },

  requestSitSofa: (sofaStandPos, lookAtPos, seatPos) => {
    set({
      statusMessage: 'Đang đi tới ghế sofa thư giãn...',
    });
    get().moveCharacterTo(sofaStandPos, {
      type: 'sit_sofa',
      targetPosition: sofaStandPos,
      seatPosition: seatPos,
      lookAtPosition: lookAtPos,
    });
  },

  requestSitChair: (chairApproachPos, seatPos, lookAtPos) => {
    set({
      statusMessage: 'Đang đi tới ghế đơn thư giãn...',
    });
    get().moveCharacterTo(chairApproachPos, {
      type: 'sit_chair',
      targetPosition: chairApproachPos,
      seatPosition: seatPos,
      lookAtPosition: lookAtPos,
    });
  },

  requestToggleLamp: (lampApproachPos, lampPos) => {
    set({
      statusMessage: 'Đang đi tới bật/tắt đèn đứng...',
    });
    get().moveCharacterTo(lampApproachPos, {
      type: 'toggle_lamp',
      targetPosition: lampApproachPos,
      lookAtPosition: lampPos,
    });
  },

  togglePlayPause: () => {
    const { turntablePhase, mountedTrackId } = get();
    if (!mountedTrackId) return;
    if (turntablePhase === 'playing') {
      set({
        turntablePhase: 'paused',
        statusMessage: 'Đã tạm dừng đĩa than',
      });
    } else if (turntablePhase === 'paused') {
      set({
        turntablePhase: 'playing',
        statusMessage: 'Tiếp tục phát nhạc...',
      });
    }
  },

  ejectRecord: () => {
    const { mountedTrackId } = get();
    if (!mountedTrackId) return;
    set({
      turntablePhase: 'stopping',
      statusMessage: 'Đang nhấc kim và cất đĩa than về kệ...',
    });
  },

  statusMessage:
    'Click vào máy phát đĩa để chọn nhạc.',
  setStatusMessage: (statusMessage) => set({ statusMessage }),
}));
