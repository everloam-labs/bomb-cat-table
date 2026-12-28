import { useEffect, useRef, type MouseEvent, type RefObject } from 'react';
import { useDrag } from '@use-gesture/react';
import { animate } from 'motion/react';
import { read } from '../../app/store';
import { stageReclaim } from '../../game/selection';
import { useCardHold } from './useCardGesture';

interface Sweep {
  left: number;
  previous?: number;
  touch: boolean;
  direction?: number;
  scroll?: { stop: () => void };
}

// Touch uses native horizontal momentum scrolling (touch-pan-x) so swipes never
// freeze on diagonal thumb motion. Mouse/pen retains drag-scroll and hold-scrub.
export function useReclaimGesture(row: RefObject<HTMLDivElement | null>, enabled: boolean) {
  const { beginHold, cancelHold, held, suppress, moved } = useCardHold();
  const sweep = useRef<Sweep | null>(null);
  useEffect(() => {
    const stop = () => {
      cancelHold();
      sweep.current?.scroll?.stop();
      sweep.current = null;
    };
    window.addEventListener('blur', stop);
    window.addEventListener('resize', stop);
    return () => {
      stop();
      window.removeEventListener('blur', stop);
      window.removeEventListener('resize', stop);
    };
  }, [cancelHold]);

  useDrag(
    ({ first, last, canceled, event, xy: [x], movement: [dx, dy] }) => {
      const rail = row.current;
      if (!rail?.childElementCount) return;
      const touch = 'pointerType' in event && event.pointerType === 'touch';
      const bounds = rail.getBoundingClientRect();
      const pickAt = () => {
        const cards = rail.children;
        const start = cards[0] as HTMLElement;
        const next = cards[1] as HTMLElement | undefined;
        const step = next ? next.offsetLeft - start.offsetLeft : start.offsetWidth;
        const index = Math.round(
          (x - bounds.left + rail.scrollLeft - start.offsetLeft - start.offsetWidth / 2) / step,
        );
        const card = cards[Math.max(0, Math.min(cards.length - 1, index))] as HTMLElement;
        stageReclaim(Number(card.dataset.reclaimId));
      };
      if (first) {
        suppress.current = held.current = false;
        sweep.current = { left: rail.scrollLeft, previous: read().panels[0]?.value, touch };
        if (!touch) {
          beginHold(300, () => {
            if (!sweep.current || !rail.isConnected) return false;
            pickAt();
            return true;
          });
        }
      }
      const gesture = sweep.current;
      if (!gesture) return;
      moved(dx, dy, gesture.touch ? 10 : 5);
      if (last || canceled) {
        cancelHold();
        gesture.scroll?.stop();
        sweep.current = null;
        if (gesture.touch) {
          if (canceled || event.type.includes('cancel')) suppress.current = false;
          return;
        }
        if (held.current && (canceled || event.type.includes('cancel')))
          stageReclaim(gesture.previous);
        else if (held.current)
          rail
            .querySelector('[aria-pressed=true]')
            ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        return;
      }
      if (gesture.touch) return;
      if (!held.current) {
        if (suppress.current) rail.scrollLeft = gesture.left - dx;
        return;
      }
      pickAt();
      const direction = x < bounds.left + 28 ? -1 : x > bounds.right - 28 ? 1 : 0;
      if (direction === gesture.direction) return;
      gesture.direction = direction;
      gesture.scroll?.stop();
      if (!direction) return;
      const end = direction < 0 ? 0 : rail.scrollWidth - rail.clientWidth;
      gesture.scroll = animate(rail.scrollLeft, end, {
        duration: Math.abs(end - rail.scrollLeft) / 220,
        ease: 'linear',
        onUpdate(left) {
          rail.scrollLeft = left;
          pickAt();
        },
      });
    },
    { enabled, target: row, pointer: { keys: false } },
  );
  return {
    onContextMenu: (e: MouseEvent) => e.preventDefault(),
    onClickCapture: (e: MouseEvent) => {
      if (e.detail && suppress.current) e.stopPropagation();
      suppress.current = false;
    },
  };
}
