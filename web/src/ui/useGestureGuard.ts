import { useCallback, useLayoutEffect, useRef } from 'react';

// A viewport change invalidates a gesture's origin even when the browser
// never sends pointercancel. Only the active finger needs global listeners.
export function useGestureGuard() {
  const disconnect = useRef<(() => void) | undefined>(undefined);
  const end = useCallback(() => {
    disconnect.current?.();
    disconnect.current = undefined;
  }, []);
  useLayoutEffect(() => end, [end]);
  const begin = (cancel: () => void) => {
    end();
    const abandon = () => {
      end();
      cancel();
    };
    window.addEventListener('blur', abandon);
    window.addEventListener('resize', abandon);
    document.addEventListener('visibilitychange', abandon);
    disconnect.current = () => {
      window.removeEventListener('blur', abandon);
      window.removeEventListener('resize', abandon);
      document.removeEventListener('visibilitychange', abandon);
    };
  };
  return { begin, end };
}
