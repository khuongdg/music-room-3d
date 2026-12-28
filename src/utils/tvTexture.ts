import * as THREE from 'three';
import type { VinylTrack } from '../types/room';

export interface TvScreenController {
  texture: THREE.CanvasTexture;
  /** Call from useFrame(state.clock.elapsedTime); throttled internally to ~24 FPS for smooth marquee + EQ */
  update: (elapsedTime: number) => void;
  dispose: () => void;
}

const LOGICAL_W = 512;
const LOGICAL_H = 288;
const TEXT_X = 236;
const TEXT_MAX_W = 248;

/**
 * Draws crisp, un-squashed text on the TV canvas.
 * If text exceeds maxWidth, scrolls smoothly in a seamless loop inside a clipped viewport.
 */
function drawMarqueeText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  elapsedTime: number,
  speedPxPerSec: number
): boolean {
  const measured = ctx.measureText(text).width;
  if (measured <= maxWidth) {
    ctx.fillText(text, x, y);
    return false;
  }

  const gap = 52;
  const loopText = `${text}   •   `;
  const loopWidth = ctx.measureText(loopText).width + gap * 0.25;
  const offset = (elapsedTime * speedPxPerSec) % loopWidth;

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y - 34, maxWidth, 46);
  ctx.clip();

  ctx.fillText(loopText, x - offset, y);
  ctx.fillText(loopText, x - offset + loopWidth, y);
  ctx.restore();
  return true;
}

/**
 * Creates a Retina (1024x576) CanvasTexture controller for the 3D TV screen
 * with crisp un-squashed typography, smooth marquee scrolling for long titles,
 * real album artwork loading, and subtle animated equalizer bars.
 */
export function createTvScreenController(
  track: VinylTrack | undefined,
  isPlaying: boolean
): TvScreenController {
  const canvas = document.createElement('canvas');
  canvas.width = LOGICAL_W * 2;
  canvas.height = LOGICAL_H * 2;
  const ctx = canvas.getContext('2d');

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  let loadedImg: HTMLImageElement | null = null;
  let lastDrawTime = -1;
  let needsAnimation = isPlaying;

  const drawFrame = (elapsedTime: number) => {
    if (!ctx) return;

    ctx.save();
    ctx.setTransform(2, 0, 0, 2, 0, 0); // 2x Retina scale

    // Background gradient
    const bg = ctx.createLinearGradient(0, 0, LOGICAL_W, LOGICAL_H);
    if (track) {
      bg.addColorStop(0, '#1c1512');
      bg.addColorStop(0.55, track.albumColor);
      bg.addColorStop(1, '#120e0c');
    } else {
      bg.addColorStop(0, '#1e1714');
      bg.addColorStop(1, '#2d211b');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    // Subtle scanlines
    ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
    for (let y = 0; y < LOGICAL_H; y += 6) {
      ctx.fillRect(0, y, LOGICAL_W, 2);
    }

    if (track) {
      if (loadedImg) {
        // Real album cover rounded square on the left
        ctx.save();
        const x = 42;
        const y = 56;
        const size = 176;
        const r = 14;
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + size - r, y);
        ctx.quadraticCurveTo(x + size, y, x + size, y + r);
        ctx.lineTo(x + size, y + size - r);
        ctx.quadraticCurveTo(x + size, y + size, x + size - r, y + size);
        ctx.lineTo(x + r, y + size);
        ctx.quadraticCurveTo(x, y + size, x, y + size - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(loadedImg, x, y, size, size);
        ctx.restore();
      } else {
        // Fallback vinyl graphic on left
        const cx = 130;
        const cy = 144;
        ctx.beginPath();
        ctx.arc(cx, cy, 76, 0, Math.PI * 2);
        ctx.fillStyle = '#111111';
        ctx.fill();

        ctx.strokeStyle = 'rgba(255,255,255,0.14)';
        ctx.lineWidth = 2;
        for (const r of [62, 50, 38]) {
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(cx, cy, 24, 0, Math.PI * 2);
        ctx.fillStyle = track.labelColor;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(cx, cy, 5, 0, Math.PI * 2);
        ctx.fillStyle = '#111111';
        ctx.fill();
      }

      // Status label
      ctx.textAlign = 'left';
      ctx.fillStyle = track.accentColor;
      ctx.font = '700 13px system-ui, -apple-system, sans-serif';
      const sourceLabel =
        track.source === 'spotify'
          ? 'SPOTIFY VINYL'
          : track.source === 'youtube'
            ? 'YOUTUBE FULL'
            : track.source === 'itunes'
              ? 'ANALOG STREAM'
              : '33⅓ RPM';
      ctx.fillText(
        isPlaying ? `NOW SPINNING • ${sourceLabel}` : 'PAUSED',
        TEXT_X,
        96
      );

      // Track Title (natural proportion + smooth marquee loop if too long)
      ctx.fillStyle = '#fff8f0';
      ctx.font = '700 24px system-ui, -apple-system, sans-serif';
      const titleScrolling = drawMarqueeText(
        ctx,
        track.title,
        TEXT_X,
        136,
        TEXT_MAX_W,
        elapsedTime,
        36
      );

      // Artist Name (natural proportion + smooth marquee loop if too long)
      ctx.fillStyle = 'rgba(255, 240, 224, 0.82)';
      ctx.font = '500 17px system-ui, -apple-system, sans-serif';
      const artistScrolling = drawMarqueeText(
        ctx,
        track.artist,
        TEXT_X,
        168,
        TEXT_MAX_W,
        elapsedTime,
        28
      );

      needsAnimation = isPlaying || titleScrolling || artistScrolling;

      // Equalizer bars (gently animated when playing)
      const barCount = 14;
      for (let i = 0; i < barCount; i++) {
        const wave = isPlaying
          ? 0.5 + 0.5 * Math.sin(elapsedTime * 5.2 + i * 0.9) * Math.cos(elapsedTime * 2.3 + i * 0.4)
          : 0;
        const h = isPlaying ? 10 + wave * 34 : 6;
        ctx.fillStyle = track.accentColor;
        ctx.fillRect(TEXT_X + i * 16, 228 - h, 9, h);
      }
    } else {
      needsAnimation = false;
      ctx.fillStyle = '#f5d5b5';
      ctx.font = '700 26px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('COZY VINYL LOUNGE', LOGICAL_W / 2, 130);

      ctx.fillStyle = 'rgba(245, 213, 181, 0.72)';
      ctx.font = '500 16px system-ui, -apple-system, sans-serif';
      ctx.fillText('Click vào máy phát đĩa để chọn nhạc', LOGICAL_W / 2, 166);
    }

    ctx.restore();
    texture.needsUpdate = true;
  };

  // Initial static render
  drawFrame(0);

  // Load real cover artwork asynchronously if provided
  if (track?.coverUrl) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      loadedImg = img;
      drawFrame(Math.max(lastDrawTime, 0));
    };
    img.src = track.coverUrl;
  }

  return {
    texture,
    update(elapsedTime: number) {
      if (!needsAnimation) return;
      // Throttle redraws to ~24 FPS for smooth marquee with minimal CPU/GPU usage
      if (elapsedTime - lastDrawTime < 0.042) return;
      lastDrawTime = elapsedTime;
      drawFrame(elapsedTime);
    },
    dispose() {
      texture.dispose();
    },
  };
}

/**
 * Backwards-compatible static snapshot helper (used by CozyFallbackRoom).
 */
export function createTvCanvasTexture(
  track: VinylTrack | undefined,
  isPlaying: boolean
): THREE.CanvasTexture {
  return createTvScreenController(track, isPlaying).texture;
}
