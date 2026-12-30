import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Disc3,
  Globe,
  Heart,
  History,
  KeyRound,
  ListMusic,
  LogOut,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
  User,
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
  type SpotifyAlbumItem,
  type SpotifyArtistItem,
  type SpotifyConnectionStatus,
  type SpotifyPlaylistItem,
  type SpotifySearchAllResult,
  type SpotifySearchFilter,
} from '../../utils/spotifyPlayer';
import { NowPlayingBar } from './NowPlayingBar';

const QUICK_SUGGESTIONS = ['Lo-fi', 'Ballad', 'City Pop', 'Acoustic'];

const SPOTIFY_FILTERS: { id: SpotifySearchFilter; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'track', label: 'Bài hát' },
  { id: 'album', label: 'Album' },
  { id: 'artist', label: 'Nghệ sĩ' },
  { id: 'playlist', label: 'Playlist' },
];

const EMPTY_SPOTIFY_SEARCH: SpotifySearchAllResult = {
  tracks: [],
  albums: [],
  artists: [],
  playlists: [],
};

function SpotifyIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 1.5C6.201 1.5 1.5 6.201 1.5 12S6.201 22.5 12 22.5 22.5 17.799 22.5 12 17.799 1.5 12 1.5zm4.815 15.148a.75.75 0 0 1-1.031.248c-2.825-1.726-6.38-2.116-10.567-1.159a.75.75 0 1 1-.334-1.462c4.582-1.047 8.514-.596 11.684 1.342a.75.75 0 0 1 .248 1.031zm1.285-2.858a.937.937 0 0 1-1.288.309c-3.234-1.988-8.165-2.564-11.99-1.402a.937.937 0 1 1-.545-1.793c4.37-1.326 9.8-.684 13.514 1.598a.937.937 0 0 1 .309 1.288zm.11-2.976c-3.879-2.304-10.278-2.516-13.982-1.392a1.125 1.125 0 0 1-.653-2.153c4.252-1.29 11.32-1.04 15.783 1.609a1.125 1.125 0 0 1-1.148 1.936z" />
    </svg>
  );
}

