import { useEffect, useRef, useState } from 'react';
import { Mic2, X } from 'lucide-react';
import type { VinylTrack } from '../../types/room';
import { fetchTrackLyrics, type LyricsData } from '../../utils/lyricsService';
import { spotifyPlayer } from '../../utils/spotifyPlayer';

interface LyricsPanelProps {
  track: VinylTrack | undefined;
  isPlaying: boolean;
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Floating translucent synced lyrics panel positioned in the starry left space
 * whenever a Spotify song is playing. Clicking any synced line seeks directly to it.
 */
export function LyricsPanel({
  track,
  isPlaying,
  isOpen,
  onClose,
}: LyricsPanelProps) {
  const [lyrics, setLyrics] = useState<LyricsData | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const lineRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const isSpotifyTrack = Boolean(track?.spotifyUri);

  // Fetch synced lyrics whenever the Spotify track changes
  useEffect(() => {
    if (!track || !isSpotifyTrack) {
      setLyrics(null);
      setActiveIndex(-1);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setLyrics(null);
    setActiveIndex(-1);

    void fetchTrackLyrics(track.title, track.artist, track.durationMs)
      .then((data) => {
        if (!cancelled) setLyrics(data);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [track, isSpotifyTrack]);

  // Sync active lyric line with live Spotify playback time (~5 times/sec)
  useEffect(() => {
    if (!isOpen || !isSpotifyTrack || !lyrics || lyrics.synced.length === 0) {
      return;
    }

    const syncNow = () => {
      const posSec = spotifyPlayer.getPlaybackPositionSec() + 0.15;
      const lines = lyrics.synced;
      let idx = -1;
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].timeSec <= posSec) {
          idx = i;
        } else {
          break;
        }
      }
      setActiveIndex((prev) => (prev === idx ? prev : idx));
    };

    syncNow();
    if (!isPlaying) return;
    const timer = window.setInterval(syncNow, 200);
    return () => window.clearInterval(timer);
  }, [isOpen, isSpotifyTrack, isPlaying, lyrics]);

  // Auto-scroll active lyric line cleanly to center
  useEffect(() => {
    if (activeIndex < 0) return;
    const el = lineRefs.current[activeIndex];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeIndex]);

  if (!isOpen || !track || !isSpotifyTrack) return null;

  return (
    <aside
      aria-label="Lời bài hát"
      className="pointer-events-auto fixed inset-x-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-10 flex h-[126px] flex-col rounded-2xl border border-white/20 bg-gradient-to-b from-white/[0.12] to-white/[0.04] px-3.5 py-2 shadow-[inset_0_1px_1px_rgba(255,255,255,0.3),inset_0_-1px_1px_rgba(255,255,255,0.06),0_14px_38px_rgba(0,0,0,0.4)] backdrop-blur-xl backdrop-saturate-150 sm:inset-x-auto sm:top-24 sm:bottom-28 sm:left-6 sm:h-auto sm:w-80 sm:rounded-3xl sm:px-4 sm:py-2.5 lg:w-[340px]"
    >
      {/* Header */}
      <div className="mb-1.5 flex items-center justify-between gap-2 border-b border-amber-200/10 pb-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <Mic2 className="h-3.5 w-3.5 shrink-0 text-amber-300" />
          <span className="truncate text-xs font-semibold tracking-wide text-amber-100/90">
            Lyrics
          </span>
        </div>
        <button
          onClick={onClose}
          title="Ẩn lời bài hát"
          className="cursor-pointer rounded-lg p-1 text-amber-100/50 transition hover:bg-white/10 hover:text-amber-50"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Lyrics Body with gentle bottom fade mask */}
      <div className="min-h-0 flex-1 overflow-y-auto px-1 [mask-image:linear-gradient(to_bottom,transparent,black_4%,black_90%,transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {loading ? (
          <div className="flex h-full items-center justify-center text-xs text-amber-100/50">
            Đang tìm lời bài hát...
          </div>
        ) : lyrics && lyrics.synced.length > 0 ? (
          <div className="space-y-3 pt-2 pb-12">
            {lyrics.synced.map((line, idx) => {
              const isActive = idx === activeIndex;
              const isPast = idx < activeIndex;
              return (
                <button
                  key={`${line.timeSec}-${idx}`}
                  ref={(el) => {
                    lineRefs.current[idx] = el;
                  }}
                  onClick={() => void spotifyPlayer.seek(line.timeSec * 1000)}
                  className={`block w-full origin-left cursor-pointer pr-6 text-left text-[13px] font-medium leading-relaxed transition-all duration-300 ${
                    isActive
                      ? 'scale-[1.07] text-amber-50 drop-shadow-[0_0_10px_rgba(251,191,36,0.45)]'
                      : isPast
                        ? 'scale-100 text-amber-100/30 hover:text-amber-100/70'
                        : 'scale-100 text-amber-100/50 hover:text-amber-100/85'
                  }`}
                >
                  {line.text}
                </button>
              );
            })}
          </div>
        ) : lyrics && lyrics.plain.length > 0 ? (
          <div className="space-y-2.5 pt-2 pb-8">
            {lyrics.plain.map((line, idx) => (
              <p
                key={idx}
                className="text-xs leading-relaxed text-amber-100/75"
              >
                {line}
              </p>
            ))}
          </div>
        ) : (
          <div className="flex h-full items-center justify-center text-center text-xs text-amber-100/45">
            Chưa tìm thấy lời cho bài hát này.
          </div>
        )}
      </div>
    </aside>
  );
}
