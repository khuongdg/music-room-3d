import type { VinylTrack } from '../types/room';
import { getValidSpotifyToken, logoutSpotify, refreshSpotifyToken } from './spotifyAuth';

interface SpotifyPlayerInstance {
  connect(): Promise<boolean>;
  disconnect(): void;
  activateElement?: () => Promise<void>;
  addListener(event: string, cb: (payload: Record<string, unknown>) => void): void;
  pause(): Promise<void>;
  resume(): Promise<void>;
  seek?: (positionMs: number) => Promise<void>;
  setVolume(volume: number): Promise<void>;
}

interface SpotifyGlobal {
  Player: new (options: {
    name: string;
    getOAuthToken: (cb: (token: string) => void) => void;
    volume?: number;
  }) => SpotifyPlayerInstance;
}

declare global {
  interface Window {
    Spotify?: SpotifyGlobal;
    onSpotifyWebPlaybackSDKReady?: () => void;
  }
}

export type SpotifyConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'ready'
  | 'premium_required'
  | 'error';

interface SpotifySearchTrackItem {
  id: string;
  uri: string;
  name: string;
  duration_ms: number;
  artists: { name: string }[];
  album: {
    name: string;
    images: { url: string; width: number; height: number }[];
  };
}

export interface SpotifyAlbumItem {
  id: string;
  name: string;
  artist: string;
  coverUrl?: string;
  releaseYear?: string;
  totalTracks?: number;
}

export interface SpotifyArtistItem {
  id: string;
  name: string;
  coverUrl?: string;
}

export interface SpotifyPlaylistItem {
  id: string;
  name: string;
  owner: string;
  coverUrl?: string;
  totalTracks?: number;
}

export type SpotifySearchFilter = 'all' | 'track' | 'album' | 'artist' | 'playlist';

export interface SpotifySearchAllResult {
  tracks: VinylTrack[];
  albums: SpotifyAlbumItem[];
  artists: SpotifyArtistItem[];
  playlists: SpotifyPlaylistItem[];
}

const VINYL_PALETTE = [
  { albumColor: '#b55239', labelColor: '#f4a261', accentColor: '#e9c46a' },
  { albumColor: '#3d5a80', labelColor: '#ee6c4d', accentColor: '#98c1d9' },
  { albumColor: '#588157', labelColor: '#dda15e', accentColor: '#a3b18a' },
  { albumColor: '#6d597a', labelColor: '#e56b6f', accentColor: '#eaac8b' },
];

class SpotifyPlaybackService {
  private player: SpotifyPlayerInstance | null = null;
  private deviceId: string | null = null;
  private status: SpotifyConnectionStatus = 'disconnected';
  private errorMessage: string | null = null;
  private listeners = new Set<
    (status: SpotifyConnectionStatus, errorMessage: string | null) => void
  >();
  private sdkLoadPromise: Promise<void> | null = null;
  private connectPromise: Promise<boolean> | null = null;
  private onEndedCallback: (() => void) | null = null;
  private wasPlayingTrackUri: string | null = null;
  private currentTrackUri: string | null = null;
  private lastPositionMs = 0;
  private lastPositionAt = 0;
  private lastDurationMs = 0;
  private isPlaybackPaused = true;

  public isReady(): boolean {
    return this.status === 'ready' && Boolean(this.deviceId);
  }

  public getCurrentTrackUri(): string | null {
    return this.currentTrackUri;
  }

  public setOnEnded(cb: (() => void) | null) {
    this.onEndedCallback = cb;
  }

  /** Returns smoothly interpolated current Spotify playback position in seconds. */
  public getPlaybackPositionSec(): number {
    if (this.lastPositionAt === 0) return 0;
    const elapsed = this.isPlaybackPaused ? 0 : Date.now() - this.lastPositionAt;
    const raw = (this.lastPositionMs + elapsed) / 1000;
    if (this.lastDurationMs > 0) {
      return Math.max(0, Math.min(this.lastDurationMs / 1000, raw));
    }
    return Math.max(0, raw);
  }

