import { useLayoutEffect, useRef, type RefObject } from 'react';
import { useDrag } from '@use-gesture/react';
import { animate, useMotionValue, useReducedMotion } from 'motion/react';
import { back, read } from '../../app/store';
import { useGestureGuard } from '../../ui/useGestureGuard';

// The browser owns horizontal scrolling. Only a new vertical pull folds
// the spread, leaving the player's staged cards exactly as they were.
export function useFoldHand(row: RefObject<HTMLDivElement | null>, enabled: boolean) {
  const y = useMotionValue(0);
  const active = useRef(false);
  const reduced = useReducedMotion();
  const { begin, end } = useGestureGuard();
  useLayoutEffect(() => {
    if (!enabled) {
      end();
      active.current = false;
      y.jump(0);
    }
  }, [enabled, end, y]);

  function reset() {
    end();
    active.current = false;
    if (y.get()) animate(y, 0, { type: 'spring', stiffness: 480, damping: 34 });
  }
  useDrag(
    ({ first, last, event, canceled, tap, movement: [, dy], delta, xy, initial }) => {
      if (tap) return;
      if (first) {
        active.current = true;
        begin(reset);
      }
      if (!active.current || canceled || event.type.includes('cancel')) return reset();
      if (last) {
        const down = xy[1] - initial[1];
        const close = down >= 64 && down > Math.abs(xy[0] - initial[0]) * 1.35;
        reset();
        if (close && read().panels.at(-1)?.kind === 'hand') back();
      } else if (!reduced && delta[1]) y.set(Math.min(60, Math.max(0, dy) * 0.6));
    },
    {
      target: row,
      enabled,
      axis: 'y',
      filterTaps: true,
      tapsThreshold: 7,
      pointer: { keys: false },
    },
  );
  return y;
}
