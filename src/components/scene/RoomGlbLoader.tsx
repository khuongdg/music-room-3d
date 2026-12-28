import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useGLTF, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import gsap from 'gsap';
import { ROOM_MESH_NAMES, ROOM_MODEL_URL } from '../../constants/meshNames';
import { useRoomStore } from '../../store/useRoomStore';
import { getTrackById, VINYL_TRACKS } from '../../data/vinylTracks';
import {
  createTvScreenController,
  type TvScreenController,
} from '../../utils/tvTexture';
import {
  createWoodFloorTexture,
  createWoodShelfTexture,
} from '../../utils/woodTexture';
import { isPointOnLoungeChair, LOUNGE_CHAIR_3D } from '../../utils/roomCollision';
import { SpeakerMusicNotes, type SpeakerEmitter } from './SpeakerMusicNotes';

const INTERACTIVE_MESH_NAMES = new Set<string>([
  ROOM_MESH_NAMES.FLOOR_WALKABLE,
  ROOM_MESH_NAMES.TURNTABLE_BODY,
  ROOM_MESH_NAMES.TURNTABLE_LID,
  ROOM_MESH_NAMES.TURNTABLE_PLATTER,
  ROOM_MESH_NAMES.TURNTABLE_TONEARM,
  ROOM_MESH_NAMES.SOFA_SEAT,
  ROOM_MESH_NAMES.LAMP_SWITCH,
  ROOM_MESH_NAMES.LAMP_SHADE,
  ROOM_MESH_NAMES.CLOCK_FACE,
  ROOM_MESH_NAMES.CLOCK_HAND_HOUR,
  ROOM_MESH_NAMES.CLOCK_HAND_MINUTE,
  ...ROOM_MESH_NAMES.VINYL_SLOTS,
]);

/**
 * Multi-material Blender meshes are split by GLTFLoader into a parent Group
 * (named e.g. "Turntable_Body") with child Meshes ("Turntable_Body_1", ...).
 * Walk up the parent chain to find the named interactive node.
 */
function findInteractiveNode(obj: THREE.Object3D | null): THREE.Object3D | null {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (INTERACTIVE_MESH_NAMES.has(cur.name)) return cur;
    cur = cur.parent;
  }
  return null;
}

const SHELF_SLEEVE_POSTERS = [
  {
    name: 'Shelf_Poster_Taylor',
    url: '/assets/taylor_poster.webp',
    position: [1.9203, 2.9133, -1.3538] as [number, number, number],
    tiltRad: (13.26 * Math.PI) / 180,
  },
  {
    name: 'Shelf_Poster_Adele21',
    url: '/assets/adele_21_poster.jpg',
    position: [1.9186, 2.9135, -0.8641] as [number, number, number],
    tiltRad: (13.26 * Math.PI) / 180,
  },
  {
    name: 'Shelf_Poster_Eternal',
    url: '/assets/eternal_poster.jpg',
    position: [1.9203, 2.9133, -0.373] as [number, number, number],
    tiltRad: (13.26 * Math.PI) / 180,
  },
  {
    name: 'Shelf_Poster_PKL',
    url: '/assets/pkl_poster.jpg',
    position: [1.9187, 2.9148, 0.1221] as [number, number, number],
    tiltRad: (13.01 * Math.PI) / 180,
  },
] as const;

/**
 * Loads /public/models/room.glb (Draco-enabled) and automatically binds
 * interactive behaviors to meshes named according to docs/BLENDER_EXPORT_GUIDE.md.
 */
