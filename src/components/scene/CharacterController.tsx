import { useEffect, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { useRoomStore } from '../../store/useRoomStore';
import { getTrackById } from '../../data/vinylTracks';
import {
  CHAR_RADIUS,
  findNearestWalkable,
  findWalkPath,
  isPointBlocked,
  resolveCollision,
} from '../../utils/roomCollision';
import { DANCE_PAD_HALF_SIZE, DANCE_PAD_POS } from './DancePad';
import type { DanceMove, Vec3 } from '../../types/room';

const DANCE_WHEEL_MOVES: { id: DanceMove; label: string }[] = [
  { id: 'groove', label: 'Nhún nhảy' },
  { id: 'wave', label: 'Vẫy tay' },
  { id: 'jump', label: 'Bật nhảy' },
  { id: 'spin', label: 'Xoay vòng' },
  { id: 'robot', label: 'Robot' },
];

/** Builds an SVG annular sector (donut wedge) path between startDeg and endDeg. */
function buildWedgePath(
  cx: number,
  cy: number,
  innerR: number,
  outerR: number,
  startDeg: number,
  endDeg: number
): string {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const x1 = cx + outerR * Math.cos(rad(startDeg));
  const y1 = cy + outerR * Math.sin(rad(startDeg));
  const x2 = cx + outerR * Math.cos(rad(endDeg));
  const y2 = cy + outerR * Math.sin(rad(endDeg));
  const x3 = cx + innerR * Math.cos(rad(endDeg));
  const y3 = cy + innerR * Math.sin(rad(endDeg));
  const x4 = cx + innerR * Math.cos(rad(startDeg));
  const y4 = cy + innerR * Math.sin(rad(startDeg));
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;
  return [
    `M ${x1.toFixed(2)} ${y1.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`,
    `L ${x3.toFixed(2)} ${y3.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 0 ${x4.toFixed(2)} ${y4.toFixed(2)}`,
    'Z',
  ].join(' ');
}

const MOVE_SPEED = 2.4;
const SOFA_SIT_POS: Vec3 = [-0.54, 0, -0.92];

export function CharacterController() {
  const groupRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const leftEyeRef = useRef<THREE.Group>(null);
  const rightEyeRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const keysRef = useRef<Record<string, boolean>>({});
  const pathRef = useRef<Vec3[]>([]);
  const lastTargetKeyRef = useRef<string | null>(null);

  const heldTrackId = useRoomStore((s) => s.heldTrackId);
  const heldTrack = getTrackById(heldTrackId);
  const isOnDancePad = useRoomStore((s) => s.isOnDancePad);
  const isDanceWheelOpen = useRoomStore((s) => s.isDanceWheelOpen);
  const activeDanceMove = useRoomStore((s) => s.activeDanceMove);
  const isVinylModalOpen = useRoomStore((s) => s.isVinylModalOpen);
  const setDanceWheelOpen = useRoomStore((s) => s.setDanceWheelOpen);
  const setActiveDanceMove = useRoomStore((s) => s.setActiveDanceMove);
  const [hoveredMove, setHoveredMove] = useState<DanceMove | null>(null);

  // Track WASD / Arrow keys
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
        keysRef.current[key] = true;
        // Cancel scripted click-to-move or sitting/dancing if user manually steers
        const state = useRoomStore.getState();
        if (
          state.characterTarget ||
          state.characterAction === 'sitting' ||
          state.characterAction === 'dancing'
        ) {
          state.clearQueuedInteraction();
          state.setActiveDanceMove(null);
          state.setCharacterAction('walking');
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.key.toLowerCase()] = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  useFrame((state, delta) => {
    const group = groupRef.current;
    if (!group) return;

    const store = useRoomStore.getState();
    const dt = Math.min(delta, 0.05);

    // 1. Keyboard WASD movement
    const keys = keysRef.current;
    let dx = 0;
    let dz = 0;
    if (keys['w'] || keys['arrowup']) dz -= 1;
    if (keys['s'] || keys['arrowdown']) dz += 1;
    if (keys['a'] || keys['arrowleft']) dx -= 1;
    if (keys['d'] || keys['arrowright']) dx += 1;

    if (dx !== 0 || dz !== 0) {
      pathRef.current = [];
      lastTargetKeyRef.current = null;

      // If stepping off a seat (sofa or lounge chair) with WASD, step out to nearest clear floor first
      if (isPointBlocked(group.position.x, group.position.z)) {
        const [wx, wz] = findNearestWalkable(group.position.x, group.position.z);
        group.position.x = wx;
        group.position.z = wz;
      }

      const len = Math.hypot(dx, dz);
      dx /= len;
      dz /= len;

      const nextX = group.position.x + dx * MOVE_SPEED * dt;
      const nextZ = group.position.z + dz * MOVE_SPEED * dt;
      const [resolvedX, resolvedZ] = resolveCollision(nextX, nextZ, CHAR_RADIUS);
      group.position.x = resolvedX;
      group.position.z = resolvedZ;

      const targetYaw = Math.atan2(dx, dz);
      group.rotation.y = THREE.MathUtils.lerp(group.rotation.y, targetYaw, 0.16);
      if (store.characterAction !== 'walking') {
        store.setCharacterAction('walking');
      }
    } else if (store.characterTarget) {
      // 2. Click-to-move / Scripted interaction walk with A* obstacle avoidance
      const [tx, , tz] = store.characterTarget;
      const targetKey = `${tx.toFixed(3)},${tz.toFixed(3)}`;

      if (lastTargetKeyRef.current !== targetKey) {
        lastTargetKeyRef.current = targetKey;
        // If starting while seated on sofa or lounge chair, step out to nearest clear floor first
        if (isPointBlocked(group.position.x, group.position.z)) {
          const [wx, wz] = findNearestWalkable(group.position.x, group.position.z);
          group.position.x = wx;
          group.position.z = wz;
        }
        pathRef.current = findWalkPath(group.position.x, group.position.z, tx, tz);
      }

      const nextWaypoint = pathRef.current[0];
      if (nextWaypoint) {
        const toX = nextWaypoint[0] - group.position.x;
        const toZ = nextWaypoint[2] - group.position.z;
        const dist = Math.hypot(toX, toZ);

        if (dist > 0.08) {
          const step = Math.min(dist, MOVE_SPEED * dt);
          const [resolvedX, resolvedZ] = resolveCollision(
            group.position.x + (toX / dist) * step,
            group.position.z + (toZ / dist) * step,
            CHAR_RADIUS
          );
          group.position.x = resolvedX;
          group.position.z = resolvedZ;

          const targetYaw = Math.atan2(toX, toZ);
          group.rotation.y = THREE.MathUtils.lerp(group.rotation.y, targetYaw, 0.18);
        } else {
          group.position.x = nextWaypoint[0];
          group.position.z = nextWaypoint[2];
          pathRef.current.shift();
        }
      }

      if (pathRef.current.length === 0) {
        // Reached destination -> trigger queued interaction if any
        lastTargetKeyRef.current = null;
        const queued = store.queuedInteraction;

        if (queued?.type === 'sit_sofa' || queued?.type === 'sit_chair') {
          const seatPos = queued.seatPosition ?? SOFA_SIT_POS;
          group.position.x = seatPos[0];
          group.position.z = seatPos[2];
        }

        if (queued?.lookAtPosition) {
          const lx = queued.lookAtPosition[0] - group.position.x;
          const lz = queued.lookAtPosition[2] - group.position.z;
          group.rotation.y = Math.atan2(lx, lz);
        }

        store.clearQueuedInteraction();

        if (queued?.type === 'pickup_vinyl' && queued.trackId) {
          const picked = getTrackById(queued.trackId);
          store.setHeldTrackId(queued.trackId);
          store.setCharacterAction('picking_vinyl');
          store.setStatusMessage(
            `Đang cầm đĩa "${picked?.title ?? ''}". Hãy click vào máy phát đĩa than để nghe!`
          );
          window.setTimeout(() => {
            if (useRoomStore.getState().characterAction === 'picking_vinyl') {
              useRoomStore.getState().setCharacterAction('idle');
            }
          }, 550);
        } else if (queued?.type === 'open_turntable') {
          store.setCharacterAction('idle');
          store.setVinylModalOpen(true);
          store.setStatusMessage('Chọn một đĩa than để phát trên máy phát nhạc.');
        } else if (queued?.type === 'place_vinyl') {
          if (store.heldTrackId) {
            store.setCharacterAction('operating_turntable');
            store.setTurntablePhase('opening');
            store.setStatusMessage('Đang mở nắp máy phát và đặt đĩa than lên mâm xoay...');
          } else {
            store.setCharacterAction('idle');
          }
        } else if (queued?.type === 'sit_sofa') {
          store.setCharacterAction('sitting');
          store.setStatusMessage('Đang ngồi thư giãn nghe nhạc trên ghế sofa.');
        } else if (queued?.type === 'sit_chair') {
          store.setCharacterAction('sitting');
          store.setStatusMessage('Đang ngồi thư giãn trên ghế đơn.');
        } else if (queued?.type === 'toggle_lamp') {
          store.setCharacterAction('idle');
          store.toggleLamp();
        } else if (queued?.type === 'enter_dance_pad') {
          store.setIsOnDancePad(true);
          store.setDanceWheelOpen(true);
          store.setCharacterAction('idle');
          store.setStatusMessage('Chọn một động tác nhảy trên vòng tròn!');
        } else {
          store.setCharacterAction('idle');
        }
      }
    } else if (store.characterAction === 'walking') {
      store.setCharacterAction('idle');
    }

    // Track whether the character is standing inside the corner Dance Pad
    const insideDancePad =
      Math.abs(group.position.x - DANCE_PAD_POS[0]) <= DANCE_PAD_HALF_SIZE + 0.04 &&
      Math.abs(group.position.z - DANCE_PAD_POS[2]) <= DANCE_PAD_HALF_SIZE + 0.04;
    if (insideDancePad !== store.isOnDancePad) {
      store.setIsOnDancePad(insideDancePad);
    }

    // 3. Procedural articulated animation (walk cycle, sitting, dancing, head-bobbing, blinking)
    const t = state.clock.elapsedTime;
    const isWalking = store.characterAction === 'walking';
    const isSitting = store.characterAction === 'sitting';
    const isDancing =
      store.characterAction === 'dancing' && Boolean(store.activeDanceMove);
    const danceMove = store.activeDanceMove;
    const isOperating =
      store.characterAction === 'operating_turntable' ||
      store.characterAction === 'picking_vinyl';
    const isMusicPlaying = store.turntablePhase === 'playing';
    const hasHeldTrack = Boolean(store.heldTrackId);

    // Continuous 360° spin during 'spin' dance move
    if (isDancing && danceMove === 'spin') {
      group.rotation.y += dt * 4.2;
    }

    if (bodyRef.current) {
      if (isDancing && danceMove) {
        if (danceMove === 'groove') {
          bodyRef.current.position.y = Math.abs(Math.sin(t * 6.5)) * 0.09;
          bodyRef.current.rotation.x = THREE.MathUtils.lerp(
            bodyRef.current.rotation.x,
            Math.sin(t * 6.5) * 0.08,
            0.22
          );
          bodyRef.current.rotation.z = THREE.MathUtils.lerp(
            bodyRef.current.rotation.z,
            Math.sin(t * 3.25) * 0.14,
            0.22
          );
        } else if (danceMove === 'wave') {
          bodyRef.current.position.y = Math.abs(Math.sin(t * 5.2)) * 0.075;
          bodyRef.current.rotation.x = THREE.MathUtils.lerp(
            bodyRef.current.rotation.x,
            -0.06,
            0.18
          );
          bodyRef.current.rotation.z = THREE.MathUtils.lerp(
            bodyRef.current.rotation.z,
            Math.sin(t * 4.0) * 0.16,
            0.22
          );
        } else if (danceMove === 'jump') {
          const hop = Math.max(0, Math.sin(t * 7.5));
          bodyRef.current.position.y = Math.pow(hop, 1.3) * 0.32;
          bodyRef.current.rotation.x = THREE.MathUtils.lerp(
            bodyRef.current.rotation.x,
            -hop * 0.1,
            0.25
          );
          bodyRef.current.rotation.z = THREE.MathUtils.lerp(
            bodyRef.current.rotation.z,
            Math.sin(t * 3.75) * 0.08,
            0.2
          );
        } else if (danceMove === 'spin') {
          bodyRef.current.position.y = Math.abs(Math.sin(t * 6.0)) * 0.08;
          bodyRef.current.rotation.x = THREE.MathUtils.lerp(
            bodyRef.current.rotation.x,
            0.04,
            0.16
          );
          bodyRef.current.rotation.z = THREE.MathUtils.lerp(
            bodyRef.current.rotation.z,
            0.08,
            0.16
          );
        } else if (danceMove === 'robot') {
          const beat = Math.floor(t * 4.5);
          bodyRef.current.position.y = (beat % 2) * 0.045;
          bodyRef.current.rotation.x = THREE.MathUtils.lerp(
            bodyRef.current.rotation.x,
            beat % 2 === 0 ? 0.06 : -0.04,
            0.35
          );
          bodyRef.current.rotation.z = THREE.MathUtils.lerp(
            bodyRef.current.rotation.z,
            (beat % 4 < 2 ? 1 : -1) * 0.08,
            0.35
          );
        }
      } else if (isWalking) {
        bodyRef.current.position.y = Math.abs(Math.sin(t * 10)) * 0.055;
        bodyRef.current.rotation.x = THREE.MathUtils.lerp(bodyRef.current.rotation.x, 0.05, 0.16);
        bodyRef.current.rotation.z = THREE.MathUtils.lerp(
          bodyRef.current.rotation.z,
          Math.sin(t * 10) * 0.04,
          0.18
        );
      } else if (isSitting) {
        bodyRef.current.position.y = THREE.MathUtils.lerp(bodyRef.current.position.y, 0.24, 0.12);
        bodyRef.current.rotation.x = THREE.MathUtils.lerp(bodyRef.current.rotation.x, -0.14, 0.12);
        bodyRef.current.rotation.z = THREE.MathUtils.lerp(
          bodyRef.current.rotation.z,
          isMusicPlaying ? Math.sin(t * 2.6) * 0.035 : 0,
          0.1
        );
      } else {
        bodyRef.current.position.y = THREE.MathUtils.lerp(
          bodyRef.current.position.y,
          Math.sin(t * 2.4) * 0.014,
          0.12
        );
        bodyRef.current.rotation.x = THREE.MathUtils.lerp(bodyRef.current.rotation.x, 0, 0.14);
        bodyRef.current.rotation.z = THREE.MathUtils.lerp(
          bodyRef.current.rotation.z,
          isMusicPlaying ? Math.sin(t * 2.6) * 0.025 : 0,
          0.1
        );
      }
    }

    // Head gentle look-around / music groove bobbing / dance head movement
    if (headRef.current) {
      let targetPitch = isMusicPlaying
        ? Math.sin(t * 5.2) * 0.075
        : isOperating
          ? 0.22
          : Math.sin(t * 1.4) * 0.03;
      let targetYaw = isMusicPlaying
        ? Math.sin(t * 2.6) * 0.09
        : Math.sin(t * 0.7) * 0.06;

      if (isDancing && danceMove) {
        if (danceMove === 'robot') {
          const beat = Math.floor(t * 4.5);
          targetPitch = beat % 2 === 0 ? 0.14 : -0.06;
          targetYaw = ((beat % 3) - 1) * 0.28;
        } else {
          targetPitch = Math.sin(t * 6.5) * 0.14;
          targetYaw = Math.sin(t * 3.25) * 0.22;
        }
      }

      headRef.current.rotation.x = THREE.MathUtils.lerp(headRef.current.rotation.x, targetPitch, 0.18);
      headRef.current.rotation.y = THREE.MathUtils.lerp(headRef.current.rotation.y, targetYaw, 0.16);
    }

    // Natural eye blink every ~3.8s
    const blinkCycle = t % 3.8;
    const eyeScaleY = blinkCycle > 3.66 ? 0.1 : 1;
    if (leftEyeRef.current && rightEyeRef.current) {
      leftEyeRef.current.scale.y = THREE.MathUtils.lerp(leftEyeRef.current.scale.y, eyeScaleY, 0.45);
      rightEyeRef.current.scale.y = THREE.MathUtils.lerp(rightEyeRef.current.scale.y, eyeScaleY, 0.45);
    }

    // Arms swing / hold vinyl / operate turntable / relax on sofa / dance moves
    if (leftArmRef.current && rightArmRef.current) {
      let leftTargetX = 0;
      let rightTargetX = 0;
      let leftTargetZ = 0.14;
      let rightTargetZ = -0.14;

      if (hasHeldTrack || isOperating) {
        leftTargetX = -0.95;
        rightTargetX = -0.95;
        leftTargetZ = -0.18;
        rightTargetZ = 0.18;
      } else if (isDancing && danceMove) {
        if (danceMove === 'groove') {
          leftTargetX = -0.75 + Math.sin(t * 6.5) * 0.65;
          rightTargetX = -0.75 - Math.sin(t * 6.5) * 0.65;
          leftTargetZ = -0.32 + Math.sin(t * 3.25) * 0.18;
          rightTargetZ = 0.32 + Math.sin(t * 3.25) * 0.18;
        } else if (danceMove === 'wave') {
          leftTargetX = -2.65;
          rightTargetX = -2.65;
          const sway = Math.sin(t * 4.0) * 0.45;
          leftTargetZ = 0.3 + sway;
          rightTargetZ = -0.3 + sway;
        } else if (danceMove === 'jump') {
          const hop = Math.max(0, Math.sin(t * 7.5));
          leftTargetX = -0.35 - hop * 0.45;
          rightTargetX = -0.35 - hop * 0.45;
          leftTargetZ = -0.25 - hop * 1.15;
          rightTargetZ = 0.25 + hop * 1.15;
        } else if (danceMove === 'spin') {
          leftTargetX = -0.15;
          rightTargetX = -0.15;
          leftTargetZ = -1.35 - Math.sin(t * 6.0) * 0.15;
          rightTargetZ = 1.35 + Math.sin(t * 6.0) * 0.15;
        } else if (danceMove === 'robot') {
          const beat = Math.floor(t * 4.5) % 4;
          leftTargetX = beat % 2 === 0 ? -1.45 : -0.35;
          rightTargetX = beat % 2 === 0 ? -0.35 : -1.45;
          leftTargetZ = beat < 2 ? -0.95 : -0.2;
          rightTargetZ = beat < 2 ? 0.2 : 0.95;
        }
      } else if (isWalking) {
        const swing = Math.sin(t * 10) * 0.65;
        leftTargetX = swing;
        rightTargetX = -swing;
      } else if (isSitting) {
        leftTargetX = -0.55;
        rightTargetX = -0.55;
        leftTargetZ = 0.22;
        rightTargetZ = -0.22;
      } else if (isMusicPlaying) {
        leftTargetX = Math.sin(t * 5.2) * 0.12 - 0.1;
        rightTargetX = -Math.sin(t * 5.2) * 0.12 - 0.1;
      }

      const armLerp = isDancing && danceMove === 'robot' ? 0.42 : 0.2;
      leftArmRef.current.rotation.x = THREE.MathUtils.lerp(leftArmRef.current.rotation.x, leftTargetX, armLerp);
      rightArmRef.current.rotation.x = THREE.MathUtils.lerp(rightArmRef.current.rotation.x, rightTargetX, armLerp);
      leftArmRef.current.rotation.z = THREE.MathUtils.lerp(leftArmRef.current.rotation.z, leftTargetZ, armLerp);
      rightArmRef.current.rotation.z = THREE.MathUtils.lerp(rightArmRef.current.rotation.z, rightTargetZ, armLerp);
    }

    // Legs walk stride / seated legs forward / dance footwork
    if (leftLegRef.current && rightLegRef.current) {
      let leftLegX = 0;
      let rightLegX = 0;
      let leftLegZ = 0;
      let rightLegZ = 0;

      if (isDancing && danceMove) {
        if (danceMove === 'groove') {
          leftLegX = Math.sin(t * 6.5) * 0.35;
          rightLegX = -Math.sin(t * 6.5) * 0.35;
        } else if (danceMove === 'wave') {
          leftLegX = Math.sin(t * 4.0) * 0.22;
          rightLegX = -Math.sin(t * 4.0) * 0.22;
        } else if (danceMove === 'jump') {
          const hop = Math.max(0, Math.sin(t * 7.5));
          leftLegX = -hop * 0.45;
          rightLegX = hop * 0.35;
          leftLegZ = -hop * 0.28;
          rightLegZ = hop * 0.28;
        } else if (danceMove === 'spin') {
          leftLegX = Math.sin(t * 6.0) * 0.25;
          rightLegX = -Math.sin(t * 6.0) * 0.25;
        } else if (danceMove === 'robot') {
          const beat = Math.floor(t * 4.5) % 2;
          leftLegX = beat === 0 ? -0.35 : 0.1;
          rightLegX = beat === 0 ? 0.1 : -0.35;
        }
      } else if (isWalking) {
        const stride = Math.sin(t * 10) * 0.72;
        leftLegX = -stride;
        rightLegX = stride;
      } else if (isSitting) {
        const sway = isMusicPlaying ? Math.sin(t * 5.2) * 0.08 : 0;
        leftLegX = -1.35 + sway;
        rightLegX = -1.35 - sway;
      }

      leftLegRef.current.rotation.x = THREE.MathUtils.lerp(leftLegRef.current.rotation.x, leftLegX, 0.2);
      rightLegRef.current.rotation.x = THREE.MathUtils.lerp(rightLegRef.current.rotation.x, rightLegX, 0.2);
      leftLegRef.current.rotation.z = THREE.MathUtils.lerp(leftLegRef.current.rotation.z, leftLegZ, 0.2);
      rightLegRef.current.rotation.z = THREE.MathUtils.lerp(rightLegRef.current.rotation.z, rightLegZ, 0.2);
    }
  });

  const handleCharacterClick = (e: ThreeEvent<MouseEvent>) => {
    if (!isOnDancePad) return;
    e.stopPropagation();
    setDanceWheelOpen(!isDanceWheelOpen);
  };

  return (
    <group
      ref={groupRef}
      position={[0.62, 0, 0.15]}
      name="Player_Character"
      onClick={handleCharacterClick}
      onPointerOver={(e) => {
        if (!isOnDancePad) return;
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        if (!isOnDancePad) return;
        document.body.style.cursor = 'auto';
      }}
    >
      {/* Liquid-Glass Segmented Radial Dance Menu around the character */}
      {isOnDancePad && isDanceWheelOpen && !isVinylModalOpen && (
        <Html position={[0, 0.72, 0]} center zIndexRange={[15, 0]}>
          <div
            className="pointer-events-auto relative h-60 w-60 select-none"
            onPointerDown={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            onPointerLeave={() => setHoveredMove(null)}
          >
            {/* Soft liquid-glass circular backdrop */}
            <div className="pointer-events-none absolute inset-1.5 rounded-full border border-white/20 bg-white/[0.06] shadow-[inset_0_1px_2px_rgba(255,255,255,0.28),0_18px_48px_rgba(0,0,0,0.45)] backdrop-blur-md" />

            {/* Segmented SVG Donut Wedges */}
            <svg
              viewBox="0 0 240 240"
              className="relative h-full w-full overflow-visible"
            >
              {DANCE_WHEEL_MOVES.map((move, idx) => {
                const sliceDeg = 360 / DANCE_WHEEL_MOVES.length; // 72°
                const gapDeg = 2.6;
                const centerDeg = -90 + idx * sliceDeg;
                const startDeg = centerDeg - sliceDeg / 2 + gapDeg / 2;
                const endDeg = centerDeg + sliceDeg / 2 - gapDeg / 2;
                const isHovered = hoveredMove === move.id;
                const isActive = activeDanceMove === move.id;
                const innerR = 48;
                const outerR = isHovered ? 116 : 112;
                const pathD = buildWedgePath(
                  120,
                  120,
                  innerR,
                  outerR,
                  startDeg,
                  endDeg
                );

                const midRad = (centerDeg * Math.PI) / 180;
                const labelR = (innerR + outerR) / 2;
                const lx = 120 + labelR * Math.cos(midRad);
                const ly = 120 + labelR * Math.sin(midRad);

                const fill = isHovered
                  ? 'rgba(245, 184, 76, 0.62)'
                  : isActive
                    ? 'rgba(245, 184, 76, 0.42)'
                    : 'rgba(20, 15, 12, 0.42)';
                const stroke = isHovered
                  ? 'rgba(255, 244, 214, 0.78)'
                  : isActive
                    ? 'rgba(253, 224, 150, 0.55)'
                    : 'rgba(255, 255, 255, 0.2)';

                return (
                  <g
                    key={move.id}
                    className="cursor-pointer transition-all duration-150"
                    onPointerEnter={() => setHoveredMove(move.id)}
                    onPointerLeave={() =>
                      setHoveredMove((prev) => (prev === move.id ? null : prev))
                    }
                    onPointerUp={() => {
                      setHoveredMove(null);
                      setActiveDanceMove(move.id);
                    }}
                  >
                    <path
                      d={pathD}
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={1.2}
                    />
                    <text
                      x={lx}
                      y={ly}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill={isHovered || isActive ? '#1e140e' : '#fef3dc'}
                      fontSize="11.5"
                      fontWeight={isHovered || isActive ? '700' : '600'}
                      style={{
                        pointerEvents: 'none',
                        textShadow:
                          isHovered || isActive
                            ? 'none'
                            : '0 1px 4px rgba(0,0,0,0.65)',
                      }}
                    >
                      {move.label}
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* Liquid-Glass Center Hub: Pause button when dancing, Close when idle */}
            <button
              type="button"
              onPointerUp={() => {
                setHoveredMove(null);
                if (activeDanceMove) {
                  setActiveDanceMove(null);
                } else {
                  setDanceWheelOpen(false);
                }
              }}
              className={`absolute top-1/2 left-1/2 flex h-[86px] w-[86px] -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border text-center text-xs font-semibold backdrop-blur-lg transition hover:scale-105 active:scale-95 ${
                activeDanceMove
                  ? 'border-rose-200/45 bg-rose-500/45 text-white shadow-[inset_0_1px_2px_rgba(255,255,255,0.4),0_8px_24px_rgba(0,0,0,0.35)] hover:bg-rose-500/65'
                  : 'border-white/25 bg-white/12 text-amber-50/90 shadow-[inset_0_1px_2px_rgba(255,255,255,0.35),0_8px_24px_rgba(0,0,0,0.3)] hover:bg-white/20'
              }`}
            >
              {activeDanceMove ? 'Tạm dừng' : 'Đóng'}
            </button>
          </div>
        </Html>
      )}
      <group ref={bodyRef}>
        {/* === TORSO: Cozy Knit Sweater + Collar + Hem === */}
        <group position={[0, 0.56, 0]}>
          {/* Main sweater body */}
          <mesh castShadow receiveShadow>
            <capsuleGeometry args={[0.165, 0.25, 10, 20]} />
            <meshStandardMaterial color="#d9824f" roughness={0.85} />
          </mesh>
          {/* Cream shirt collar peeking out */}
          <mesh position={[0, 0.21, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <torusGeometry args={[0.095, 0.026, 10, 24]} />
            <meshStandardMaterial color="#f5e9d7" roughness={0.8} />
          </mesh>
          {/* Ribbed sweater hem */}
          <mesh position={[0, -0.17, 0]} castShadow>
            <cylinderGeometry args={[0.168, 0.162, 0.06, 20]} />
            <meshStandardMaterial color="#c06c3c" roughness={0.88} />
          </mesh>
          {/* Cozy front pocket */}
          <mesh position={[0, -0.05, 0.15]} castShadow>
            <boxGeometry args={[0.15, 0.1, 0.03]} />
            <meshStandardMaterial color="#c97342" roughness={0.88} />
          </mesh>
        </group>

        {/* === LEFT ARM (pivoted at shoulder) === */}
        <group ref={leftArmRef} position={[-0.2, 0.72, 0]}>
          {/* Sleeve */}
          <mesh position={[0, -0.11, 0]} castShadow>
            <capsuleGeometry args={[0.052, 0.18, 8, 14]} />
            <meshStandardMaterial color="#d9824f" roughness={0.85} />
          </mesh>
          {/* Cuff */}
          <mesh position={[0, -0.21, 0]} castShadow>
            <cylinderGeometry args={[0.054, 0.05, 0.035, 14]} />
            <meshStandardMaterial color="#c06c3c" roughness={0.88} />
          </mesh>
          {/* Hand */}
          <mesh position={[0, -0.26, 0]} castShadow>
            <sphereGeometry args={[0.048, 14, 14]} />
            <meshStandardMaterial color="#f5d0b5" roughness={0.65} />
          </mesh>
        </group>

        {/* === RIGHT ARM (pivoted at shoulder) === */}
        <group ref={rightArmRef} position={[0.2, 0.72, 0]}>
          {/* Sleeve */}
          <mesh position={[0, -0.11, 0]} castShadow>
            <capsuleGeometry args={[0.052, 0.18, 8, 14]} />
            <meshStandardMaterial color="#d9824f" roughness={0.85} />
          </mesh>
          {/* Cuff */}
          <mesh position={[0, -0.21, 0]} castShadow>
            <cylinderGeometry args={[0.054, 0.05, 0.035, 14]} />
            <meshStandardMaterial color="#c06c3c" roughness={0.88} />
          </mesh>
          {/* Hand */}
          <mesh position={[0, -0.26, 0]} castShadow>
            <sphereGeometry args={[0.048, 14, 14]} />
            <meshStandardMaterial color="#f5d0b5" roughness={0.65} />
          </mesh>
        </group>

        {/* === LEFT LEG + SNEAKER (pivoted at hip) === */}
        <group ref={leftLegRef} position={[-0.085, 0.36, 0]}>
          <mesh position={[0, -0.14, 0]} castShadow>
            <capsuleGeometry args={[0.06, 0.2, 8, 14]} />
            <meshStandardMaterial color="#374352" roughness={0.85} />
          </mesh>
          {/* Sneaker upper */}
          <mesh position={[0, -0.31, 0.035]} castShadow>
            <boxGeometry args={[0.105, 0.075, 0.18]} />
            <meshStandardMaterial color="#e8decb" roughness={0.75} />
          </mesh>
          {/* Sneaker sole */}
          <mesh position={[0, -0.345, 0.035]}>
            <boxGeometry args={[0.11, 0.025, 0.19]} />
            <meshStandardMaterial color="#a65b3a" roughness={0.9} />
          </mesh>
        </group>

        {/* === RIGHT LEG + SNEAKER (pivoted at hip) === */}
        <group ref={rightLegRef} position={[0.085, 0.36, 0]}>
          <mesh position={[0, -0.14, 0]} castShadow>
            <capsuleGeometry args={[0.06, 0.2, 8, 14]} />
            <meshStandardMaterial color="#374352" roughness={0.85} />
          </mesh>
          {/* Sneaker upper */}
          <mesh position={[0, -0.31, 0.035]} castShadow>
            <boxGeometry args={[0.105, 0.075, 0.18]} />
            <meshStandardMaterial color="#e8decb" roughness={0.75} />
          </mesh>
          {/* Sneaker sole */}
          <mesh position={[0, -0.345, 0.035]}>
            <boxGeometry args={[0.11, 0.025, 0.19]} />
            <meshStandardMaterial color="#a65b3a" roughness={0.9} />
          </mesh>
        </group>

        {/* === HEAD + FACE + HAIR + HEADPHONES === */}
        <group ref={headRef} position={[0, 0.99, 0]}>
          {/* Neck */}
          <mesh position={[0, -0.16, 0]} castShadow>
            <cylinderGeometry args={[0.055, 0.062, 0.09, 14]} />
            <meshStandardMaterial color="#ecc2a5" roughness={0.65} />
          </mesh>

          {/* Main Head */}
          <mesh castShadow receiveShadow>
            <sphereGeometry args={[0.185, 24, 24]} />
            <meshStandardMaterial color="#f5d0b5" roughness={0.62} />
          </mesh>

          {/* Ears */}
          <mesh position={[-0.18, -0.01, 0]} castShadow>
            <sphereGeometry args={[0.038, 12, 12]} />
            <meshStandardMaterial color="#f0c4a6" roughness={0.65} />
          </mesh>
          <mesh position={[0.18, -0.01, 0]} castShadow>
            <sphereGeometry args={[0.038, 12, 12]} />
            <meshStandardMaterial color="#f0c4a6" roughness={0.65} />
          </mesh>

          {/* Left Eye + Specular Highlight */}
          <group ref={leftEyeRef} position={[-0.068, 0.01, 0.165]}>
            <mesh>
              <sphereGeometry args={[0.024, 14, 14]} />
              <meshStandardMaterial color="#1f1714" roughness={0.2} />
            </mesh>
            <mesh position={[0.008, 0.009, 0.018]}>
              <sphereGeometry args={[0.007, 8, 8]} />
              <meshBasicMaterial color="#ffffff" />
            </mesh>
          </group>

          {/* Right Eye + Specular Highlight */}
          <group ref={rightEyeRef} position={[0.068, 0.01, 0.165]}>
            <mesh>
              <sphereGeometry args={[0.024, 14, 14]} />
              <meshStandardMaterial color="#1f1714" roughness={0.2} />
            </mesh>
            <mesh position={[0.008, 0.009, 0.018]}>
              <sphereGeometry args={[0.007, 8, 8]} />
              <meshBasicMaterial color="#ffffff" />
            </mesh>
          </group>

          {/* Soft Eyebrows */}
          <mesh position={[-0.068, 0.052, 0.168]} rotation={[0, 0, 0.1]}>
            <capsuleGeometry args={[0.006, 0.028, 4, 8]} />
            <meshStandardMaterial color="#3b261d" roughness={0.8} />
          </mesh>
          <mesh position={[0.068, 0.052, 0.168]} rotation={[0, 0, -0.1]}>
            <capsuleGeometry args={[0.006, 0.028, 4, 8]} />
            <meshStandardMaterial color="#3b261d" roughness={0.8} />
          </mesh>

          {/* Warm Cheek Blush */}
          <mesh position={[-0.105, -0.035, 0.145]} scale={[1.2, 0.7, 0.4]}>
            <sphereGeometry args={[0.026, 12, 12]} />
            <meshStandardMaterial color="#f08a7e" roughness={0.9} transparent opacity={0.55} />
          </mesh>
          <mesh position={[0.105, -0.035, 0.145]} scale={[1.2, 0.7, 0.4]}>
            <sphereGeometry args={[0.026, 12, 12]} />
            <meshStandardMaterial color="#f08a7e" roughness={0.9} transparent opacity={0.55} />
          </mesh>

          {/* Cute Nose */}
          <mesh position={[0, -0.018, 0.184]}>
            <sphereGeometry args={[0.014, 10, 10]} />
            <meshStandardMaterial color="#eab99a" roughness={0.65} />
          </mesh>

          {/* Gentle Smile */}
          <mesh position={[0, -0.056, 0.168]} rotation={[0.1, 0, Math.PI]}>
            <torusGeometry args={[0.026, 0.0055, 8, 16, Math.PI]} />
            <meshStandardMaterial color="#7a3e32" roughness={0.7} />
          </mesh>

          {/* Stylized Layered Lo-Fi Hair */}
          <mesh position={[0, 0.045, -0.02]} castShadow>
            <sphereGeometry args={[0.198, 22, 18, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
            <meshStandardMaterial color="#34221a" roughness={0.82} />
          </mesh>
          {/* Back hair volume */}
          <mesh position={[0, -0.02, -0.1]} castShadow>
            <sphereGeometry args={[0.155, 16, 16]} />
            <meshStandardMaterial color="#34221a" roughness={0.82} />
          </mesh>
          {/* Side hair tufts */}
          <mesh position={[-0.165, 0.03, 0.04]} rotation={[0, 0, 0.25]} castShadow>
            <capsuleGeometry args={[0.038, 0.09, 6, 10]} />
            <meshStandardMaterial color="#34221a" roughness={0.82} />
          </mesh>
          <mesh position={[0.165, 0.03, 0.04]} rotation={[0, 0, -0.25]} castShadow>
            <capsuleGeometry args={[0.038, 0.09, 6, 10]} />
            <meshStandardMaterial color="#34221a" roughness={0.82} />
          </mesh>
          {/* Fluffy front bangs */}
          <mesh position={[-0.06, 0.125, 0.125]} rotation={[0.35, -0.2, 0.35]} castShadow>
            <capsuleGeometry args={[0.042, 0.075, 6, 10]} />
            <meshStandardMaterial color="#3d281f" roughness={0.8} />
          </mesh>
          <mesh position={[0.045, 0.135, 0.125]} rotation={[0.35, 0.15, -0.28]} castShadow>
            <capsuleGeometry args={[0.045, 0.08, 6, 10]} />
            <meshStandardMaterial color="#3d281f" roughness={0.8} />
          </mesh>
          {/* Playful top hair curl */}
          <mesh position={[0.01, 0.235, 0.02]} rotation={[0.2, 0.3, -0.4]} castShadow>
            <capsuleGeometry args={[0.022, 0.055, 6, 10]} />
            <meshStandardMaterial color="#3d281f" roughness={0.8} />
          </mesh>

          {/* Detailed Studio Over-Ear Headphones */}
          <group position={[0, 0.035, 0]}>
            {/* Headband */}
            <mesh>
              <torusGeometry args={[0.205, 0.02, 10, 28, Math.PI]} />
              <meshStandardMaterial color="#2a2320" roughness={0.35} metalness={0.35} />
            </mesh>
            {/* Left Ear Cup + Cushion */}
            <mesh position={[-0.205, -0.04, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.068, 0.062, 0.042, 20]} />
              <meshStandardMaterial color="#e09a52" roughness={0.35} metalness={0.25} />
            </mesh>
            <mesh position={[-0.185, -0.04, 0]} rotation={[0, Math.PI / 2, 0]}>
              <torusGeometry args={[0.054, 0.018, 10, 20]} />
              <meshStandardMaterial color="#241e1b" roughness={0.85} />
            </mesh>
            {/* Right Ear Cup + Cushion */}
            <mesh position={[0.205, -0.04, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.068, 0.062, 0.042, 20]} />
              <meshStandardMaterial color="#e09a52" roughness={0.35} metalness={0.25} />
            </mesh>
            <mesh position={[0.185, -0.04, 0]} rotation={[0, Math.PI / 2, 0]}>
              <torusGeometry args={[0.054, 0.018, 10, 20]} />
              <meshStandardMaterial color="#241e1b" roughness={0.85} />
            </mesh>
          </group>
        </group>

        {/* Held Vinyl Record in hands */}
        {heldTrack && (
          <group position={[0, 0.62, 0.28]} rotation={[Math.PI / 2.4, 0, 0]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.16, 0.16, 0.012, 32]} />
              <meshStandardMaterial color="#141414" roughness={0.28} metalness={0.2} />
            </mesh>
            <mesh position={[0, 0.007, 0]}>
              <cylinderGeometry args={[0.055, 0.055, 0.004, 24]} />
              <meshStandardMaterial color={heldTrack.labelColor} roughness={0.5} />
            </mesh>
          </group>
        )}
      </group>
    </group>
  );
}
