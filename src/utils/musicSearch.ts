import type { VinylTrack } from '../types/room';

interface ItunesTrackResult {
  trackId: number;
  trackName: string;
  artistName: string;
  artworkUrl100?: string;
  previewUrl?: string;
  trackTimeMillis?: number;
}

const VINYL_PALETTE = [
  { albumColor: '#b55239', labelColor: '#f4a261', accentColor: '#e9c46a' },
  { albumColor: '#3d5a80', labelColor: '#ee6c4d', accentColor: '#98c1d9' },
  { albumColor: '#588157', labelColor: '#dda15e', accentColor: '#a3b18a' },
  { albumColor: '#6d597a', labelColor: '#e56b6f', accentColor: '#eaac8b' },
];

/**
 * Searches real songs via Apple iTunes Search API (free, no login, no API key).
 * Returns high-res album artwork (600x600) + real audio preview stream.
 */
export async function searchPublicSongs(query: string): Promise<VinylTrack[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const params = new URLSearchParams({
    term: trimmed,
    country: 'VN',
    media: 'music',
    entity: 'song',
    limit: '12',
  });

  const res = await fetch(`https://itunes.apple.com/search?${params.toString()}`);
  if (!res.ok) {
    throw new Error(`Không thể tìm kiếm bài hát (${res.status})`);
  }

  const data = (await res.json()) as { results?: ItunesTrackResult[] };
  const items = (data.results ?? []).filter((item) => Boolean(item.previewUrl));

  return items.map((item, idx) => {
    const palette = VINYL_PALETTE[idx % VINYL_PALETTE.length];
    const highResCover = item.artworkUrl100
      ? item.artworkUrl100.replace('100x100bb', '600x600bb')
      : undefined;

    return {
      id: `itunes:${item.trackId}`,
      slotMeshName: 'Public_Dynamic',
      title: item.trackName,
      artist: item.artistName,
      albumColor: palette.albumColor,
      labelColor: palette.labelColor,
      accentColor: palette.accentColor,
      coverUrl: highResCover,
      audioUrl: item.previewUrl,
      durationMs: item.trackTimeMillis,
      source: 'itunes',
      bpm: 80,
      synthChords: [[220, 261.63, 329.63, 392]],
    };
  });
}
