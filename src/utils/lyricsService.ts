export interface LyricLine {
  timeSec: number;
  text: string;
}

export interface LyricsData {
  synced: LyricLine[];
  plain: string[];
}

interface LrcLibRecord {
  trackName?: string;
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
}

const lyricsCache = new Map<string, LyricsData | null>();

function parseLrc(lrc: string): LyricLine[] {
  const lines: LyricLine[] = [];
  const regex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)/;

  for (const raw of lrc.split('\n')) {
    const match = raw.trim().match(regex);
    if (!match) continue;
    const min = Number(match[1]);
    const sec = Number(match[2]);
    const fracStr = match[3] ?? '0';
    const frac = Number(fracStr) / Math.pow(10, fracStr.length);
    const text = match[4].trim();
    if (!text) continue;
    lines.push({ timeSec: min * 60 + sec + frac, text });
  }

  return lines.sort((a, b) => a.timeSec - b.timeSec);
}

function cleanTrackTitle(title: string): string {
  return title
    .replace(/\s*\(feat\..*?\)/gi, '')
    .replace(/\s*\[.*?\]/g, '')
    .replace(/\s*-\s*(Remastered|Live|Acoustic|Version).*$/i, '')
    .trim();
}

/**
 * Fetches synced (timestamped LRC) or plain lyrics from the free public LRCLIB API.
 */
export async function fetchTrackLyrics(
  title: string,
  artist: string,
  durationMs?: number
): Promise<LyricsData | null> {
  const primaryArtist = artist.split(',')[0]?.trim() || artist.trim();
  const cleanedTitle = cleanTrackTitle(title);
  const cacheKey = `${cleanedTitle.toLowerCase()}::${primaryArtist.toLowerCase()}`;

  if (lyricsCache.has(cacheKey)) {
    return lyricsCache.get(cacheKey) ?? null;
  }

  const buildData = (record: LrcLibRecord): LyricsData | null => {
    const synced = record.syncedLyrics ? parseLrc(record.syncedLyrics) : [];
    const plain = record.plainLyrics
      ? record.plainLyrics
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)
      : [];
    if (synced.length === 0 && plain.length === 0) return null;
    return { synced, plain };
  };

  try {
    let plainFallback: LyricsData | null = null;

    // 1. Exact lookup first (only short-circuit if it actually has syncedLyrics!)
    const params = new URLSearchParams({
      track_name: cleanedTitle,
      artist_name: primaryArtist,
    });
    if (durationMs && durationMs > 0) {
      params.set('duration', String(Math.round(durationMs / 1000)));
    }
    const exactRes = await fetch(`https://lrclib.net/api/get?${params.toString()}`);
    if (exactRes.ok) {
      const record = (await exactRes.json()) as LrcLibRecord;
      const parsed = buildData(record);
      if (parsed && parsed.synced.length > 0) {
        lyricsCache.set(cacheKey, parsed);
        return parsed;
      }
      if (parsed) plainFallback = parsed;
    }

    // 2. Fallback search (try full artist string first, then primary artist) to find a synced version
    const queries =
      artist.trim().toLowerCase() !== primaryArtist.toLowerCase()
        ? [`${cleanedTitle} ${artist.trim()}`, `${cleanedTitle} ${primaryArtist}`]
        : [`${cleanedTitle} ${primaryArtist}`];

    for (const q of queries) {
      const searchParams = new URLSearchParams({ q });
      const searchRes = await fetch(
        `https://lrclib.net/api/search?${searchParams.toString()}`
      );
      if (!searchRes.ok) continue;
      const list = (await searchRes.json()) as LrcLibRecord[];
      const targetLower = cleanedTitle.toLowerCase();
      const sameTitleMatches = list.filter((item) => {
        const name = cleanTrackTitle(item.trackName ?? '').toLowerCase();
        return name === targetLower;
      });
      const pool = sameTitleMatches.length > 0 ? sameTitleMatches : list;
      const syncedEntry = pool.find((item) => Boolean(item.syncedLyrics));
      if (syncedEntry) {
        const parsed = buildData(syncedEntry);
        if (parsed && parsed.synced.length > 0) {
          lyricsCache.set(cacheKey, parsed);
          return parsed;
        }
      }
      if (!plainFallback) {
        const plainEntry = pool.find((item) => Boolean(item.plainLyrics));
        if (plainEntry) plainFallback = buildData(plainEntry);
      }
    }

    if (plainFallback) {
      lyricsCache.set(cacheKey, plainFallback);
      return plainFallback;
    }
  } catch {
    // network error -> return null gracefully
  }

  lyricsCache.set(cacheKey, null);
  return null;
}
