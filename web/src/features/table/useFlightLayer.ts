import { useLayoutEffect } from 'react';
import { useMotionValue } from 'motion/react';

// Motion applies z-index immediately even for delayed keyframes. Lift each
// returning card only when it leaves its slot, above the backs already down.
export function useFlightLayer(returning: boolean, delay: number, rest = 0, lifted = 1) {
  const layer = useMotionValue(rest);
  useLayoutEffect(() => {
    if (!returning) return;
    const timer = window.setTimeout(() => layer.set(lifted), delay);
    return () => clearTimeout(timer);
  }, [delay, layer, lifted, returning]);
  return layer;
}
