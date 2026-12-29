import { Suspense, useEffect, useRef, useState } from 'react';
import { ContactShadows } from '@react-three/drei';
import { ROOM_MODEL_URL } from '../../constants/meshNames';
import { useRoomStore } from '../../store/useRoomStore';
import { getTrackById } from '../../data/vinylTracks';
import { vinylAudio } from '../../utils/vinylAudio';
import { spotifyPlayer } from '../../utils/spotifyPlayer';
import { hasSpotifySession } from '../../utils/spotifyAuth';
import { youtubePlayer } from '../../utils/youtubePlayer';
import { CameraRig } from './CameraRig';
import { CharacterController } from './CharacterController';
import { CozyFallbackRoom } from './CozyFallbackRoom';
import { DancePad } from './DancePad';
import { RoomGlbLoader } from './RoomGlbLoader';
import { StarryNightSky } from './StarryNightSky';

/**
 * Orchestrates the 3D scene, lighting, GLB detection, and the turntable -> audio state machine.
 */
export function RoomExperience() {
  const [hasGlbFile, setHasGlbFile] = useState(false);
  const lastSpotifyUriRef = useRef<string | null>(null);
  const lastYoutubeIdRef = useRef<string | null>(null);

  const lampOn = useRoomStore((s) => s.lampOn);
  const stringLightsOn = useRoomStore((s) => s.stringLightsOn);
  const turntablePhase = useRoomStore((s) => s.turntablePhase);
  const mountedTrackId = useRoomStore((s) => s.mountedTrackId);
  const volume = useRoomStore((s) => s.volume);
  const isMuted = useRoomStore((s) => s.isMuted);

  // Check if user has exported /public/models/room.glb
  useEffect(() => {
    let active = true;
    fetch(ROOM_MODEL_URL, { method: 'HEAD' })
      .then((res) => {
        if (!active) return;
        const contentType = res.headers.get('content-type') ?? '';
        const looksLikeHtmlFallback = contentType.includes('text/html');
        setHasGlbFile(res.ok && !looksLikeHtmlFallback);
      })
      .catch(() => {
        if (active) setHasGlbFile(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Sync volume & mute to Web Audio, Spotify SDK, and YouTube IFrame Player
  useEffect(() => {
    vinylAudio.setVolume(volume, isMuted);
    void spotifyPlayer.setVolume(volume, isMuted);
    youtubePlayer.setVolume(volume, isMuted);
  }, [volume, isMuted]);

  // Sync Media Session API (Lock Screen / Control Center title, artist, artwork & media controls)
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
      return;
    }
    const ms = navigator.mediaSession;
    const store = useRoomStore.getState();
    const track = getTrackById(mountedTrackId, store.customTracks);

    if (!track) {
      ms.metadata = null;
      ms.playbackState = 'none';
      return;
    }

    if (typeof MediaMetadata !== 'undefined') {
      ms.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist,
        album: 'Cozy Vinyl Music Room',
        artwork: track.coverUrl
          ? [
              { src: track.coverUrl, sizes: '96x96', type: 'image/jpeg' },
              { src: track.coverUrl, sizes: '256x256', type: 'image/jpeg' },
              { src: track.coverUrl, sizes: '512x512', type: 'image/jpeg' },
            ]
          : [],
      });
    }

    ms.playbackState =
      turntablePhase === 'playing'
        ? 'playing'
        : turntablePhase === 'paused'
          ? 'paused'
          : 'none';

    const safeSetHandler = (
      action: MediaSessionAction,
      handler: MediaSessionActionHandler | null
    ) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // some browsers don't support all MediaSession actions
      }
    };

    safeSetHandler('play', () => {
      const s = useRoomStore.getState();
      if (s.turntablePhase === 'paused') s.togglePlayPause();
    });
    safeSetHandler('pause', () => {
      const s = useRoomStore.getState();
      if (s.turntablePhase === 'playing') s.togglePlayPause();
    });
    safeSetHandler('previoustrack', () => {
      useRoomStore.getState().playPrevTrack();
    });
    safeSetHandler('nexttrack', () => {
      useRoomStore.getState().playNextTrack();
    });
    safeSetHandler('seekto', (details) => {
      if (typeof details.seekTime !== 'number') return;
      const cur = getTrackById(
        useRoomStore.getState().mountedTrackId,
        useRoomStore.getState().customTracks
      );
      if (!cur) return;
      if (cur.spotifyUri) {
        void spotifyPlayer.seek(details.seekTime * 1000);
      } else if (cur.youtubeVideoId) {
        youtubePlayer.seek(details.seekTime);
      } else {
        vinylAudio.seek(details.seekTime);
      }
    });

    return () => {
      safeSetHandler('play', null);
      safeSetHandler('pause', null);
      safeSetHandler('previoustrack', null);
      safeSetHandler('nexttrack', null);
      safeSetHandler('seekto', null);
    };
  }, [mountedTrackId, turntablePhase]);

  // Auto-advance (or repeat 1) when any audio source finishes
  useEffect(() => {
    const handleEnded = () => {
      const state = useRoomStore.getState();
      if (state.repeatMode === 'one' && state.mountedTrackId) {
        const track = getTrackById(state.mountedTrackId, state.customTracks);
        if (track) {
          if (track.youtubeVideoId) {
            void youtubePlayer.playVideo(
              track.youtubeVideoId,
              state.volume,
              state.isMuted
            );
          } else if (track.spotifyUri) {
            void spotifyPlayer.playUri(track.spotifyUri);
          } else {
            vinylAudio.playTrack(track, state.volume, state.isMuted);
          }
          return;
        }
      }
      state.playNextTrack();
    };
    vinylAudio.setOnEnded(handleEnded);
    youtubePlayer.setOnEnded(handleEnded);
    spotifyPlayer.setOnEnded(handleEnded);
    return () => {
      vinylAudio.setOnEnded(null);
      youtubePlayer.setOnEnded(null);
      spotifyPlayer.setOnEnded(null);
    };
  }, []);

  // Turntable state machine: opening -> placing -> needle drop SFX -> playing
  useEffect(() => {
    const store = useRoomStore.getState();

    if (turntablePhase === 'opening') {
      // Starting a newly selected track from the modal/shelf should always play from the beginning
      lastSpotifyUriRef.current = null;
      lastYoutubeIdRef.current = null;
      const t1 = window.setTimeout(() => {
        const current = useRoomStore.getState();
        const nextTrackId = current.heldTrackId;
        if (!nextTrackId) {
          current.setTurntablePhase('idle');
          return;
        }
        current.setMountedTrackId(nextTrackId);
        current.setHeldTrackId(null);
        current.setTurntablePhase('placing');
        current.setStatusMessage('Đang hạ cần kim đọc đĩa...');
      }, 720);
      return () => window.clearTimeout(t1);
    }

    if (turntablePhase === 'placing') {
      const t2 = window.setTimeout(() => {
        const current = useRoomStore.getState();
        vinylAudio.playNeedleDropSfx();
        current.setTurntablePhase('playing');
        current.setCharacterAction('idle');
        const track = getTrackById(current.mountedTrackId, current.customTracks);
        current.setStatusMessage(
          `Đang phát: ${track?.title ?? 'Vinyl'} — ${track?.artist ?? ''}`
        );
      }, 750);
      return () => window.clearTimeout(t2);
    }

    if (turntablePhase === 'playing') {
      const track = getTrackById(mountedTrackId, store.customTracks);
      if (track) {
        const resumeSec = store.resumePositionSec;
        if (track.youtubeVideoId) {
          store.consumeResumePositionSec();
          lastSpotifyUriRef.current = null;
          void spotifyPlayer.pause();
          vinylAudio.startCrackleOnly(store.volume, store.isMuted);
          const isResumingSame = lastYoutubeIdRef.current === track.youtubeVideoId;
          lastYoutubeIdRef.current = track.youtubeVideoId;
          if (isResumingSame) {
            youtubePlayer.resume();
          } else {
            void youtubePlayer
              .playVideo(track.youtubeVideoId, store.volume, store.isMuted)
              .then(() => {
                if (resumeSec > 1) {
                  window.setTimeout(() => youtubePlayer.seek(resumeSec), 650);
                }
              })
              .catch((err) => {
                useRoomStore
                  .getState()
                  .setStatusMessage(
                    err instanceof Error ? err.message : 'Không thể phát bài trên YouTube.'
                  );
              });
          }
        } else if (track.spotifyUri) {
          let cancelled = false;
          lastYoutubeIdRef.current = null;
          youtubePlayer.stop();
          vinylAudio.startCrackleOnly(store.volume, store.isMuted);
          const isResumingSame =
            lastSpotifyUriRef.current === track.spotifyUri &&
            spotifyPlayer.getCurrentTrackUri() === track.spotifyUri;
          const action = isResumingSame
            ? spotifyPlayer.resume()
            : spotifyPlayer.playUri(
                track.spotifyUri,
                resumeSec > 1 ? resumeSec * 1000 : 0
              );
          void action
            .then(() => {
              if (!cancelled) {
                useRoomStore.getState().consumeResumePositionSec();
                lastSpotifyUriRef.current = track.spotifyUri ?? null;
              }
            })
            .catch((err) => {
              if (cancelled) return;
              console.warn('[Spotify] Playback failed:', err);
              lastSpotifyUriRef.current = null;
              vinylAudio.stop();
              const msg =
                err instanceof Error
                  ? err.message
                  : 'Không thể kết nối Spotify Player.';
              if (!hasSpotifySession()) {
                spotifyPlayer.forceResetAuth(msg);
                useRoomStore.getState().requireSpotifyRelogin(msg);
              } else {
                const st = useRoomStore.getState();
                st.setTurntablePhase('paused');
                st.setStatusMessage(msg);
              }
            });
          return () => {
            cancelled = true;
          };
        } else {
          store.consumeResumePositionSec();
          lastSpotifyUriRef.current = null;
          lastYoutubeIdRef.current = null;
          youtubePlayer.stop();
          void spotifyPlayer.pause();
          vinylAudio.playTrack(track, store.volume, store.isMuted);
          if (resumeSec > 1) {
            vinylAudio.seek(resumeSec);
          }
        }
      }
      return;
    }

    if (turntablePhase === 'paused') {
      vinylAudio.pause();
      youtubePlayer.pause();
      void spotifyPlayer.pause();
      return;
    }

    if (turntablePhase === 'stopping') {
      lastSpotifyUriRef.current = null;
      lastYoutubeIdRef.current = null;
      vinylAudio.stop();
      youtubePlayer.stop();
      void spotifyPlayer.pause();
      const t3 = window.setTimeout(() => {
        const current = useRoomStore.getState();
        current.setMountedTrackId(null);
        current.setTurntablePhase('idle');
        current.setStatusMessage('Đã cất đĩa về kệ. Chọn đĩa khác để tiếp tục!');
      }, 650);
      return () => window.clearTimeout(t3);
    }

    if (turntablePhase === 'idle') {
      lastSpotifyUriRef.current = null;
      lastYoutubeIdRef.current = null;
      vinylAudio.stop();
      youtubePlayer.stop();
      void spotifyPlayer.pause();
    }
  }, [turntablePhase, mountedTrackId]);

  const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;

  return (
    <>
      <color attach="background" args={['#0b0c16']} />
      <StarryNightSky />

      {/* Warm cozy ambient + key light (slightly brighter on mobile screens) */}
      <ambientLight intensity={isMobile ? 0.62 : 0.42} color="#ffd8b5" />
      <directionalLight
        position={[3.5, 5.5, 4.2]}
        intensity={isMobile ? 1.15 : 0.85}
        color="#ffe5c4"
        castShadow
        shadow-mapSize={isMobile ? [512, 512] : [1024, 1024]}
        shadow-bias={-0.0004}
      />

      {/* Toggleable warm floor lamp point light */}
      <pointLight
        position={[-1.76, 1.61, -1.56]}
        intensity={lampOn ? 2.1 : 0}
        distance={5.5}
        decay={1.8}
        color="#ffad5c"
      />

      {/* Distributed soft warm lights along the 3 draped string-light arcs (no single center hotspot) */}
      <pointLight
        position={[1.55, 2.04, -0.56]}
        intensity={stringLightsOn ? 0.34 : 0}
        distance={2.2}
        decay={1.8}
        color="#ffd6a8"
      />
      <pointLight
        position={[1.55, 2.02, 0.12]}
        intensity={stringLightsOn ? 0.32 : 0}
        distance={2.2}
        decay={1.8}
        color="#ffe2ba"
      />
      <pointLight
        position={[1.55, 2.04, 0.8]}
        intensity={stringLightsOn ? 0.34 : 0}
        distance={2.2}
        decay={1.8}
        color="#ffd4c2"
      />

      <Suspense fallback={null}>
        {hasGlbFile ? <RoomGlbLoader /> : <CozyFallbackRoom />}
      </Suspense>

      <DancePad />
      <CharacterController />

      <ContactShadows
        position={[0, 0.01, 0]}
        opacity={0.45}
        scale={7}
        blur={2.2}
        far={2.5}
        color="#120b08"
      />

      <CameraRig />
    </>
  );
}