  public getDurationSec(): number {
    return Math.max(0, this.lastDurationMs / 1000);
  }

  public async seek(positionMs: number): Promise<void> {
    if (this.player?.seek && this.status === 'ready') {
      await this.player.seek(Math.max(0, Math.floor(positionMs))).catch(() => undefined);
      this.lastPositionMs = Math.max(0, positionMs);
      this.lastPositionAt = Date.now();
    }
  }

  public subscribe(
    cb: (status: SpotifyConnectionStatus, errorMessage: string | null) => void
  ) {
    this.listeners.add(cb);
    cb(this.status, this.errorMessage);
    return () => {
      this.listeners.delete(cb);
    };
  }

  private setStatus(status: SpotifyConnectionStatus, errorMessage: string | null = null) {
    this.status = status;
    this.errorMessage = errorMessage;
    this.listeners.forEach((cb) => cb(status, errorMessage));
  }

  private loadSdkScript(): Promise<void> {
    if (window.Spotify) return Promise.resolve();
    if (this.sdkLoadPromise) return this.sdkLoadPromise;

    this.sdkLoadPromise = new Promise<void>((resolve, reject) => {
      window.onSpotifyWebPlaybackSDKReady = () => resolve();
      const script = document.createElement('script');
      script.src = 'https://sdk.scdn.co/spotify-player.js';
      script.async = true;
      script.onerror = () => reject(new Error('Không thể tải Spotify Web Playback SDK.'));
      document.body.appendChild(script);
    });
    return this.sdkLoadPromise;
  }

  private unloadBound = false;
  private bindUnloadDisconnect() {
    if (this.unloadBound || typeof window === 'undefined') return;
    this.unloadBound = true;
    window.addEventListener('pagehide', () => {
      this.player?.disconnect();
    });
  }

  public async connect(initialVolume = 0.7): Promise<boolean> {
    if (this.player && this.status === 'ready' && this.deviceId) return true;
    if (this.connectPromise) return this.connectPromise;
    if (this.player && this.status === 'connecting') {
      return this.waitForReady(8000);
    }

    const token = await getValidSpotifyToken();
    if (!token) {
      this.setStatus('disconnected');
      return false;
    }

    if (this.player) {
      this.player.disconnect();
      this.player = null;
      this.deviceId = null;
    }

    this.bindUnloadDisconnect();
    this.setStatus('connecting');
    this.connectPromise = (async () => {
      try {
        await this.loadSdkScript();
        if (!window.Spotify) {
          throw new Error('Spotify SDK chưa sẵn sàng.');
        }

        const player = new window.Spotify.Player({
          name: 'Cozy Vinyl Music Room 3D',
          getOAuthToken: (cb) => {
            void getValidSpotifyToken().then((fresh) => {
              if (fresh) cb(fresh);
            });
          },
          volume: initialVolume,
        });

        player.addListener('ready', (payload) => {
          this.deviceId = String(payload.device_id ?? '');
          this.setStatus('ready');
        });

        player.addListener('not_ready', () => {
          this.deviceId = null;
          this.setStatus('disconnected', 'Thiết bị phát Spotify tạm ngắt kết nối.');
        });

        player.addListener('initialization_error', (payload) => {
          this.setStatus('error', String(payload.message ?? 'Lỗi khởi tạo Spotify SDK'));
        });

        player.addListener('authentication_error', (payload) => {
          logoutSpotify();
          this.deviceId = null;
          this.setStatus('disconnected', String(payload.message ?? 'Phiên Spotify hết hạn'));
        });

        player.addListener('account_error', () => {
          this.setStatus(
            'premium_required',
            'Spotify Web Playback SDK yêu cầu tài khoản Spotify Premium để phát full bài.'
          );
        });

        player.addListener('player_state_changed', (state) => {
          if (!state) return;
          const paused = Boolean(state.paused);
          const position = Number(state.position ?? 0);
          const duration = Number(state.duration ?? 0);
          this.lastPositionMs = position;
          this.lastPositionAt = Date.now();
          if (duration > 0) this.lastDurationMs = duration;
          this.isPlaybackPaused = paused;
          const trackWindow = state.track_window as
            | { current_track?: { uri?: string }; previous_tracks?: unknown[] }
            | undefined;
          const currentUri = trackWindow?.current_track?.uri ?? null;
          this.currentTrackUri = currentUri;

          if (!paused && currentUri) {
            this.wasPlayingTrackUri = currentUri;
          } else if (
            paused &&
            position === 0 &&
            this.wasPlayingTrackUri &&
            (trackWindow?.previous_tracks?.length ?? 0) > 0
          ) {
            this.wasPlayingTrackUri = null;
            this.onEndedCallback?.();
          }
        });

        this.player = player;
        const ok = await player.connect();
        if (!ok) {
          this.setStatus('error', 'Không thể kết nối Spotify Web Playback SDK.');
        }
        return ok;
      } catch (err) {
        this.setStatus('error', err instanceof Error ? err.message : 'Lỗi kết nối Spotify');
        return false;
      } finally {
        this.connectPromise = null;
      }
    })();

    return this.connectPromise;
  }

