import { useCallback, useLayoutEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { desktop } from '../../app/desktop';
import { useGame } from '../../app/store';
import { motionEnabled, peekReturnGapMs, peekReturnMs } from '../../game/timing';
import { Flight } from './Flight';
import { easeFlight } from './cardMotion';
import type { Path } from './flightPaths';
import type { Future } from './TopCards';

// A quick confirmation can interrupt Reorder while two cards are crossing.
// Finish that slide in the overlay before the rightmost card turns over.
function pendingSlide(slot: HTMLElement) {
  const item = slot.closest('[data-order-slide]') ?? slot.closest('li');
  const transform = item && getComputedStyle(item).transform;
  if (!transform || transform === 'none') return 0;
  const x = new DOMMatrixReadOnly(transform).m41;
  return Math.abs(x) > 1 ? x : 0;
}

function capturePeek(mode: Future) {
  const row = document.querySelector('[data-peek]');
  const stock = document.getElementById('stock');
  const deck = stock?.getBoundingClientRect();
  if (!row || !stock || !deck?.width) return;
  const to = {
    x: deck.left + deck.width / 2,
    y: deck.top + deck.height / 2,
    width: stock.offsetWidth,
    angle: -2,
  };

  // Measure the moving wrapper even if the face is edge-on. Backs that
  // haven't revealed a face yet should stay covered on the way home.
  const inlineWidth = desktop.matches
    ? row.closest('#tableChoices')?.getBoundingClientRect().width
    : undefined;
  const slots = row.querySelectorAll<HTMLElement>('[data-reveal]');
  const visible = Array.from(slots).filter(
    (el) => el.offsetWidth && getComputedStyle(el).opacity !== '0',
  );
  if (!visible.length) return;
  const offsets = visible.map((slot) => (mode === 'order' ? pendingSlide(slot) : 0));
  const settleMs = offsets.some(Boolean) ? 140 : 0;
  const paths = visible.map((slot, i): Path & { offset: number } => {
    const { left, top, width, height } = slot.getBoundingClientRect();
    const face = slot.querySelector<HTMLElement>('[data-type]');
    return {
      kind: 'gather',
      turn: 'cover',
      type: face?.dataset.type,
      offset: offsets[i],
      from: { x: left + width / 2 - offsets[i], y: top + height / 2, width },
      // Keep the lower edges visible as each back settles beneath the next.
      to: { ...to, y: to.y + i * 1.5, angle: to.angle - i },
      duration: peekReturnMs,
      delay: settleMs + (visible.length - 1 - i) * peekReturnGapMs,
    };
  });
  // DOM order follows the staged IDs even while swapped cards are sliding.
  // The next draw lands last and stays above the other cards.
  return { mode, paths: paths.reverse(), inlineWidth, settleMs };
}

export function usePeekReturn() {
  const [peek, setPeek] = useState<ReturnType<typeof capturePeek>>();
  const viewing = useGame((x) => x.panels[0]?.kind === 'memory' || x.panels[0]?.kind === 'order');
  const reduced = useReducedMotion();
  const finish = useCallback(() => setPeek(undefined), []);

  // Measure before the cards leave the felt, including on an interrupted reorder.
  useLayoutEffect(() => {
    if (reduced) return finish();
    if (!viewing && !peek) return;
    return useGame.subscribe((next, prev) => {
      if (
        next.panels.length ||
        next.paused ||
        next.tool?.kind === 'discard' ||
        next.round !== prev.round
      )
        return finish();

      const mode = prev.panels[0]?.kind;
      const before = prev.table?.s;
      const now = next.table?.s;
      const changed = now?.serial !== before?.serial || next.waiting !== prev.waiting;
      const arranged =
        before?.phase === 'alter' &&
        now?.serial === before.serial + 1 &&
        now.event.mode === 'arranged' &&
        now.event.who === 0;

      // Solo commits immediately. In a room the row closes on send, so its
      // acknowledgment must neither interrupt the return nor start a second one.
      if ((mode === 'memory' && !changed) || (mode === 'order' && (next.waiting || arranged))) {
        if (motionEnabled()) setPeek(capturePeek(mode));
      } else if (changed && !(prev.waiting && arranged)) finish();
    });
  }, [finish, reduced, viewing, peek]);

  useLayoutEffect(() => {
    if (!peek) return;
    window.addEventListener('resize', finish);
    return () => window.removeEventListener('resize', finish);
  }, [peek, finish]);

  if (!peek) return;
  return {
    // Hold the piles apart until the last back lands on the stock.
    mode: peek.mode,
    inlineWidth: peek.inlineWidth,
    flights: (
      <div
        data-peek-return=""
        aria-hidden
        className="pointer-events-none fixed inset-0 z-30 overflow-hidden"
      >
        {peek.paths.map((path, i) => {
          const flight = (
            <Flight
              key={i}
              path={path}
              onComplete={i === peek.paths.length - 1 ? finish : undefined}
            />
          );
          return path.offset ? (
            <motion.div
              key={i}
              initial={{ x: path.offset }}
              animate={{ x: 0 }}
              transition={{ duration: peek.settleMs / 1000, ease: easeFlight }}
            >
              {flight}
            </motion.div>
          ) : (
            flight
          );
        })}
      </div>
    ),
  };
}
