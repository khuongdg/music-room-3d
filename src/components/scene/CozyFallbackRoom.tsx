import { useEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import gsap from 'gsap';
import { useRoomStore } from '../../store/useRoomStore';
import { getTrackById, VINYL_TRACKS } from '../../data/vinylTracks';
import { createTvCanvasTexture } from '../../utils/tvTexture';

/**
 * Interactive cozy stylized room rendered automatically when /public/models/room.glb
 * is not yet exported. Mirrors every interaction contract of RoomGlbLoader.
 */
export function CozyFallbackRoom() {
  const heldTrackId = useRoomStore((s) => s.heldTrackId);
  const mountedTrackId = useRoomStore((s) => s.mountedTrackId);
  const turntablePhase = useRoomStore((s) => s.turntablePhase);
  const lampOn = useRoomStore((s) => s.lampOn);
  const stringLightsOn = useRoomStore((s) => s.stringLightsOn);

  const lidRef = useRef<THREE.Group>(null);
  const platterRef = useRef<THREE.Group>(null);
  const tonearmRef = useRef<THREE.Group>(null);
  const speakerLRef = useRef<THREE.Mesh>(null);
  const speakerRRef = useRef<THREE.Mesh>(null);

  const mountedTrack = useMemo(() => getTrackById(mountedTrackId), [mountedTrackId]);

  const tvTexture = useMemo(
    () => createTvCanvasTexture(mountedTrack, turntablePhase === 'playing'),
    [mountedTrack, turntablePhase]
  );

  useEffect(() => {
    return () => {
      tvTexture.dispose();
    };
  }, [tvTexture]);

  // GSAP turntable mechanical animations
  useEffect(() => {
    if (lidRef.current) {
      const targetX =
        turntablePhase === 'opening' || turntablePhase === 'placing'
          ? -Math.PI / 2.6
          : turntablePhase === 'playing' || turntablePhase === 'paused'
            ? -Math.PI / 5
            : 0;
      gsap.to(lidRef.current.rotation, {
        x: targetX,
        duration: 0.7,
        ease: 'power2.inOut',
      });
    }

    if (tonearmRef.current) {
      if (turntablePhase === 'playing') {
        gsap.to(tonearmRef.current.rotation, {
          y: 0.42,
          z: -0.04,
          duration: 0.65,
          ease: 'power2.out',
        });
      } else if (turntablePhase === 'paused') {
        gsap.to(tonearmRef.current.rotation, {
          z: 0.12,
          duration: 0.35,
          ease: 'power2.out',
        });
      } else {
        gsap.to(tonearmRef.current.rotation, {
          y: 0,
          z: 0,
          duration: 0.55,
          ease: 'power2.inOut',
        });
      }
    }
  }, [turntablePhase]);

  useFrame((state, delta) => {
    if (platterRef.current && turntablePhase === 'playing') {
      platterRef.current.rotation.y -= delta * 1.9;
    }

    // Subtle speaker woofer pulse when music is playing
    const pulse =
      turntablePhase === 'playing'
        ? 1 + Math.sin(state.clock.elapsedTime * 11) * 0.035
        : 1;
    if (speakerLRef.current) speakerLRef.current.scale.setScalar(pulse);
    if (speakerRRef.current) speakerRRef.current.scale.setScalar(pulse);
  });

  const handleFloorClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    useRoomStore.getState().moveCharacterTo([e.point.x, 0, e.point.z]);
  };

  const setPointer = (active: boolean) => {
    document.body.style.cursor = active ? 'pointer' : 'auto';
  };

  return (
    <group name="Cozy_Fallback_Room">
      {/* Walkable warm wood floor */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
        onClick={handleFloorClick}
        name="Floor_Walkable"
      >
        <planeGeometry args={[4.6, 4.6]} />
        <meshStandardMaterial color="#8b6246" roughness={0.82} />
      </mesh>

      {/* Cozy Rug */}
      <mesh position={[0, 0.008, 0.65]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[2.5, 1.8]} />
        <meshStandardMaterial color="#c9a888" roughness={0.95} />
      </mesh>

      {/* Back Wall */}
      <mesh position={[0, 1.6, -2.3]} receiveShadow>
        <boxGeometry args={[4.6, 3.2, 0.14]} />
        <meshStandardMaterial color="#3c2f2a" roughness={0.9} />
      </mesh>

      {/* Left Wall (Vinyl Display Wall) */}
      <mesh position={[-2.3, 1.6, 0]} receiveShadow>
        <boxGeometry args={[0.14, 3.2, 4.6]} />
        <meshStandardMaterial color="#463630" roughness={0.9} />
      </mesh>

      {/* === WALL VINYL SHELF (Left Wall) === */}
      <group position={[-2.15, 1.45, -0.35]}>
        {/* Wooden shelf ledge */}
        <mesh castShadow receiveShadow>
          <boxGeometry args={[0.18, 0.05, 2.25]} />
          <meshStandardMaterial color="#6e472f" roughness={0.7} />
        </mesh>

        {VINYL_TRACKS.map((track, idx) => {
          const zOffset = -0.78 + idx * 0.52;
          const isPickedOrMounted =
            heldTrackId === track.id || mountedTrackId === track.id;

          return (
            <group
              key={track.id}
              position={[0.02, 0.24, zOffset]}
              visible={!isPickedOrMounted}
              onPointerOver={(e) => {
                e.stopPropagation();
                setPointer(true);
              }}
              onPointerOut={() => setPointer(false)}
              onClick={(e) => {
                e.stopPropagation();
                useRoomStore
                  .getState()
                  .requestPickVinyl(
                    track.id,
                    [-1.55, 0, -0.35 + zOffset],
                    [-2.15, 1.65, -0.35 + zOffset]
                  );
              }}
            >
              {/* Album Sleeve */}
              <mesh castShadow>
                <boxGeometry args={[0.03, 0.38, 0.38]} />
                <meshStandardMaterial color={track.albumColor} roughness={0.55} />
              </mesh>
              {/* Peeking Vinyl Disc */}
              <mesh position={[0.005, 0.04, 0.08]} rotation={[0, 0, Math.PI / 2]} castShadow>
                <cylinderGeometry args={[0.16, 0.16, 0.012, 28]} />
                <meshStandardMaterial color="#141414" roughness={0.25} metalness={0.25} />
              </mesh>
              <mesh position={[0.012, 0.04, 0.08]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.052, 0.052, 0.004, 20]} />
                <meshStandardMaterial color={track.labelColor} roughness={0.45} />
              </mesh>
            </group>
          );
        })}
      </group>

      {/* === TV CONSOLE, SPEAKERS, TV & TURNTABLE (Back Wall) === */}
      <group position={[0, 0, -1.78]}>
        {/* Wooden TV Console */}
        <mesh position={[0, 0.34, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.5, 0.68, 0.62]} />
          <meshStandardMaterial color="#5e3d28" roughness={0.72} />
        </mesh>

        {/* Wall-mounted TV */}
        <group position={[0, 1.62, -0.38]}>
          {/* Frame */}
          <mesh castShadow>
            <boxGeometry args={[1.65, 0.96, 0.06]} />
            <meshStandardMaterial color="#181615" roughness={0.45} />
          </mesh>
          {/* Screen */}
          <mesh position={[0, 0, 0.035]} name="TV_Screen">
            <planeGeometry args={[1.54, 0.86]} />
            <meshBasicMaterial map={tvTexture} />
          </mesh>
        </group>

        {/* Left Speaker */}
        <group position={[-0.92, 0.92, 0]} name="Speaker_L">
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.34, 0.48, 0.32]} />
            <meshStandardMaterial color="#2a221e" roughness={0.75} />
          </mesh>
          <mesh ref={speakerLRef} position={[0, -0.05, 0.165]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.11, 0.11, 0.02, 24]} />
            <meshStandardMaterial color="#b3885a" roughness={0.4} metalness={0.25} />
          </mesh>
          <mesh position={[0, 0.13, 0.165]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.05, 0.05, 0.02, 20]} />
            <meshStandardMaterial color="#141414" roughness={0.3} />
          </mesh>
        </group>

        {/* Right Speaker */}
        <group position={[0.92, 0.92, 0]} name="Speaker_R">
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.34, 0.48, 0.32]} />
            <meshStandardMaterial color="#2a221e" roughness={0.75} />
          </mesh>
          <mesh ref={speakerRRef} position={[0, -0.05, 0.165]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.11, 0.11, 0.02, 24]} />
            <meshStandardMaterial color="#b3885a" roughness={0.4} metalness={0.25} />
          </mesh>
          <mesh position={[0, 0.13, 0.165]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.05, 0.05, 0.02, 20]} />
            <meshStandardMaterial color="#141414" roughness={0.3} />
          </mesh>
        </group>

        {/* === VINYL RECORD PLAYER (Center of Console) === */}
        <group
          position={[0, 0.68, 0.04]}
          onPointerOver={(e) => {
            e.stopPropagation();
            setPointer(true);
          }}
          onPointerOut={() => setPointer(false)}
          onClick={(e) => {
            e.stopPropagation();
            useRoomStore
              .getState()
              .requestInteractTurntable([0, 0, -1.02], [0, 0.78, -1.74]);
          }}
        >
          {/* Turntable Base */}
          <mesh position={[0, 0.055, 0]} castShadow receiveShadow name="Turntable_Body">
            <boxGeometry args={[0.58, 0.11, 0.46]} />
            <meshStandardMaterial color="#7a4c30" roughness={0.55} />
          </mesh>

          {/* Platter & Mounted Vinyl */}
          <group ref={platterRef} position={[-0.05, 0.118, 0]} name="Turntable_Platter">
            <mesh castShadow>
              <cylinderGeometry args={[0.19, 0.195, 0.018, 36]} />
              <meshStandardMaterial color="#2c2a29" roughness={0.35} metalness={0.4} />
            </mesh>
            {/* Center spindle */}
            <mesh position={[0, 0.02, 0]}>
              <cylinderGeometry args={[0.008, 0.008, 0.03, 12]} />
              <meshStandardMaterial color="#d4c7b4" metalness={0.8} roughness={0.2} />
            </mesh>

            {/* Active Vinyl on Platter */}
            {mountedTrack && (
              <group position={[0, 0.014, 0]}>
                <mesh castShadow>
                  <cylinderGeometry args={[0.178, 0.178, 0.008, 36]} />
                  <meshStandardMaterial color="#111111" roughness={0.22} metalness={0.3} />
                </mesh>
                <mesh position={[0, 0.005, 0]}>
                  <cylinderGeometry args={[0.058, 0.058, 0.003, 24]} />
                  <meshStandardMaterial color={mountedTrack.labelColor} roughness={0.45} />
                </mesh>
              </group>
            )}
          </group>

          {/* Tonearm (Origin at back-right pivot!) */}
          <group ref={tonearmRef} position={[0.21, 0.135, -0.14]} name="Turntable_Tonearm">
            <mesh>
              <cylinderGeometry args={[0.024, 0.028, 0.03, 16]} />
              <meshStandardMaterial color="#d0c4b0" metalness={0.75} roughness={0.25} />
            </mesh>
            <mesh position={[0, 0.01, 0.14]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.006, 0.006, 0.27, 12]} />
              <meshStandardMaterial color="#dcd3c6" metalness={0.8} roughness={0.2} />
            </mesh>
            {/* Cartridge head */}
            <mesh position={[-0.01, 0.002, 0.27]}>
              <boxGeometry args={[0.026, 0.016, 0.045]} />
              <meshStandardMaterial color="#1f1b18" roughness={0.4} />
            </mesh>
          </group>

          {/* Hinged Acrylic Dust Lid (Origin at back hinge!) */}
          <group ref={lidRef} position={[0, 0.11, -0.22]} name="Turntable_Lid">
            <mesh position={[0, 0.05, 0.22]}>
              <boxGeometry args={[0.57, 0.1, 0.45]} />
              <meshPhysicalMaterial
                color="#fff6eb"
                transparent
                opacity={0.22}
                roughness={0.08}
                metalness={0.05}
              />
            </mesh>
          </group>
        </group>
      </group>

      {/* === SOFA & COFFEE TABLE === */}
      <group
        position={[0.15, 0, 1.55]}
        name="Sofa_Seat"
        onPointerOver={(e) => {
          e.stopPropagation();
          setPointer(true);
        }}
        onPointerOut={() => setPointer(false)}
        onClick={(e) => {
          e.stopPropagation();
          useRoomStore
            .getState()
            .requestSitSofa([0.15, 0, 1.38], [0, 0.9, -1.78]);
        }}
      >
        {/* Seat cushion */}
        <mesh position={[0, 0.28, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.85, 0.26, 0.78]} />
          <meshStandardMaterial color="#a6684c" roughness={0.88} />
        </mesh>
        {/* Backrest */}
        <mesh position={[0, 0.62, 0.32]} castShadow receiveShadow>
          <boxGeometry args={[1.85, 0.56, 0.2]} />
          <meshStandardMaterial color="#965a40" roughness={0.9} />
        </mesh>
        {/* Armrests */}
        <mesh position={[-0.86, 0.45, 0.02]} castShadow>
          <boxGeometry args={[0.18, 0.34, 0.78]} />
          <meshStandardMaterial color="#965a40" roughness={0.9} />
        </mesh>
        <mesh position={[0.86, 0.45, 0.02]} castShadow>
          <boxGeometry args={[0.18, 0.34, 0.78]} />
          <meshStandardMaterial color="#965a40" roughness={0.9} />
        </mesh>
      </group>

      {/* Round Coffee Table */}
      <group position={[0.15, 0, 0.45]}>
        <mesh position={[0, 0.34, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.42, 0.42, 0.045, 28]} />
          <meshStandardMaterial color="#7a5136" roughness={0.68} />
        </mesh>
        <mesh position={[0, 0.17, 0]} castShadow>
          <cylinderGeometry args={[0.06, 0.14, 0.34, 16]} />
          <meshStandardMaterial color="#3c2a21" roughness={0.7} />
        </mesh>
      </group>

      {/* === BEDSIDE / FLOOR LAMP (Clickable) === */}
      <group
        position={[1.72, 0, -1.55]}
        onPointerOver={(e) => {
          e.stopPropagation();
          setPointer(true);
        }}
        onPointerOut={() => setPointer(false)}
        onClick={(e) => {
          e.stopPropagation();
          useRoomStore.getState().toggleLamp();
        }}
      >
        <mesh position={[0, 0.03, 0]} castShadow name="Lamp_Switch">
          <cylinderGeometry args={[0.18, 0.2, 0.06, 20]} />
          <meshStandardMaterial color="#3a2c24" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.72, 0]} castShadow>
          <cylinderGeometry args={[0.022, 0.022, 1.38, 12]} />
          <meshStandardMaterial color="#c99c62" metalness={0.6} roughness={0.35} />
        </mesh>
        <mesh position={[0, 1.42, 0]} name="Lamp_Shade">
          <cylinderGeometry args={[0.14, 0.26, 0.32, 24, 1, true]} />
          <meshStandardMaterial
            color="#f5d9b0"
            emissive="#ffae52"
            emissiveIntensity={lampOn ? 1.5 : 0.05}
            side={THREE.DoubleSide}
            roughness={0.7}
          />
        </mesh>
      </group>

      {/* === DECORATIVE STRING LIGHTS along back wall === */}
      <group position={[0, 2.55, -2.18]} name="String_Lights">
        {Array.from({ length: 11 }).map((_, idx) => {
          const x = -1.9 + idx * 0.38;
          const sagY = -Math.sin((idx / 10) * Math.PI) * 0.24;
          return (
            <mesh key={idx} position={[x, sagY, 0]}>
              <sphereGeometry args={[0.036, 12, 12]} />
              <meshStandardMaterial
                color="#fff3d6"
                emissive="#ffbe66"
                emissiveIntensity={stringLightsOn ? 2.1 : 0.05}
              />
            </mesh>
          );
        })}
      </group>
    </group>
  );
}
