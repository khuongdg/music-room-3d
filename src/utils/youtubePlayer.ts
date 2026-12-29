import type { VinylTrack } from '../types/room';

const YT_KEY_STORAGE = 'vinyl_room_youtube_api_key';

const VINYL_PALETTE = [
  { albumColor: '#b55239', labelColor: '#f4a261', accentColor: '#e9c46a' },
  { albumColor: '#3d5a80', labelColor: '#ee6c4d', accentColor: '#98c1d9' },
  { albumColor: '#588157', labelColor: '#dda15e', accentColor: '#a3b18a' },
  { albumColor: '#6d597a', labelColor: '#e56b6f', accentColor: '#eaac8b' },
];

export function getYouTubeApiKey(): string {
  const envKey = import.meta.env.YOUTUBE_API_KEY?.trim();
  if (envKey && envKey !== 'your_youtube_api_key_here') return envKey;
  return (localStorage.getItem(YT_KEY_STORAGE) ?? '').trim();
}

export function setStoredYouTubeApiKey(key: string) {
  const cleaned = key.trim();
  if (cleaned) {
    localStorage.setItem(YT_KEY_STORAGE, cleaned);
  } else {
    localStorage.removeItem(YT_KEY_STORAGE);
  }
}

/**
 * Extracts a 11-character YouTube video ID from any standard YouTube / YouTube Music URL.
 */
export function extractYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  const patterns = [
    /(?:youtube\.com\/watch\?.*v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/|music\.youtube\.com\/watch\?.*v=)([a-zA-Z0-9_-]{11})/,
  ];
  for (const regex of patterns) {
    const match = trimmed.match(regex);
    if (match?.[1]) return match[1];
  }
  return null;
}

function decodeHtmlEntities(text: string): string {
  const textarea = document.createElement('textarea');
  textarea.innerHTML = text;
  return textarea.value;
}

/**
 * Resolves a pasted YouTube URL into a VinylTrack using YouTube oEmbed (free, 0 API quota).
 */
