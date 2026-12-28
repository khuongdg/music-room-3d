import { Canvas } from '@react-three/fiber';
import { RoomExperience } from './components/scene/RoomExperience';
import { HUD } from './components/ui/HUD';

export function App() {
  const isMobile =
    typeof window !== 'undefined' && window.innerWidth < 768;

  return (
    <main className="relative h-[100dvh] w-screen touch-none overflow-hidden bg-[#0b0c16]">
      <Canvas
        shadows
        dpr={isMobile ? [1, 2.25] : [1, 2]}
        camera={{
          position: isMobile ? [-7.3, 4.8, 7.3] : [-4.8, 3.6, 4.8],
          fov: 42,
          near: 0.1,
          far: 80,
        }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          preserveDrawingBuffer: true,
        }}
      >
        <RoomExperience />
      </Canvas>
      <HUD />
    </main>
  );
}

export default App;
