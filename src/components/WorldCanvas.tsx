import { useEffect, useRef } from 'react';
import { IsometricEngine } from '../game/isometricEngine';

export function WorldCanvas() {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    const engine = new IsometricEngine(el);
    let disposed = false;

    engine.mount().catch((err) => {
      if (!disposed) {
        console.error('Failed to mount PixiJS engine:', err);
      }
    });

    return () => {
      disposed = true;
      engine.destroy();
    };
  }, []);

  return (
    <div
      ref={hostRef}
      className="fixed inset-0 h-full w-full cursor-grab active:cursor-grabbing"
      aria-label="Peta Isometrik Aether Bastion"
    />
  );
}
