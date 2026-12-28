import * as THREE from 'three';

/**
 * Generates a warm stylized oak wood-plank CanvasTexture for Floor_Walkable.
 */
export function createWoodFloorTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Base warm honey-oak fill
    ctx.fillStyle = '#9c6b43';
    ctx.fillRect(0, 0, size, size);

    const plankCount = 8;
    const plankW = size / plankCount;
    const tones = [
      '#a6744a',
      '#94643d',
      '#9f6e44',
      '#8d5d38',
      '#a8774d',
      '#97673f',
      '#a17147',
      '#90603a',
    ];

    for (let i = 0; i < plankCount; i++) {
      const x = i * plankW;
      ctx.fillStyle = tones[i % tones.length];
      ctx.fillRect(x, 0, plankW, size);

      // Subtle vertical wood grain fibers
      for (let g = 0; g < 26; g++) {
        const gx = x + ((g * 19 + i * 11) % (plankW - 6)) + 3;
        ctx.strokeStyle =
          g % 2 === 0
            ? 'rgba(72, 42, 20, 0.14)'
            : 'rgba(225, 178, 128, 0.11)';
        ctx.lineWidth = 1.2 + (g % 3) * 0.6;
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        for (let y = 0; y <= size; y += 64) {
          const wave = Math.sin(y * 0.012 + i * 2.1 + g) * 2.5;
          ctx.lineTo(gx + wave, y);
        }
        ctx.stroke();
      }

      // Horizontal plank end-joint staggered per column
      const jointY = ((i * 293 + 140) % (size - 160)) + 80;
      ctx.fillStyle = 'rgba(54, 32, 16, 0.42)';
      ctx.fillRect(x, jointY, plankW, 3);

      // Vertical seam between planks
      ctx.fillStyle = 'rgba(54, 32, 16, 0.48)';
      ctx.fillRect(x, 0, 3, size);
      ctx.fillStyle = 'rgba(235, 195, 148, 0.12)';
      ctx.fillRect(x + 3, 0, 1.5, size);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a fine warm walnut/oak wood-grain CanvasTexture for wall bookshelves.
 */
export function createWoodShelfTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, '#9c683f');
    grad.addColorStop(0.5, '#8e5c36');
    grad.addColorStop(1, '#98643c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Horizontal wood grain streaks
    for (let i = 0; i < 65; i++) {
      const y = (i / 65) * size;
      ctx.strokeStyle =
        i % 3 === 0
          ? 'rgba(58, 34, 16, 0.18)'
          : 'rgba(220, 172, 120, 0.12)';
      ctx.lineWidth = 1 + (i % 3) * 0.7;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= size; x += 32) {
        const wave = Math.sin(x * 0.018 + i * 0.7) * 2.2;
        ctx.lineTo(x, y + wave);
      }
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.needsUpdate = true;
  return tex;
}