export async function fetchYouTubeTrackByUrl(url: string): Promise<VinylTrack | null> {
  const videoId = extractYouTubeVideoId(url);
  if (!videoId) return null;

  const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const palette = VINYL_PALETTE[0];
  let title = 'YouTube Track';
  let artist = 'YouTube Music';
  let coverUrl = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`
    );
    if (res.ok) {
      const data = (await res.json()) as {
        title?: string;
        author_name?: string;
        thumbnail_url?: string;
      };
      if (data.title) title = data.title;
      if (data.author_name) artist = data.author_name;
      if (data.thumbnail_url) coverUrl = data.thumbnail_url;
    }
  } catch {
    // Fallback to default thumbnail & title if oEmbed fails
  }

  return {
    id: `yt:${videoId}`,
    slotMeshName: 'YouTube_Dynamic',
    title,
    artist,
    albumColor: palette.albumColor,
    labelColor: palette.labelColor,
    accentColor: palette.accentColor,
    coverUrl,
    youtubeVideoId: videoId,
    source: 'youtube',
    bpm: 80,
    synthChords: [[220, 261.63, 329.63, 392]],
  };
}

interface YTSearchItem {
  id?: { videoId?: string };
  snippet?: {
    title?: string;
    channelTitle?: string;
    thumbnails?: {
      high?: { url?: string };
      medium?: { url?: string };
    };
  };
}

const searchCache = new Map<string, VinylTrack[]>();

/**
 * Searches YouTube Music videos (videoCategoryId=10, embeddable only) with in-memory caching.
 */
export async function searchYouTubeMusic(query: string): Promise<VinylTrack[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const cacheKey = trimmed.toLowerCase();
  const cached = searchCache.get(cacheKey);
  if (cached) return cached;

  const apiKey = getYouTubeApiKey();
  if (!apiKey) {
    throw new Error('Chưa cấu hình YouTube API Key.');
  }

  const params = new URLSearchParams({
    part: 'snippet',
    type: 'video',
    videoCategoryId: '10', // Music category only
    videoEmbeddable: 'true',
    maxResults: '25',
    q: trimmed,
    key: apiKey,
  });

  const res = await fetch(
    `https://www.googleapis.com/youtube/v3/search?${params.toString()}`
  );

  if (!res.ok) {
    let reason = `Lỗi YouTube API (${res.status})`;
    try {
      const errJson = (await res.json()) as {
        error?: { message?: string };
      };
      if (errJson.error?.message) reason = errJson.error.message;
    } catch {
      // ignore json parse error
    }
    throw new Error(reason);
  }

  const data = (await res.json()) as { items?: YTSearchItem[] };
  const tracks: VinylTrack[] = [];

  (data.items ?? []).forEach((item, idx) => {
    const videoId = item.id?.videoId;
    if (!videoId) return;
    const palette = VINYL_PALETTE[idx % VINYL_PALETTE.length];
    const title = decodeHtmlEntities(item.snippet?.title ?? 'Untitled');
    const artist = decodeHtmlEntities(item.snippet?.channelTitle ?? 'YouTube');
    const coverUrl =
      item.snippet?.thumbnails?.high?.url ??
      item.snippet?.thumbnails?.medium?.url ??
      `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

    tracks.push({
      id: `yt:${videoId}`,
      slotMeshName: 'YouTube_Dynamic',
      title,
      artist,
      albumColor: palette.albumColor,
      labelColor: palette.labelColor,
      accentColor: palette.accentColor,
      coverUrl,
      youtubeVideoId: videoId,
      source: 'youtube',
      bpm: 80,
      synthChords: [[220, 261.63, 329.63, 392]],
    });
  });

  searchCache.set(cacheKey, tracks);
  return tracks;
}

/**
 * Visible mini-player YouTube Embed <iframe> + postMessage controller.
 * Keeping the iframe genuinely visible (240x135) avoids Chrome/YouTube
 * visibility throttling & silent autoplay blocks, and lets the user see the MV.
 */
class YouTubeAudioController {
  private wrapper: HTMLDivElement | null = null;
  private iframe: HTMLIFrameElement | null = null;
  private currentVideoId: string | null = null;
  private iframeReady = false;
  private pendingVolume = 70;
  private pendingMuted = false;
  private onEndedCallback: (() => void) | null = null;
  private endedForVideoId: string | null = null;
  private messageListenerBound = false;
  private lastTimeSec = 0;
  private lastTimeAt = 0;
  private durationSec = 0;
  private isPlaying = false;

  public setOnEnded(cb: (() => void) | null) {
    this.onEndedCallback = cb;
  }

  public getPlaybackTime(): { currentSec: number; durationSec: number } {
    const elapsed =
      this.isPlaying && this.lastTimeAt > 0
        ? (Date.now() - this.lastTimeAt) / 1000
        : 0;
    const raw = Math.max(0, this.lastTimeSec + elapsed);
    const currentSec =
      this.durationSec > 0 ? Math.min(this.durationSec, raw) : raw;
    return { currentSec, durationSec: this.durationSec };
  }

  public seek(sec: number) {
    const clamped = Math.max(0, sec);
    this.lastTimeSec = clamped;
    this.lastTimeAt = Date.now();
    this.postCommand('seekTo', [clamped, true]);
  }

  private bindMessageListener() {
    if (this.messageListenerBound) return;
    this.messageListenerBound = true;
    window.addEventListener('message', (event) => {
      if (
        !event.origin.includes('youtube.com') &&
        !event.origin.includes('youtube-nocookie.com')
      ) {
        return;
      }
      try {
        const data =
          typeof event.data === 'string' ? JSON.parse(event.data) : event.data;

        if (data?.event === 'onReady') {
          this.iframeReady = true;
          this.applyVolume();
          this.postCommand('playVideo');
        }

        if (data?.event === 'infoDelivery' && data.info) {
          if (typeof data.info.currentTime === 'number') {
            this.lastTimeSec = data.info.currentTime;
            this.lastTimeAt = Date.now();
          }
          if (typeof data.info.duration === 'number' && data.info.duration > 0) {
            this.durationSec = data.info.duration;
          }
        }

        const playerState =
          data?.event === 'onStateChange'
            ? data.info
            : data?.event === 'infoDelivery' && typeof data.info?.playerState === 'number'
              ? data.info.playerState
              : null;

        if (playerState === 1) {
          this.isPlaying = true;
          this.lastTimeAt = Date.now();
        } else if (playerState === 2 || playerState === 0 || playerState === -1) {
          if (this.isPlaying && this.lastTimeAt > 0) {
            this.lastTimeSec += (Date.now() - this.lastTimeAt) / 1000;
          }
          this.isPlaying = false;
        }

        // YouTube playerState === 0 means ENDED -> auto-advance to next track!
        if (
          playerState === 0 &&
          this.currentVideoId &&
          this.endedForVideoId !== this.currentVideoId
        ) {
          this.endedForVideoId = this.currentVideoId;
          this.onEndedCallback?.();
        }
      } catch {
        // ignore non-JSON messages
      }
    });
  }

  private applyResponsiveLayout() {
    if (!this.wrapper || !this.iframe) return;
    const isMobile = window.innerWidth < 640;
    const w = isMobile ? 156 : 248;
    const h = isMobile ? 88 : 140;
    this.wrapper.style.right = isMobile ? '12px' : '24px';
    this.wrapper.style.bottom = isMobile ? '84px' : '72px';
    this.wrapper.style.width = `${w}px`;
    this.iframe.width = String(w);
    this.iframe.height = String(h);
    this.iframe.style.width = `${w}px`;
    this.iframe.style.height = `${h}px`;
  }

  private ensurePlayerDom(): HTMLIFrameElement {
    if (this.iframe && this.wrapper && document.body.contains(this.wrapper)) {
      this.applyResponsiveLayout();
      this.wrapper.style.display = 'block';
      return this.iframe;
    }

    const wrapper = document.createElement('div');
    wrapper.id = 'vinyl-yt-mini-wrapper';
    wrapper.style.position = 'fixed';
    wrapper.style.borderRadius = '14px';
    wrapper.style.overflow = 'hidden';
    wrapper.style.border = '1px solid rgba(253, 230, 138, 0.2)';
    wrapper.style.background = 'rgba(24, 19, 16, 0.94)';
    wrapper.style.boxShadow = '0 12px 32px rgba(0, 0, 0, 0.55)';
    wrapper.style.zIndex = '9';

    const iframe = document.createElement('iframe');
    iframe.id = 'vinyl-yt-hidden-iframe';
    iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    iframe.style.display = 'block';
    iframe.style.border = '0';

    iframe.addEventListener('load', () => {
      if (!iframe.src || iframe.src === 'about:blank') return;
      this.bindMessageListener();
      this.iframeReady = true;
      const subscribe = () => {
        iframe.contentWindow?.postMessage(
          JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }),
          '*'
        );
        this.postCommand('addEventListener', ['onStateChange']);
        this.applyVolume();
        this.postCommand('playVideo');
      };
      subscribe();
      window.setTimeout(subscribe, 450);
    });

    wrapper.appendChild(iframe);
    document.body.appendChild(wrapper);
    this.wrapper = wrapper;
    this.iframe = iframe;
    this.applyResponsiveLayout();
    window.addEventListener('resize', () => this.applyResponsiveLayout());
    return iframe;
  }

  private postCommand(func: string, args: unknown[] = []) {
    const win = this.iframe?.contentWindow;
    if (!win) return;
    win.postMessage(
      JSON.stringify({ event: 'command', func, args, id: 1, channel: 'widget' }),
      '*'
    );
  }

  private applyVolume() {
    this.postCommand('setVolume', [this.pendingVolume]);
    this.postCommand(this.pendingMuted ? 'mute' : 'unMute');
  }

  /**
   * Call synchronously inside a user click/tap handler to preserve mobile autoplay gesture,
   * or when auto-advancing to the next track (reuses the same unlocked iframe via loadVideoById).
   */
  public async playVideo(videoId: string, volume: number, muted: boolean): Promise<void> {
    this.pendingVolume = Math.round(Math.max(0, Math.min(1, volume)) * 100);
    this.pendingMuted = muted;

    const iframe = this.ensurePlayerDom();
    const isSameVideo = this.currentVideoId === videoId;
    this.currentVideoId = videoId;
    this.endedForVideoId = null;
    this.lastTimeSec = 0;
    this.lastTimeAt = Date.now();
    if (!isSameVideo) {
      this.durationSec = 0;
    }
    this.isPlaying = true;

    // Reuse existing loaded iframe via postMessage so mobile audio stays unlocked for auto-next!
    if (this.iframeReady && iframe.src && iframe.src !== 'about:blank') {
      if (!isSameVideo) {
        this.postCommand('loadVideoById', [videoId]);
      } else {
        this.postCommand('seekTo', [0, true]);
      }
      this.applyVolume();
      this.postCommand('playVideo');
      return;
    }

    this.iframeReady = false;
    const params = new URLSearchParams({
      autoplay: '1',
      enablejsapi: '1',
      controls: '1',
      playsinline: '1',
      rel: '0',
      origin: window.location.origin,
    });
    iframe.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?${params.toString()}`;
  }

  public resume() {
    if (this.wrapper) this.wrapper.style.display = 'block';
    this.isPlaying = true;
    this.lastTimeAt = Date.now();
    this.applyVolume();
    this.postCommand('playVideo');
  }

  public pause() {
    if (this.isPlaying && this.lastTimeAt > 0) {
      this.lastTimeSec += (Date.now() - this.lastTimeAt) / 1000;
    }
    this.isPlaying = false;
    this.postCommand('pauseVideo');
  }

  public stop() {
    this.postCommand('stopVideo');
    this.currentVideoId = null;
    this.endedForVideoId = null;
    this.lastTimeSec = 0;
    this.lastTimeAt = 0;
    this.durationSec = 0;
    this.isPlaying = false;
    if (this.wrapper) {
      this.wrapper.style.display = 'none';
    }
  }

  public setVolume(volume: number, muted: boolean) {
    this.pendingVolume = Math.round(Math.max(0, Math.min(1, volume)) * 100);
    this.pendingMuted = muted;
    this.applyVolume();
  }
}

export const youtubePlayer = new YouTubeAudioController();
