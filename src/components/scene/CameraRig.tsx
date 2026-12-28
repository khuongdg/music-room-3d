import { useEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import gsap from 'gsap';
import { useRoomStore } from '../../store/useRoomStore';
import type { CameraPreset, Vec3 } from '../../types/room';

const CAMERA_PRESETS: Record<CameraPreset, { pos: Vec3; target: Vec3 }> = {
  overview: {
    pos: [-4.8, 3.6, 4.8],
    target: [0, 1.35, 0],
  },
  shelf: {
    pos: [-0.8, 2.35, -0.1],
    target: [1.5, 2.15, -0.2],
  },
  turntable: {
    pos: [-0.35, 1.85, 1.2],
    target: [1.46, 1.25, 0.82],
  },
  sofa: {
    pos: [-1.8, 1.8, 1.6],
    target: [-0.54, 0.85, -1.0],
  },
  clock: {
    pos: [0.68, 3.29, 1.5],
    target: [1.89, 3.29, 1.5],
  },
  poster: {
    pos: [0.08, 3.34, 0.12],
    target: [1.93, 3.34, 0.12],
  },
  poster_htb: {
    pos: [0.45, 2.26, 1.63],
    target: [1.9, 2.26, 1.63],
  },
  poster_shinkai: {
    pos: [0.86, 1.54, -0.33],
    target: [0.86, 1.54, -1.88],
  },
};

const CLOSEUP_PRESETS = new Set<CameraPreset>([
  'shelf',
  'clock',
  'poster',
  'poster_htb',
  'poster_shinkai',
]);

function getResponsivePreset(
  presetName: CameraPreset,
  isPortrait: boolean
): { pos: Vec3; target: Vec3 } {
  const base = CAMERA_PRESETS[presetName];
  if (!isPortrait) return base;

  // On portrait mobile screens, pull the camera slightly further back along its view ray
  // so the room / posters / shelves fit comfortably without horizontal clipping
  const scale =
    presetName === 'overview'
      ? 1.52
      : presetName === 'poster' || presetName === 'shelf'
        ? 1.45
        : presetName === 'clock' ||
            presetName === 'poster_htb' ||
            presetName === 'poster_shinkai'
          ? 1.28
          : 1.22;

  const [tx, ty, tz] = base.target;
  const [px, py, pz] = base.pos;
  return {
    target: base.target,
    pos: [
      tx + (px - tx) * scale,
      ty + (py - ty) * scale,
      tz + (pz - tz) * scale,
    ],
  };
}

export function CameraRig() {
  const { camera, size } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const cameraPreset = useRoomStore((s) => s.cameraPreset);
  const isPortrait = size.width < 768 || size.width / Math.max(size.height, 1) < 0.85;

  const stopCameraTweens = () => {
    gsap.killTweensOf(camera.position);
    if (controlsRef.current) {
      gsap.killTweensOf(controlsRef.current.target);
    }
  };

  useEffect(() => {
    const preset = getResponsivePreset(cameraPreset, isPortrait);
    if (!preset || !controlsRef.current) return;

    stopCameraTweens();

    gsap.to(camera.position, {
      x: preset.pos[0],
      y: preset.pos[1],
      z: preset.pos[2],
      duration: 1.05,
      ease: 'power3.inOut',
    });

    gsap.to(controlsRef.current.target, {
      x: preset.target[0],
      y: preset.target[1],
      z: preset.target[2],
      duration: 1.05,
      ease: 'power3.inOut',
      onUpdate: () => {
        controlsRef.current?.update();
      },
    });
  }, [camera, cameraPreset, isPortrait]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const preset = useRoomStore.getState().cameraPreset;
      if (
        e.key === 'Escape' &&
        (preset === 'clock' ||
          preset === 'poster' ||
          preset === 'poster_htb' ||
          preset === 'poster_shinkai')
      ) {
        useRoomStore.getState().setCameraPreset('overview');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleControlsEnd = () => {
    const controls = controlsRef.current;
    if (!controls) return;

    const store = useRoomStore.getState();
    const [cx, cy, cz] = CAMERA_PRESETS.overview.target;
    const distFromTarget = Math.hypot(
      camera.position.x - controls.target.x,
      camera.position.y - controls.target.y,
      camera.position.z - controls.target.z
    );

    if (CLOSEUP_PRESETS.has(store.cameraPreset)) {
      const preset = getResponsivePreset(store.cameraPreset, isPortrait);
      const movedDist = Math.hypot(
        camera.position.x - preset.pos[0],
        camera.position.y - preset.pos[1],
        camera.position.z - preset.pos[2]
      );
      if (movedDist > 0.35) {
        store.setCameraPreset('overview');
        store.setStatusMessage('Đã quay lại góc nhìn toàn phòng.');
      }
      return;
    }

    // If zoomed out from turntable/sofa, smoothly return to centered overview
    const zoomOutThreshold = isPortrait ? 5.2 : 3.8;
    if (store.cameraPreset !== 'overview' && distFromTarget > zoomOutThreshold) {
      store.setCameraPreset('overview');
      store.setStatusMessage('Đã quay lại góc nhìn toàn phòng.');
      return;
    }

    // When zoomed out in overview, always recenter the room in the middle of the screen
    const targetOffset = Math.hypot(
      controls.target.x - cx,
      controls.target.y - cy,
      controls.target.z - cz
    );
    if (distFromTarget > (isPortrait ? 5.5 : 4.2) && targetOffset > 0.1) {
      gsap.killTweensOf(controls.target);
      gsap.to(controls.target, {
        x: cx,
        y: cy,
        z: cz,
        duration: 0.65,
        ease: 'power2.out',
        onUpdate: () => {
          controls.update();
        },
      });
    }
  };

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.07}
      enableRotate
      enableZoom
      enablePan
      minDistance={0.75}
      maxDistance={isPortrait ? 16 : 12}
      minPolarAngle={0.15}
      maxPolarAngle={Math.PI / 2 - 0.02}
      onStart={stopCameraTweens}
      onEnd={handleControlsEnd}
    />
  );
}
