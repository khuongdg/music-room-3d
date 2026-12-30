import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Disc3,
  Lamp,
  Lightbulb,
  LogOut,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import { useRoomStore } from '../../store/useRoomStore';
import { getTrackById } from '../../data/vinylTracks';
import type { CameraPreset } from '../../types/room';
import {
  isFirebaseConfigured,
  loginWithGoogle,
  logoutGoogle,
  saveUserCloudData,
  subscribeAuthState,
  subscribeUserCloudData,
} from '../../utils/firebaseSync';
import {
  exportSpotifySession,
  hasSpotifySession,
  importSpotifySession,
  logoutSpotify,
  subscribeSpotifySessionChange,
} from '../../utils/spotifyAuth';
import { spotifyPlayer } from '../../utils/spotifyPlayer';
import { VinylPickerModal } from './VinylPickerModal';
import { LyricsPanel } from './LyricsPanel';
import { NowPlayingBar } from './NowPlayingBar';
import { navigateApp } from '../../App';

function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

const CAMERA_BUTTONS: { id: CameraPreset; label: string }[] = [
  { id: 'overview', label: 'Toàn phòng' },
  { id: 'shelf', label: 'Kệ đĩa' },
  { id: 'turntable', label: 'Máy phát' },
  { id: 'sofa', label: 'Ghế Sofa' },
  { id: 'clock', label: 'Đồng hồ' },
];

