import { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  Disc3,
  Globe,
  Heart,
  KeyRound,
  ListMusic,
  LogOut,
  Play,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { FAVORITE_PLAYLIST_ID, useRoomStore } from '../../store/useRoomStore';
import type { VinylTrack } from '../../types/room';
import { searchPublicSongs } from '../../utils/musicSearch';
import {
  extractYouTubeVideoId,
  fetchYouTubeTrackByUrl,
  getYouTubeApiKey,
  searchYouTubeMusic,
  setStoredYouTubeApiKey,
  youtubePlayer,
} from '../../utils/youtubePlayer';
import {
  getSpotifyClientId,
  getSpotifyRedirectUri,
  handleSpotifyCallback,
  hasSpotifySession,
  logoutSpotify,
  startSpotifyLogin,
} from '../../utils/spotifyAuth';
import {
  spotifyPlayer,
  type SpotifyConnectionStatus,
} from '../../utils/spotifyPlayer';

const QUICK_SUGGESTIONS = ['Lo-fi', 'Jazz', 'Ballad', 'City Pop', 'Acoustic'];

function formatDuration(ms?: number): string {
  if (!ms) return '';
  const totalSec = Math.floor(ms / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${String(sec).padStart(2, '0')}`;
}

export function VinylPickerModal() {
  const isVinylModalOpen = useRoomStore((s) => s.isVinylModalOpen);
  const setVinylModalOpen = useRoomStore((s) => s.setVinylModalOpen);
  const mountedTrackId = useRoomStore((s) => s.mountedTrackId);
  const turntablePhase = useRoomStore((s) => s.turntablePhase);
  const selectCustomTrackForTurntable = useRoomStore(
    (s) => s.selectCustomTrackForTurntable
  );
  const userPlaylists = useRoomStore((s) => s.userPlaylists);
  const createUserPlaylist = useRoomStore((s) => s.createUserPlaylist);
  const deleteUserPlaylist = useRoomStore((s) => s.deleteUserPlaylist);
  const toggleFavoriteTrack = useRoomStore((s) => s.toggleFavoriteTrack);
  const toggleTrackInPlaylist = useRoomStore((s) => s.toggleTrackInPlaylist);
  const removeTrackFromPlaylist = useRoomStore((s) => s.removeTrackFromPlaylist);
  const setStatusMessage = useRoomStore((s) => s.setStatusMessage);

  const hasEnvClientId = Boolean(
    import.meta.env.SPOTIFY_CLIENT_ID?.trim() &&
      import.meta.env.SPOTIFY_CLIENT_ID?.trim() !== 'your_spotify_client_id_here'
  );

  const [activeTab, setActiveTab] = useState<'public' | 'spotify' | 'playlist'>('public');

  // Playlist UI state
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string>(
    () => userPlaylists[0]?.id ?? ''
  );
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [playlistDropdownOpen, setPlaylistDropdownOpen] = useState(false);
  const [pickerTrack, setPickerTrack] = useState<VinylTrack | null>(null);
  const [quickNewPlaylistName, setQuickNewPlaylistName] = useState('');

  // Public search state (YouTube Music full tracks + YouTube URL paste + iTunes VN fallback)
  const [publicQuery, setPublicQuery] = useState('');
  const [publicResults, setPublicResults] = useState<VinylTrack[]>([]);
  const [isPublicSearching, setIsPublicSearching] = useState(false);
  const [publicError, setPublicError] = useState<string | null>(null);
  const [ytKeyInput, setYtKeyInput] = useState(() => getYouTubeApiKey());
  const [hasYtKey, setHasYtKey] = useState(() => Boolean(getYouTubeApiKey()));
  const [showYtKeyBox, setShowYtKeyBox] = useState(false);

  // Spotify state (optional Premium full-track playback)
  const [clientIdInput, setClientIdInput] = useState(() => getSpotifyClientId());
  const [isLoggedIn, setIsLoggedIn] = useState(() => hasSpotifySession());
  const [sdkStatus, setSdkStatus] = useState<SpotifyConnectionStatus>('disconnected');
  const [sdkError, setSdkError] = useState<string | null>(null);
  const [spotifyQuery, setSpotifyQuery] = useState('');
  const [spotifyResults, setSpotifyResults] = useState<VinylTrack[]>([]);
  const [isSpotifySearching, setIsSpotifySearching] = useState(false);
  const [spotifyError, setSpotifyError] = useState<string | null>(null);

  // Keep selectedPlaylistId valid if a playlist is deleted
  useEffect(() => {
    if (
      userPlaylists.length > 0 &&
      !userPlaylists.some((p) => p.id === selectedPlaylistId)
    ) {
      setSelectedPlaylistId(userPlaylists[0].id);
    }
  }, [userPlaylists, selectedPlaylistId]);

  // Handle Spotify OAuth callback & connect Web Playback SDK on mount
  useEffect(() => {
    const unsub = spotifyPlayer.subscribe((status, err) => {
      setSdkStatus(status);
      setSdkError(err);
      if (status === 'disconnected' && !hasSpotifySession()) {
        setIsLoggedIn(false);
      }
    });

    void handleSpotifyCallback().then(({ handled, error }) => {
      if (handled && error) {
        setSpotifyError(error);
        setActiveTab('spotify');
        setVinylModalOpen(true);
        return;
      }
      if (handled || hasSpotifySession()) {
        setIsLoggedIn(true);
        void spotifyPlayer.connect(useRoomStore.getState().volume);
        if (handled) {
          setActiveTab('spotify');
          setVinylModalOpen(true);
          setStatusMessage('Đã kết nối Spotify! Tìm bài hát để phát trên máy đĩa than.');
        }
      }
    });

    return () => unsub();
  }, [setStatusMessage, setVinylModalOpen]);

  // Debounced Public Search: YouTube URL -> YouTube Music API -> iTunes VN fallback
  useEffect(() => {
    if (!isVinylModalOpen || activeTab !== 'public') return;
    const trimmed = publicQuery.trim();
    if (!trimmed) {
      setPublicResults([]);
      setPublicError(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      setIsPublicSearching(true);
      setPublicError(null);

      const runSearch = async (): Promise<VinylTrack[]> => {
        if (extractYouTubeVideoId(trimmed)) {
          const track = await fetchYouTubeTrackByUrl(trimmed);
          return track ? [track] : [];
        }
        if (getYouTubeApiKey()) {
          return searchYouTubeMusic(trimmed);
        }
        return searchPublicSongs(trimmed);
      };

      void runSearch()
        .then((tracks) => {
          if (!cancelled) setPublicResults(tracks);
        })
        .catch((err) => {
          if (!cancelled) {
            setPublicError(err instanceof Error ? err.message : 'Lỗi tìm kiếm bài hát.');
          }
        })
        .finally(() => {
          if (!cancelled) setIsPublicSearching(false);
        });
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [publicQuery, isVinylModalOpen, activeTab, hasYtKey]);

  // Debounced Spotify Search
  useEffect(() => {
    if (!isVinylModalOpen || activeTab !== 'spotify' || !isLoggedIn) return;
    const trimmed = spotifyQuery.trim();
    if (!trimmed) {
      setSpotifyResults([]);
      setSpotifyError(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      setIsSpotifySearching(true);
      setSpotifyError(null);
      void spotifyPlayer
        .searchTracks(trimmed)
        .then((tracks) => {
          if (!cancelled) setSpotifyResults(tracks);
        })
        .catch((err) => {
          if (!cancelled) {
            setSpotifyError(
              err instanceof Error ? err.message : 'Lỗi tìm kiếm Spotify.'
            );
          }
        })
        .finally(() => {
          if (!cancelled) setIsSpotifySearching(false);
        });
    }, 380);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [spotifyQuery, isVinylModalOpen, activeTab, isLoggedIn]);

  if (!isVinylModalOpen) return null;

  const isTrackFavorited = (trackId: string) =>
    userPlaylists
      .find((pl) => pl.id === FAVORITE_PLAYLIST_ID)
      ?.tracks.some((t) => t.id === trackId) ?? false;

  const customPlaylists = userPlaylists.filter(
    (pl) => pl.id !== FAVORITE_PLAYLIST_ID
  );

  const isTrackInCustomPlaylist = (trackId: string) =>
    customPlaylists.some((pl) => pl.tracks.some((t) => t.id === trackId));

  const selectedPlaylist =
    userPlaylists.find((p) => p.id === selectedPlaylistId) ?? userPlaylists[0];

  const handleCreatePlaylist = () => {
    const trimmed = newPlaylistName.trim();
    if (!trimmed) return;
    const newId = createUserPlaylist(trimmed);
    setSelectedPlaylistId(newId);
    setNewPlaylistName('');
  };

  const handleQuickCreateAndAdd = () => {
    if (!pickerTrack) return;
    const trimmed = quickNewPlaylistName.trim();
    if (!trimmed) return;
    const newId = createUserPlaylist(trimmed);
    toggleTrackInPlaylist(newId, pickerTrack);
    setQuickNewPlaylistName('');
    setSelectedPlaylistId(newId);
  };

  const handleSelectTrack = (track: VinylTrack, queue?: VinylTrack[]) => {
    const { volume, isMuted } = useRoomStore.getState();
    // Start YouTube / Spotify synchronously inside the user tap gesture so mobile autoplay works!
    if (track.youtubeVideoId) {
      void youtubePlayer.playVideo(track.youtubeVideoId, volume, isMuted);
    } else if (track.spotifyUri) {
      spotifyPlayer.activate();
    }
    selectCustomTrackForTurntable(track, queue);
  };

  const handleLogin = async () => {
    setSpotifyError(null);
    try {
      await startSpotifyLogin(clientIdInput);
    } catch (err) {
      setSpotifyError(err instanceof Error ? err.message : 'Không thể đăng nhập Spotify.');
    }
  };

  const handleLogout = () => {
    spotifyPlayer.disconnect();
    logoutSpotify();
    setIsLoggedIn(false);
    setSpotifyResults([]);
    setSpotifyQuery('');
    setSpotifyError(null);
  };

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-20 flex touch-auto items-center justify-center bg-black/60 p-3 backdrop-blur-sm sm:p-4"
      onClick={() => {
        setPickerTrack(null);
        setVinylModalOpen(false);
      }}
    >
      <div
        className="relative flex h-[560px] max-h-[84vh] w-full max-w-xl flex-col rounded-3xl border border-amber-200/20 bg-[#231a15]/95 p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Disc3 className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="text-base font-semibold text-amber-50">
                Chọn đĩa than
              </h2>
              <p className="text-xs text-amber-100/65">
                Tìm nhạc thực tế, kết nối Spotify hoặc phát từ Playlist của bạn
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              setPickerTrack(null);
              setVinylModalOpen(false);
            }}
            className="cursor-pointer rounded-xl p-1.5 text-amber-100/60 transition hover:bg-white/10 hover:text-amber-50"
            title="Đóng"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 3 Tabs: Tìm nhạc | Spotify | Playlist (rightmost) */}
        <div className="mb-4 grid grid-cols-3 gap-1.5 rounded-2xl bg-black/30 p-1">
          <button
            onClick={() => setActiveTab('public')}
            className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
              activeTab === 'public'
                ? 'bg-amber-500/30 text-amber-100'
                : 'text-amber-100/65 hover:text-amber-50'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            Tìm nhạc
          </button>
          <button
            onClick={() => setActiveTab('spotify')}
            className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
              activeTab === 'spotify'
                ? 'bg-emerald-500/25 text-emerald-200'
                : 'text-amber-100/65 hover:text-amber-50'
            }`}
          >
            <Search className="h-3.5 w-3.5" />
            Spotify
          </button>
          <button
            onClick={() => setActiveTab('playlist')}
            className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
              activeTab === 'playlist'
                ? 'bg-rose-500/25 text-rose-100'
                : 'text-amber-100/65 hover:text-amber-50'
            }`}
          >
            <ListMusic className="h-3.5 w-3.5" />
            Playlist
          </button>
        </div>

        {/* Tab 1: Free Public Music Search */}
        {activeTab === 'public' && (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="relative mb-2.5">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-amber-100/45" />
              <input
                type="text"
                value={publicQuery}
                onChange={(e) => setPublicQuery(e.target.value)}
                placeholder="Tìm tên bài hát hoặc dán link YouTube..."
                className="w-full rounded-2xl border border-amber-100/15 bg-black/35 py-2.5 pr-4 pl-10 text-base text-amber-50 placeholder:text-amber-100/40 focus:border-amber-400/50 focus:outline-none sm:text-xs"
              />
            </div>

            {/* Quick suggestion chips + YouTube API Key status */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {QUICK_SUGGESTIONS.map((chip) => (
                  <button
                    key={chip}
                    onClick={() => setPublicQuery(chip)}
                    className="cursor-pointer rounded-full border border-amber-200/15 bg-white/5 px-2.5 py-1 text-[11px] text-amber-100/75 transition hover:border-amber-300/40 hover:bg-amber-500/15 hover:text-amber-50"
                  >
                    {chip}
                  </button>
                ))}
              </div>
              <button
                onClick={() => setShowYtKeyBox((v) => !v)}
                className={`flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[11px] transition ${
                  hasYtKey
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-amber-500/15 text-amber-200/80 hover:bg-amber-500/25'
                }`}
                title="Cấu hình YouTube API Key để search & phát full bài"
              >
                <KeyRound className="h-3 w-3" />
                {hasYtKey ? 'YouTube Full' : 'Bật YouTube Full'}
              </button>
            </div>

            {showYtKeyBox && (
              <div className="mb-3 space-y-2 rounded-2xl border border-amber-200/15 bg-black/30 p-3">
                <p className="text-[11px] text-amber-100/75">
                  Gắn <strong>YouTube Data API v3 Key</strong> (hoặc thêm{' '}
                  <code>YOUTUBE_API_KEY</code> vào file <code>.env</code>) để
                  search mọi bài hát mới &amp; nghe <strong>full bài</strong>.
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={ytKeyInput}
                    onChange={(e) => setYtKeyInput(e.target.value)}
                    placeholder="AIzaSy..."
                    className="flex-1 rounded-xl border border-amber-100/15 bg-black/40 px-2.5 py-1.5 text-base text-amber-50 placeholder:text-amber-100/35 focus:border-amber-400/50 focus:outline-none sm:text-xs"
                  />
                  <button
                    onClick={() => {
                      setStoredYouTubeApiKey(ytKeyInput);
                      setHasYtKey(Boolean(getYouTubeApiKey()));
                      setShowYtKeyBox(false);
                    }}
                    className="cursor-pointer rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-semibold text-black transition hover:bg-amber-400"
                  >
                    Lưu
                  </button>
                </div>
              </div>
            )}

            {publicError && (
              <p className="mb-2 text-xs text-rose-300">{publicError}</p>
            )}

            <div className="min-h-[180px] flex-1 space-y-2 overflow-y-auto pr-1">
              {publicResults.length === 0 && !isPublicSearching && (
                <div className="flex h-36 items-center justify-center text-center text-xs text-amber-100/45">
                  {publicQuery.trim()
                    ? 'Không tìm thấy bài hát phù hợp.'
                    : 'Nhập tên bài hát, chọn gợi ý, hoặc dán thẳng link YouTube.'}
                </div>
              )}

              {publicResults.map((track) => {
                const isCurrent = mountedTrackId === track.id;
                const isYoutube = track.source === 'youtube';
                const favorited = isTrackFavorited(track.id);
                const inCustomPl = isTrackInCustomPlaylist(track.id);
                return (
                  <div
                    key={track.id}
                    className={`flex w-full items-center gap-2 rounded-2xl border p-2.5 transition ${
                      isCurrent
                        ? 'border-amber-400/50 bg-amber-500/15'
                        : 'border-amber-100/10 bg-white/5 hover:border-amber-300/35 hover:bg-amber-500/10'
                    }`}
                  >
                    <button
                      onClick={() => handleSelectTrack(track, publicResults)}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                    >
                      {track.coverUrl ? (
                        <img
                          src={track.coverUrl}
                          alt={track.title}
                          className="h-11 w-11 shrink-0 rounded-xl object-cover shadow"
                        />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-black/40">
                          <Disc3 className="h-5 w-5 text-amber-300" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-amber-50">
                          {track.title}
                        </p>
                        <p className="truncate text-[11px] text-amber-100/65">
                          {track.artist} •{' '}
                          {isYoutube ? 'YouTube Full' : 'Preview 30s'}
                        </p>
                      </div>
                    </button>

                    {/* Heart -> instant toggle in My Favorite */}
                    <button
                      onClick={() => toggleFavoriteTrack(track)}
                      title={favorited ? 'Bỏ khỏi My Favorite' : 'Thêm vào My Favorite'}
                      className={`shrink-0 cursor-pointer rounded-xl p-2 transition ${
                        favorited
                          ? 'bg-rose-500/20 text-rose-400 hover:bg-rose-500/30'
                          : 'bg-white/5 text-amber-100/55 hover:bg-white/15 hover:text-rose-300'
                      }`}
                    >
                      <Heart className={`h-4 w-4 ${favorited ? 'fill-current' : ''}`} />
                    </button>

                    {/* + -> open custom Playlist tick-box picker */}
                    <button
                      onClick={() => setPickerTrack(track)}
                      title="Thêm vào Playlist tự đặt tên"
                      className={`shrink-0 cursor-pointer rounded-xl p-2 transition ${
                        inCustomPl
                          ? 'bg-amber-500/25 text-amber-300 hover:bg-amber-500/35'
                          : 'bg-white/5 text-amber-100/65 hover:bg-white/15 hover:text-amber-50'
                      }`}
                    >
                      <Plus className="h-4 w-4" />
                    </button>

                    <button
                      onClick={() => handleSelectTrack(track, publicResults)}
                      className="shrink-0 cursor-pointer rounded-xl bg-amber-500/20 px-2.5 py-1.5 text-[11px] font-medium text-amber-200 transition hover:bg-amber-500/35"
                    >
                      {isCurrent && turntablePhase === 'playing'
                        ? 'Đang phát'
                        : 'Phát'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Tab 3: Custom User Playlists (2-column scrollable sidebar + track list) */}
        {activeTab === 'playlist' && (
          <div className="flex min-h-0 flex-1 flex-col">
            {/* Create new custom-named playlist */}
            <div className="mb-3 flex items-center gap-2">
              <input
                type="text"
                value={newPlaylistName}
                onChange={(e) => setNewPlaylistName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCreatePlaylist();
                }}
                placeholder="Đặt tên playlist mới..."
                className="min-w-0 flex-1 rounded-xl border border-amber-100/15 bg-black/35 px-3 py-2 text-base text-amber-50 placeholder:text-amber-100/40 focus:border-rose-400/50 focus:outline-none sm:text-xs"
              />
              <button
                onClick={handleCreatePlaylist}
                className="flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-xl bg-rose-500/25 px-3 py-2 text-xs font-semibold text-rose-100 transition hover:bg-rose-500/40"
              >
                <Plus className="h-3.5 w-3.5" />
                Tạo
              </button>
            </div>

            {/* Custom Cozy Dropdown on Mobile (replaces native browser <select>) */}
            <div className="relative mb-2.5 sm:hidden">
              <button
                type="button"
                onClick={() => setPlaylistDropdownOpen((v) => !v)}
                className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-amber-200/20 bg-black/35 px-3.5 py-2.5 text-left text-xs font-medium text-amber-50 transition hover:border-amber-300/35"
              >
                <span className="flex min-w-0 items-center gap-2">
                  {selectedPlaylist?.id === FAVORITE_PLAYLIST_ID ? (
                    <Heart className="h-3.5 w-3.5 shrink-0 fill-current text-rose-400" />
                  ) : (
                    <ListMusic className="h-3.5 w-3.5 shrink-0 text-amber-300/80" />
                  )}
                  <span className="truncate">
                    {selectedPlaylist?.name ?? 'Chọn playlist'}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1 text-amber-200/70">
                  {userPlaylists.length > 1 && (
                    <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-200">
                      {userPlaylists.length} mục
                    </span>
                  )}
                  <ChevronDown
                    className={`h-4 w-4 transition-transform duration-200 ${
                      playlistDropdownOpen ? 'rotate-180' : ''
                    }`}
                  />
                </span>
              </button>

              {playlistDropdownOpen && (
                <div className="absolute right-0 left-0 z-20 mt-1.5 max-h-52 space-y-1 overflow-y-auto rounded-2xl border border-amber-200/20 bg-[#2a1f19] p-1.5 shadow-2xl">
                  {userPlaylists.map((pl) => {
                    const isSelected = pl.id === selectedPlaylist?.id;
                    const isFav = pl.id === FAVORITE_PLAYLIST_ID;
                    return (
                      <button
                        key={pl.id}
                        type="button"
                        onClick={() => {
                          setSelectedPlaylistId(pl.id);
                          setPlaylistDropdownOpen(false);
                        }}
                        className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium transition ${
                          isSelected
                            ? 'bg-rose-500/25 text-rose-100'
                            : 'text-amber-100/80 hover:bg-white/10 hover:text-amber-50'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          {isFav ? (
                            <Heart className="h-3.5 w-3.5 shrink-0 fill-current text-rose-400" />
                          ) : (
                            <ListMusic className="h-3.5 w-3.5 shrink-0 text-amber-200/65" />
                          )}
                          <span className="truncate">{pl.name}</span>
                        </span>
                        {isSelected && (
                          <Check className="h-3.5 w-3.5 shrink-0 text-rose-300" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex min-h-[240px] flex-1 gap-3 overflow-hidden">
              {/* Left Vertical Scrollable Playlist Sidebar (scales cleanly to dozens of playlists) */}
              <div className="hidden w-40 shrink-0 flex-col gap-1 overflow-y-auto rounded-2xl border border-amber-100/10 bg-black/25 p-1.5 sm:flex">
                {userPlaylists.map((pl) => {
                  const isSelected = pl.id === selectedPlaylist?.id;
                  const isFav = pl.id === FAVORITE_PLAYLIST_ID;
                  return (
                    <button
                      key={pl.id}
                      onClick={() => setSelectedPlaylistId(pl.id)}
                      title={pl.name}
                      className={`flex w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium transition ${
                        isSelected
                          ? 'bg-rose-500/25 text-rose-100'
                          : 'text-amber-100/70 hover:bg-white/10 hover:text-amber-50'
                      }`}
                    >
                      {isFav ? (
                        <Heart className="h-3.5 w-3.5 shrink-0 fill-current text-rose-400" />
                      ) : (
                        <ListMusic className="h-3.5 w-3.5 shrink-0 text-amber-200/60" />
                      )}
                      <span className="truncate">{pl.name}</span>
                    </button>
                  );
                })}
              </div>

              {/* Right Panel: Selected Playlist Tracks */}
              <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
                {selectedPlaylist ? (
                  <>
                    <div className="mb-2.5 flex items-center justify-between gap-2 rounded-2xl bg-black/25 px-3.5 py-2.5">
                      <p className="truncate text-xs font-semibold text-amber-50">
                        {selectedPlaylist.name}
                      </p>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {selectedPlaylist.tracks.length > 0 && (
                          <button
                            onClick={() => {
                              const first = selectedPlaylist.tracks[0];
                              handleSelectTrack(first, selectedPlaylist.tracks);
                            }}
                            className="flex cursor-pointer items-center gap-1 rounded-xl bg-amber-500/30 px-3 py-1.5 text-xs font-semibold text-amber-100 transition hover:bg-amber-500/45"
                          >
                            <Play className="h-3.5 w-3.5 fill-current" />
                            Phát tất cả
                          </button>
                        )}
                        {selectedPlaylist.id !== FAVORITE_PLAYLIST_ID && (
                          <button
                            onClick={() => deleteUserPlaylist(selectedPlaylist.id)}
                            title="Xoá playlist này"
                            className="cursor-pointer rounded-xl p-1.5 text-amber-100/45 transition hover:bg-rose-500/20 hover:text-rose-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex-1 space-y-2 overflow-y-auto pr-1">
                      {selectedPlaylist.tracks.length === 0 ? (
                        <div className="flex h-36 flex-col items-center justify-center gap-1.5 text-center text-xs text-amber-100/45">
                          <Heart className="h-5 w-5 text-amber-100/30" />
                          <p>Playlist chưa có bài hát nào.</p>
                          <p className="text-[11px]">
                            Bấm ♥ để lưu vào My Favorite hoặc + để thêm vào playlist riêng!
                          </p>
                        </div>
                      ) : (
                        selectedPlaylist.tracks.map((track) => {
                          const isCurrent = mountedTrackId === track.id;
                          return (
                            <div
                              key={track.id}
                              className={`flex w-full items-center gap-2 rounded-2xl border p-2.5 transition ${
                                isCurrent
                                  ? 'border-amber-400/50 bg-amber-500/15'
                                  : 'border-amber-100/10 bg-white/5 hover:border-amber-300/35 hover:bg-amber-500/10'
                              }`}
                            >
                              <button
                                onClick={() =>
                                  handleSelectTrack(track, selectedPlaylist.tracks)
                                }
                                className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                              >
                                {track.coverUrl ? (
                                  <img
                                    src={track.coverUrl}
                                    alt={track.title}
                                    className="h-10 w-10 shrink-0 rounded-xl object-cover shadow"
                                  />
                                ) : (
                                  <div
                                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15"
                                    style={{ backgroundColor: '#121212' }}
                                  >
                                    <div
                                      className="h-3.5 w-3.5 rounded-full"
                                      style={{ backgroundColor: track.labelColor }}
                                    />
                                  </div>
                                )}
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-xs font-semibold text-amber-50">
                                    {track.title}
                                  </p>
                                  <p className="truncate text-[11px] text-amber-100/65">
                                    {track.artist}
                                  </p>
                                </div>
                              </button>

                              <button
                                onClick={() =>
                                  removeTrackFromPlaylist(selectedPlaylist.id, track.id)
                                }
                                title="Xoá khỏi playlist"
                                className="shrink-0 cursor-pointer rounded-xl p-1.5 text-amber-100/45 transition hover:bg-rose-500/20 hover:text-rose-300"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </>
                ) : (
                  <div className="flex h-36 items-center justify-center text-xs text-amber-100/50">
                    Hãy tạo playlist đầu tiên của bạn phía trên.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Optional Spotify Premium Search + OAuth */}
        {activeTab === 'spotify' && (
          <div className="flex min-h-0 flex-1 flex-col">
            {!isLoggedIn ? (
              <div className="space-y-3 rounded-2xl border border-emerald-400/20 bg-emerald-950/25 p-4">
                <p className="text-xs leading-relaxed text-amber-100/85">
                  Kết nối tài khoản <strong>Spotify Premium</strong> (tuỳ chọn) để
                  tìm kiếm và phát <strong>full bài</strong> từ Spotify trên máy
                  đĩa than.
                </p>

                {!hasEnvClientId && (
                  <>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-amber-200/80">
                        Spotify Client ID (hoặc cấu hình trong file <code>.env</code>)
                      </label>
                      <input
                        type="text"
                        value={clientIdInput}
                        onChange={(e) => setClientIdInput(e.target.value)}
                        placeholder="Dán Client ID từ developer.spotify.com..."
                        className="w-full rounded-xl border border-amber-100/15 bg-black/35 px-3 py-2 text-base text-amber-50 placeholder:text-amber-100/35 focus:border-emerald-400/60 focus:outline-none sm:text-xs"
                      />
                    </div>

                    <p className="text-[11px] text-amber-100/55">
                      Redirect URI cần thêm trong Spotify Dashboard:{' '}
                      <code className="rounded bg-black/40 px-1.5 py-0.5 text-emerald-300">
                        {getSpotifyRedirectUri()}
                      </code>
                    </p>
                  </>
                )}

                {spotifyError && (
                  <p className="text-xs text-rose-300">{spotifyError}</p>
                )}

                <button
                  onClick={() => void handleLogin()}
                  className="w-full cursor-pointer rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-black transition hover:bg-emerald-400"
                >
                  Đăng nhập bằng Spotify
                </button>
              </div>
            ) : (
              <>
                <div className="mb-3 flex items-center justify-between gap-2 rounded-xl bg-black/25 px-3 py-2 text-[11px]">
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        sdkStatus === 'ready'
                          ? 'bg-emerald-400'
                          : sdkStatus === 'connecting'
                            ? 'animate-pulse bg-amber-400'
                            : 'bg-rose-400'
                      }`}
                    />
                    <span className="text-amber-100/80">
                      {sdkStatus === 'ready' && 'Spotify Player sẵn sàng'}
                      {sdkStatus === 'connecting' && 'Đang kết nối Spotify Player...'}
                      {sdkStatus === 'premium_required' &&
                        'Cần Spotify Premium để phát full bài'}
                      {(sdkStatus === 'disconnected' || sdkStatus === 'error') &&
                        (sdkError ?? 'Chưa kết nối trình phát')}
                    </span>
                  </div>
                  <button
                    onClick={handleLogout}
                    className="flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-amber-100/60 transition hover:bg-white/10 hover:text-amber-50"
                    title="Đăng xuất Spotify"
                  >
                    <LogOut className="h-3 w-3" />
                    Thoát
                  </button>
                </div>

                <div className="relative mb-3">
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-amber-100/45" />
                  <input
                    type="text"
                    value={spotifyQuery}
                    onChange={(e) => setSpotifyQuery(e.target.value)}
                    placeholder="Tìm bài hát, nghệ sĩ trên Spotify..."
                    className="w-full rounded-2xl border border-amber-100/15 bg-black/35 py-2.5 pr-4 pl-10 text-base text-amber-50 placeholder:text-amber-100/40 focus:border-emerald-400/50 focus:outline-none sm:text-xs"
                  />
                </div>

                {spotifyError && (
                  <p className="mb-2 text-xs text-rose-300">{spotifyError}</p>
                )}

                <div className="min-h-[180px] flex-1 space-y-2 overflow-y-auto pr-1">
                  {spotifyResults.length === 0 && !isSpotifySearching && (
                    <div className="flex h-36 items-center justify-center text-center text-xs text-amber-100/45">
                      {spotifyQuery.trim()
                        ? 'Không tìm thấy bài hát phù hợp.'
                        : 'Nhập tên bài hát hoặc nghệ sĩ để tìm trên Spotify.'}
                    </div>
                  )}

                  {spotifyResults.map((track) => {
                    const isCurrent = mountedTrackId === track.id;
                    const favorited = isTrackFavorited(track.id);
                    const inCustomPl = isTrackInCustomPlaylist(track.id);
                    return (
                      <div
                        key={track.id}
                        className={`flex w-full items-center gap-2 rounded-2xl border p-2.5 transition ${
                          isCurrent
                            ? 'border-emerald-400/50 bg-emerald-500/15'
                            : 'border-amber-100/10 bg-white/5 hover:border-emerald-300/35 hover:bg-emerald-500/10'
                        }`}
                      >
                        <button
                          onClick={() => {
                            spotifyPlayer.activate();
                            selectCustomTrackForTurntable(track, spotifyResults);
                          }}
                          className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                        >
                          {track.coverUrl ? (
                            <img
                              src={track.coverUrl}
                              alt={track.title}
                              className="h-11 w-11 shrink-0 rounded-xl object-cover shadow"
                            />
                          ) : (
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-black/40">
                              <Disc3 className="h-5 w-5 text-amber-300" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold text-amber-50">
                              {track.title}
                            </p>
                            <p className="truncate text-[11px] text-amber-100/65">
                              {track.artist}
                              {track.durationMs
                                ? ` • ${formatDuration(track.durationMs)}`
                                : ''}
                            </p>
                          </div>
                        </button>

                        <button
                          onClick={() => toggleFavoriteTrack(track)}
                          title={favorited ? 'Bỏ khỏi My Favorite' : 'Thêm vào My Favorite'}
                          className={`shrink-0 cursor-pointer rounded-xl p-2 transition ${
                            favorited
                              ? 'bg-rose-500/20 text-rose-400 hover:bg-rose-500/30'
                              : 'bg-white/5 text-amber-100/55 hover:bg-white/15 hover:text-rose-300'
                          }`}
                        >
                          <Heart className={`h-4 w-4 ${favorited ? 'fill-current' : ''}`} />
                        </button>

                        <button
                          onClick={() => setPickerTrack(track)}
                          title="Thêm vào Playlist tự đặt tên"
                          className={`shrink-0 cursor-pointer rounded-xl p-2 transition ${
                            inCustomPl
                              ? 'bg-amber-500/25 text-amber-300 hover:bg-amber-500/35'
                              : 'bg-white/5 text-amber-100/65 hover:bg-white/15 hover:text-amber-50'
                          }`}
                        >
                          <Plus className="h-4 w-4" />
                        </button>

                        <button
                          onClick={() => {
                            spotifyPlayer.activate();
                            selectCustomTrackForTurntable(track, spotifyResults);
                          }}
                          className="shrink-0 cursor-pointer rounded-xl bg-emerald-500/20 px-2.5 py-1.5 text-[11px] font-medium text-emerald-200 transition hover:bg-emerald-500/35"
                        >
                          {isCurrent && turntablePhase === 'playing'
                            ? 'Đang phát'
                            : 'Phát'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

        {/* Inline Overlay Sheet: Tick playlists to add/remove a song */}
        {pickerTrack && (
          <div
            className="absolute inset-0 z-10 flex items-center justify-center rounded-3xl bg-black/75 p-5 backdrop-blur-sm"
            onClick={() => setPickerTrack(null)}
          >
            <div
              className="flex w-full max-w-sm flex-col rounded-2xl border border-amber-200/20 bg-[#2a1f19] p-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-3 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-amber-50">
                    Thêm vào Playlist
                  </p>
                  <p className="truncate text-[11px] text-amber-100/65">
                    {pickerTrack.title} — {pickerTrack.artist}
                  </p>
                </div>
                <button
                  onClick={() => setPickerTrack(null)}
                  className="cursor-pointer rounded-lg p-1 text-amber-100/60 hover:bg-white/10 hover:text-amber-50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Create custom-named playlist & add immediately (pinned at top) */}
              <div className="mb-3 flex items-center gap-2 border-b border-amber-100/10 pb-3">
                <input
                  type="text"
                  value={quickNewPlaylistName}
                  onChange={(e) => setQuickNewPlaylistName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleQuickCreateAndAdd();
                  }}
                  placeholder="Tên playlist mới..."
                  className="min-w-0 flex-1 rounded-xl border border-amber-100/15 bg-black/35 px-3 py-2 text-base text-amber-50 placeholder:text-amber-100/35 focus:border-rose-400/50 focus:outline-none sm:py-1.5 sm:text-xs"
                />
                <button
                  onClick={handleQuickCreateAndAdd}
                  className="shrink-0 cursor-pointer whitespace-nowrap rounded-xl bg-rose-500 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-rose-400 sm:py-1.5"
                >
                  Tạo &amp; Thêm
                </button>
              </div>

              {/* Fixed-height scrollable list of custom playlists */}
              <div className="h-44 space-y-1.5 overflow-y-auto pr-1">
                {customPlaylists.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-center text-[11px] text-amber-100/50">
                    Chưa có playlist tự đặt tên. Hãy nhập tên phía trên để tạo!
                  </div>
                ) : (
                  customPlaylists.map((pl) => {
                    const checked = pl.tracks.some((t) => t.id === pickerTrack.id);
                    return (
                      <button
                        key={pl.id}
                        onClick={() => toggleTrackInPlaylist(pl.id, pickerTrack)}
                        className={`flex w-full cursor-pointer items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                          checked
                            ? 'border-amber-400/50 bg-amber-500/15 text-amber-100'
                            : 'border-amber-100/10 bg-white/5 text-amber-100/80 hover:bg-white/10'
                        }`}
                      >
                        <span className="truncate font-medium">{pl.name}</span>
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                            checked
                              ? 'border-amber-400 bg-amber-500 text-black'
                              : 'border-amber-100/30 bg-black/25'
                          }`}
                        >
                          {checked && <Check className="h-3.5 w-3.5" />}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
