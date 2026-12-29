import type { VinylTrack } from '../types/room';
import { getValidSpotifyToken, logoutSpotify } from './spotifyAuth';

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

  public async connect(initialVolume = 0.7): Promise<boolean> {
    if (this.player && this.status === 'ready' && this.deviceId) return true;
    if (this.connectPromise) return this.connectPromise;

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

        const ok = await player.connect();
        this.player = player;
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

  public async searchTracks(query: string): Promise<VinylTrack[]> {
    const trimmed = query.trim();
    if (!trimmed) return [];

    const token = await getValidSpotifyToken();
    if (!token) {
      throw new Error('Bạn chưa đăng nhập Spotify.');
    }

    const params = new URLSearchParams({
      q: trimmed,
      type: 'track',
      limit: '25',
    });

    const res = await fetch(`https://api.spotify.com/v1/search?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (res.status === 401) {
      logoutSpotify();
      this.setStatus('disconnected', 'Phiên đăng nhập Spotify đã hết hạn.');
      throw new Error('Phiên Spotify hết hạn, vui lòng đăng nhập lại.');
    }

    if (!res.ok) {
      throw new Error(`Lỗi tìm kiếm Spotify (${res.status})`);
    }

    const data = (await res.json()) as {
      tracks?: { items: SpotifySearchTrackItem[] };
    };

    const items = data.tracks?.items ?? [];
    return items.map((item, idx) => {
      const palette = VINYL_PALETTE[idx % VINYL_PALETTE.length];
      const cover = item.album.images[0]?.url ?? item.album.images[1]?.url;
      return {
        id: `spotify:${item.id}`,
        slotMeshName: 'Spotify_Dynamic',
        title: item.name,
        artist: item.artists.map((a) => a.name).join(', '),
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
    });
  }

  public activate() {
    if (this.player?.activateElement) {
      void this.player.activateElement().catch(() => undefined);
    }
  }

  private async sendPlayRequest(
    token: string,
    deviceId: string,
    uri: string
  ): Promise<Response> {
    return fetch(
      `https://api.spotify.com/v1/me/player/play?device_id=${encodeURIComponent(deviceId)}`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ uris: [uri] }),
      }
    );
  }

  public async playUri(uri: string): Promise<void> {
    const token = await getValidSpotifyToken();
    if (!token) {
      this.forceResetAuth('Phiên Spotify đã hết hạn.');
      throw new Error('Phiên Spotify đã hết hạn. Vui lòng đăng nhập lại.');
    }

    if (this.status === 'premium_required') {
      this.forceResetAuth('Cần tài khoản Spotify Premium.');
      throw new Error('Cần tài khoản Spotify Premium để phát nhạc. Vui lòng đăng nhập lại.');
    }

    // If SDK is not ready yet (e.g. just returned to the page), try reconnecting once
    if (!this.deviceId || this.status !== 'ready') {
      await this.connect();
      const becameReady = await this.waitForReady(4500);
      if (!becameReady || !this.deviceId) {
        this.forceResetAuth('Phiên Spotify bị ngắt kết nối.');
        throw new Error('Phiên Spotify bị ngắt kết nối. Vui lòng đăng nhập lại.');
      }
    }

    this.activate();

    let res = await this.sendPlayRequest(token, this.deviceId, uri);

    // If Spotify reports 404 Device not found (stale tab/device), reconnect SDK once and retry
    if (res.status === 404) {
      this.disconnect();
      await this.connect();
      const reconnected = await this.waitForReady(4500);
      const freshToken = await getValidSpotifyToken();
      if (reconnected && this.deviceId && freshToken) {
        this.activate();
        res = await this.sendPlayRequest(freshToken, this.deviceId, uri);
      }
    }

    if (res.ok || res.status === 204) {
      this.currentTrackUri = uri;
      this.lastPositionMs = 0;
      this.lastPositionAt = Date.now();
      this.isPlaybackPaused = false;
      return;
    }

    if (res.status === 403) {
      this.forceResetAuth('Cần tài khoản Spotify Premium.');
      throw new Error('Cần tài khoản Spotify Premium để phát nhạc. Vui lòng đăng nhập lại.');
    }

    this.forceResetAuth('Phiên Spotify đã hết hạn hoặc bị ngắt kết nối.');
    throw new Error('Phiên Spotify đã hết hạn hoặc bị ngắt kết nối. Vui lòng đăng nhập lại.');
  }

  public async pause(): Promise<void> {
    if (this.player && this.status === 'ready') {
      await this.player.pause().catch(() => undefined);
    }
  }

  public async resume(): Promise<void> {
    if (!this.player || this.status !== 'ready' || !this.deviceId) {
      this.forceResetAuth('Phiên Spotify bị ngắt kết nối.');
      throw new Error('Phiên Spotify bị ngắt kết nối. Vui lòng đăng nhập lại.');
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