export function RoomGlbLoader() {
  const { gl } = useThree();
  const { scene } = useGLTF(ROOM_MODEL_URL, true);
  const posterTexture = useTexture('/assets/VTCB_Poster.avif');
  const htbPosterTexture = useTexture('/assets/htb_poster.webp');
  const shinkaiPosterTexture = useTexture('/assets/shinkai_poster.avif');
  const shelfTextures = useTexture(SHELF_SLEEVE_POSTERS.map((p) => p.url));

  useEffect(() => {
    const maxAniso = Math.min(gl.capabilities.getMaxAnisotropy(), 8);
    [posterTexture, htbPosterTexture, shinkaiPosterTexture, ...shelfTextures].forEach(
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = maxAniso;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.generateMipmaps = true;
        tex.needsUpdate = true;
      }
    );
  }, [gl, posterTexture, htbPosterTexture, shinkaiPosterTexture, shelfTextures]);

  const turntablePhase = useRoomStore((s) => s.turntablePhase);
  const mountedTrackId = useRoomStore((s) => s.mountedTrackId);
  const customTracks = useRoomStore((s) => s.customTracks);
  const lampOn = useRoomStore((s) => s.lampOn);
  const stringLightsOn = useRoomStore((s) => s.stringLightsOn);
  const wallLightOn = useRoomStore((s) => s.wallLightOn);
  const cameraPreset = useRoomStore((s) => s.cameraPreset);
  const setGlbLoaded = useRoomStore((s) => s.setGlbLoaded);

  const lidRef = useRef<THREE.Object3D | null>(null);
  const platterRef = useRef<THREE.Object3D | null>(null);
  const tonearmRef = useRef<THREE.Object3D | null>(null);
  const tvMeshRef = useRef<THREE.Mesh | null>(null);
  const tvControllerRef = useRef<TvScreenController | null>(null);
  const lampShadeRef = useRef<THREE.Object3D | null>(null);
  const stringLightsRef = useRef<THREE.Object3D | null>(null);
  const speakerLRef = useRef<THREE.Object3D | null>(null);
  const speakerRRef = useRef<THREE.Object3D | null>(null);
  const speakerLCenterRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const speakerRCenterRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const speakerLBasePosRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const speakerRBasePosRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const [speakerEmitters, setSpeakerEmitters] = useState<SpeakerEmitter[]>([]);
  const clockHourRef = useRef<THREE.Object3D | null>(null);
  const clockMinuteRef = useRef<THREE.Object3D | null>(null);
  const clockSecondRef = useRef<THREE.Group | null>(null);
  const clockHubLocalPos = useRef<[number, number, number]>([1.926, 3.731, 0.859]);
  const lastClockSecondRef = useRef<number>(-1);

  const clockDigital = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return { canvas, texture };
  }, []);

  useEffect(() => {
    return () => {
      clockDigital.texture.dispose();
    };
  }, [clockDigital]);

  const mountedTrack = useMemo(
    () => getTrackById(mountedTrackId, customTracks),
    [mountedTrackId, customTracks]
  );

  useEffect(() => {
    setGlbLoaded(true);

    // Apply cozy material upgrades: muted terracotta-orange curtains, wood-grain floor & bookshelves
    const maxAniso = Math.min(gl.capabilities.getMaxAnisotropy(), 8);
    const woodFloorTex = createWoodFloorTexture();
    const woodShelfTex = createWoodShelfTexture();
    woodFloorTex.anisotropy = maxAniso;
    woodShelfTex.anisotropy = maxAniso;

    scene.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        const std = m as THREE.MeshStandardMaterial;
        if (!std || !('color' in std)) return;

        // 1. Curtains -> warm muted terracotta orange (not overly bright)
        if (std.name === 'Material.061') {
          std.color.set('#cc7448');
          std.roughness = 0.92;
          std.metalness = 0;
          std.needsUpdate = true;
        }

        // 2. Floor -> warm honey-oak wood grain planks
        if (std.name === 'Material.018') {
          std.map = woodFloorTex;
          std.color.set('#ffffff');
          std.roughness = 0.78;
          std.metalness = 0.02;
          std.needsUpdate = true;
        }

        // 3. Bookshelves (Material.041) & vinyl wall shelf (Material.112) -> warm walnut/oak wood grain
        if (std.name === 'Material.041' || std.name === 'Material.112') {
          std.map = woodShelfTex;
          std.color.set('#ffffff');
          std.roughness = 0.72;
          std.metalness = 0.04;
          std.needsUpdate = true;
        }
      });
    });

    lidRef.current = scene.getObjectByName(ROOM_MESH_NAMES.TURNTABLE_LID) ?? null;
    platterRef.current = scene.getObjectByName(ROOM_MESH_NAMES.TURNTABLE_PLATTER) ?? null;
    tonearmRef.current = scene.getObjectByName(ROOM_MESH_NAMES.TURNTABLE_TONEARM) ?? null;

    const tvObj = scene.getObjectByName(ROOM_MESH_NAMES.TV_SCREEN);
    if (tvObj && (tvObj as THREE.Mesh).isMesh) {
      tvMeshRef.current = tvObj as THREE.Mesh;
    }

    lampShadeRef.current = scene.getObjectByName(ROOM_MESH_NAMES.LAMP_SHADE) ?? null;
    stringLightsRef.current = scene.getObjectByName(ROOM_MESH_NAMES.STRING_LIGHTS) ?? null;

    // Cache Speaker_L and Speaker_R local centers so they pulse smoothly in-place
    const spL = scene.getObjectByName(ROOM_MESH_NAMES.SPEAKER_L) ?? null;
    const spR = scene.getObjectByName(ROOM_MESH_NAMES.SPEAKER_R) ?? null;
    speakerLRef.current = spL;
    speakerRRef.current = spR;

    const emitters: SpeakerEmitter[] = [];
    if (spL) {
      speakerLBasePosRef.current.copy(spL.position);
      scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(spL);
      const localCtr = box.getCenter(new THREE.Vector3());
      scene.worldToLocal(localCtr);
      speakerLCenterRef.current.copy(localCtr);
      // Exact front woofer cone center of Speaker_L (measured from Material.083)
      emitters.push({
        origin: [1.43, 1.62, -2.02],
        dirXZ: [-0.35, 0.2],
      });
    }
    if (spR) {
      speakerRBasePosRef.current.copy(spR.position);
      scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(spR);
      const localCtr = box.getCenter(new THREE.Vector3());
      scene.worldToLocal(localCtr);
      speakerRCenterRef.current.copy(localCtr);
      // Exact front woofer cone center of Speaker_R (measured from Material.083)
      emitters.push({
        origin: [1.44, 1.62, 0.99],
        dirXZ: [-0.45, -0.2],
      });
    }
    setSpeakerEmitters(emitters);

    clockHourRef.current = scene.getObjectByName(ROOM_MESH_NAMES.CLOCK_HAND_HOUR) ?? null;
    clockMinuteRef.current = scene.getObjectByName(ROOM_MESH_NAMES.CLOCK_HAND_MINUTE) ?? null;
    const clockFaceObj = scene.getObjectByName(ROOM_MESH_NAMES.CLOCK_FACE);
    if (clockFaceObj) {
      clockFaceObj.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (!mesh.isMesh) return;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          const std = m as THREE.MeshStandardMaterial;
          if ('roughness' in std) {
            std.roughness = 0.96;
            std.metalness = 0;
            std.needsUpdate = true;
          }
        });
      });
    }
    if (clockMinuteRef.current) {
      clockHubLocalPos.current = [
        clockMinuteRef.current.position.x - 0.008,
        clockMinuteRef.current.position.y,
        clockMinuteRef.current.position.z,
      ];
    }

    return () => {
      setGlbLoaded(false);
      woodFloorTex.dispose();
      woodShelfTex.dispose();
    };
  }, [gl, scene, setGlbLoaded]);

  // Update TV screen controller whenever track or playing state changes
  useEffect(() => {
    if (!tvMeshRef.current) return;
    const controller = createTvScreenController(
      mountedTrack,
      turntablePhase === 'playing'
    );
    // glTF UVs use flipY = false
    controller.texture.flipY = false;
    controller.texture.anisotropy = Math.min(gl.capabilities.getMaxAnisotropy(), 8);
    const mat = new THREE.MeshBasicMaterial({ map: controller.texture });
    tvMeshRef.current.material = mat;
    tvControllerRef.current = controller;
    return () => {
      tvControllerRef.current = null;
      controller.dispose();
      mat.dispose();
    };
  }, [gl, mountedTrack, turntablePhase]);

  // Warm translucent glow shining through the floor lamp shade when ON
  useEffect(() => {
    const shade = lampShadeRef.current;
    if (!shade) return;
    shade.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        const std = m as THREE.MeshStandardMaterial;
        if ('emissive' in std) {
          std.emissive.set(lampOn ? '#a8a238' : '#000000');
          std.emissiveIntensity = lampOn ? 0.45 : 0;
          std.roughness = 0.88;
          std.metalness = 0;
          std.transparent = false;
          std.opacity = 1.0;
          std.side = THREE.DoubleSide;
          std.needsUpdate = true;
        }
      });
    });
  }, [lampOn]);

  // Toggle individual fairy-light bulbs emissive glow in String_Lights
  useEffect(() => {
    const strObj = stringLightsRef.current;
    if (!strObj) return;
    strObj.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        const std = m as THREE.MeshStandardMaterial;
        if ('emissive' in std) {
          if (std.emissive.getHex() === 0x000000 && std.color) {
            std.emissive.copy(std.color);
          }
          std.emissiveIntensity = stringLightsOn ? 2.6 : 0.04;
          std.needsUpdate = true;
        }
      });
    });
  }, [stringLightsOn]);

  // Animate Turntable lid & tonearm via GSAP when turntablePhase changes
  // Note: Turntable sits along the +X wall facing -X, so lid hinge aligns with Z axis
  useEffect(() => {
    const lid = lidRef.current;
    const arm = tonearmRef.current;

    if (turntablePhase === 'opening' || turntablePhase === 'placing') {
      if (lid) {
        gsap.to(lid.rotation, { z: -0.18, duration: 0.7, ease: 'power2.out' });
      }
      if (arm) {
        gsap.to(arm.rotation, { y: 0, z: 0, duration: 0.4 });
      }
    } else if (turntablePhase === 'playing') {
      if (lid) {
        gsap.to(lid.rotation, { z: 0, duration: 0.7, ease: 'power2.inOut' });
      }
      if (arm) {
        gsap.to(arm.rotation, { y: -0.32, z: -0.04, duration: 0.7, ease: 'power2.out' });
      }
    } else if (turntablePhase === 'paused') {
      if (arm) {
        gsap.to(arm.rotation, { z: 0.08, duration: 0.4, ease: 'power2.out' });
      }
    } else if (turntablePhase === 'idle' || turntablePhase === 'stopping') {
      if (lid) {
        gsap.to(lid.rotation, { z: 0, duration: 0.65, ease: 'power2.inOut' });
      }
      if (arm) {
        gsap.to(arm.rotation, { y: 0, z: 0, duration: 0.55, ease: 'power2.inOut' });
      }
    }
  }, [turntablePhase]);

  // Spin platter while playing + drive wall clock hands + subtle rhythmic speaker pulse
  useFrame((state, delta) => {
    if (platterRef.current && turntablePhase === 'playing') {
      platterRef.current.rotation.y -= delta * 1.8;
    }

    // Animate TV marquee text & equalizer bars (internally throttled to ~24 FPS)
    const t = state.clock.elapsedTime;
    tvControllerRef.current?.update(t);

    // Gentle horizontal bass pulse on both speakers (Y locked at 1 so top lamps & stools never clip!)
    const isPlayingNow = turntablePhase === 'playing';
    const lerpAmt = Math.min(delta * 14, 1);

    const applySpeakerPulse = (
      obj: THREE.Object3D | null,
      center: THREE.Vector3,
      basePos: THREE.Vector3,
      phaseOffset: number
    ) => {
      if (!obj) return;
      const localBeat = isPlayingNow
        ? Math.pow(0.5 + 0.5 * Math.sin(t * 7.8 + phaseOffset), 2)
        : 0;
      const sx = THREE.MathUtils.lerp(
        obj.scale.x,
        1 + localBeat * 0.048,
        lerpAmt
      );
      const sz = THREE.MathUtils.lerp(
        obj.scale.z,
        1 + localBeat * 0.026,
        lerpAmt
      );
      obj.scale.set(sx, 1, sz);
      // Compensate X/Z so expansion centers on the speaker while Y stays 100% fixed
      obj.position.set(
        basePos.x + center.x * (1 - sx),
        basePos.y,
        basePos.z + center.z * (1 - sz)
      );
    };

    applySpeakerPulse(speakerLRef.current, speakerLCenterRef.current, speakerLBasePosRef.current, 0);
    applySpeakerPulse(speakerRRef.current, speakerRCenterRef.current, speakerRBasePosRef.current, 0.35);

    const now = new Date();
    const seconds = now.getSeconds() + now.getMilliseconds() / 1000;
    const minutes = now.getMinutes() + seconds / 60;
    const hours = (now.getHours() % 12) + minutes / 60;

    // Clock sits on +X wall facing -X: +X rotation sweeps clockwise (12 -> 3 -> 6 -> 9)
    if (clockHourRef.current) {
      clockHourRef.current.rotation.x = (hours / 12) * Math.PI * 2;
    }
    if (clockMinuteRef.current) {
      clockMinuteRef.current.rotation.x = (minutes / 60) * Math.PI * 2;
    }
    if (clockSecondRef.current) {
      clockSecondRef.current.rotation.x = (Math.floor(seconds) / 60) * Math.PI * 2;
    }

    // Redraw digital time printed directly on the clock face below "12" only when zoomed in
    if (useRoomStore.getState().cameraPreset === 'clock') {
      const wholeSec = now.getSeconds();
      if (wholeSec !== lastClockSecondRef.current) {
        lastClockSecondRef.current = wholeSec;
        const ctx = clockDigital.canvas.getContext('2d');
        if (ctx) {
          const hh = String(now.getHours()).padStart(2, '0');
          const mm = String(now.getMinutes()).padStart(2, '0');
          const ss = String(wholeSec).padStart(2, '0');
          ctx.clearRect(0, 0, 256, 64);
          ctx.fillStyle = '#261306';
          ctx.font = '700 36px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`${hh}:${mm}:${ss}`, 128, 34);
          clockDigital.texture.needsUpdate = true;
        }
      }
    }
  });

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    const store = useRoomStore.getState();

    // Check if user clicked on the green lounge chair inside Room_Static_Baked
    if (isPointOnLoungeChair(e.point)) {
      e.stopPropagation();
      store.requestSitChair(
        LOUNGE_CHAIR_3D.seatPos,
        LOUNGE_CHAIR_3D.seatPos,
        LOUNGE_CHAIR_3D.lookAtPos
      );
      return;
    }

    const interactiveNode = findInteractiveNode(e.object);
    if (!interactiveNode) {
      // Clicking an unreachable/static object walks as close as possible to it
      if (Math.abs(e.point.x) <= 2.1 && Math.abs(e.point.z) <= 2.1 && e.point.y <= 2.2) {
        e.stopPropagation();
        store.moveCharacterTo([e.point.x, 0, e.point.z]);
      }
      return;
    }

    e.stopPropagation();
    const obj = interactiveNode;
    const name = obj.name;

    // 1. Walkable floor click
    if (name === ROOM_MESH_NAMES.FLOOR_WALKABLE) {
      store.moveCharacterTo([e.point.x, 0, e.point.z]);
      return;
    }

    // 2. Vinyl slot click
    const matchedTrack = VINYL_TRACKS.find((t) => t.slotMeshName === name);
    if (matchedTrack) {
      const worldPos = new THREE.Vector3();
      obj.getWorldPosition(worldPos);
      store.requestPickVinyl(
        matchedTrack.id,
        [worldPos.x + 0.6, 0, worldPos.z],
        [worldPos.x, worldPos.y, worldPos.z]
      );
      return;
    }

    // 3. Turntable click (use Box3 center so origin at [0,0,0] on Turntable_Body doesn't skew position)
    if (
      name === ROOM_MESH_NAMES.TURNTABLE_BODY ||
      name === ROOM_MESH_NAMES.TURNTABLE_LID ||
      name === ROOM_MESH_NAMES.TURNTABLE_PLATTER ||
      name === ROOM_MESH_NAMES.TURNTABLE_TONEARM
    ) {
      const turntableRoot =
        scene.getObjectByName(ROOM_MESH_NAMES.TURNTABLE_BODY) ?? obj;
      const worldCenter = new THREE.Box3()
        .setFromObject(turntableRoot)
        .getCenter(new THREE.Vector3());
      store.requestInteractTurntable(
        [0.62, 0, Math.min(worldCenter.z, 0.92)],
        [worldCenter.x, worldCenter.y, worldCenter.z]
      );
      return;
    }

    // 4. Sofa click -> walk to front corridor of sofa, then sit onto Sofa_Seat
    if (name === ROOM_MESH_NAMES.SOFA_SEAT) {
      const worldCenter = new THREE.Box3()
        .setFromObject(obj)
        .getCenter(new THREE.Vector3());
      store.requestSitSofa([worldCenter.x, 0, -0.42], [1.47, 1.2, 0.1]);
      return;
    }

    // 5. Lamp click -> walk near the floor lamp and toggle it
    if (name === ROOM_MESH_NAMES.LAMP_SWITCH || name === ROOM_MESH_NAMES.LAMP_SHADE) {
      const worldCenter = new THREE.Box3()
        .setFromObject(obj)
        .getCenter(new THREE.Vector3());
      store.requestToggleLamp(
        [worldCenter.x, 0, worldCenter.z],
        [worldCenter.x, worldCenter.y, worldCenter.z]
      );
      return;
    }

    // 6. Wall Clock click -> zoom camera in/out
    if (
      name === ROOM_MESH_NAMES.CLOCK_FACE ||
      name === ROOM_MESH_NAMES.CLOCK_HAND_HOUR ||
      name === ROOM_MESH_NAMES.CLOCK_HAND_MINUTE
    ) {
      if (store.cameraPreset === 'clock') {
        store.setCameraPreset('overview');
        store.setStatusMessage('Đã quay lại góc nhìn toàn phòng.');
      } else {
        store.setCameraPreset('clock');
        store.setStatusMessage('Đang xem đồng hồ thời gian thực.');
      }
    }
  };

  const handlePointerOver = (e: ThreeEvent<PointerEvent>) => {
    const interactiveNode = findInteractiveNode(e.object);
    if (interactiveNode || isPointOnLoungeChair(e.point)) {
      e.stopPropagation();
      document.body.style.cursor = 'pointer';
    }
  };

  const handlePointerOut = () => {
    document.body.style.cursor = 'auto';
  };

  // Center Floor_Walkable (originally at [0.04, 0.44, -0.64]) onto world origin [0, 0, 0]
  return (
    <group position={[-0.04, -0.44, 0.64]}>
      <primitive
        object={scene}
        onClick={handleClick}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
      />

      {/* 4 Vinyl Album Sleeve Covers on the Wall Shelf (click to zoom to shelf) */}
      {SHELF_SLEEVE_POSTERS.map((sleeve, idx) => (
        <mesh
          key={sleeve.name}
          name={sleeve.name}
          position={sleeve.position}
          rotation={new THREE.Euler(-sleeve.tiltRad, -Math.PI / 2, 0, 'YXZ')}
          onClick={(e) => {
            e.stopPropagation();
            const store = useRoomStore.getState();
            if (store.cameraPreset === 'shelf') {
              store.setCameraPreset('overview');
              store.setStatusMessage('Đã quay lại góc nhìn toàn phòng.');
            } else {
              store.setCameraPreset('shelf');
              store.setStatusMessage('Đang xem kệ đĩa than.');
            }
          }}
          onPointerOver={(e) => {
            e.stopPropagation();
            document.body.style.cursor = 'pointer';
          }}
          onPointerOut={() => {
            document.body.style.cursor = 'auto';
          }}
        >
          <planeGeometry args={[0.454, 0.454]} />
          <meshStandardMaterial
            map={shelfTextures[idx]}
            emissiveMap={shelfTextures[idx]}
            emissive="#fff8ee"
            emissiveIntensity={0.34}
            roughness={0.82}
            metalness={0}
          />
        </mesh>
      ))}

      {/* Vertical Poster 1: htb_poster.webp (click to zoom) */}
      <mesh
        position={[1.939, 2.7005, 0.9943]}
        rotation={[0, -Math.PI / 2, 0]}
        name="Wall_Poster_HTB"
        onClick={(e) => {
          e.stopPropagation();
          const store = useRoomStore.getState();
          if (store.cameraPreset === 'poster_htb') {
            store.setCameraPreset('overview');
            store.setStatusMessage('Đã quay lại góc nhìn toàn phòng.');
          } else {
            store.setCameraPreset('poster_htb');
            store.setStatusMessage('Đang xem tranh Hoàng Tử Bé.');
          }
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          document.body.style.cursor = 'auto';
        }}
      >
        <planeGeometry args={[0.602, 0.818]} />
        <meshStandardMaterial
          map={htbPosterTexture}
          emissiveMap={htbPosterTexture}
          emissive="#fff8ee"
          emissiveIntensity={0.32}
          roughness={0.82}
          metalness={0}
        />
      </mesh>

      {/* Vertical Poster 2: shinkai_poster.avif (click to zoom) */}
      <mesh
        position={[0.8983, 1.9772, -2.5175]}
        rotation={[0, 0, 0]}
        name="Wall_Poster_Shinkai"
        onClick={(e) => {
          e.stopPropagation();
          const store = useRoomStore.getState();
          if (store.cameraPreset === 'poster_shinkai') {
            store.setCameraPreset('overview');
            store.setStatusMessage('Đã quay lại góc nhìn toàn phòng.');
          } else {
            store.setCameraPreset('poster_shinkai');
            store.setStatusMessage('Đang xem tranh treo tường.');
          }
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          document.body.style.cursor = 'auto';
        }}
      >
        <planeGeometry args={[0.645, 0.878]} />
        <meshStandardMaterial
          map={shinkaiPosterTexture}
          emissiveMap={shinkaiPosterTexture}
          emissive="#fff8ee"
          emissiveIntensity={0.34}
          roughness={0.82}
          metalness={0}
        />
      </mesh>

      {/* Wall Poster mounted cleanly inside the framed canvas (click to zoom) + warm inner LED border */}
      <group position={[1.974, 3.778, -0.523]} rotation={[0, -Math.PI / 2, 0]}>
        <mesh
          name="Wall_Poster_VTCB"
          onClick={(e) => {
            e.stopPropagation();
            const store = useRoomStore.getState();
            if (store.cameraPreset === 'poster') {
              store.setCameraPreset('overview');
              store.setStatusMessage('Đã quay lại góc nhìn toàn phòng.');
            } else {
              store.setCameraPreset('poster');
              store.setStatusMessage('Đang xem tranh treo tường.');
            }
          }}
          onPointerOver={(e) => {
            e.stopPropagation();
            document.body.style.cursor = 'pointer';
          }}
          onPointerOut={() => {
            document.body.style.cursor = 'auto';
          }}
        >
          <planeGeometry args={[1.565, 0.963]} />
          <meshStandardMaterial
            map={posterTexture}
            emissiveMap={posterTexture}
            emissive="#fff6e6"
            emissiveIntensity={wallLightOn ? 0.58 : 0.28}
            roughness={0.9}
            metalness={0}
          />
        </mesh>

        {/* Sleek warm gallery LED strip tucked along the 4 inner edges of the frame */}
        {[
          { pos: [0, 0.481, 0.008] as [number, number, number], size: [1.568, 0.01, 0.008] as [number, number, number] },
          { pos: [0, -0.481, 0.008] as [number, number, number], size: [1.568, 0.01, 0.008] as [number, number, number] },
          { pos: [-0.782, 0, 0.008] as [number, number, number], size: [0.01, 0.966, 0.008] as [number, number, number] },
          { pos: [0.782, 0, 0.008] as [number, number, number], size: [0.01, 0.966, 0.008] as [number, number, number] },
        ].map((bar, i) => (
          <mesh key={i} position={bar.pos}>
            <boxGeometry args={bar.size} />
            <meshStandardMaterial
              color="#ffe4b5"
              emissive="#ffc470"
              emissiveIntensity={wallLightOn ? 2.2 : 0.05}
              roughness={0.3}
            />
          </mesh>
        ))}
      </group>

      {/* Symmetric Wall Sconce Lamps (right above clock & mirrored left of poster) */}
      {[0.859, -1.905].map((zPos, idx) => (
        <group
          key={zPos}
          position={[1.96, 4.29, zPos]}
          name={idx === 0 ? 'Wall_Clock_Lamp' : 'Wall_Left_Lamp'}
          onClick={(e) => {
            e.stopPropagation();
            useRoomStore.getState().toggleWallLight();
          }}
          onPointerOver={(e) => {
            e.stopPropagation();
            document.body.style.cursor = 'pointer';
          }}
          onPointerOut={() => {
            document.body.style.cursor = 'auto';
          }}
        >
          {/* Brass wall mount backplate */}
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.055, 0.055, 0.02, 20]} />
            <meshStandardMaterial color="#b88b4a" metalness={0.65} roughness={0.35} />
          </mesh>

          {/* Horizontal arm extending inward (-X) */}
          <mesh position={[-0.08, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.012, 0.012, 0.16, 12]} />
            <meshStandardMaterial color="#c49552" metalness={0.65} roughness={0.35} />
          </mesh>

          {/* Socket collar */}
          <mesh position={[-0.16, -0.025, 0]}>
            <cylinderGeometry args={[0.022, 0.026, 0.05, 16]} />
            <meshStandardMaterial color="#b88b4a" metalness={0.65} roughness={0.35} />
          </mesh>

          {/* Cozy conical shade angled slightly down */}
          <mesh position={[-0.16, -0.095, 0]} rotation={[0, 0, -0.12]}>
            <cylinderGeometry args={[0.042, 0.115, 0.12, 24, 1, true]} />
            <meshStandardMaterial
              color="#4a5530"
              emissive="#ffaa4c"
              emissiveIntensity={wallLightOn ? 0.22 : 0}
              roughness={0.6}
              side={THREE.DoubleSide}
            />
          </mesh>

          {/* Warm glowing bulb */}
          <mesh position={[-0.16, -0.105, 0]}>
            <sphereGeometry args={[0.036, 16, 16]} />
            <meshStandardMaterial
              color="#fff3d6"
              emissive="#ffbe6b"
              emissiveIntensity={wallLightOn ? 1.8 : 0.05}
              roughness={0.3}
            />
          </mesh>

          {/* Soft warm glow */}
          <pointLight
            position={[-0.38, -0.22, 0]}
            intensity={wallLightOn ? 0.75 : 0}
            distance={2.8}
            decay={1.6}
            color="#ffba66"
          />
        </group>
      ))}

      {/* Digital time rendered directly on the clock face below "12" (only when zoomed in) */}
      <mesh
        position={[1.944, 3.898, 0.859]}
        rotation={[0, -Math.PI / 2, 0]}
        renderOrder={1}
        visible={cameraPreset === 'clock'}
      >
        <planeGeometry args={[0.24, 0.06]} />
        <meshBasicMaterial
          map={clockDigital.texture}
          transparent
          depthWrite={false}
        />
      </mesh>

      {/* Floating musical notes drifting from both speakers when playing */}
      <SpeakerMusicNotes
        emitters={speakerEmitters}
        isPlaying={turntablePhase === 'playing'}
      />

      {/* Sleek real-time second hand mounted at the exact clock hub */}
      <group
        ref={clockSecondRef}
        position={clockHubLocalPos.current}
        name="Clock_Hand_Second"
      >
        <mesh position={[0, 0.095, 0]}>
          <boxGeometry args={[0.004, 0.25, 0.006]} />
          <meshStandardMaterial color="#d94e34" roughness={0.4} />
        </mesh>
      </group>
    </group>
  );
}
