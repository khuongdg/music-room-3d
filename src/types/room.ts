export type CameraPreset =
  | 'overview'
  | 'shelf'
  | 'turntable'
  | 'sofa'
  | 'clock'
  | 'poster'
  | 'poster_htb'
  | 'poster_shinkai';

export type TurntablePhase =
  | 'idle'
  | 'opening'
  | 'placing'
  | 'playing'
  | 'paused'
  | 'stopping';

export type CharacterAction =
  | 'idle'
  | 'walking'
  | 'sitting'
  | 'dancing'
  | 'picking_vinyl'
  | 'operating_turntable';

export type DanceMove = 'groove' | 'wave' | 'jump' | 'spin' | 'robot';

export type Vec3 = [number, number, number];

export interface VinylTrack {
  id: string;
  slotMeshName: string;
  title: string;
  artist: string;
  albumColor: string;
  labelColor: string;
  accentColor: string;
  /** Optional audio file in /public/audio/*.mp3. Falls back to cozy Web Audio lo-fi chord synth if omitted. */
  audioUrl?: string;
  /** Optional cover image or video URL for the TV screen. Falls back to procedural canvas cover art. */
  coverUrl?: string;
  /** Spotify track URI (e.g. spotify:track:...) for Web Playback SDK */
  spotifyUri?: string;
  /** YouTube video ID for full-track IFrame Player */
  youtubeVideoId?: string;
  /** Track duration in milliseconds */
  durationMs?: number;
  source?: 'local' | 'spotify' | 'itunes' | 'youtube';
  /** Chord progression frequencies (Hz) for built-in cozy synth fallback */
  synthChords: number[][];
  bpm: number;
}

export interface UserPlaylist {
  id: string;
  name: string;
  tracks: VinylTrack[];
  createdAt: number;
}