  private waitForReady(timeoutMs = 4500): Promise<boolean> {
    if (this.status === 'ready' && this.deviceId) return Promise.resolve(true);
    return new Promise<boolean>((resolve) => {
      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        unsub();
        resolve(ok);
      };
      const unsub = this.subscribe((st) => {
        if (st === 'ready' && this.deviceId) done(true);
        else if (st === 'error' || st === 'premium_required') done(false);
      });
      const timer = window.setTimeout(() => done(this.isReady()), timeoutMs);
    });
  }

  public disconnect() {
    if (this.player) {
      this.player.disconnect();
      this.player = null;
    }
    this.deviceId = null;
    this.connectPromise = null;
    this.currentTrackUri = null;
    this.setStatus('disconnected');
  }

  public forceResetAuth(reason?: string) {
    if (this.player) {
      this.player.disconnect();
      this.player = null;
    }
    this.deviceId = null;
    this.connectPromise = null;
    logoutSpotify();
    this.setStatus('disconnected', reason ?? 'Phiên đăng nhập Spotify đã hết hạn.');
  }

  private mapSpotifyTrack(
    item: {
      id: string;
      uri: string;
      name: string;
      duration_ms?: number;
      artists?: { name: string }[];
      album?: { images?: { url: string }[] };
    },
    idx: number,
    fallbackCover?: string
  ): VinylTrack {
    const palette = VINYL_PALETTE[idx % VINYL_PALETTE.length];
    const cover =
      item.album?.images?.[0]?.url ??
      item.album?.images?.[1]?.url ??
      fallbackCover;
    return {
      id: `spotify:${item.id}`,
      slotMeshName: 'Spotify_Dynamic',
      title: item.name,
      artist: (item.artists ?? []).map((a) => a.name).join(', ') || 'Spotify',
      albumColor: palette.albumColor,
      labelColor: palette.labelColor,
      accentColor: palette.accentColor,
      coverUrl: cover,
      spotifyUri: item.uri,
      durationMs: item.duration_ms,
      source: 'spotify',
      bpm: 80,
      synthChords: [[220, 261.63, 329.63, 392]],
    };
  }

  private async fetchSpotifyApi(url: string): Promise<Response> {
    let token = await getValidSpotifyToken();
    if (!token) {
      throw new Error('Bạn chưa đăng nhập Spotify.');
    }
    let res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) {
      const refreshed = await refreshSpotifyToken();
      if (refreshed) {
        token = refreshed;
        res = await fetch(url, {
          headers: { Authorization: `Bearer ${token}` },
        });
      }
    }
    if (res.status === 401) {
      logoutSpotify();
      this.setStatus('disconnected', 'Phiên đăng nhập Spotify đã hết hạn.');
      throw new Error('Phiên Spotify hết hạn, vui lòng đăng nhập lại.');
    }
    return res;
  }

  public async searchAll(
    query: string,
    filter: SpotifySearchFilter = 'all'
  ): Promise<SpotifySearchAllResult> {
    const trimmed = query.trim();
    if (!trimmed) {
      return { tracks: [], albums: [], artists: [], playlists: [] };
    }

    const typeParam =
      filter === 'all' ? 'track,album,artist,playlist' : filter;
    const limitParam = filter === 'all' ? '6' : '10';

    const params = new URLSearchParams({
      q: trimmed,
      type: typeParam,
      limit: limitParam,
    });

    const res = await this.fetchSpotifyApi(
      `https://api.spotify.com/v1/search?${params.toString()}`
    );

    if (!res.ok) {
      throw new Error(`Lỗi tìm kiếm Spotify (${res.status})`);
    }

    const data = (await res.json()) as {
      tracks?: { items?: (SpotifySearchTrackItem | null)[] };
      albums?: {
        items?: (
          | {
              id: string;
              name: string;
              artists?: { name: string }[];
              images?: { url: string }[];
              release_date?: string;
              total_tracks?: number;
            }
          | null
        )[];
      };
      artists?: {
        items?: (
          | {
              id: string;
              name: string;
              images?: { url: string }[];
            }
          | null
        )[];
      };
      playlists?: {
        items?: (
          | {
              id: string;
              name: string;
              owner?: { display_name?: string };
              images?: { url: string }[];
              tracks?: { total?: number };
            }
          | null
        )[];
      };
    };

    const tracks = (data.tracks?.items ?? [])
      .filter((i): i is SpotifySearchTrackItem => Boolean(i && i.id && i.uri))
      .map((item, idx) => this.mapSpotifyTrack(item, idx));

    const albums: SpotifyAlbumItem[] = (data.albums?.items ?? [])
      .filter((i): i is NonNullable<typeof i> => Boolean(i && i.id))
      .map((a) => ({
        id: a.id,
        name: a.name,
        artist: (a.artists ?? []).map((ar) => ar.name).join(', ') || 'Spotify',
        coverUrl: a.images?.[0]?.url ?? a.images?.[1]?.url,
        releaseYear: a.release_date?.slice(0, 4),
        totalTracks: a.total_tracks,
      }));

    const artists: SpotifyArtistItem[] = (data.artists?.items ?? [])
      .filter((i): i is NonNullable<typeof i> => Boolean(i && i.id))
      .map((ar) => ({
        id: ar.id,
        name: ar.name,
        coverUrl: ar.images?.[0]?.url ?? ar.images?.[1]?.url,
      }));

    const playlists: SpotifyPlaylistItem[] = (data.playlists?.items ?? [])
      .filter((i): i is NonNullable<typeof i> => Boolean(i && i.id))
      .map((pl) => ({
        id: pl.id,
        name: pl.name,
        owner: pl.owner?.display_name ?? 'Spotify',
        coverUrl: pl.images?.[0]?.url ?? pl.images?.[1]?.url,
        totalTracks: pl.tracks?.total,
      }));

    return { tracks, albums, artists, playlists };
  }

  public async getAlbumTracks(album: SpotifyAlbumItem): Promise<VinylTrack[]> {
    const res = await this.fetchSpotifyApi(
      `https://api.spotify.com/v1/albums/${encodeURIComponent(album.id)}/tracks?limit=50`
    );
    if (!res.ok) {
      throw new Error(`Không thể tải danh sách bài trong album (${res.status})`);
    }
    const data = (await res.json()) as {
      items?: {
        id: string;
        uri: string;
        name: string;
        duration_ms?: number;
        artists?: { name: string }[];
      }[];
    };
    return (data.items ?? [])
      .filter((i) => Boolean(i?.id && i?.uri))
      .map((item, idx) => this.mapSpotifyTrack(item, idx, album.coverUrl));
  }

  public async getArtistTopTracks(artistId: string): Promise<VinylTrack[]> {
    const res = await this.fetchSpotifyApi(
      `https://api.spotify.com/v1/artists/${encodeURIComponent(artistId)}/top-tracks`
    );
    if (!res.ok) {
      throw new Error(`Không thể tải bài hát của nghệ sĩ (${res.status})`);
    }
    const data = (await res.json()) as {
      tracks?: SpotifySearchTrackItem[];
    };
    return (data.tracks ?? [])
      .filter((i) => Boolean(i?.id && i?.uri))
      .map((item, idx) => this.mapSpotifyTrack(item, idx));
  }

  public async getPlaylistTracks(playlistId: string): Promise<VinylTrack[]> {
    const res = await this.fetchSpotifyApi(
      `https://api.spotify.com/v1/playlists/${encodeURIComponent(playlistId)}/tracks?limit=50`
    );
    if (!res.ok) {
      throw new Error(`Không thể tải danh sách bài trong playlist (${res.status})`);
    }
    const data = (await res.json()) as {
      items?: { track?: SpotifySearchTrackItem | null }[];
    };
    return (data.items ?? [])
      .map((entry) => entry.track)
      .filter((t): t is SpotifySearchTrackItem =>
        Boolean(t && t.id && t.uri && t.uri.startsWith('spotify:track:'))
      )
      .map((item, idx) => this.mapSpotifyTrack(item, idx));
  }

  public async searchTracks(query: string): Promise<VinylTrack[]> {
    const result = await this.searchAll(query, 'track');
    return result.tracks;
  }

  public activate() {
    if (this.player?.activateElement) {
      void this.player.activateElement().catch(() => undefined);
    }
  }

  private async resolveActiveDeviceId(
    token: string,
    preferredId: string
  ): Promise<string> {
    try {
      const res = await fetch('https://api.spotify.com/v1/me/player/devices', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return preferredId;
      const data = (await res.json()) as {
        devices?: { id: string; name: string; is_active: boolean }[];
      };
      const devices = data.devices ?? [];
      const exact = devices.find((d) => d.id === preferredId);
      if (exact) return exact.id;
      const byName = devices.find((d) => d.name === 'Cozy Vinyl Music Room 3D');
      if (byName?.id) return byName.id;
      console.warn('[Spotify] Available devices:', devices);
    } catch {
      // ignore devices lookup errors
    }
    return preferredId;
  }

  private async transferPlayback(token: string, deviceId: string): Promise<void> {
    await fetch('https://api.spotify.com/v1/me/player', {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ device_ids: [deviceId], play: false }),
    }).catch(() => undefined);
  }

  private async sendPlayRequest(
    token: string,
    deviceId: string,
    uri: string,
    positionMs = 0
  ): Promise<Response> {
    return fetch(
      `https://api.spotify.com/v1/me/player/play?device_id=${encodeURIComponent(deviceId)}`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          uris: [uri],
          ...(positionMs > 0 ? { position_ms: Math.floor(positionMs) } : {}),
        }),
      }
    );
  }

  public async playUri(uri: string, positionMs = 0): Promise<void> {
    const token = await getValidSpotifyToken();
    if (!token) {
      this.forceResetAuth('Phiên Spotify đã hết hạn.');
      throw new Error('Phiên Spotify đã hết hạn. Vui lòng đăng nhập lại.');
    }

    if (this.status === 'premium_required') {
      throw new Error('Tài khoản cần có Spotify Premium để phát full bài.');
    }

    // If SDK is not ready yet (e.g. just reloaded the page), wait for it to connect
    if (!this.deviceId || this.status !== 'ready') {
      await this.connect();
      const becameReady = await this.waitForReady(8000);
      if (!becameReady || !this.deviceId) {
        throw new Error('Spotify Player đang kết nối, vui lòng bấm Phát lại sau giây lát.');
      }
    }

    this.activate();

    let res = await this.sendPlayRequest(token, this.deviceId, uri, positionMs);

    // If token was rejected with 401, force-refresh once and retry
    if (res.status === 401) {
      const refreshed = await refreshSpotifyToken();
      if (refreshed && this.deviceId) {
        this.activate();
        res = await this.sendPlayRequest(refreshed, this.deviceId, uri, positionMs);
      }
    }

    // Spotify Connect can take a moment after SDK 'ready' to register a fresh device_id (404).
    // Check /me/player/devices, transfer playback to this device, and retry before reconnecting.
    if (res.status === 404 && this.deviceId) {
      for (const delayMs of [500, 1200]) {
        const retryToken = await getValidSpotifyToken();
        if (!retryToken || !this.deviceId) break;
        const resolvedId = await this.resolveActiveDeviceId(
          retryToken,
          this.deviceId
        );
        this.deviceId = resolvedId;
        await this.transferPlayback(retryToken, resolvedId);
        await new Promise((r) => window.setTimeout(r, delayMs));
        this.activate();
        res = await this.sendPlayRequest(retryToken, resolvedId, uri, positionMs);
        if (res.status !== 404) break;
      }
    }

    if (res.status === 404) {
      this.disconnect();
      await this.connect();
      const reconnected = await this.waitForReady(8000);
      const freshToken = await getValidSpotifyToken();
      if (reconnected && this.deviceId && freshToken) {
        await this.transferPlayback(freshToken, this.deviceId);
        await new Promise((r) => window.setTimeout(r, 600));
        this.activate();
        res = await this.sendPlayRequest(freshToken, this.deviceId, uri, positionMs);
      }
    }

    if (res.status === 400 && positionMs > 0) {
      const retryToken = await getValidSpotifyToken();
      if (retryToken && this.deviceId) {
        this.activate();
        res = await this.sendPlayRequest(retryToken, this.deviceId, uri, 0);
      }
    }

    if (res.ok || res.status === 204) {
      this.currentTrackUri = uri;
      this.lastPositionMs = Math.max(0, positionMs);
      this.lastPositionAt = Date.now();
      this.isPlaybackPaused = false;
      return;
    }

    if (res.status === 401) {
      this.forceResetAuth('Phiên Spotify đã hết hạn.');
      throw new Error('Phiên Spotify đã hết hạn. Vui lòng đăng nhập lại.');
    }

    let detail = '';
    try {
      const errJson = (await res.json()) as { error?: { message?: string } };
      if (errJson?.error?.message) detail = `: ${errJson.error.message}`;
    } catch {
      // ignore parse errors
    }

    if (res.status === 403) {
      throw new Error(`Spotify từ chối phát (403${detail}).`);
    }

    throw new Error(`Không thể phát bài trên Spotify (${res.status}${detail}).`);
  }

  public async pause(): Promise<void> {
    if (this.player && this.status === 'ready') {
      await this.player.pause().catch(() => undefined);
    }
  }

  public async resume(): Promise<void> {
    if (!this.player || this.status !== 'ready' || !this.deviceId) {
      throw new Error('Spotify Player đang kết nối lại, vui lòng bấm Phát lại.');
    }
    await this.player.resume();
  }

  public async setVolume(volume: number, muted: boolean): Promise<void> {
    if (this.player && this.status === 'ready') {
      const v = muted ? 0 : Math.max(0, Math.min(1, volume));
      await this.player.setVolume(v).catch(() => undefined);
    }
  }
}

export const spotifyPlayer = new SpotifyPlaybackService();
