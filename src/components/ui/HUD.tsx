import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Disc3,
  Lamp,
  Lightbulb,
  Mic2,
  Music,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Square,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useRoomStore } from '../../store/useRoomStore';
import { getTrackById } from '../../data/vinylTracks';
import type { CameraPreset } from '../../types/room';
import { VinylPickerModal } from './VinylPickerModal';
import { LyricsPanel } from './LyricsPanel';

const CAMERA_BUTTONS: { id: CameraPreset; label: string }[] = [
  { id: 'overview', label: 'Toàn phòng' },
  { id: 'shelf', label: 'Kệ đĩa' },
  { id: 'turntable', label: 'Máy phát' },
  { id: 'sofa', label: 'Ghế Sofa' },
  { id: 'clock', label: 'Đồng hồ' },
];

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
      {/* Hidden span to accurately measure single-line width */}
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

  const [volumeOpen, setVolumeOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [flashActive, setFlashActive] = useState(false);
  const [lyricsOpen, setLyricsOpen] = useState(true);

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

  const mountedTrack = getTrackById(mountedTrackId, customTracks);
  const heldTrack = getTrackById(heldTrackId, customTracks);

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-6">
      {/* Top Bar */}
      <div className="flex items-start justify-between gap-2.5">
        {/* Title */}
        <div className="pointer-events-auto rounded-2xl border border-amber-200/15 bg-[#201814]/80 px-3 py-2 backdrop-blur-md sm:px-4 sm:py-2.5">
          <div className="flex items-center gap-2 sm:gap-2.5">
            <Disc3
              className={`h-4 w-4 text-amber-400 sm:h-5 sm:w-5 ${
                turntablePhase === 'playing' ? 'animate-spin' : ''
              }`}
              style={{ animationDuration: '3.2s' }}
            />
            <h1 className="text-xs font-semibold tracking-wide text-amber-100 sm:text-base">
              Cozy Vinyl Music Room
            </h1>
          </div>
        </div>

        {/* Camera Presets & Lights (Collapsible on Mobile, Vertical Column on Desktop) */}
        <div className="pointer-events-auto flex flex-col items-end gap-1.5">
          <button
            onClick={() => setMobileMenuOpen((v) => !v)}
            title="Menu góc nhìn & đèn"
            className="flex cursor-pointer items-center justify-center rounded-2xl border border-amber-200/15 bg-[#201814]/85 p-2.5 text-amber-200 backdrop-blur-md transition hover:bg-[#2a1f19] sm:hidden"
          >
            {mobileMenuOpen ? (
              <X className="h-4 w-4" />
            ) : (
              <SlidersHorizontal className="h-4 w-4" />
            )}
          </button>

          <div
            className={`${
              mobileMenuOpen ? 'flex' : 'hidden'
            } flex-col items-stretch gap-1.5 rounded-2xl border border-amber-200/15 bg-[#201814]/85 p-2 backdrop-blur-md sm:flex`}
          >
            <button
              onClick={() => {
                handleCaptureScreenshot();
                setMobileMenuOpen(false);
              }}
              title="Chụp ảnh màn hình phòng 3D"
              className="flex cursor-pointer items-center justify-center rounded-xl py-1.5 text-amber-300/85 transition hover:bg-amber-400/20 hover:text-amber-200 active:scale-95"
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
                className={`cursor-pointer rounded-xl px-3 py-1.5 text-center text-xs font-medium transition ${
                  cameraPreset === btn.id
                    ? 'bg-amber-500/30 text-amber-100'
                    : 'text-amber-100/70 hover:bg-amber-100/10 hover:text-amber-50'
                }`}
              >
                {btn.label}
              </button>
            ))}
            <div className="my-0.5 h-px w-full bg-amber-100/15" />
            <div className="flex items-center justify-center gap-1.5">
              <button
                onClick={toggleLamp}
                title="Bật/tắt đèn cây đứng"
                className={`cursor-pointer rounded-xl p-1.5 transition ${
                  lampOn
                    ? 'bg-amber-400/25 text-amber-300'
                    : 'text-amber-100/50 hover:bg-amber-100/10'
                }`}
              >
                <Lamp className="h-4 w-4" />
              </button>
              <button
                onClick={toggleStringLights}
                title="Bật/tắt dây đèn LED"
                className={`cursor-pointer rounded-xl p-1.5 transition ${
                  stringLightsOn
                    ? 'bg-amber-400/25 text-amber-300'
                    : 'text-amber-100/50 hover:bg-amber-100/10'
                }`}
              >
                <Sun className="h-4 w-4" />
              </button>
              <button
                onClick={toggleWallLight}
                title="Bật/tắt đèn gắn tường"
                className={`cursor-pointer rounded-xl p-1.5 transition ${
                  wallLightOn
                    ? 'bg-amber-400/25 text-amber-300'
                    : 'text-amber-100/50 hover:bg-amber-100/10'
                }`}
              >
                <Lightbulb className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Bar: Only show when a vinyl is playing or held */}
      {(mountedTrack || heldTrack) && (
        <div className="flex flex-wrap items-end justify-between gap-3">
          {/* Now Playing / Held Vinyl Card */}
          <div className="pointer-events-auto flex w-full max-w-full items-center gap-2.5 rounded-2xl border border-amber-200/15 bg-[#201814]/85 px-3 py-2.5 backdrop-blur-md sm:w-auto sm:gap-3 sm:px-4 sm:py-3">
            {mountedTrack ? (
              <>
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
                  {/* Tiny vinyl center spindle hole */}
                  <span className="pointer-events-none absolute top-1/2 left-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-amber-200/40 bg-[#181310]" />
                </div>
                <div className="min-w-0 flex-1 sm:w-[175px] sm:flex-initial">
                  <MarqueeText
                    text={mountedTrack.title}
                    className="text-xs font-semibold text-amber-50"
                  />
                  <MarqueeText
                    text={mountedTrack.artist}
                    className="text-[11px] text-amber-100/65"
                  />
                </div>
                <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
                  {playlist.length > 1 && (
                    <button
                      onClick={playPrevTrack}
                      className="cursor-pointer rounded-xl bg-white/10 p-2 text-amber-100/80 transition hover:bg-white/20"
                      title="Bài trước"
                    >
                      <SkipBack className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    onClick={togglePlayPause}
                    className="cursor-pointer rounded-xl bg-amber-500/25 p-2 text-amber-100 transition hover:bg-amber-500/40"
                    title={turntablePhase === 'playing' ? 'Tạm dừng' : 'Phát'}
                  >
                    {turntablePhase === 'playing' ? (
                      <Pause className="h-4 w-4" />
                    ) : (
                      <Play className="h-4 w-4" />
                    )}
                  </button>
                  {playlist.length > 1 && (
                    <button
                      onClick={playNextTrack}
                      className="cursor-pointer rounded-xl bg-white/10 p-2 text-amber-100/80 transition hover:bg-white/20"
                      title="Bài tiếp theo"
                    >
                      <SkipForward className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    onClick={ejectRecord}
                    className="cursor-pointer rounded-xl bg-white/10 p-2 text-amber-100/80 transition hover:bg-white/20"
                    title="Cất đĩa về kệ"
                  >
                    <Square className="h-4 w-4" />
                  </button>
                  {mountedTrack.spotifyUri && (
                    <button
                      onClick={() => setLyricsOpen((v) => !v)}
                      title={lyricsOpen ? 'Ẩn lời bài hát' : 'Hiện lời bài hát'}
                      className={`cursor-pointer rounded-xl p-2 transition ${
                        lyricsOpen
                          ? 'bg-amber-500/25 text-amber-200'
                          : 'bg-white/10 text-amber-100/70 hover:bg-white/20 hover:text-amber-50'
                      }`}
                    >
                      <Mic2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
                <div className="ml-1 flex items-center">
                  <button
                    onClick={() => setVolumeOpen((v) => !v)}
                    title={volumeOpen ? 'Ẩn thanh âm lượng' : 'Chỉnh âm lượng'}
                    className={`cursor-pointer rounded-xl p-2 transition ${
                      volumeOpen
                        ? 'bg-amber-500/20 text-amber-200'
                        : 'text-amber-200/80 hover:bg-white/10 hover:text-amber-100'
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
                        ? 'ml-2 w-24 opacity-100 sm:w-28'
                        : 'pointer-events-none ml-0 w-0 overflow-hidden opacity-0'
                    }`}
                  >
                    <div className="relative flex h-7 w-full items-center px-2">
                      {/* Background track */}
                      <div className="h-1.5 w-full rounded-full bg-amber-100/20">
                        {/* Filled amber level */}
                        <div
                          className="h-full rounded-full bg-amber-400"
                          style={{
                            width: `${(isMuted ? 0 : volume) * 100}%`,
                          }}
                        />
                      </div>

                      {/* Musical note draggable thumb */}
                      <div
                        className="pointer-events-none absolute top-1/2 flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-amber-200/70 bg-amber-400 text-[#201814] shadow-md"
                        style={{
                          left: `calc(${(isMuted ? 0 : volume) * 100}% + ${8 - (isMuted ? 0 : volume) * 16}px)`,
                        }}
                      >
                        <Music className="h-3 w-3 stroke-[2.5]" />
                      </div>

                      {/* Native accessible range overlay for smooth touch & mouse dragging */}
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
              </>
            ) : (
              heldTrack && (
                <div className="flex items-center gap-2.5 text-xs text-amber-100">
                  <span
                    className="h-3 w-3 rounded-full"
                    style={{ backgroundColor: heldTrack.labelColor }}
                  />
                  <span>
                    Đang cầm trên tay: <strong>{heldTrack.title}</strong> — Click
                    máy phát đĩa để đặt lên mâm!
                  </span>
                </div>
              )
            )}
          </div>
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
        className={`pointer-events-none fixed inset-0 z-30 bg-amber-50 transition-opacity duration-150 ${
          flashActive ? 'opacity-45' : 'opacity-0'
        }`}
      />

      {/* Vinyl Picker & Spotify Search Modal */}
      <VinylPickerModal />
    </div>
  );
}
