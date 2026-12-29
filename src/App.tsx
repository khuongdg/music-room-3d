import { useEffect, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { RoomExperience } from './components/scene/RoomExperience';
import { HUD } from './components/ui/HUD';
import { LegalPage } from './components/ui/LegalPage';

function normalizePath(): string {
  if (typeof window === 'undefined') return '';
  return window.location.pathname.replace(/\/+$/, '');
}

export function navigateApp(path: string) {
  if (typeof window === 'undefined') return;
  if (window.location.pathname === path) return;
  window.history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

export function App() {
  const [pathname, setPathname] = useState<string>(normalizePath);

  useEffect(() => {
    const onPopState = () => setPathname(normalizePath());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const isLegalRoute = pathname === '/privacy' || pathname === '/terms';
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
      {!isLegalRoute && <HUD />}
      {isLegalRoute && (
        <LegalPage page={pathname === '/privacy' ? 'privacy' : 'terms'} />
      )}
    </main>
  );
}

export default App;