function formatDuration(ms?: number): string {
  if (!ms) return '';
  const totalSec = Math.floor(ms / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${String(sec).padStart(2, '0')}`;
}

interface VinylPickerModalProps {
  lyricsOpen?: boolean;
  onToggleLyrics?: () => void;
}

export function VinylPickerModal({
  lyricsOpen = true,
  onToggleLyrics = () => undefined,
}: VinylPickerModalProps) {
  const isVinylModalOpen = useRoomStore((s) => s.isVinylModalOpen);
  const setVinylModalOpen = useRoomStore((s) => s.setVinylModalOpen);
  const activeTab = useRoomStore((s) => s.vinylModalTab);
  const setActiveTab = useRoomStore((s) => s.setVinylModalTab);
  const spotifyAuthNotice = useRoomStore((s) => s.spotifyAuthNotice);
  const setSpotifyAuthNotice = useRoomStore((s) => s.setSpotifyAuthNotice);
  const requireSpotifyRelogin = useRoomStore((s) => s.requireSpotifyRelogin);
  const heldTrackId = useRoomStore((s) => s.heldTrackId);
  const mountedTrackId = useRoomStore((s) => s.mountedTrackId);
  const selectCustomTrackForTurntable = useRoomStore(
    (s) => s.selectCustomTrackForTurntable
  );
  const userPlaylists = useRoomStore((s) => s.userPlaylists);
  const createUserPlaylist = useRoomStore((s) => s.createUserPlaylist);
  const importUserPlaylist = useRoomStore((s) => s.importUserPlaylist);
  const renameUserPlaylist = useRoomStore((s) => s.renameUserPlaylist);
  const deleteUserPlaylist = useRoomStore((s) => s.deleteUserPlaylist);
  const toggleFavoriteTrack = useRoomStore((s) => s.toggleFavoriteTrack);
  const toggleTrackInPlaylist = useRoomStore((s) => s.toggleTrackInPlaylist);
  const removeTrackFromPlaylist = useRoomStore((s) => s.removeTrackFromPlaylist);
  const listeningHistory = useRoomStore((s) => s.listeningHistory);
  const removeFromListeningHistory = useRoomStore(
    (s) => s.removeFromListeningHistory
  );
  const clearListeningHistory = useRoomStore((s) => s.clearListeningHistory);
  const spotifyRecentSearches = useRoomStore((s) => s.spotifyRecentSearches);
  const addSpotifyRecentSearch = useRoomStore((s) => s.addSpotifyRecentSearch);
  const removeSpotifyRecentSearch = useRoomStore(
    (s) => s.removeSpotifyRecentSearch
  );
  const clearSpotifyRecentSearches = useRoomStore(
    (s) => s.clearSpotifyRecentSearches
  );
  const youtubeRecentSearches = useRoomStore((s) => s.youtubeRecentSearches);
  const addYoutubeRecentSearch = useRoomStore((s) => s.addYoutubeRecentSearch);
  const removeYoutubeRecentSearch = useRoomStore(
    (s) => s.removeYoutubeRecentSearch
  );
  const clearYoutubeRecentSearches = useRoomStore(
    (s) => s.clearYoutubeRecentSearches
  );
  const setStatusMessage = useRoomStore((s) => s.setStatusMessage);

  const hasEnvClientId = Boolean(
    import.meta.env.SPOTIFY_CLIENT_ID?.trim() &&
      import.meta.env.SPOTIFY_CLIENT_ID?.trim() !== 'your_spotify_client_id_here'
  );

  // Playlist UI state
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string>(
    () => userPlaylists[0]?.id ?? ''
  );
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [editingPlaylistId, setEditingPlaylistId] = useState<string | null>(null);
  const [editingPlaylistName, setEditingPlaylistName] = useState('');
  const [confirmDeletePlaylist, setConfirmDeletePlaylist] = useState<{
    id: string;
    name: string;
    trackCount: number;
  } | null>(null);
  const [playlistDropdownOpen, setPlaylistDropdownOpen] = useState(false);
  const [pickerTrack, setPickerTrack] = useState<VinylTrack | null>(null);
  const [actionMenuTrack, setActionMenuTrack] = useState<{
    track: VinylTrack;
    sourceTab:
      | 'public'
      | 'spotify'
      | 'history'
      | 'youtube_recent'
      | 'spotify_recent';
  } | null>(null);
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
  const [spotifyFilter, setSpotifyFilter] = useState<SpotifySearchFilter>('all');
  const [spotifySearchResult, setSpotifySearchResult] =
    useState<SpotifySearchAllResult>(EMPTY_SPOTIFY_SEARCH);
  const [spotifyDetailView, setSpotifyDetailView] = useState<{
    kind: 'album' | 'artist' | 'playlist';
    title: string;
    subtitle: string;
    coverUrl?: string;
    tracks: VinylTrack[];
    loading: boolean;
    saved?: boolean;
  } | null>(null);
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
    setEditingPlaylistId(null);
  }, [userPlaylists, selectedPlaylistId]);

  // Keep isLoggedIn synced whenever modal opens
  useEffect(() => {
    if (isVinylModalOpen) {
      setIsLoggedIn(hasSpotifySession());
    }
  }, [isVinylModalOpen]);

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
        setSpotifyAuthNotice(null);
        void spotifyPlayer.connect(useRoomStore.getState().volume);
        if (handled) {
          setActiveTab('spotify');
          setVinylModalOpen(true);
          setStatusMessage('Đã kết nối Spotify! Tìm bài hát để phát trên máy đĩa than.');
        }
      }
    });

    return () => unsub();
  }, [setActiveTab, setSpotifyAuthNotice, setStatusMessage, setVinylModalOpen]);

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

  // Debounced Spotify Search (Tracks, Albums, Artists, Playlists)
  useEffect(() => {
    if (!isVinylModalOpen || activeTab !== 'spotify' || !isLoggedIn) return;
    const trimmed = spotifyQuery.trim();
    if (!trimmed) {
      setSpotifySearchResult(EMPTY_SPOTIFY_SEARCH);
      setSpotifyDetailView(null);
      setSpotifyError(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      setIsSpotifySearching(true);
      setSpotifyError(null);
      setSpotifyDetailView(null);
      void spotifyPlayer
        .searchAll(trimmed, spotifyFilter)
        .then((res) => {
          if (!cancelled) setSpotifySearchResult(res);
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
  }, [spotifyQuery, spotifyFilter, isVinylModalOpen, activeTab, isLoggedIn]);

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

  const handleStartRenamePlaylist = (playlistId: string, currentName: string) => {
    setEditingPlaylistId(playlistId);
    setEditingPlaylistName(currentName);
  };

  const handleSaveRenamePlaylist = () => {
    if (!editingPlaylistId) return;
    const trimmed = editingPlaylistName.trim();
    if (trimmed) {
      renameUserPlaylist(editingPlaylistId, trimmed);
    }
    setEditingPlaylistId(null);
  };

  const handleCancelRenamePlaylist = () => {
    setEditingPlaylistId(null);
    setEditingPlaylistName('');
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
      addYoutubeRecentSearch(track);
    } else if (track.spotifyUri) {
      if (!hasSpotifySession()) {
        setIsLoggedIn(false);
        requireSpotifyRelogin(
          'Vui lòng đăng nhập lại tài khoản Spotify để phát bài hát này.'
        );
        return;
      }
      spotifyPlayer.activate();
      addSpotifyRecentSearch(track);
    } else if (activeTab === 'public') {
      addYoutubeRecentSearch(track);
    }
    selectCustomTrackForTurntable(track, queue);
  };

  const handleLogin = async () => {
    setSpotifyError(null);
    setSpotifyAuthNotice(null);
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
    setSpotifySearchResult(EMPTY_SPOTIFY_SEARCH);
    setSpotifyDetailView(null);
    setSpotifyQuery('');
    setSpotifyError(null);
  };

  const handleOpenSpotifyAlbum = async (album: SpotifyAlbumItem) => {
    setSpotifyError(null);
    setSpotifyDetailView({
      kind: 'album',
      title: album.name,
      subtitle: `Album • ${album.artist}${album.releaseYear ? ` • ${album.releaseYear}` : ''}`,
      coverUrl: album.coverUrl,
      tracks: [],
      loading: true,
    });
    try {
      const tracks = await spotifyPlayer.getAlbumTracks(album);
      setSpotifyDetailView((prev) =>
        prev ? { ...prev, tracks, loading: false } : null
      );
    } catch (err) {
      setSpotifyError(
        err instanceof Error ? err.message : 'Không thể tải album.'
      );
      setSpotifyDetailView(null);
    }
  };

  const handleOpenSpotifyArtist = async (artist: SpotifyArtistItem) => {
    setSpotifyError(null);
    setSpotifyDetailView({
      kind: 'artist',
      title: artist.name,
      subtitle: 'Bài hát nổi bật trên Spotify',
      coverUrl: artist.coverUrl,
      tracks: [],
      loading: true,
    });
    try {
      const tracks = await spotifyPlayer.getArtistTopTracks(artist.id);
      setSpotifyDetailView((prev) =>
        prev ? { ...prev, tracks, loading: false } : null
      );
    } catch (err) {
      setSpotifyError(
        err instanceof Error ? err.message : 'Không thể tải bài hát nghệ sĩ.'
      );
      setSpotifyDetailView(null);
    }
  };

  const handleOpenSpotifyPlaylist = async (playlist: SpotifyPlaylistItem) => {
    setSpotifyError(null);
    setSpotifyDetailView({
      kind: 'playlist',
      title: playlist.name,
      subtitle: `Playlist • ${playlist.owner}`,
      coverUrl: playlist.coverUrl,
      tracks: [],
      loading: true,
    });
    try {
      const tracks = await spotifyPlayer.getPlaylistTracks(playlist.id);
      setSpotifyDetailView((prev) =>
        prev ? { ...prev, tracks, loading: false } : null
      );
    } catch (err) {
      setSpotifyError(
        err instanceof Error ? err.message : 'Không thể tải playlist.'
      );
      setSpotifyDetailView(null);
    }
  };

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-20 flex touch-auto items-center justify-center bg-black/60 p-3 backdrop-blur-sm sm:p-4"
      onClick={() => {
        setPickerTrack(null);
        setActionMenuTrack(null);
        setConfirmDeletePlaylist(null);
        setVinylModalOpen(false);
      }}
    >
      <div
        className="relative flex h-[680px] max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-amber-200/20 bg-gradient-to-b from-[#251c16]/95 via-[#1c1512]/95 to-[#17110e]/97 shadow-[inset_0_1px_0_rgba(253,230,138,0.14),0_28px_72px_rgba(0,0,0,0.68)] backdrop-blur-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex min-h-0 flex-1 flex-col p-3.5 sm:p-6">
        {/* Header */}
        <div className="mb-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Disc3 className="h-5 w-5 shrink-0 text-amber-400" />
              <h2 className="text-base font-semibold text-amber-50">
                Chọn đĩa than
              </h2>
            </div>
            <button
              onClick={() => {
                setPickerTrack(null);
                setActionMenuTrack(null);
                setConfirmDeletePlaylist(null);
                setVinylModalOpen(false);
              }}
              className="cursor-pointer rounded-xl p-1.5 text-amber-100/60 transition hover:bg-white/10 hover:text-amber-50"
              title="Đóng"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-1 whitespace-nowrap text-[clamp(9.5px,2.75vw,12px)] text-amber-100/65">
            Tìm nhạc thực tế, kết nối Spotify hoặc phát từ Playlist của bạn
          </p>
        </div>

        {/* 4 Tabs: Tìm nhạc | Spotify | Playlist | Lịch sử (Unified Cozy Walnut & Warm Amber) */}
        <div className="mb-4 grid grid-cols-4 gap-1 rounded-2xl border border-amber-200/10 bg-black/35 p-1 sm:gap-1.5">
          <button
            onClick={() => setActiveTab('public')}
            className={`flex cursor-pointer items-center justify-center gap-1 rounded-xl border px-1 py-2 text-[clamp(10px,2.8vw,12px)] font-semibold whitespace-nowrap transition sm:gap-1.5 ${
              activeTab === 'public'
                ? 'border-amber-300/30 bg-amber-400/20 text-amber-100 shadow-[inset_0_1px_0_rgba(253,230,138,0.2)]'
                : 'border-transparent text-amber-100/60 hover:bg-white/5 hover:text-amber-50'
            }`}
          >
            <Globe className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" />
            <span>Tìm nhạc</span>
          </button>
          <button
            onClick={() => setActiveTab('spotify')}
            className={`flex cursor-pointer items-center justify-center gap-1 rounded-xl border px-1 py-2 text-[clamp(10px,2.8vw,12px)] font-semibold whitespace-nowrap transition sm:gap-1.5 ${
              activeTab === 'spotify'
                ? 'border-amber-300/30 bg-amber-400/20 text-amber-100 shadow-[inset_0_1px_0_rgba(253,230,138,0.2)]'
                : 'border-transparent text-amber-100/60 hover:bg-white/5 hover:text-amber-50'
            }`}
          >
            <SpotifyIcon
              className={`h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5 ${
                activeTab === 'spotify' ? 'text-emerald-400' : 'text-emerald-400/75'
              }`}
            />
            <span>Spotify</span>
          </button>
          <button
            onClick={() => setActiveTab('playlist')}
            className={`flex cursor-pointer items-center justify-center gap-1 rounded-xl border px-1 py-2 text-[clamp(10px,2.8vw,12px)] font-semibold whitespace-nowrap transition sm:gap-1.5 ${
              activeTab === 'playlist'
                ? 'border-amber-300/30 bg-amber-400/20 text-amber-100 shadow-[inset_0_1px_0_rgba(253,230,138,0.2)]'
                : 'border-transparent text-amber-100/60 hover:bg-white/5 hover:text-amber-50'
            }`}
          >
            <ListMusic className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" />
            <span>Playlist</span>
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`flex cursor-pointer items-center justify-center gap-1 rounded-xl border px-1 py-2 text-[clamp(10px,2.8vw,12px)] font-semibold whitespace-nowrap transition sm:gap-1.5 ${
              activeTab === 'history'
                ? 'border-amber-300/30 bg-amber-400/20 text-amber-100 shadow-[inset_0_1px_0_rgba(253,230,138,0.2)]'
                : 'border-transparent text-amber-100/60 hover:bg-white/5 hover:text-amber-50'
            }`}
          >
            <History className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" />
            <span>Lịch sử</span>
          </button>
        </div>

        {/* Tab 1: Free Public Music Search */}
        {activeTab === 'public' && (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="relative mb-2.5">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-amber-100/45" />
              <input
                type="text"
                value={publicQuery}
                onChange={(e) => setPublicQuery(e.target.value)}
                placeholder="Tìm tên bài hát hoặc dán link YouTube..."
                className="h-9 w-full rounded-xl border border-amber-100/15 bg-black/35 pr-9 pl-9 text-xs text-amber-50 placeholder:text-[clamp(11px,3vw,12px)] placeholder:text-amber-100/40 focus:border-amber-400/50 focus:outline-none"
              />
              {publicQuery && (
                <button
                  type="button"
                  onClick={() => setPublicQuery('')}
                  title="Xóa từ khóa"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded-full p-1 text-amber-100/50 transition hover:bg-white/10 hover:text-amber-50"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Quick suggestion chips + YouTube API Key status */}
            <div className="mb-3 flex flex-nowrap items-center justify-between gap-1 sm:gap-2">
              <div className="flex min-w-0 flex-nowrap items-center gap-1 sm:gap-1.5">
                {QUICK_SUGGESTIONS.map((chip) => (
                  <button
                    key={chip}
                    onClick={() => setPublicQuery(chip)}
                    className="cursor-pointer rounded-full border border-amber-200/15 bg-white/5 px-2 py-1 text-[clamp(9.5px,2.5vw,11px)] whitespace-nowrap text-amber-100/75 transition hover:border-amber-300/40 hover:bg-amber-500/15 hover:text-amber-50 sm:px-2.5"
                  >
                    {chip}
                  </button>
                ))}
              </div>
              <button
                onClick={() => setShowYtKeyBox((v) => !v)}
                className={`flex shrink-0 cursor-pointer items-center gap-1 rounded-full px-2 py-1 text-[clamp(9.5px,2.5vw,11px)] whitespace-nowrap transition sm:px-2.5 ${
                  hasYtKey
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-amber-500/15 text-amber-200/80 hover:bg-amber-500/25'
                }`}
                title="Cấu hình YouTube API Key để search & phát full bài"
              >
                <KeyRound className="h-2.5 w-2.5 shrink-0 sm:h-3 sm:w-3" />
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
              {!publicQuery.trim() ? (
                youtubeRecentSearches.length > 0 ? (
                  <div className="rounded-2xl border border-amber-100/10 bg-black/25 p-3">
                    <p className="mb-2.5 px-1 text-xs font-bold text-amber-50">
                      Tìm kiếm gần đây
                    </p>
                    <div className="space-y-1">
                      {youtubeRecentSearches.map((track) => {
                        const isCurrent = mountedTrackId === track.id;
                        const isYoutube = track.source === 'youtube';
                        return (
                          <div
                            key={track.id}
                            className={`group flex w-full items-center gap-2 rounded-xl px-2 py-1.5 transition ${
                              isCurrent
                                ? 'bg-amber-500/15'
                                : 'hover:bg-white/10'
                            }`}
                          >
                            <button
                              onClick={() =>
                                handleSelectTrack(track, youtubeRecentSearches)
                              }
                              className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                            >
                              {track.coverUrl ? (
                                <img
                                  src={track.coverUrl}
                                  alt={track.title}
                                  className="h-11 w-11 shrink-0 rounded-md object-cover shadow"
                                />
                              ) : (
                                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-black/40">
                                  <Disc3 className="h-5 w-5 text-amber-300" />
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                <p
                                  className={`truncate text-xs font-semibold ${
                                    isCurrent
                                      ? 'text-amber-300'
                                      : 'text-amber-50'
                                  }`}
                                >
                                  {track.title}
                                </p>
                                <p className="truncate text-[11px] text-amber-100/60">
                                  {isYoutube ? 'YouTube' : 'Nhạc'} •{' '}
                                  {track.artist}
                                </p>
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setActionMenuTrack({
                                  track,
                                  sourceTab: 'youtube_recent',
                                })
                              }
                              title="Tuỳ chọn"
                              className="shrink-0 cursor-pointer rounded-xl p-2 text-amber-100/60 transition hover:bg-white/10 hover:text-amber-50"
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                    <div className="mt-3 pt-1">
                      <button
                        type="button"
                        onClick={clearYoutubeRecentSearches}
                        className="cursor-pointer rounded-full border border-amber-100/25 px-4 py-1.5 text-xs font-semibold text-amber-50 transition hover:border-amber-100/55 hover:bg-white/10"
                      >
                        Xóa tìm kiếm gần đây
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex h-36 items-center justify-center text-center text-xs text-amber-100/45">
                    Nhập tên bài hát, chọn gợi ý, hoặc dán thẳng link YouTube.
                  </div>
                )
              ) : (
                publicResults.length === 0 &&
                !isPublicSearching && (
                  <div className="flex h-36 items-center justify-center text-center text-xs text-amber-100/45">
                    Không tìm thấy bài hát phù hợp.
                  </div>
                )
              )}

              {publicQuery.trim() &&
                publicResults.map((track) => {
                const isCurrent = mountedTrackId === track.id;
                const isYoutube = track.source === 'youtube';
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

                    <button
                      type="button"
                      onClick={() =>
                        setActionMenuTrack({ track, sourceTab: 'public' })
                      }
                      title="Tuỳ chọn"
                      className="shrink-0 cursor-pointer rounded-xl p-2 text-amber-100/60 transition hover:bg-white/10 hover:text-amber-50"
                    >
                      <MoreHorizontal className="h-4 w-4" />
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
            <div className="mb-3 flex items-stretch gap-2">
              <input
                type="text"
                value={newPlaylistName}
                onChange={(e) => setNewPlaylistName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCreatePlaylist();
                }}
                placeholder="Đặt tên playlist mới..."
                className="h-9 min-w-0 flex-1 rounded-xl border border-amber-100/15 bg-black/35 px-3 text-xs text-amber-50 placeholder:text-amber-100/40 focus:border-amber-400/55 focus:outline-none"
              />
              <button
                onClick={handleCreatePlaylist}
                className="flex h-9 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-xl bg-amber-400 px-3.5 text-xs font-semibold text-[#1c1410] shadow transition hover:bg-amber-300"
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
                            ? 'bg-amber-400/20 text-amber-100'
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
                          <Check className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex min-h-[240px] flex-1 gap-3 overflow-hidden">
              {/* Left Vertical Scrollable Playlist Sidebar (scales cleanly to dozens of playlists) */}
              <div className="hidden w-48 shrink-0 flex-col gap-1 overflow-y-auto rounded-2xl border border-amber-100/10 bg-black/25 p-1.5 sm:flex">
                {userPlaylists.map((pl) => {
                  const isSelected = pl.id === selectedPlaylist?.id;
                  const isFav = pl.id === FAVORITE_PLAYLIST_ID;
                  return (
                    <button
                      key={pl.id}
                      onClick={() => setSelectedPlaylistId(pl.id)}
                      title={pl.name}
                      className={`flex w-full cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs font-medium transition ${
                        isSelected
                          ? 'border-amber-300/25 bg-amber-400/20 text-amber-100'
                          : 'border-transparent text-amber-100/70 hover:bg-white/10 hover:text-amber-50'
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
                      {editingPlaylistId === selectedPlaylist.id ? (
                        <div className="flex min-w-0 flex-1 items-center gap-1.5">
                          <input
                            type="text"
                            value={editingPlaylistName}
                            onChange={(e) => setEditingPlaylistName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveRenamePlaylist();
                              if (e.key === 'Escape') handleCancelRenamePlaylist();
                            }}
                            autoFocus
                            className="min-w-0 flex-1 rounded-lg border border-amber-300/40 bg-black/45 px-2.5 py-1 text-base text-amber-50 focus:border-amber-400 focus:outline-none sm:text-xs"
                          />
                          <button
                            onClick={handleSaveRenamePlaylist}
                            title="Lưu tên playlist"
                            className="cursor-pointer rounded-lg bg-emerald-500/25 p-1.5 text-emerald-200 transition hover:bg-emerald-500/40"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={handleCancelRenamePlaylist}
                            title="Huỷ"
                            className="cursor-pointer rounded-lg p-1.5 text-amber-100/55 transition hover:bg-white/10 hover:text-amber-50"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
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
                                className="flex cursor-pointer items-center gap-1 rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-semibold text-[#1c1410] shadow transition hover:bg-amber-300"
                              >
                                <Play className="h-3.5 w-3.5 fill-current" />
                                Phát tất cả
                              </button>
                            )}
                            {selectedPlaylist.id !== FAVORITE_PLAYLIST_ID && (
                              <>
                                <button
                                  onClick={() =>
                                    handleStartRenamePlaylist(
                                      selectedPlaylist.id,
                                      selectedPlaylist.name
                                    )
                                  }
                                  title="Đổi tên playlist"
                                  className="cursor-pointer rounded-xl p-1.5 text-amber-100/45 transition hover:bg-amber-500/20 hover:text-amber-200"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={() =>
                                    setConfirmDeletePlaylist({
                                      id: selectedPlaylist.id,
                                      name: selectedPlaylist.name,
                                      trackCount: selectedPlaylist.tracks.length,
                                    })
                                  }
                                  title="Xoá playlist này"
                                  className="cursor-pointer rounded-xl p-1.5 text-amber-100/45 transition hover:bg-rose-500/20 hover:text-rose-300"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </>
                      )}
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
                {spotifyAuthNotice && (
                  <div className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2.5 text-xs leading-relaxed text-rose-200">
                    {spotifyAuthNotice}
                  </div>
                )}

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

                <div className="relative mb-2.5">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-amber-100/45" />
                  <input
                    type="text"
                    value={spotifyQuery}
                    onChange={(e) => setSpotifyQuery(e.target.value)}
                    placeholder="Tìm bài hát, album, nghệ sĩ, playlist trên Spotify..."
                    className="h-9 w-full rounded-xl border border-amber-100/15 bg-black/35 pr-9 pl-9 text-xs text-amber-50 placeholder:text-[clamp(10.5px,2.9vw,12px)] placeholder:text-amber-100/40 focus:border-amber-400/55 focus:outline-none"
                  />
                  {spotifyQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSpotifyQuery('');
                        setSpotifyDetailView(null);
                      }}
                      title="Xóa từ khóa"
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded-full p-1 text-amber-100/50 transition hover:bg-white/10 hover:text-amber-50"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {/* Spotify Filter Chips (Tất cả | Bài hát | Album | Nghệ sĩ | Playlist) */}
                {spotifyQuery.trim() && !spotifyDetailView && (
                  <div className="mb-3 flex flex-nowrap items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:gap-1.5">
                    {SPOTIFY_FILTERS.map((f) => {
                      const active = spotifyFilter === f.id;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setSpotifyFilter(f.id)}
                          className={`shrink-0 cursor-pointer rounded-full px-3 py-1 text-[11px] font-semibold whitespace-nowrap transition ${
                            active
                              ? 'bg-amber-400 text-[#1c1410] shadow'
                              : 'border border-amber-200/15 bg-white/5 text-amber-100/80 hover:border-amber-300/35 hover:bg-amber-400/10 hover:text-amber-50'
                          }`}
                        >
                          {f.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {spotifyError && (
                  <p className="mb-2 text-xs text-rose-300">{spotifyError}</p>
                )}

                <div className="min-h-[180px] flex-1 space-y-3 overflow-y-auto pr-1">
                  {!spotifyQuery.trim() ? (
                    spotifyRecentSearches.length > 0 ? (
                      <div className="rounded-2xl border border-amber-100/10 bg-black/25 p-3">
                        <p className="mb-2.5 px-1 text-xs font-bold text-amber-50">
                          Tìm kiếm gần đây
                        </p>
                        <div className="space-y-1">
                          {spotifyRecentSearches.map((track) => {
                            const isCurrent = mountedTrackId === track.id;
                            return (
                              <div
                                key={track.id}
                                className={`group flex w-full items-center gap-2 rounded-xl px-2 py-1.5 transition ${
                                  isCurrent
                                    ? 'bg-emerald-500/15'
                                    : 'hover:bg-white/10'
                                }`}
                              >
                                <button
                                  onClick={() =>
                                    handleSelectTrack(track, spotifyRecentSearches)
                                  }
                                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                                >
                                  {track.coverUrl ? (
                                    <img
                                      src={track.coverUrl}
                                      alt={track.title}
                                      className="h-11 w-11 shrink-0 rounded-md object-cover shadow"
                                    />
                                  ) : (
                                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-black/40">
                                      <Disc3 className="h-5 w-5 text-amber-300" />
                                    </div>
                                  )}
                                  <div className="min-w-0 flex-1">
                                    <p
                                      className={`truncate text-xs font-semibold ${
                                        isCurrent
                                          ? 'text-emerald-300'
                                          : 'text-amber-50'
                                      }`}
                                    >
                                      {track.title}
                                    </p>
                                    <p className="truncate text-[11px] text-amber-100/60">
                                      Bài hát • {track.artist}
                                    </p>
                                  </div>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActionMenuTrack({
                                      track,
                                      sourceTab: 'spotify_recent',
                                    })
                                  }
                                  title="Tuỳ chọn"
                                  className="shrink-0 cursor-pointer rounded-xl p-2 text-amber-100/60 transition hover:bg-white/10 hover:text-amber-50"
                                >
                                  <MoreHorizontal className="h-4 w-4" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                        <div className="mt-3 pt-1">
                          <button
                            type="button"
                            onClick={clearSpotifyRecentSearches}
                            className="cursor-pointer rounded-full border border-amber-100/25 px-4 py-1.5 text-xs font-semibold text-amber-50 transition hover:border-amber-100/55 hover:bg-white/10"
                          >
                            Xóa tìm kiếm gần đây
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex h-36 items-center justify-center text-center text-xs text-amber-100/45">
                        Nhập tên bài hát, album, nghệ sĩ hoặc playlist để tìm trên Spotify.
                      </div>
                    )
                  ) : spotifyDetailView ? (
                    /* Detail View for clicked Album / Artist / Playlist */
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-300/20 bg-amber-400/10 p-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => setSpotifyDetailView(null)}
                            title="Quay lại kết quả tìm kiếm"
                            className="shrink-0 cursor-pointer rounded-xl bg-white/10 p-2 text-amber-100 transition hover:bg-white/20"
                          >
                            <ArrowLeft className="h-4 w-4" />
                          </button>
                          {spotifyDetailView.coverUrl ? (
                            <img
                              src={spotifyDetailView.coverUrl}
                              alt={spotifyDetailView.title}
                              className={`h-11 w-11 shrink-0 object-cover shadow ${
                                spotifyDetailView.kind === 'artist'
                                  ? 'rounded-full'
                                  : 'rounded-xl'
                              }`}
                            />
                          ) : (
                            <div
                              className={`flex h-11 w-11 shrink-0 items-center justify-center bg-black/40 ${
                                spotifyDetailView.kind === 'artist'
                                  ? 'rounded-full'
                                  : 'rounded-xl'
                              }`}
                            >
                              {spotifyDetailView.kind === 'artist' ? (
                                <User className="h-5 w-5 text-emerald-300" />
                              ) : (
                                <Disc3 className="h-5 w-5 text-emerald-300" />
                              )}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-amber-50">
                              {spotifyDetailView.title}
                            </p>
                            <p className="truncate text-[11px] text-amber-100/65">
                              {spotifyDetailView.subtitle}
                            </p>
                          </div>
                        </div>
                        {!spotifyDetailView.loading &&
                          spotifyDetailView.tracks.length > 0 && (
                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                disabled={spotifyDetailView.saved}
                                onClick={() => {
                                  const newId = importUserPlaylist(
                                    spotifyDetailView.title,
                                    spotifyDetailView.tracks
                                  );
                                  setSelectedPlaylistId(newId);
                                  setSpotifyDetailView((prev) =>
                                    prev ? { ...prev, saved: true } : null
                                  );
                                }}
                                title="Lưu toàn bộ vào tab Playlist của bạn"
                                className={`flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                                  spotifyDetailView.saved
                                    ? 'cursor-default bg-emerald-500/20 text-emerald-300'
                                    : 'cursor-pointer border border-amber-200/25 bg-white/10 text-amber-50 hover:bg-white/20'
                                }`}
                              >
                                {spotifyDetailView.saved ? (
                                  <>
                                    <Check className="h-3.5 w-3.5" />
                                    Đã lưu
                                  </>
                                ) : (
                                  <>
                                    <Plus className="h-3.5 w-3.5" />
                                    Lưu Playlist
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleSelectTrack(
                                    spotifyDetailView.tracks[0],
                                    spotifyDetailView.tracks
                                  )
                                }
                                className="flex shrink-0 cursor-pointer items-center gap-1 rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-semibold text-[#1c1410] shadow transition hover:bg-amber-300"
                              >
                                <Play className="h-3.5 w-3.5 fill-current" />
                                Phát tất cả
                              </button>
                            </div>
                          )}
                      </div>

                      {spotifyDetailView.loading ? (
                        <div className="flex h-32 items-center justify-center text-xs text-amber-100/55">
                          Đang tải danh sách bài hát...
                        </div>
                      ) : spotifyDetailView.tracks.length === 0 ? (
                        <div className="flex h-32 items-center justify-center text-xs text-amber-100/45">
                          Không có bài hát khả dụng trong mục này.
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {spotifyDetailView.tracks.map((track, idx) => {
                            const isCurrent = mountedTrackId === track.id;
                            return (
                              <div
                                key={`${track.id}-${idx}`}
                                className={`flex w-full items-center gap-2 rounded-2xl border p-2.5 transition ${
                                  isCurrent
                                    ? 'border-emerald-400/50 bg-emerald-500/15'
                                    : 'border-amber-100/10 bg-white/5 hover:border-emerald-300/35 hover:bg-emerald-500/10'
                                }`}
                              >
                                <button
                                  onClick={() =>
                                    handleSelectTrack(
                                      track,
                                      spotifyDetailView.tracks
                                    )
                                  }
                                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                                >
                                  <span className="w-5 shrink-0 text-center text-[11px] font-medium text-amber-100/45">
                                    {idx + 1}
                                  </span>
                                  {track.coverUrl ? (
                                    <img
                                      src={track.coverUrl}
                                      alt={track.title}
                                      className="h-10 w-10 shrink-0 rounded-lg object-cover shadow"
                                    />
                                  ) : (
                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-black/40">
                                      <Disc3 className="h-4 w-4 text-amber-300" />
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
                                  type="button"
                                  onClick={() =>
                                    setActionMenuTrack({
                                      track,
                                      sourceTab: 'spotify',
                                    })
                                  }
                                  title="Tuỳ chọn"
                                  className="shrink-0 cursor-pointer rounded-xl p-2 text-amber-100/60 transition hover:bg-white/10 hover:text-amber-50"
                                >
                                  <MoreHorizontal className="h-4 w-4" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ) : (
                    (() => {
                      const { tracks, albums, artists, playlists } =
                        spotifySearchResult;
                      const totalCount =
                        tracks.length +
                        albums.length +
                        artists.length +
                        playlists.length;

                      if (totalCount === 0 && !isSpotifySearching) {
                        return (
                          <div className="flex h-36 items-center justify-center text-center text-xs text-amber-100/45">
                            Không tìm thấy kết quả phù hợp trên Spotify.
                          </div>
                        );
                      }

                      return (
                        <div className="space-y-4">
                          {/* Tracks Section */}
                          {tracks.length > 0 && (
                            <div className="space-y-2">
                              {spotifyFilter === 'all' && (
                                <p className="px-1 text-xs font-bold text-amber-50">
                                  Bài hát
                                </p>
                              )}
                              {tracks.map((track) => {
                                const isCurrent = mountedTrackId === track.id;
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
                                      onClick={() =>
                                        handleSelectTrack(track, tracks)
                                      }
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
                                      type="button"
                                      onClick={() =>
                                        setActionMenuTrack({
                                          track,
                                          sourceTab: 'spotify',
                                        })
                                      }
                                      title="Tuỳ chọn"
                                      className="shrink-0 cursor-pointer rounded-xl p-2 text-amber-100/60 transition hover:bg-white/10 hover:text-amber-50"
                                    >
                                      <MoreHorizontal className="h-4 w-4" />
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {/* Artists Section */}
                          {artists.length > 0 && (
                            <div className="space-y-2">
                              {spotifyFilter === 'all' && (
                                <p className="px-1 text-xs font-bold text-amber-50">
                                  Nghệ sĩ
                                </p>
                              )}
                              {artists.map((artist) => (
                                <button
                                  key={artist.id}
                                  type="button"
                                  onClick={() =>
                                    void handleOpenSpotifyArtist(artist)
                                  }
                                  className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-amber-100/10 bg-white/5 p-2.5 text-left transition hover:border-emerald-300/35 hover:bg-emerald-500/10"
                                >
                                  <div className="flex min-w-0 items-center gap-3">
                                    {artist.coverUrl ? (
                                      <img
                                        src={artist.coverUrl}
                                        alt={artist.name}
                                        className="h-11 w-11 shrink-0 rounded-full object-cover shadow"
                                      />
                                    ) : (
                                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/40">
                                        <User className="h-5 w-5 text-emerald-300" />
                                      </div>
                                    )}
                                    <div className="min-w-0">
                                      <p className="truncate text-xs font-semibold text-amber-50">
                                        {artist.name}
                                      </p>
                                      <p className="truncate text-[11px] text-amber-100/60">
                                        Nghệ sĩ
                                      </p>
                                    </div>
                                  </div>
                                  <ChevronRight className="h-4 w-4 shrink-0 text-amber-100/45" />
                                </button>
                              ))}
                            </div>
                          )}

                          {/* Albums Section */}
                          {albums.length > 0 && (
                            <div className="space-y-2">
                              {spotifyFilter === 'all' && (
                                <p className="px-1 text-xs font-bold text-amber-50">
                                  Album
                                </p>
                              )}
                              {albums.map((album) => (
                                <button
                                  key={album.id}
                                  type="button"
                                  onClick={() =>
                                    void handleOpenSpotifyAlbum(album)
                                  }
                                  className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-amber-100/10 bg-white/5 p-2.5 text-left transition hover:border-emerald-300/35 hover:bg-emerald-500/10"
                                >
                                  <div className="flex min-w-0 items-center gap-3">
                                    {album.coverUrl ? (
                                      <img
                                        src={album.coverUrl}
                                        alt={album.name}
                                        className="h-11 w-11 shrink-0 rounded-xl object-cover shadow"
                                      />
                                    ) : (
                                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-black/40">
                                        <Disc3 className="h-5 w-5 text-emerald-300" />
                                      </div>
                                    )}
                                    <div className="min-w-0">
                                      <p className="truncate text-xs font-semibold text-amber-50">
                                        {album.name}
                                      </p>
                                      <p className="truncate text-[11px] text-amber-100/60">
                                        Album • {album.artist}
                                        {album.releaseYear
                                          ? ` • ${album.releaseYear}`
                                          : ''}
                                      </p>
                                    </div>
                                  </div>
                                  <ChevronRight className="h-4 w-4 shrink-0 text-amber-100/45" />
                                </button>
                              ))}
                            </div>
                          )}

                          {/* Playlists Section */}
                          {playlists.length > 0 && (
                            <div className="space-y-2">
                              {spotifyFilter === 'all' && (
                                <p className="px-1 text-xs font-bold text-amber-50">
                                  Playlist
                                </p>
                              )}
                              {playlists.map((pl) => (
                                <button
                                  key={pl.id}
                                  type="button"
                                  onClick={() =>
                                    void handleOpenSpotifyPlaylist(pl)
                                  }
                                  className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-amber-100/10 bg-white/5 p-2.5 text-left transition hover:border-emerald-300/35 hover:bg-emerald-500/10"
                                >
                                  <div className="flex min-w-0 items-center gap-3">
                                    {pl.coverUrl ? (
                                      <img
                                        src={pl.coverUrl}
                                        alt={pl.name}
                                        className="h-11 w-11 shrink-0 rounded-xl object-cover shadow"
                                      />
                                    ) : (
                                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-black/40">
                                        <ListMusic className="h-5 w-5 text-emerald-300" />
                                      </div>
                                    )}
                                    <div className="min-w-0">
                                      <p className="truncate text-xs font-semibold text-amber-50">
                                        {pl.name}
                                      </p>
                                      <p className="truncate text-[11px] text-amber-100/60">
                                        Playlist • {pl.owner}
                                        {pl.totalTracks
                                          ? ` • ${pl.totalTracks} bài`
                                          : ''}
                                      </p>
                                    </div>
                                  </div>
                                  <ChevronRight className="h-4 w-4 shrink-0 text-amber-100/45" />
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })()
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* Tab 4: Listening History (YouTube + Spotify + all played tracks) */}
        {activeTab === 'history' && (
          <div className="flex min-h-0 flex-1 flex-col">
            {listeningHistory.length > 0 && (
              <div className="mb-3 flex items-center justify-between gap-2 rounded-xl bg-black/25 px-3.5 py-2 text-xs">
                <span className="text-amber-100/75">
                  Đã nghe{' '}
                  <strong className="text-amber-50">
                    {listeningHistory.length}
                  </strong>{' '}
                  bài hát gần đây
                </span>
                <button
                  type="button"
                  onClick={clearListeningHistory}
                  className="cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-medium text-amber-100/60 transition hover:bg-white/10 hover:text-rose-300"
                >
                  Xoá lịch sử
                </button>
              </div>
            )}

            <div className="min-h-[180px] flex-1 space-y-2 overflow-y-auto pr-1">
              {listeningHistory.length === 0 ? (
                <div className="flex h-44 flex-col items-center justify-center gap-2 text-center text-xs text-amber-100/45">
                  <History className="h-6 w-6 text-amber-100/30" />
                  <p>Chưa có bài hát nào trong lịch sử.</p>
                  <p className="text-[11px]">
                    Các bài hát bạn nghe từ YouTube hoặc Spotify sẽ tự động lưu tại đây.
                  </p>
                </div>
              ) : (
                listeningHistory.map((track) => {
                  const isCurrent = mountedTrackId === track.id;
                  const isSpotify = track.source === 'spotify';
                  const isYoutube = track.source === 'youtube';
                  return (
                    <div
                      key={track.id}
                      className={`flex w-full items-center gap-2 rounded-2xl border p-2.5 transition ${
                        isCurrent
                          ? 'border-amber-400/50 bg-amber-400/15'
                          : 'border-amber-100/10 bg-white/5 hover:border-amber-300/35 hover:bg-amber-400/10'
                      }`}
                    >
                      <button
                        onClick={() => handleSelectTrack(track, listeningHistory)}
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
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-xs font-semibold text-amber-50">
                              {track.title}
                            </p>
                            {isSpotify ? (
                              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                                <SpotifyIcon className="h-2.5 w-2.5" />
                                Spotify
                              </span>
                            ) : isYoutube ? (
                              <span className="shrink-0 rounded-full bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-medium text-rose-300">
                                YouTube
                              </span>
                            ) : (
                              <span className="shrink-0 rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-medium text-amber-200">
                                Nhạc
                              </span>
                            )}
                          </div>
                          <p className="truncate text-[11px] text-amber-100/65">
                            {track.artist}
                            {track.durationMs
                              ? ` • ${formatDuration(track.durationMs)}`
                              : ''}
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setActionMenuTrack({ track, sourceTab: 'history' })
                        }
                        title="Tuỳ chọn"
                        className="shrink-0 cursor-pointer rounded-xl p-2 text-amber-100/60 transition hover:bg-white/10 hover:text-amber-50"
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* End main modal content wrapper */}
        </div>

        {/* Docked Full-Width Now Playing Bar inside bottom of modal */}
        {Boolean(mountedTrackId || heldTrackId) && (
          <NowPlayingBar
            embedded
            lyricsOpen={lyricsOpen}
            onToggleLyrics={onToggleLyrics}
          />
        )}

        {/* Inline Overlay Sheet: Track More Actions (⋯) */}
        {actionMenuTrack && !pickerTrack && (
          <div
            className="absolute inset-0 z-10 flex items-center justify-center rounded-3xl p-5 backdrop-blur-[2px]"
            onClick={() => setActionMenuTrack(null)}
          >
            <div
              className="flex w-full max-w-xs flex-col rounded-2xl border border-amber-200/30 bg-[#2a1f19] p-3.5 shadow-[0_16px_48px_rgba(0,0,0,0.65)]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-3 flex items-center justify-between gap-2 border-b border-amber-100/10 pb-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  {actionMenuTrack.track.coverUrl ? (
                    <img
                      src={actionMenuTrack.track.coverUrl}
                      alt={actionMenuTrack.track.title}
                      className="h-9 w-9 shrink-0 rounded-lg object-cover shadow"
                    />
                  ) : (
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-black/40">
                      <Disc3 className="h-4 w-4 text-amber-300" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-amber-50">
                      {actionMenuTrack.track.title}
                    </p>
                    <p className="truncate text-[11px] text-amber-100/60">
                      {actionMenuTrack.track.artist}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActionMenuTrack(null)}
                  className="shrink-0 cursor-pointer rounded-lg p-1 text-amber-100/60 hover:bg-white/10 hover:text-amber-50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-1">
                {(() => {
                  const favorited = isTrackFavorited(actionMenuTrack.track.id);
                  const inCustomPl = isTrackInCustomPlaylist(
                    actionMenuTrack.track.id
                  );
                  return (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          toggleFavoriteTrack(actionMenuTrack.track);
                          setActionMenuTrack(null);
                        }}
                        className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium text-amber-50 transition hover:bg-white/10"
                      >
                        <Heart
                          className={`h-4 w-4 shrink-0 ${
                            favorited
                              ? 'fill-current text-rose-400'
                              : 'text-amber-100/70'
                          }`}
                        />
                        <span>
                          {favorited
                            ? 'Bỏ khỏi My Favorite'
                            : 'Thêm vào My Favorite'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setPickerTrack(actionMenuTrack.track);
                        }}
                        className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium text-amber-50 transition hover:bg-white/10"
                      >
                        <Plus
                          className={`h-4 w-4 shrink-0 ${
                            inCustomPl ? 'text-amber-300' : 'text-amber-100/70'
                          }`}
                        />
                        <span>Thêm vào Playlist</span>
                      </button>

                      {actionMenuTrack.sourceTab === 'history' && (
                        <button
                          type="button"
                          onClick={() => {
                            removeFromListeningHistory(actionMenuTrack.track.id);
                            setActionMenuTrack(null);
                          }}
                          className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium text-rose-300 transition hover:bg-rose-500/15"
                        >
                          <Trash2 className="h-4 w-4 shrink-0" />
                          <span>Xoá khỏi lịch sử</span>
                        </button>
                      )}

                      {(actionMenuTrack.sourceTab === 'youtube_recent' ||
                        actionMenuTrack.sourceTab === 'spotify_recent') && (
                        <button
                          type="button"
                          onClick={() => {
                            if (actionMenuTrack.sourceTab === 'youtube_recent') {
                              removeYoutubeRecentSearch(actionMenuTrack.track.id);
                            } else {
                              removeSpotifyRecentSearch(actionMenuTrack.track.id);
                            }
                            setActionMenuTrack(null);
                          }}
                          className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium text-rose-300 transition hover:bg-rose-500/15"
                        >
                          <Trash2 className="h-4 w-4 shrink-0" />
                          <span>Xoá khỏi tìm kiếm gần đây</span>
                        </button>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>
          </div>
        )}

        {/* Inline Overlay Sheet: Tick playlists to add/remove a song */}
        {pickerTrack && (
          <div
            className="absolute inset-0 z-10 flex items-center justify-center rounded-3xl p-5 backdrop-blur-[2px]"
            onClick={() => setPickerTrack(null)}
          >
            <div
              className="flex w-full max-w-sm flex-col rounded-2xl border border-amber-200/30 bg-[#2a1f19] p-4 shadow-[0_16px_48px_rgba(0,0,0,0.65)]"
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
              <div className="mb-3 flex items-stretch gap-2 border-b border-amber-100/10 pb-3">
                <input
                  type="text"
                  value={quickNewPlaylistName}
                  onChange={(e) => setQuickNewPlaylistName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleQuickCreateAndAdd();
                  }}
                  placeholder="Tên playlist mới..."
                  className="h-9 min-w-0 flex-1 rounded-xl border border-amber-100/15 bg-black/35 px-3 text-xs text-amber-50 placeholder:text-amber-100/35 focus:border-rose-400/50 focus:outline-none"
                />
                <button
                  onClick={handleQuickCreateAndAdd}
                  className="h-9 shrink-0 cursor-pointer whitespace-nowrap rounded-xl bg-amber-400 px-3.5 text-xs font-semibold text-[#1c1410] shadow transition hover:bg-amber-300"
                >
                  Thêm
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

        {/* Inline Overlay Sheet: Confirm Delete Playlist */}
        {confirmDeletePlaylist && (
          <div
            className="absolute inset-0 z-10 flex items-center justify-center rounded-3xl p-5 backdrop-blur-[2px]"
            onClick={() => setConfirmDeletePlaylist(null)}
          >
            <div
              className="flex w-full max-w-sm flex-col rounded-2xl border border-amber-200/30 bg-[#2a1f19] p-4 shadow-[0_16px_48px_rgba(0,0,0,0.65)]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-2 flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-rose-500/20 text-rose-400">
                    <Trash2 className="h-4 w-4" />
                  </div>
                  <p className="text-sm font-semibold text-amber-50">
                    Xoá playlist?
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmDeletePlaylist(null)}
                  className="cursor-pointer rounded-lg p-1 text-amber-100/60 hover:bg-white/10 hover:text-amber-50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <p className="mb-4 text-xs leading-relaxed text-amber-100/75">
                Bạn có chắc muốn xoá playlist{' '}
                <strong className="text-amber-50">
                  &ldquo;{confirmDeletePlaylist.name}&rdquo;
                </strong>
                {confirmDeletePlaylist.trackCount > 0
                  ? ` (gồm ${confirmDeletePlaylist.trackCount} bài hát)`
                  : ''}
                ? Hành động này không thể hoàn tác.
              </p>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDeletePlaylist(null)}
                  className="cursor-pointer rounded-xl border border-amber-100/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-amber-100/80 transition hover:bg-white/10 hover:text-amber-50"
                >
                  Huỷ
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deleteUserPlaylist(confirmDeletePlaylist.id);
                    setConfirmDeletePlaylist(null);
                  }}
                  className="cursor-pointer rounded-xl bg-rose-500 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-rose-400"
                >
                  Xoá playlist
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
