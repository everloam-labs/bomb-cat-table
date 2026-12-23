import { useLayoutEffect, useRef, type MouseEvent, type PointerEvent, type RefObject } from 'react';
import { useDrag } from '@use-gesture/react';
import { animate, useMotionValue, useReducedMotion } from 'motion/react';
import { desktop } from '../../app/desktop';
import { read } from '../../app/store';
import { confirmedPick, confirmSteal, stageSteal } from '../../game/selection';
import { useGestureGuard } from '../../ui/useGestureGuard';

interface Press {
  x: number;
  y: number;
  round: number;
  serial: number;
  face?: number;
  slot?: number;
  axis?: 'x' | 'y';
}

// A sideways sweep only previews. Taking requires a separate, downward pull
// that starts on the lifted face after this selection has been acknowledged.
export function usePairGesture(
  row: RefObject<HTMLDivElement | null>,
  enabled: boolean,
  hit: (x: number) => number | undefined,
) {
  const press = useRef<Press | undefined>(undefined);
  const pull = useMotionValue(0);
  const reduced = useReducedMotion();
  const { begin, end } = useGestureGuard();
  useLayoutEffect(() => {
    if (!enabled) {
      end();
      press.current = undefined;
    } else pull.jump(0);
  }, [enabled, end, pull]);

  function release() {
    end();
    press.current = undefined;
    if (pull.get()) animate(pull, 0, { type: 'spring', stiffness: 480, damping: 34 });
  }

  useDrag(
    ({ xy: [x, y], last, canceled, tap, event }) => {
      const origin = press.current;
      if (!origin) return;
      const { round, table, panels } = read();
      if (
        canceled ||
        event.type.includes('cancel') ||
        panels.length ||
        round !== origin.round ||
        table?.s.serial !== origin.serial
      )
        return release();
      if (tap) {
        end();
        return;
      }
      const dx = x - origin.x;
      const dy = y - origin.y;
      if (!origin.axis) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) {
          if (last) end();
          return;
        }
        origin.axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
      }
      if (origin.axis === 'x') {
        const next = hit(x);
        if (next !== undefined) stageSteal(next);
      } else if (origin.slot !== undefined && confirmedPick() === origin.slot) {
        if (!reduced) pull.set(Math.max(0, dy));
        if (last && dy >= 56 && dy > Math.abs(dx) * 1.4 && confirmSteal(origin.slot)) {
          end();
          press.current = undefined;
          return;
        }
      }
      if (last) release();
    },
    { target: row, enabled, filterTaps: true, tapsThreshold: 7, pointer: { keys: false } },
  );

  return {
    pull,
    events: {
      onPointerDownCapture(e: PointerEvent<HTMLDivElement>) {
        const { round, table } = read();
        if (!enabled || !table || !e.isPrimary) return;
        const face = (e.target as HTMLElement).closest<HTMLElement>('[data-pair-slot]');
        const index = face ? Number(face.dataset.pairSlot) : undefined;
        pull.jump(0);
        press.current = {
          x: e.clientX,
          y: e.clientY,
          round,
          serial: table.s.serial,
          face: e.pointerType === 'touch' ? index : undefined,
          slot: !desktop.matches && confirmedPick() === index ? index : undefined,
        };
        begin(release);
      },
      onPointerCancelCapture: release,
      onClickCapture(e: MouseEvent<HTMLDivElement>) {
        // Mobile click correction can retarget a tap to the lifted neighbour.
        const origin = press.current;
        if (enabled && e.detail) {
          e.stopPropagation();
          if (origin && !origin.axis) {
            const button = (e.target as HTMLElement).closest<HTMLElement>('[data-pair-slot]');
            if (origin.face !== undefined) stageSteal(origin.face);
            else if (button) stageSteal(Number(button.dataset.pairSlot));
          }
        }
        release();
      },
    },
  };
}
