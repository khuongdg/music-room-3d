import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Heart,
  ListMusic,
  Mic2,
  Music,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { FAVORITE_PLAYLIST_ID, saveActivePlaybackPosition, useRoomStore } from '../../store/useRoomStore';
import { getTrackById } from '../../data/vinylTracks';
import { spotifyPlayer } from '../../utils/spotifyPlayer';
import { youtubePlayer } from '../../utils/youtubePlayer';
import { vinylAudio } from '../../utils/vinylAudio';

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function MarqueeText({ text, className }: { text: string; className?: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLSpanElement>(null);
  const [overflows, setOverflows] = useState(false);

  useEffect(() => {
    const check = () => {
      if (!containerRef.current || !measureRef.current) return;
      setOverflows(
        measureRef.current.scrollWidth > containerRef.current.clientWidth + 2
      );
    };
    check();
    const ro = new ResizeObserver(check);
    if (containerRef.current) ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, [text]);

  const durationSec = Math.max(8, text.length * 0.24);

  return (
    <div
      ref={containerRef}
      className={`relative overflow-hidden whitespace-nowrap ${
        overflows
          ? '[mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]'
          : ''
      } ${className ?? ''}`}
    >
      <span
        ref={measureRef}
        aria-hidden="true"
        className="pointer-events-none invisible absolute whitespace-nowrap"
      >
        {text}
      </span>

      {overflows ? (
        <div
          className="animate-marquee-loop"
          style={{ ['--marquee-duration' as string]: `${durationSec}s` }}
        >
          <span className="pr-8">{text}</span>
          <span className="pr-8" aria-hidden="true">
            {text}
          </span>
        </div>
      ) : (
        <span className="block truncate">{text}</span>
      )}
    </div>
  );
}

interface NowPlayingBarProps {
  embedded?: boolean;
  lyricsOpen: boolean;
  onToggleLyrics: () => void;
}

export function NowPlayingBar({
  embedded = false,
  lyricsOpen,
  onToggleLyrics,
}: NowPlayingBarProps) {
  const heldTrackId = useRoomStore((s) => s.heldTrackId);
  const mountedTrackId = useRoomStore((s) => s.mountedTrackId);
  const customTracks = useRoomStore((s) => s.customTracks);
  const playlist = useRoomStore((s) => s.playlist);
  const turntablePhase = useRoomStore((s) => s.turntablePhase);
  const togglePlayPause = useRoomStore((s) => s.togglePlayPause);
  const playNextTrack = useRoomStore((s) => s.playNextTrack);
  const playPrevTrack = useRoomStore((s) => s.playPrevTrack);
  const ejectRecord = useRoomStore((s) => s.ejectRecord);
  const volume = useRoomStore((s) => s.volume);
  const isMuted = useRoomStore((s) => s.isMuted);
  const setVolume = useRoomStore((s) => s.setVolume);
  const toggleMute = useRoomStore((s) => s.toggleMute);
  const isShuffle = useRoomStore((s) => s.isShuffle);
  const repeatMode = useRoomStore((s) => s.repeatMode);
  const resumePositionSec = useRoomStore((s) => s.resumePositionSec);
  const toggleShuffle = useRoomStore((s) => s.toggleShuffle);
  const toggleRepeatMode = useRoomStore((s) => s.toggleRepeatMode);
  const userPlaylists = useRoomStore((s) => s.userPlaylists);
  const createUserPlaylist = useRoomStore((s) => s.createUserPlaylist);
  const toggleTrackInPlaylist = useRoomStore((s) => s.toggleTrackInPlaylist);
  const setVinylModalOpen = useRoomStore((s) => s.setVinylModalOpen);

  const [volumeOpen, setVolumeOpen] = useState(false);
  const [playlistMenuOpen, setPlaylistMenuOpen] = useState(false);
  const [quickPlaylistName, setQuickPlaylistName] = useState('');
  const playlistMenuRef = useRef<HTMLDivElement>(null);
  const [currentSec, setCurrentSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [scrubSec, setScrubSec] = useState<number | null>(null);

  const mountedTrack = getTrackById(mountedTrackId, customTracks);
  const heldTrack = getTrackById(heldTrackId, customTracks);

  // Close playlist popover on outside click
  useEffect(() => {
    if (!playlistMenuOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (
        playlistMenuRef.current &&
        !playlistMenuRef.current.contains(e.target as Node)
      ) {
        setPlaylistMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [playlistMenuOpen]);

  useEffect(() => {
    if (!mountedTrack) {
      setCurrentSec(0);
      setDurationSec(0);
      setScrubSec(null);
      return;
    }

    const syncProgress = () => {
      if (mountedTrack.spotifyUri) {
        const pos = spotifyPlayer.getPlaybackPositionSec();
        const dur =
          spotifyPlayer.getDurationSec() ||
          (mountedTrack.durationMs ? mountedTrack.durationMs / 1000 : 0);
        const effectivePos = pos > 0 ? pos : resumePositionSec;
        setCurrentSec(effectivePos);
        setDurationSec(dur);
        if (pos > 0) saveActivePlaybackPosition(pos);
      } else if (mountedTrack.youtubeVideoId) {
        const { currentSec: pos, durationSec: dur } =
          youtubePlayer.getPlaybackTime();
        const effectivePos = pos > 0 ? pos : resumePositionSec;
        setCurrentSec(effectivePos);
        setDurationSec(
          dur || (mountedTrack.durationMs ? mountedTrack.durationMs / 1000 : 0)
        );
        if (pos > 0) saveActivePlaybackPosition(pos);
      } else {
        const { currentSec: pos, durationSec: dur } =
          vinylAudio.getPlaybackTime();
        const effectivePos = pos > 0 ? pos : resumePositionSec;
        setCurrentSec(effectivePos);
        setDurationSec(
          dur || (mountedTrack.durationMs ? mountedTrack.durationMs / 1000 : 0)
        );
        if (pos > 0) saveActivePlaybackPosition(pos);
      }
    };

    syncProgress();
    const interval = window.setInterval(syncProgress, 250);
    return () => window.clearInterval(interval);
  }, [mountedTrack, turntablePhase, resumePositionSec]);

  if (!mountedTrack && !heldTrack) return null;

  const handleTogglePlayPause = () => {
    if (turntablePhase === 'paused' && mountedTrack) {
      if (mountedTrack.spotifyUri) {
        spotifyPlayer.activate();
      } else if (mountedTrack.youtubeVideoId) {
        youtubePlayer.resume();
      }
    }
    togglePlayPause();
  };

  const commitSeek = (targetSec: number) => {
    if (!mountedTrack) return;
    setCurrentSec(targetSec);
    setScrubSec(null);
    if (mountedTrack.spotifyUri) {
      void spotifyPlayer.seek(targetSec * 1000);
    } else if (mountedTrack.youtubeVideoId) {
      youtubePlayer.seek(targetSec);
    } else {
      vinylAudio.seek(targetSec);
    }
  };

  const displaySec = scrubSec ?? currentSec;
  const progressPct =
    durationSec > 0
      ? Math.max(0, Math.min(100, (displaySec / durationSec) * 100))
      : 0;

  const isSavedInAnyPlaylist = Boolean(
    mountedTrack &&
      userPlaylists.some((pl) =>
        pl.tracks.some((t) => t.id === mountedTrack.id)
      )
  );

  const handleQuickCreateAndAdd = () => {
    if (!mountedTrack) return;
    const trimmed = quickPlaylistName.trim();
    if (!trimmed) return;
    const newId = createUserPlaylist(trimmed);
    toggleTrackInPlaylist(newId, mountedTrack);
    setQuickPlaylistName('');
  };

  const isMobileCompact = !embedded;

  const containerClass = embedded
    ? 'relative flex w-full shrink-0 flex-col gap-2.5 border-t border-white/15 bg-black/35 px-4 py-3 backdrop-blur-md sm:flex-row sm:items-center sm:gap-5 sm:px-6'
    : 'pointer-events-auto relative flex w-full max-w-full flex-col gap-2 rounded-3xl border border-white/20 bg-gradient-to-b from-white/[0.14] to-white/[0.04] px-3.5 pt-2.5 pb-3 shadow-[inset_0_1px_1px_rgba(255,255,255,0.35),inset_0_-1px_1px_rgba(255,255,255,0.08),0_14px_38px_rgba(0,0,0,0.45)] backdrop-blur-xl backdrop-saturate-150 sm:w-auto sm:min-w-[660px] sm:flex-row sm:items-center sm:gap-5 sm:px-5 sm:py-3';

  return (
    <div
      className={containerClass}
      onClick={
        !embedded
          ? (e) => {
              if (
                (e.target as HTMLElement).closest(
                  'button, input, [data-no-modal-open]'
                )
              ) {
                return;
              }
              setVinylModalOpen(true);
            }
          : undefined
      }
    >
      {mountedTrack ? (
        <>
          {/* Center (Full controls + Progress bar): hidden on mobile only when floating compact */}
          <div
            className={`${
              isMobileCompact ? 'hidden sm:flex' : 'order-1 flex w-full sm:w-auto'
            } min-w-0 flex-1 flex-col items-center gap-1.5 sm:order-2 sm:min-w-[260px]`}
          >
            <div className="flex items-center justify-center gap-2 sm:gap-2.5">
              <button
                onClick={toggleShuffle}
                className={`relative cursor-pointer rounded-full p-1.5 transition ${
                  isShuffle
                    ? 'text-emerald-400 hover:bg-emerald-500/15'
                    : 'text-amber-100/65 hover:bg-white/10 hover:text-amber-50'
                }`}
                title={
                  isShuffle
                    ? 'Đang phát ngẫu nhiên (bấm để phát theo thứ tự)'
                    : 'Đang phát theo thứ tự (bấm để phát ngẫu nhiên)'
                }
              >
                <Shuffle className="h-4 w-4" />
                {isShuffle && (
                  <span className="absolute -bottom-0.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-emerald-400" />
                )}
              </button>

              <button
                onClick={playPrevTrack}
                disabled={playlist.length <= 1}
                className={`rounded-full p-1.5 transition ${
                  playlist.length > 1
                    ? 'cursor-pointer text-amber-100/80 hover:bg-white/10 hover:text-amber-50'
                    : 'cursor-not-allowed text-amber-100/25'
                }`}
                title="Bài trước"
              >
                <SkipBack className="h-4 w-4 fill-current" />
              </button>

              <button
                onClick={handleTogglePlayPause}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-amber-100 text-[#201814] shadow transition hover:scale-105 hover:bg-white active:scale-95"
                title={turntablePhase === 'playing' ? 'Tạm dừng' : 'Phát'}
              >
                {turntablePhase === 'playing' ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="ml-0.5 h-4 w-4 fill-current" />
                )}
              </button>

              <button
                onClick={playNextTrack}
                disabled={playlist.length <= 1}
                className={`rounded-full p-1.5 transition ${
                  playlist.length > 1
                    ? 'cursor-pointer text-amber-100/80 hover:bg-white/10 hover:text-amber-50'
                    : 'cursor-not-allowed text-amber-100/25'
                }`}
                title="Bài tiếp theo"
              >
                <SkipForward className="h-4 w-4 fill-current" />
              </button>

              <button
                onClick={toggleRepeatMode}
                className={`relative cursor-pointer rounded-full p-1.5 transition ${
                  repeatMode === 'one'
                    ? 'text-emerald-400 hover:bg-emerald-500/15'
                    : 'text-amber-100/65 hover:bg-white/10 hover:text-amber-50'
                }`}
                title={
                  repeatMode === 'one'
                    ? 'Đang lặp lại 1 bài (bấm để tắt lặp)'
                    : 'Không lặp (bấm để lặp lại 1 bài)'
                }
              >
                {repeatMode === 'one' ? (
                  <Repeat1 className="h-4 w-4" />
                ) : (
                  <Repeat className="h-4 w-4" />
                )}
                {repeatMode === 'one' && (
                  <span className="absolute -bottom-0.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-emerald-400" />
                )}
              </button>
            </div>

            {/* Progress Bar Row */}
            <div className="flex w-full items-center gap-2">
              <span className="w-8 shrink-0 text-right font-mono text-[10px] tabular-nums text-amber-100/65">
                {formatClock(displaySec)}
              </span>
              <div className="group relative flex h-4 flex-1 items-center">
                <div className="h-1 w-full rounded-full bg-amber-100/20">
                  <div
                    className="h-full rounded-full bg-amber-50 transition-colors group-hover:bg-emerald-400"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                {durationSec > 0 && (
                  <span
                    className="pointer-events-none absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white opacity-0 shadow transition-opacity group-hover:opacity-100"
                    style={{ left: `${progressPct}%` }}
                  />
                )}
                <input
                  type="range"
                  min={0}
                  max={durationSec > 0 ? durationSec : 1}
                  step={0.5}
                  value={durationSec > 0 ? Math.min(durationSec, displaySec) : 0}
                  disabled={durationSec <= 0}
                  onChange={(e) => setScrubSec(Number(e.target.value))}
                  onPointerUp={(e) =>
                    commitSeek(Number((e.target as HTMLInputElement).value))
                  }
                  onKeyUp={(e) =>
                    commitSeek(Number((e.target as HTMLInputElement).value))
                  }
                  aria-label="Thời gian phát"
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-default"
                />
              </div>
              <span className="w-8 shrink-0 font-mono text-[10px] tabular-nums text-amber-100/65">
                {formatClock(durationSec)}
              </span>
            </div>
          </div>

          {/* Row for Left (Vinyl + Title/Artist + Add) & Right (Eject + Lyrics + Volume + mobile Play/Pause); unwraps via sm:contents on Desktop */}
          <div
            className={`${
              isMobileCompact ? '' : 'order-2'
            } flex w-full items-center justify-between gap-2 sm:contents`}
          >
            {/* Left: Vinyl Artwork + Track Info (+ Spotify Add Button on Desktop) */}
            <div
              className={`flex min-w-0 flex-1 items-center gap-2.5 sm:order-1 sm:w-[220px] sm:flex-initial sm:shrink-0 ${
                !embedded ? 'cursor-pointer' : ''
              }`}
              title={!embedded ? 'Mở chọn đĩa than' : undefined}
            >
              <div
                className="relative h-10 w-10 shrink-0 animate-spin rounded-full border border-white/20 shadow-inner sm:h-11 sm:w-11"
                style={{
                  animationDuration: '8s',
                  animationPlayState:
                    turntablePhase === 'playing' ? 'running' : 'paused',
                }}
              >
                {mountedTrack.coverUrl ? (
                  <img
                    src={mountedTrack.coverUrl}
                    alt={mountedTrack.title}
                    className="h-full w-full rounded-full object-cover"
                  />
                ) : (
                  <div
                    className="flex h-full w-full items-center justify-center rounded-full"
                    style={{ backgroundColor: '#121212' }}
                  >
                    <div
                      className="h-3.5 w-3.5 rounded-full sm:h-4 sm:w-4"
                      style={{ backgroundColor: mountedTrack.labelColor }}
                    />
                  </div>
                )}
                <span className="pointer-events-none absolute top-1/2 left-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-amber-200/40 bg-[#181310]" />
              </div>
              <div className="min-w-0 flex-1">
                <MarqueeText
                  text={mountedTrack.title}
                  className="text-xs font-semibold text-amber-50"
                />
                <MarqueeText
                  text={mountedTrack.artist}
                  className="text-[11px] text-amber-100/65"
                />
              </div>

              {/* Spotify-style + / green checkmark button & Playlist popover */}
              <div
                ref={playlistMenuRef}
                data-no-modal-open
                className={`relative shrink-0 ${
                  isMobileCompact ? 'hidden sm:block' : 'block'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setPlaylistMenuOpen((v) => !v)}
                  title={
                    isSavedInAnyPlaylist
                      ? 'Đã lưu (bấm để thêm/xoá khỏi My Favorite hoặc Playlist)'
                      : 'Thêm vào My Favorite hoặc Playlist'
                  }
                  className={`flex h-5 w-5 cursor-pointer items-center justify-center rounded-full transition active:scale-95 ${
                    isSavedInAnyPlaylist
                      ? 'bg-emerald-500 text-black hover:bg-emerald-400'
                      : 'border border-amber-100/50 text-amber-100/75 hover:border-amber-50 hover:text-amber-50'
                  }`}
                >
                  {isSavedInAnyPlaylist ? (
                    <Check className="h-3.5 w-3.5 stroke-[3]" />
                  ) : (
                    <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                  )}
                </button>

                {playlistMenuOpen && (
                  <div className="absolute right-0 bottom-full z-40 mb-3 w-64 rounded-2xl border border-amber-200/20 bg-[#2a1f19] p-3 shadow-[0_16px_48px_rgba(0,0,0,0.65)] sm:right-auto sm:left-0">
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-amber-50">
                        Thêm vào Playlist
                      </p>
                      <button
                        type="button"
                        onClick={() => setPlaylistMenuOpen(false)}
                        className="cursor-pointer rounded-lg p-1 text-amber-100/55 transition hover:bg-white/10 hover:text-amber-50"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {/* Quick create playlist */}
                    <div className="mb-2.5 flex items-center gap-1.5 border-b border-amber-100/10 pb-2.5">
                      <input
                        type="text"
                        value={quickPlaylistName}
                        onChange={(e) => setQuickPlaylistName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleQuickCreateAndAdd();
                        }}
                        placeholder="Tạo playlist mới..."
                        className="min-w-0 flex-1 rounded-lg border border-amber-100/15 bg-black/35 px-2.5 py-1.5 text-base text-amber-50 placeholder:text-amber-100/35 focus:border-emerald-400/50 focus:outline-none sm:text-xs"
                      />
                      <button
                        type="button"
                        onClick={handleQuickCreateAndAdd}
                        className="shrink-0 cursor-pointer rounded-lg bg-emerald-500 px-2.5 py-1.5 text-xs font-semibold text-black transition hover:bg-emerald-400"
                      >
                        Tạo
                      </button>
                    </div>

                    {/* My Favorite + Custom Playlists */}
                    <div className="max-h-44 space-y-1 overflow-y-auto pr-0.5">
                      {userPlaylists.map((pl) => {
                        const isFav = pl.id === FAVORITE_PLAYLIST_ID;
                        const checked = pl.tracks.some(
                          (t) => t.id === mountedTrack.id
                        );
                        return (
                          <button
                            key={pl.id}
                            type="button"
                            onClick={() =>
                              toggleTrackInPlaylist(pl.id, mountedTrack)
                            }
                            className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition ${
                              checked
                                ? 'bg-emerald-500/15 text-amber-50'
                                : 'text-amber-100/80 hover:bg-white/10 hover:text-amber-50'
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              {isFav ? (
                                <Heart className="h-3.5 w-3.5 shrink-0 fill-current text-rose-400" />
                              ) : (
                                <ListMusic className="h-3.5 w-3.5 shrink-0 text-amber-200/65" />
                              )}
                              <span className="truncate font-medium">
                                {pl.name}
                              </span>
                            </span>
                            <span
                              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                                checked
                                  ? 'bg-emerald-500 text-black'
                                  : 'border border-amber-100/35'
                              }`}
                            >
                              {checked && (
                                <Check className="h-3 w-3 stroke-[3]" />
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right: Eject, Lyrics, Volume (+ compact mobile Play/Pause when floating) */}
            <div className="flex shrink-0 items-center justify-end gap-1 sm:order-3 sm:gap-1.5">
              <button
                onClick={ejectRecord}
                className={`${
                  isMobileCompact ? 'hidden sm:inline-flex' : 'inline-flex'
                } cursor-pointer rounded-xl bg-white/10 p-1.5 text-amber-100/80 transition hover:bg-white/20 sm:p-2`}
                title="Cất đĩa về kệ"
              >
                <Square className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </button>
              {mountedTrack.spotifyUri && (
                <button
                  onClick={onToggleLyrics}
                  title={lyricsOpen ? 'Ẩn lời bài hát' : 'Hiện lời bài hát'}
                  className={`cursor-pointer rounded-xl border p-2 transition ${
                    lyricsOpen
                      ? 'border-white/25 bg-white/18 text-amber-300 shadow-[inset_0_1px_1px_rgba(255,255,255,0.3)]'
                      : 'border-transparent text-white/65 hover:bg-white/12 hover:text-white sm:bg-white/8'
                  }`}
                >
                  <Mic2 className="h-4 w-4" />
                </button>
              )}
              <div className="flex items-center">
                <button
                  onClick={() => setVolumeOpen((v) => !v)}
                  title={volumeOpen ? 'Ẩn thanh âm lượng' : 'Chỉnh âm lượng'}
                  className={`cursor-pointer rounded-xl border p-2 transition ${
                    volumeOpen
                      ? 'border-white/25 bg-white/18 text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.3)]'
                      : 'border-transparent text-white/75 hover:bg-white/12 hover:text-white'
                  }`}
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="h-4 w-4" />
                  ) : (
                    <Volume2 className="h-4 w-4" />
                  )}
                </button>
                <div
                  className={`flex items-center transition-all duration-200 ${
                    volumeOpen
                      ? 'ml-1.5 w-20 opacity-100 sm:ml-2 sm:w-28'
                      : 'pointer-events-none ml-0 w-0 overflow-hidden opacity-0'
                  }`}
                >
                  <div className="relative flex h-7 w-full items-center px-2">
                    <div className="h-1.5 w-full rounded-full bg-amber-100/20">
                      <div
                        className="h-full rounded-full bg-amber-400"
                        style={{
                          width: `${(isMuted ? 0 : volume) * 100}%`,
                        }}
                      />
                    </div>
                    <div
                      className="pointer-events-none absolute top-1/2 flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-amber-200/70 bg-amber-400 text-[#201814] shadow-md"
                      style={{
                        left: `calc(${(isMuted ? 0 : volume) * 100}% + ${8 - (isMuted ? 0 : volume) * 16}px)`,
                      }}
                    >
                      <Music className="h-3 w-3 stroke-[2.5]" />
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={isMuted ? 0 : volume}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (isMuted && val > 0) toggleMute();
                        setVolume(val);
                      }}
                      aria-label="Âm lượng"
                      className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                    />
                  </div>
                </div>
              </div>

              {/* Mobile-only compact Play/Pause button (floating mini-player only) */}
              {isMobileCompact && (
                <button
                  onClick={handleTogglePlayPause}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-amber-50 transition hover:bg-white/10 active:scale-95 sm:hidden"
                  title={turntablePhase === 'playing' ? 'Tạm dừng' : 'Phát'}
                >
                  {turntablePhase === 'playing' ? (
                    <Pause className="h-5 w-5 fill-current" />
                  ) : (
                    <Play className="ml-0.5 h-5 w-5 fill-current" />
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Mobile-only flush bottom-edge progress bar (floating mini-player only) */}
          {isMobileCompact && (
            <div className="absolute inset-x-3 bottom-0 flex h-3 items-end sm:hidden">
              <div className="h-[2.5px] w-full overflow-hidden rounded-full bg-amber-100/20">
                <div
                  className="h-full rounded-full bg-amber-50 transition-[width] duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={durationSec > 0 ? durationSec : 1}
                step={0.5}
                value={durationSec > 0 ? Math.min(durationSec, displaySec) : 0}
                disabled={durationSec <= 0}
                onChange={(e) => setScrubSec(Number(e.target.value))}
                onPointerUp={(e) =>
                  commitSeek(Number((e.target as HTMLInputElement).value))
                }
                aria-label="Thời gian phát"
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-default"
              />
            </div>
          )}
        </>
      ) : (
        heldTrack && (
          <div className="flex items-center gap-2.5 text-xs text-amber-100">
            <span
              className="h-3 w-3 rounded-full"
              style={{ backgroundColor: heldTrack.labelColor }}
            />
            <span>
              Đang cầm trên tay: <strong>{heldTrack.title}</strong> — Click máy
              phát đĩa để đặt lên mâm!
            </span>
          </div>
        )
      )}
    </div>
  );
}