export function HUD() {
  const cameraPreset = useRoomStore((s) => s.cameraPreset);
  const setCameraPreset = useRoomStore((s) => s.setCameraPreset);
  const lampOn = useRoomStore((s) => s.lampOn);
  const stringLightsOn = useRoomStore((s) => s.stringLightsOn);
  const wallLightOn = useRoomStore((s) => s.wallLightOn);
  const toggleLamp = useRoomStore((s) => s.toggleLamp);
  const toggleStringLights = useRoomStore((s) => s.toggleStringLights);
  const toggleWallLight = useRoomStore((s) => s.toggleWallLight);

  const heldTrackId = useRoomStore((s) => s.heldTrackId);
  const mountedTrackId = useRoomStore((s) => s.mountedTrackId);
  const customTracks = useRoomStore((s) => s.customTracks);
  const turntablePhase = useRoomStore((s) => s.turntablePhase);
  const isVinylModalOpen = useRoomStore((s) => s.isVinylModalOpen);
  const cloudUser = useRoomStore((s) => s.cloudUser);
  const isSyncingCloud = useRoomStore((s) => s.isSyncingCloud);
  const setCloudUser = useRoomStore((s) => s.setCloudUser);
  const setIsSyncingCloud = useRoomStore((s) => s.setIsSyncingCloud);
  const hydrateFromCloud = useRoomStore((s) => s.hydrateFromCloud);
  const resetUserDataOnLogout = useRoomStore((s) => s.resetUserDataOnLogout);
  const setStatusMessage = useRoomStore((s) => s.setStatusMessage);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuRef = useRef<HTMLDivElement>(null);
  const [flashActive, setFlashActive] = useState(false);

  // Auto-close mobile top-right menu when clicking/tapping anywhere outside
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (
        mobileMenuRef.current &&
        !mobileMenuRef.current.contains(e.target as Node)
      ) {
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [mobileMenuOpen]);
  const [lyricsOpen, setLyricsOpen] = useState(true);
  const [authLoading, setAuthLoading] = useState(false);
  const [firebaseNotice, setFirebaseNotice] = useState<string | null>(null);

  // Google Auth + Firestore realtime cloud sync (playlists, history, recent searches, Spotify session)
  useEffect(() => {
    let unsubCloudDoc: (() => void) | null = null;
    let unsubSpotifySync: (() => void) | null = null;

    const unsubAuth = subscribeAuthState((user) => {
      unsubCloudDoc?.();
      unsubCloudDoc = null;
      unsubSpotifySync?.();
      unsubSpotifySync = null;

      setCloudUser(user);
      if (!user) {
        setIsSyncingCloud(false);
        return;
      }

      setIsSyncingCloud(true);
      let handledInitialSnapshot = false;

      // Single realtime Firestore listener (eliminates extra getDoc round-trip for faster sync)
      unsubCloudDoc = subscribeUserCloudData(
        user.uid,
        (remoteData) => {
          const state = useRoomStore.getState();

          if (!handledInitialSnapshot) {
            handledInitialSnapshot = true;
            setIsSyncingCloud(false);

            const cloudHasPlaylists = Boolean(
              remoteData?.userPlaylists &&
                (remoteData.userPlaylists.length > 1 ||
                  (remoteData.userPlaylists[0]?.tracks.length ?? 0) > 0)
            );
            const cloudHasAnyData = Boolean(
              remoteData &&
                (cloudHasPlaylists ||
                  (remoteData.listeningHistory?.length ?? 0) > 0 ||
                  (remoteData.spotifyRecentSearches?.length ?? 0) > 0 ||
                  (remoteData.youtubeRecentSearches?.length ?? 0) > 0 ||
                  remoteData.spotifySession)
            );

            const localHasPlaylists =
              state.userPlaylists.length > 1 ||
              (state.userPlaylists[0]?.tracks.length ?? 0) > 0;
            const localHasAnyData = Boolean(
              localHasPlaylists ||
                state.listeningHistory.length > 0 ||
                state.spotifyRecentSearches.length > 0 ||
                state.youtubeRecentSearches.length > 0 ||
                exportSpotifySession()
            );

            if (!cloudHasAnyData && localHasAnyData) {
              void saveUserCloudData(user.uid, {
                userPlaylists: state.userPlaylists,
                listeningHistory: state.listeningHistory,
                spotifyRecentSearches: state.spotifyRecentSearches,
                youtubeRecentSearches: state.youtubeRecentSearches,
                spotifySession: exportSpotifySession(),
              }).catch((err) => {
                console.error('[FirebaseSync] Initial save failed:', err);
              });
              return;
            }
          }

          if (remoteData) {
            hydrateFromCloud(remoteData);
            if (remoteData.spotifySession && !hasSpotifySession()) {
              const restored = importSpotifySession(remoteData.spotifySession);
              if (restored) {
                void spotifyPlayer.connect(useRoomStore.getState().volume);
              }
            }
          }
        },
        (err) => {
          setIsSyncingCloud(false);
          setFirebaseNotice(`Lỗi đồng bộ Firestore: ${err.message}`);
        }
      );

      unsubSpotifySync = subscribeSpotifySessionChange(() => {
        void saveUserCloudData(user.uid, {
          spotifySession: exportSpotifySession(),
        }).catch((err) => {
          console.error('[FirebaseSync] Spotify session save failed:', err);
        });
      });
    });

    return () => {
      unsubAuth();
      unsubCloudDoc?.();
      unsubSpotifySync?.();
    };
  }, [hydrateFromCloud, setCloudUser, setIsSyncingCloud]);

  const handleGoogleLogin = async () => {
    if (!isFirebaseConfigured()) {
      setFirebaseNotice(
        'Chưa cấu hình Firebase trong file .env (thêm các biến FIREBASE_* theo mẫu trong .env.example để bật đăng nhập Google & đồng bộ).'
      );
      return;
    }
    setAuthLoading(true);
    setFirebaseNotice(null);
    try {
      const user = await loginWithGoogle();
      setStatusMessage(
        `Đã đăng nhập ${user.displayName ?? user.email ?? 'Google'} — dữ liệu đã đồng bộ.`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Không thể đăng nhập bằng Google.';
      if (!msg.includes('popup-closed-by-user')) {
        setFirebaseNotice(msg);
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGoogleLogout = async () => {
    await logoutGoogle();
    spotifyPlayer.disconnect();
    logoutSpotify();
    resetUserDataOnLogout();
    setStatusMessage('Đã đăng xuất tài khoản Google và xoá dữ liệu phiên khỏi máy.');
  };

  const mountedTrack = getTrackById(mountedTrackId, customTracks);
  const heldTrack = getTrackById(heldTrackId, customTracks);

  const handleCaptureScreenshot = () => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return;

    setFlashActive(true);
    window.setTimeout(() => setFlashActive(false), 180);

    try {
      const dataUrl = canvas.toDataURL('image/png');
      const now = new Date();
      const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
        now.getDate()
      ).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(
        now.getMinutes()
      ).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
      const link = document.createElement('a');
      link.download = `cozy-music-room-${stamp}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {
      // ignore screenshot errors
    }
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-6">
      {/* Top Bar */}
      <div className="flex items-start justify-between gap-2.5">
        {/* Title (Liquid Glass) */}
        <div className="pointer-events-auto rounded-full border border-white/20 bg-gradient-to-b from-white/[0.14] to-white/[0.04] px-3.5 py-2 shadow-[inset_0_1px_1px_rgba(255,255,255,0.35),inset_0_-1px_1px_rgba(255,255,255,0.08),0_10px_30px_rgba(0,0,0,0.38)] backdrop-blur-xl backdrop-saturate-150 sm:px-4 sm:py-2.5">
          <div className="flex items-center gap-2 sm:gap-2.5">
            <Disc3
              className={`h-4 w-4 text-amber-400 sm:h-5 sm:w-5 ${turntablePhase === 'playing' ? 'animate-spin' : ''
                }`}
              style={{ animationDuration: '3.2s' }}
            />
            <h1 className="text-xs font-semibold tracking-wide text-amber-100 sm:text-base">
              Cozy Vinyl Music Room
            </h1>
          </div>
        </div>

        {/* Camera Presets & Lights (Collapsible on Mobile, Vertical Column on Desktop) */}
        <div ref={mobileMenuRef} className="pointer-events-auto flex flex-col items-end gap-1.5">
          <button
            onClick={() => setMobileMenuOpen((v) => !v)}
            title="Menu góc nhìn & đèn"
            className="flex cursor-pointer items-center justify-center rounded-2xl border border-white/20 bg-gradient-to-b from-white/[0.14] to-white/[0.04] p-2.5 text-amber-200 shadow-[inset_0_1px_1px_rgba(255,255,255,0.35),0_10px_28px_rgba(0,0,0,0.38)] backdrop-blur-xl backdrop-saturate-150 transition hover:from-white/[0.2] sm:hidden"
          >
            {mobileMenuOpen ? (
              <X className="h-4 w-4" />
            ) : (
              <SlidersHorizontal className="h-4 w-4" />
            )}
          </button>

          <div
            className={`${mobileMenuOpen ? 'flex' : 'hidden'
              } flex-col items-stretch gap-1.5 rounded-2xl border border-white/20 bg-gradient-to-b from-white/[0.13] to-white/[0.04] p-2 shadow-[inset_0_1px_1px_rgba(255,255,255,0.32),inset_0_-1px_1px_rgba(255,255,255,0.08),0_14px_38px_rgba(0,0,0,0.45)] backdrop-blur-xl backdrop-saturate-150 sm:flex`}
          >
            <button
              onClick={() => {
                handleCaptureScreenshot();
                setMobileMenuOpen(false);
              }}
              title="Chụp ảnh màn hình phòng 3D"
              className="flex cursor-pointer items-center justify-center rounded-xl py-1.5 text-white/80 transition hover:bg-white/15 hover:text-white active:scale-95"
            >
              <Camera className="h-4 w-4" />
            </button>
            {CAMERA_BUTTONS.map((btn) => (
              <button
                key={btn.id}
                onClick={() => {
                  setCameraPreset(btn.id);
                  setMobileMenuOpen(false);
                }}
                className={`cursor-pointer rounded-xl border px-3 py-1.5 text-center text-xs font-medium transition ${cameraPreset === btn.id
                  ? 'border-white/25 bg-white/18 text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.35),0_4px_12px_rgba(0,0,0,0.22)]'
                  : 'border-transparent text-white/65 hover:bg-white/10 hover:text-white'
                  }`}
              >
                {btn.label}
              </button>
            ))}
            <div className="my-0.5 h-px w-full bg-white/12" />
            <div className="flex items-center justify-center gap-1.5">
              <button
                onClick={toggleLamp}
                title="Bật/tắt đèn cây đứng"
                className={`cursor-pointer rounded-xl border p-1.5 transition ${lampOn
                  ? 'border-white/25 bg-white/16 text-amber-300 shadow-[inset_0_1px_1px_rgba(255,255,255,0.3)]'
                  : 'border-transparent text-white/40 hover:bg-white/10 hover:text-white/75'
                  }`}
              >
                <Lamp className="h-4 w-4" />
              </button>
              <button
                onClick={toggleStringLights}
                title="Bật/tắt dây đèn LED"
                className={`cursor-pointer rounded-xl border p-1.5 transition ${stringLightsOn
                  ? 'border-white/25 bg-white/16 text-amber-300 shadow-[inset_0_1px_1px_rgba(255,255,255,0.3)]'
                  : 'border-transparent text-white/40 hover:bg-white/10 hover:text-white/75'
                  }`}
              >
                <Sun className="h-4 w-4" />
              </button>
              <button
                onClick={toggleWallLight}
                title="Bật/tắt đèn gắn tường"
                className={`cursor-pointer rounded-xl border p-1.5 transition ${wallLightOn
                  ? 'border-white/25 bg-white/16 text-amber-300 shadow-[inset_0_1px_1px_rgba(255,255,255,0.3)]'
                  : 'border-transparent text-white/40 hover:bg-white/10 hover:text-white/75'
                  }`}
              >
                <Lightbulb className="h-4 w-4" />
              </button>
            </div>
            <div className="my-0.5 h-px w-full bg-white/12" />
            {cloudUser ? (
              <div className="flex items-center justify-between gap-1.5 rounded-xl bg-white/5 px-2 py-1.5">
                <div
                  className="flex min-w-0 items-center gap-1.5"
                  title={`${cloudUser.displayName ?? ''} (${cloudUser.email ?? ''}) — ${isSyncingCloud ? 'Đang đồng bộ...' : 'Đã đồng bộ'
                    }`}
                >
                  {cloudUser.photoURL ? (
                    <img
                      src={cloudUser.photoURL}
                      alt={cloudUser.displayName ?? 'User'}
                      referrerPolicy="no-referrer"
                      className="h-5 w-5 shrink-0 rounded-full border border-amber-200/30 object-cover"
                    />
                  ) : (
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-500/30 text-[10px] font-bold text-amber-100">
                      {(cloudUser.displayName ?? cloudUser.email ?? 'U')[0].toUpperCase()}
                    </span>
                  )}
                  <span className="max-w-[64px] truncate text-[11px] font-medium text-amber-100/85">
                    {cloudUser.displayName?.split(' ')[0] ?? 'Google'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleGoogleLogout()}
                  title="Đăng xuất Google"
                  className="shrink-0 cursor-pointer rounded-lg p-1 text-amber-100/55 transition hover:bg-white/10 hover:text-rose-300"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={authLoading}
                onClick={() => {
                  void handleGoogleLogin();
                  setMobileMenuOpen(false);
                }}
                title="Đăng nhập Google để đồng bộ Playlist, lịch sử & Spotify"
                className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-white/10 px-2.5 py-1.5 text-xs font-medium text-amber-50 transition hover:bg-white/20 disabled:opacity-60"
              >
                <GoogleIcon className="h-3.5 w-3.5 shrink-0" />
                <span>{authLoading ? 'Đang vào...' : 'Đăng nhập'}</span>
              </button>
            )}
            <div className="my-0.5 h-px w-full bg-amber-100/15" />
            <div className="flex items-center justify-center gap-2 pt-0.5 text-[10px] text-amber-100/45">
              <a
                href="/privacy"
                onClick={(e) => {
                  e.preventDefault();
                  setMobileMenuOpen(false);
                  navigateApp('/privacy');
                }}
                className="transition hover:text-amber-200 hover:underline"
              >
                Privacy
              </a>
              <span>·</span>
              <a
                href="/terms"
                onClick={(e) => {
                  e.preventDefault();
                  setMobileMenuOpen(false);
                  navigateApp('/terms');
                }}
                className="transition hover:text-amber-200 hover:underline"
              >
                Terms
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Firebase Config / Login Notice Popup */}
      {firebaseNotice && (
        <div
          className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center p-4 backdrop-blur-[2px]"
          onClick={() => setFirebaseNotice(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-amber-200/30 bg-[#2a1f19] p-4 shadow-[0_16px_48px_rgba(0,0,0,0.65)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <GoogleIcon className="h-4 w-4 shrink-0" />
                <p className="text-xs font-semibold text-amber-50">
                  Đăng nhập Google &amp; Đồng bộ
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFirebaseNotice(null)}
                className="cursor-pointer rounded-lg p-1 text-amber-100/60 hover:bg-white/10 hover:text-amber-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs leading-relaxed text-amber-100/80">
              {firebaseNotice}
            </p>
          </div>
        </div>
      )}

      {/* Bottom Bar: Floating center when modal is closed (when modal is open, player is docked inside modal) */}
      {(mountedTrack || heldTrack) && !isVinylModalOpen && (
        <div className="flex flex-wrap items-end justify-center gap-3">
          <NowPlayingBar
            lyricsOpen={lyricsOpen}
            onToggleLyrics={() => setLyricsOpen((v) => !v)}
          />
        </div>
      )}

      {/* Floating Synced Lyrics Panel (left starry space when playing Spotify) */}
      <LyricsPanel
        track={mountedTrack}
        isPlaying={turntablePhase === 'playing'}
        isOpen={lyricsOpen}
        onClose={() => setLyricsOpen(false)}
      />

      {/* Subtle camera shutter flash feedback */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-40 bg-amber-50 transition-opacity duration-150 ${flashActive ? 'opacity-45' : 'opacity-0'
          }`}
      />

      {/* Vinyl Picker & Spotify Search Modal */}
      <VinylPickerModal
        lyricsOpen={lyricsOpen}
        onToggleLyrics={() => setLyricsOpen((v) => !v)}
      />
    </div>
  );
}
