import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

export interface SpeakerEmitter {
  origin: [number, number, number];
  /** Unit-ish outward horizontal direction [dx, dz] so corner speakers emit cleanly into the room */
  dirXZ: [number, number];
}

interface SpeakerMusicNotesProps {
  emitters: SpeakerEmitter[];
  isPlaying: boolean;
}

const NOTE_SYMBOLS = ['♪', '♫', '♩', '♬'] as const;
const NOTE_COLORS = ['#ffe3a8', '#ffb88c', '#fff3d6', '#ffd099'] as const;
const NOTES_PER_SPEAKER = 5;

function createNoteTexture(symbol: string, color: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.fillStyle = color;
    ctx.font = 'bold 78px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(symbol, 64, 68);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface NoteParticle {
  speakerIdx: number;
  texIdx: number;
  phase: number;
  speed: number;
  swayAmp: number;
  swayFreq: number;
  forwardSpread: number;
  zSpread: number;
}

/**
 * Lightweight floating musical notes (♪ ♫ ♩ ♬) drifting gracefully
 * out of the left & right speakers whenever the vinyl is playing.
 */
export function SpeakerMusicNotes({ emitters, isPlaying }: SpeakerMusicNotesProps) {
  const spriteRefs = useRef<(THREE.Sprite | null)[]>([]);
  const masterFadeRef = useRef(0);

  const textures = useMemo(
    () =>
      NOTE_SYMBOLS.map((sym, idx) =>
        createNoteTexture(sym, NOTE_COLORS[idx % NOTE_COLORS.length])
      ),
    []
  );

  useEffect(() => {
    return () => {
      textures.forEach((t) => t.dispose());
    };
  }, [textures]);

  const particles = useMemo<NoteParticle[]>(() => {
    const list: NoteParticle[] = [];
    for (let s = 0; s < emitters.length; s++) {
      for (let i = 0; i < NOTES_PER_SPEAKER; i++) {
        list.push({
          speakerIdx: s,
          texIdx: (s * 2 + i) % NOTE_SYMBOLS.length,
          phase: i / NOTES_PER_SPEAKER + s * 0.13,
          speed: 0.28 + ((i * 7 + s * 3) % 5) * 0.035,
          swayAmp: 0.045 + (i % 3) * 0.02,
          swayFreq: 2.2 + (i % 4) * 0.55,
          forwardSpread: 0.16 + (i % 3) * 0.06,
          zSpread: ((i % 3) - 1) * 0.07,
        });
      }
    }
    return list;
  }, [emitters.length]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const targetFade = isPlaying ? 1 : 0;
    masterFadeRef.current = THREE.MathUtils.lerp(
      masterFadeRef.current,
      targetFade,
      dt * 4.5
    );

    const t = state.clock.elapsedTime;
    const globalOpacity = masterFadeRef.current;

    particles.forEach((p, idx) => {
      const sprite = spriteRefs.current[idx];
      const emitter = emitters[p.speakerIdx];
      if (!sprite || !emitter) return;

      if (globalOpacity < 0.01) {
        sprite.visible = false;
        return;
      }

      sprite.visible = true;
      const life = (t * p.speed + p.phase) % 1;
      const [ox, oy, oz] = emitter.origin;
      const [dx, dz] = emitter.dirXZ;

      // Drift gently out from speaker woofer and rise smoothly upward (+Y)
      const sway = Math.sin(t * p.swayFreq + p.phase * 12) * p.swayAmp;
      const x = ox + dx * (0.04 + life * p.forwardSpread) + (-dz) * sway;
      const y = oy + 0.04 + life * 0.78;
      const z = oz + dz * (0.04 + life * p.forwardSpread) + dx * sway + p.zSpread * life;

      sprite.position.set(x, y, z);

      // Smooth fade-in then fade-out over the note's lifetime
      const lifeFade = Math.sin(life * Math.PI);
      const scale = 0.14 + lifeFade * 0.13;
      sprite.scale.set(scale, scale, 1);

      const mat = sprite.material as THREE.SpriteMaterial;
      mat.opacity = lifeFade * globalOpacity * 0.95;
      mat.rotation = Math.sin(t * 2.0 + p.phase * 8) * 0.18;
    });
  });

  if (emitters.length === 0) return null;

  return (
    <group name="Speaker_Music_Notes">
      {particles.map((p, idx) => (
        <sprite
          key={idx}
          ref={(el) => {
            spriteRefs.current[idx] = el;
          }}
          renderOrder={2}
          visible={false}
        >
          <spriteMaterial
            map={textures[p.texIdx]}
            transparent
            opacity={0}
            depthWrite={false}
          />
        </sprite>
      ))}
    </group>
  );
}
