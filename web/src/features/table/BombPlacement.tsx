import { useCallback, useLayoutEffect, useState } from 'react';
import { animate, useMotionValue, useReducedMotion } from 'motion/react';
import { read, updatePanel, useGame, useTable, type TableAction } from '../../app/store';
import { BombSpread } from './BombSpread';
import { motionEnabled } from '../../game/timing';
import { easeFlight } from './cardMotion';

type Position = { serial: number; max: number; at: number };
export type PlacementExit = Position & { confirmed: boolean; finish: () => void };

// Retain only the local choice, never the deck. A room may close the panel
// before acknowledging the move. Keep the row still until that reply.
export function usePlacementExit(action: TableAction | undefined): PlacementExit | undefined {
  const { s } = useTable();
  const max = s.deck.length;
  const waiting = useGame((x) => x.waiting);
  const paused = useGame((x) => x.paused);
  const reduced = useReducedMotion();
  const [last, save] = useState<Position>();
  const finish = useCallback(() => save(undefined), []);
  const confirmed =
    !!last && s.serial === last.serial + 1 && s.event.mode === 'insert' && s.event.who === 0;
  const pending = waiting && last?.serial === s.serial;
  const retain = !action && !paused && !reduced && (pending || confirmed) && motionEnabled();

  // Changing depth only affects the spread and caption. Snapshot the final
  // choice on close instead of rerendering the entire table for each slot.
  useLayoutEffect(() => {
    if (action !== 'placement' || reduced) return;
    const serial = s.serial;
    return useGame.subscribe((next, prev) => {
      const panel = prev.panels[0];
      if (panel?.kind !== 'placement' || next.panels[0]?.kind === 'placement') return;
      if (next.paused || next.round !== prev.round || next.panels.length) return;
      save({ serial, max, at: panel.value ?? Math.floor(max / 2) });
    });
  }, [action, reduced, s.serial, max]);
  useLayoutEffect(() => {
    if (!retain) return finish();
    window.addEventListener('resize', finish);
    return () => window.removeEventListener('resize', finish);
  }, [retain, finish]);

  if (retain && last) return { ...last, confirmed, finish };
}

export function usePlacement() {
  const { s } = useTable();
  const max = s.deck.length;
  const value = useGame((x) => x.panels[0]?.value);
  const at = value ?? Math.floor(max / 2);
  return {
    max,
    at,
    set,
    deeper: () => set(Math.min(max, at + 1)),
    shallower: () => set(Math.max(0, at - 1)),
    top: () => set(0),
    bottom: () => set(max),
    random: () => set(Math.floor(Math.random() * (max + 1))),
  };
}

function set(value: number) {
  const panel = read().panels.at(-1);
  if (panel?.kind === 'placement' && panel.value !== value) updatePanel({ value });
}

export function BombPlacement({ exit }: { exit?: PlacementExit }) {
  const placement = usePlacement();
  const { max, at } = exit ?? placement;
  const reduced = useReducedMotion();
  // The engine counts down from the top. The fan stacks left to right,
  // so the rightmost (frontmost) card is the next draw.
  const slot = max - at;
  const position = useMotionValue(slot);
  // Short decks still overlap at every depth, with room to drag past a lone back.
  const span = max === 1 ? 0.6 : 0.52 * max;
  // Keep the native selection immediate. Retarget the moving card from its
  // current position, with a shorter glide for adjacent steps while dragging.
  useLayoutEffect(() => {
    if (reduced || !max) return position.jump(slot);
    const from = position.get();
    const distance = Math.abs(slot - from);
    if (!distance) return;
    // The outermost back crosses the entire gap. Ease into and out of that
    // last step without adding lag to a drag through the middle.
    const edge = slot === 0 || slot === max || from === 0 || from === max;
    const slide = animate(position, slot, {
      duration: (edge ? 0.15 : 0.06) + (0.18 * distance) / max,
      ease: edge ? [0.32, 0, 0.28, 1] : easeFlight,
    });
    return () => slide.stop();
  }, [slot, position, max, reduced]);

  return (
    <div
      id="bombPlacement"
      role="group"
      aria-label="把炸弹藏回牌库"
      style={{ maxWidth: 'calc(var(--slot)*' + (1 + span) + ')' }}
      className="relative has-[:focus-visible]:[&_.paper-face]:outline-2 has-[:focus-visible]:[&_.paper-face]:outline-offset-4 has-[:focus-visible]:[&_.paper-face]:outline-cream desk:w-[min(51vw,760px)]"
    >
      <BombSpread
        max={max}
        slot={exit ? slot : 0}
        position={position}
        finish={exit?.confirmed ? exit.finish : undefined}
      />
      {!exit && (
        <input
          type="range"
          dir="rtl"
          aria-label="藏雷位置"
          aria-valuetext={'从牌顶数第 ' + (at + 1) + ' 张'}
          min={1}
          max={max + 1}
          value={at + 1}
          disabled={!max}
          onChange={(e) => set(+e.target.value - 1)}
          onKeyDown={(e) => {
            // WebKit and Chromium disagree on the direction of RTL range keys.
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
            e.preventDefault();
            if (e.key === 'ArrowLeft') placement.deeper();
            else placement.shallower();
          }}
          className="bomb-depth absolute top-0 z-10 h-full cursor-grab touch-none appearance-none opacity-0 active:cursor-grabbing"
        />
      )}
    </div>
  );
}
