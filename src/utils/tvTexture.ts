import * as THREE from 'three';
import type { VinylTrack } from '../types/room';

/**
 * Generates a stylized CanvasTexture for the TV screen showing either
 * a cozy standby screen or the currently playing vinyl's album artwork.
 */
export function createTvCanvasTexture(
  track: VinylTrack | undefined,
  isPlaying: boolean
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 288;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Background gradient
    const bg = ctx.createLinearGradient(0, 0, 512, 288);
    if (track) {
      bg.addColorStop(0, '#1c1512');
      bg.addColorStop(0.55, track.albumColor);
      bg.addColorStop(1, '#120e0c');
    } else {
      bg.addColorStop(0, '#1e1714');
      bg.addColorStop(1, '#2d211b');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 288);

    // Subtle scanlines
    ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
    for (let y = 0; y < 288; y += 6) {
      ctx.fillRect(0, y, 512, 2);
    }

    if (track) {
      // Vinyl graphic on left
      const cx = 132;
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

      // Label center
      ctx.beginPath();
      ctx.arc(cx, cy, 24, 0, Math.PI * 2);
      ctx.fillStyle = track.labelColor;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx, cy, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#111111';
      ctx.fill();

      // Track Info on right
      ctx.fillStyle = track.accentColor;
      ctx.font = 'bold 14px system-ui, sans-serif';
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
        236,
        102
      );

      ctx.fillStyle = '#fff8f0';
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.fillText(track.title, 236, 142, 250);

      ctx.fillStyle = 'rgba(255, 240, 224, 0.78)';
      ctx.font = '18px system-ui, sans-serif';
      ctx.fillText(track.artist, 236, 174, 250);

      // Decorative equalizer bars
      const barCount = 14;
      for (let i = 0; i < barCount; i++) {
        const h = isPlaying ? 12 + ((i * 19 + 11) % 34) : 6;
        ctx.fillStyle = track.accentColor;
        ctx.fillRect(236 + i * 16, 228 - h, 9, h);
      }
    } else {
      ctx.fillStyle = '#f5d5b5';
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('COZY VINYL LOUNGE', 256, 130);

      ctx.fillStyle = 'rgba(245, 213, 181, 0.7)';
      ctx.font = '16px system-ui, sans-serif';
      ctx.fillText('Click vào máy phát đĩa để chọn nhạc', 256, 166);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;

  // If the track has a real album cover (e.g. Spotify), draw it onto the TV screen
  if (track?.coverUrl && ctx) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      ctx.save();
      const x = 44;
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
      ctx.drawImage(img, x, y, size, size);
      ctx.restore();
      texture.needsUpdate = true;
    };
    img.src = track.coverUrl;
  }

  return texture;
}
