import { create } from 'zustand';
import { VINYL_TRACKS } from '../data/vinylTracks';
import type {
  CameraPreset,
  CharacterAction,
  TurntablePhase,
  UserPlaylist,
  Vec3,
  VinylTrack,
} from '../types/room';

const USER_PLAYLISTS_STORAGE_KEY = 'vinyl_room_user_playlists_v1';
export const FAVORITE_PLAYLIST_ID = 'favorites';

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
  type: 'pickup_vinyl' | 'place_vinyl' | 'open_turntable' | 'sit_sofa' | 'sit_chair' | 'toggle_lamp';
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
  queuedInteraction: QueuedInteraction | null;
  setCharacterPosition: (pos: Vec3) => void;
  moveCharacterTo: (target: Vec3, interaction?: QueuedInteraction | null) => void;
  setCharacterAction: (action: CharacterAction) => void;
  clearQueuedInteraction: () => void;

  // Vinyl & Turntable state machine
  customTracks: Record<string, VinylTrack>;
  playlist: VinylTrack[];
  userPlaylists: UserPlaylist[];
  heldTrackId: string | null;
  mountedTrackId: string | null;
  turntablePhase: TurntablePhase;
  isVinylModalOpen: boolean;
  volume: number;
  isMuted: boolean;

  setHeldTrackId: (id: string | null) => void;
  setMountedTrackId: (id: string | null) => void;
  setTurntablePhase: (phase: TurntablePhase) => void;
  setVinylModalOpen: (open: boolean) => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;

  // High-level user actions
  requestPickVinyl: (trackId: string, shelfStandPos: Vec3, shelfPos: Vec3) => void;
  requestInteractTurntable: (turntableStandPos: Vec3, turntablePos: Vec3) => void;
  selectTrackForTurntable: (trackId: string) => void;
  selectCustomTrackForTurntable: (track: VinylTrack, queue?: VinylTrack[]) => void;
  createUserPlaylist: (name: string) => string;
  deleteUserPlaylist: (playlistId: string) => void;
  toggleFavoriteTrack: (track: VinylTrack) => void;
  toggleTrackInPlaylist: (playlistId: string, track: VinylTrack) => void;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => void;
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
  queuedInteraction: null,

  setCharacterPosition: (pos) => set({ characterPosition: pos }),

  moveCharacterTo: (target, interaction = null) =>
    set({
      characterTarget: target,
      characterAction: 'walking',
      queuedInteraction: interaction,
    }),

  setCharacterAction: (action) => set({ characterAction: action }),

  clearQueuedInteraction: () =>
    set({ queuedInteraction: null, characterTarget: null }),

  customTracks: {},
  playlist: VINYL_TRACKS,
  userPlaylists: loadUserPlaylists(),
  heldTrackId: null,
  mountedTrackId: null,
  turntablePhase: 'idle',
  isVinylModalOpen: false,
  volume: 0.7,
  isMuted: false,

  setHeldTrackId: (id) => set({ heldTrackId: id }),
  setMountedTrackId: (id) => set({ mountedTrackId: id }),
  setTurntablePhase: (phase) => set({ turntablePhase: phase }),
  setVinylModalOpen: (isVinylModalOpen) => set({ isVinylModalOpen }),
  setVolume: (volume) => set({ volume }),
  toggleMute: () => set((s) => ({ isMuted: !s.isMuted })),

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
    set({
      playlist: VINYL_TRACKS,
      isVinylModalOpen: false,
      heldTrackId: trackId,
      characterAction: 'operating_turntable',
      turntablePhase: 'opening',
      statusMessage: 'Đang đặt đĩa than lên mâm xoay...',
    });
  },

  selectCustomTrackForTurntable: (track, queue) => {
    const nextQueue = queue && queue.length > 0 ? queue : [track];
    set((s) => {
      const mergedCustom = { ...s.customTracks, [track.id]: track };
      nextQueue.forEach((item) => {
        mergedCustom[item.id] = item;
      });
      return {
        customTracks: mergedCustom,
        playlist: nextQueue,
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
      return { userPlaylists: next };
    });
    return id;
  },

  deleteUserPlaylist: (playlistId) => {
    if (playlistId === FAVORITE_PLAYLIST_ID) return;
    set((s) => {
      const next = s.userPlaylists.filter((p) => p.id !== playlistId);
      saveUserPlaylists(next);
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
      return { userPlaylists: next };
    });
  },

  playNextTrack: () => {
    const { playlist, mountedTrackId } = get();
    if (!mountedTrackId || playlist.length <= 1) return;
    const idx = playlist.findIndex((t) => t.id === mountedTrackId);
    const nextTrack = playlist[(idx + 1 + playlist.length) % playlist.length];
    if (!nextTrack) return;
    set({
      mountedTrackId: nextTrack.id,
      turntablePhase: 'playing',
      statusMessage: `Đang phát: ${nextTrack.title} — ${nextTrack.artist}`,
    });
  },

  playPrevTrack: () => {
    const { playlist, mountedTrackId } = get();
    if (!mountedTrackId || playlist.length <= 1) return;
    const idx = playlist.findIndex((t) => t.id === mountedTrackId);
    const prevTrack = playlist[(idx - 1 + playlist.length) % playlist.length];
    if (!prevTrack) return;
    set({
      mountedTrackId: prevTrack.id,
      turntablePhase: 'playing',
      statusMessage: `Đang phát: ${prevTrack.title} — ${prevTrack.artist}`,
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
