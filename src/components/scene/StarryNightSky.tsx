import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

const IS_MOBILE = typeof window !== 'undefined' && window.innerWidth < 768;
const STAR_COUNT = IS_MOBILE ? 1050 : 1300;
const DUST_COUNT = IS_MOBILE ? 48 : 65;
const SHOOTING_STAR_COUNT = 4;

interface ShootingStarState {
  active: boolean;
  progress: number;
  duration: number;
  cooldown: number;
  distance: number;
  start: THREE.Vector3;
  dir: THREE.Vector3;
}

const STAR_PALETTE = [
  new THREE.Color('#fff6e5'), // warm cream
  new THREE.Color('#ffe2ad'), // soft amber star
  new THREE.Color('#d6e6ff'), // moonlight blue
  new THREE.Color('#eadcff'), // pale lavender
];

/**
 * Peaceful, GPU-lightweight starry night sky surrounding the floating 3D room:
 * - Subtle twilight night gradient dome
 * - 1,300 softly twinkling stars with slow celestial drift (custom GLSL)
 * - Gentle drifting warm stardust motes around the room perimeter
 * - Occasional slow shooting star arcing across the distant sky
 */
export function StarryNightSky() {
  const starsGroupRef = useRef<THREE.Group>(null);
  const dustGroupRef = useRef<THREE.Group>(null);
  const shootingRefs = useRef<(THREE.Mesh | null)[]>([]);
  const shootingStatesRef = useRef<ShootingStarState[]>(
    Array.from({ length: SHOOTING_STAR_COUNT }, (_, idx) => ({
      active: false,
      progress: 0,
      duration: 1.4,
      cooldown: 1.2 + idx * 2.4,
      distance: 14,
      start: new THREE.Vector3(),
      dir: new THREE.Vector3(1, -0.4, 0).normalize(),
    }))
  );

  // 1. Night sky gradient dome shader
  const skyDomeMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          uTopColor: { value: new THREE.Color('#090c1a') },
          uMidColor: { value: new THREE.Color('#14111c') },
          uBottomColor: { value: new THREE.Color('#0c090e') },
        },
        vertexShader: /* glsl */ `
          varying vec3 vWorldPos;
          void main() {
            vec4 worldPos = modelMatrix * vec4(position, 1.0);
            vWorldPos = worldPos.xyz;
            gl_Position = projectionMatrix * viewMatrix * worldPos;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uTopColor;
          uniform vec3 uMidColor;
          uniform vec3 uBottomColor;
          varying vec3 vWorldPos;
          void main() {
            float h = normalize(vWorldPos).y;
            vec3 col = mix(uMidColor, uTopColor, smoothstep(0.0, 0.75, max(h, 0.0)));
            col = mix(col, uBottomColor, smoothstep(0.0, 0.6, max(-h, 0.0)));
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      }),
    []
  );

  // 2. Twinkling starfield geometry + shader
  const { starGeometry, starMaterial } = useMemo(() => {
    const positions = new Float32Array(STAR_COUNT * 3);
    const colors = new Float32Array(STAR_COUNT * 3);
    const sizes = new Float32Array(STAR_COUNT);
    const phases = new Float32Array(STAR_COUNT);
    const speeds = new Float32Array(STAR_COUNT);

    for (let i = 0; i < STAR_COUNT; i++) {
      // Spherical shell well outside the room (r in [12, 34])
      const r = 12 + Math.random() * 22;
      const theta = Math.random() * Math.PI * 2;
      const u = Math.random() * 2 - 1;
      const phi = Math.acos(u);

      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi) + 1.5;
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const c = STAR_PALETTE[Math.floor(Math.random() * STAR_PALETTE.length)];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;

      sizes[i] = 2.0 + Math.pow(Math.random(), 2.0) * 4.5;
      phases[i] = Math.random() * Math.PI * 2;
      speeds[i] = 0.7 + Math.random() * 1.5;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aPhase;
        attribute float aSpeed;
        uniform float uTime;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          vColor = color;
          float twinkle = 0.52 + 0.48 * sin(uTime * aSpeed + aPhase);
          vAlpha = twinkle;

          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * (0.9 + 0.3 * twinkle) * uPixelRatio * (${IS_MOBILE ? '44.0' : '34.0'} / -mvPosition.z);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float glow = pow(1.0 - d * 2.0, 2.2);
          gl_FragColor = vec4(vColor, glow * vAlpha * 0.92);
        }
      `,
    });

    return { starGeometry: geo, starMaterial: mat };
  }, []);

  // 3. Soft drifting warm stardust motes floating outside the room
  const { dustGeometry, dustMaterial } = useMemo(() => {
    const positions = new Float32Array(DUST_COUNT * 3);
    const phases = new Float32Array(DUST_COUNT);

    for (let i = 0; i < DUST_COUNT; i++) {
      // Ring outside the room (radius 4.2 to 9.5) so motes frame the diorama gently
      const r = 4.2 + Math.random() * 5.3;
      const angle = Math.random() * Math.PI * 2;
      positions[i * 3] = Math.cos(angle) * r;
      positions[i * 3 + 1] = -0.5 + Math.random() * 6.5;
      positions[i * 3 + 2] = Math.sin(angle) * r;
      phases[i] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: /* glsl */ `
        attribute float aPhase;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vAlpha;

        void main() {
          vec3 pos = position;
          pos.y += sin(uTime * 0.35 + aPhase) * 0.35;
          pos.x += cos(uTime * 0.22 + aPhase * 1.3) * 0.25;
          vAlpha = 0.25 + 0.35 * (0.5 + 0.5 * sin(uTime * 0.9 + aPhase));

          vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
          gl_PointSize = 18.0 * uPixelRatio * (1.0 / -mvPosition.z);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float soft = pow(1.0 - d * 2.0, 2.5);
          gl_FragColor = vec4(1.0, 0.87, 0.65, soft * vAlpha);
        }
      `,
    });

    return { dustGeometry: geo, dustMaterial: mat };
  }, []);

  // 4. Tapered shooting-star geometry oriented along +Z (so lookAt aligns head->tail!)
  const { shootingGeometry, shootingMaterials } = useMemo(() => {
    const geo = new THREE.CylinderGeometry(
      0.006,
      IS_MOBILE ? 0.052 : 0.038,
      3.8,
      6,
      1,
      false
    );
    // Cylinder defaults to Y-axis (top=+Y, bottom=-Y). Rotate +90deg X so thin tail is -Z and bright head is +Z.
    geo.rotateX(Math.PI / 2);

    const colors = ['#fff5dc', '#ffe2ad', '#d8ebff', '#fff0d4'];
    const mats = colors.map(
      (hex) =>
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: {
            uColor: { value: new THREE.Color(hex) },
            uOpacity: { value: 0 },
          },
          vertexShader: /* glsl */ `
            varying float vAlong;
            void main() {
              // position.z goes from -1.9 (tail) to +1.9 (head)
              vAlong = clamp((position.z + 1.9) / 3.8, 0.0, 1.0);
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: /* glsl */ `
            uniform vec3 uColor;
            uniform float uOpacity;
            varying float vAlong;
            void main() {
              // Bright head tapering smoothly into a wispy fading tail
              float tailFade = pow(vAlong, 2.4);
              vec3 col = mix(uColor, vec3(1.0, 0.99, 0.96), pow(vAlong, 4.0));
              gl_FragColor = vec4(col, tailFade * uOpacity);
            }
          `,
        })
    );

    return { shootingGeometry: geo, shootingMaterials: mats };
  }, []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;

    starMaterial.uniforms.uTime.value = t;
    dustMaterial.uniforms.uTime.value = t;

    // Ultra-calm celestial rotation
    if (starsGroupRef.current) {
      starsGroupRef.current.rotation.y += dt * 0.009;
      starsGroupRef.current.rotation.x = Math.sin(t * 0.04) * 0.03;
    }
    if (dustGroupRef.current) {
      dustGroupRef.current.rotation.y -= dt * 0.015;
    }

    // Multiple graceful shooting stars arcing across the distant night sky
    const states = shootingStatesRef.current;
    for (let i = 0; i < SHOOTING_STAR_COUNT; i++) {
      const s = states[i];
      const mesh = shootingRefs.current[i];
      const mat = shootingMaterials[i];
      if (!mesh || !mat) continue;

      if (!s.active) {
        s.cooldown -= dt;
        mesh.visible = false;
        if (s.cooldown <= 0) {
          s.active = true;
          s.progress = 0;
          s.duration = 1.2 + Math.random() * 0.85;
          s.distance = 12 + Math.random() * 8;

          // Bias shooting stars into the visible sky quadrant behind/above the room (+X, -Z)
          // so portrait mobile viewports always see frequent shooting stars
          const r = 13 + Math.random() * 8;
          const angle =
            i % 2 === 0
              ? -Math.PI * 0.55 + Math.random() * Math.PI * 0.65
              : Math.random() * Math.PI * 2;
          s.start.set(
            Math.cos(angle) * r,
            4.5 + Math.random() * 6.5,
            Math.sin(angle) * r
          );

          // Graceful tangential downward streak
          const tangentSign = Math.random() > 0.5 ? 1 : -1;
          s.dir
            .set(
              -Math.sin(angle) * tangentSign + (Math.random() - 0.5) * 0.25,
              -0.38 - Math.random() * 0.28,
              Math.cos(angle) * tangentSign + (Math.random() - 0.5) * 0.25
            )
            .normalize();

          mesh.position.copy(s.start);
          mesh.lookAt(
            s.start.x + s.dir.x,
            s.start.y + s.dir.y,
            s.start.z + s.dir.z
          );
          mesh.visible = true;
        }
      } else {
        s.progress += dt / s.duration;
        mesh.position.copy(s.start).addScaledVector(s.dir, s.progress * s.distance);
        const fade = Math.sin(Math.min(s.progress, 1) * Math.PI);
        mat.uniforms.uOpacity.value = fade * 0.95;

        if (s.progress >= 1) {
          s.active = false;
          s.cooldown = 2.0 + Math.random() * 4.5;
          mat.uniforms.uOpacity.value = 0;
          mesh.visible = false;
        }
      }
    }
  });

  return (
    <group name="Starry_Night_Sky">
      {/* Twilight night gradient dome */}
      <mesh material={skyDomeMaterial}>
        <sphereGeometry args={[44, 24, 24]} />
      </mesh>

      {/* Twinkling starfield */}
      <group ref={starsGroupRef}>
        <points geometry={starGeometry} material={starMaterial} />
      </group>

      {/* Drifting warm stardust motes framing the room */}
      <group ref={dustGroupRef}>
        <points geometry={dustGeometry} material={dustMaterial} />
      </group>

      {/* Graceful gradient-tail shooting stars */}
      {shootingMaterials.map((mat, idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            shootingRefs.current[idx] = el;
          }}
          geometry={shootingGeometry}
          material={mat}
          visible={false}
        />
      ))}
    </group>
  );
}
