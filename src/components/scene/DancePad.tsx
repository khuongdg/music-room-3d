import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { useRoomStore } from '../../store/useRoomStore';
import type { Vec3 } from '../../types/room';

export const DANCE_PAD_POS: Vec3 = [-1.52, 0, 1.54];
export const DANCE_PAD_HALF_SIZE = 0.27;
const DANCE_PAD_LOOK_AT: Vec3 = [-2.2, 0, 2.2];

/**
 * Interactive glowing dance floor pad in the front-left wood corner of the room.
 * Clicking it walks the character onto the pad and opens the dance move selector.
 */
export function DancePad() {
  const isOnDancePad = useRoomStore((s) => s.isOnDancePad);
  const activeDanceMove = useRoomStore((s) => s.activeDanceMove);
  const requestEnterDancePad = useRoomStore((s) => s.requestEnterDancePad);

  const [hovered, setHovered] = useState(false);
  const borderMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#fbbf24',
        emissive: '#f59e0b',
        emissiveIntensity: 0.65,
        roughness: 0.3,
      }),
    []
  );
  const innerRingRef = useRef<THREE.Mesh>(null);
  const innerRingMatRef = useRef<THREE.MeshStandardMaterial>(null);

  useEffect(() => {
    return () => {
      document.body.style.cursor = 'auto';
      borderMat.dispose();
    };
  }, [borderMat]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const isDancing = Boolean(isOnDancePad && activeDanceMove);

    if (isDancing) {
      const hue = (t * 0.22) % 1;
      borderMat.emissive.setHSL(hue, 0.85, 0.55);
      borderMat.color.setHSL(hue, 0.75, 0.65);
      borderMat.emissiveIntensity = 1.4 + Math.sin(t * 6) * 0.4;
    } else if (isOnDancePad || hovered) {
      borderMat.emissive.set('#fbbf24');
      borderMat.color.set('#fde68a');
      borderMat.emissiveIntensity = 1.15 + Math.sin(t * 3.5) * 0.25;
    } else {
      borderMat.emissive.set('#f59e0b');
      borderMat.color.set('#fbbf24');
      borderMat.emissiveIntensity = 0.55 + Math.sin(t * 2) * 0.15;
    }

    if (innerRingRef.current && innerRingMatRef.current) {
      const pulse = isDancing
        ? 0.92 + Math.sin(t * 6) * 0.08
        : 0.96 + Math.sin(t * 2.2) * 0.03;
      innerRingRef.current.scale.set(pulse, pulse, 1);
      innerRingMatRef.current.opacity = isDancing
        ? 0.45
        : isOnDancePad || hovered
          ? 0.28
          : 0.14;
    }
  });

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    requestEnterDancePad(DANCE_PAD_POS, DANCE_PAD_LOOK_AT);
  };

  const size = DANCE_PAD_HALF_SIZE * 2; // 0.68m x 0.68m
  const borderThickness = 0.028;

  return (
    <group
      position={[DANCE_PAD_POS[0], 0.014, DANCE_PAD_POS[2]]}
      onClick={handleClick}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        setHovered(false);
        document.body.style.cursor = 'auto';
      }}
    >
      {/* Subtle dark translucent pad base */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[size, size]} />
        <meshStandardMaterial
          color="#1e1510"
          roughness={0.7}
          transparent
          opacity={isOnDancePad || hovered ? 0.68 : 0.48}
        />
      </mesh>

      {/* Glowing square border frame (4 edges sharing one animated material) */}
      {[
        [0, 0.004, -size / 2 + borderThickness / 2, size, borderThickness],
        [0, 0.004, size / 2 - borderThickness / 2, size, borderThickness],
        [-size / 2 + borderThickness / 2, 0.004, 0, borderThickness, size],
        [size / 2 - borderThickness / 2, 0.004, 0, borderThickness, size],
      ].map(([x, y, z, w, d], idx) => (
        <mesh key={idx} position={[x, y, z]} material={borderMat}>
          <boxGeometry args={[w, 0.008, d]} />
        </mesh>
      ))}

      {/* Inner pulsing circle indicator */}
      <mesh
        ref={innerRingRef}
        position={[0, 0.006, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <ringGeometry args={[0.16, 0.21, 32]} />
        <meshStandardMaterial
          ref={innerRingMatRef}
          color="#fde68a"
          emissive="#fbbf24"
          emissiveIntensity={0.9}
          transparent
          opacity={0.18}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}
