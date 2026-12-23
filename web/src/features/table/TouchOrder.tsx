import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useGestureGuard } from '../../ui/useGestureGuard';
import { useDrag } from '@use-gesture/react';
import { animate, motion, useMotionValue, useReducedMotion, type MotionValue } from 'motion/react';

type Shift = { from: number; to: number; dx: number; pitch: number };
type StripProps = {
  className: string;
  order: number[];
  onReorder: (next: number[]) => void;
  face: (id: number, index: number, wrap: (card: ReactNode) => ReactNode) => ReactNode;
};

// The finger always lands on a stationary button, even halfway through
// the previous card's return. Only the ink and its shadow travel.
function Slot({
  id,
  index,
  drag,
  face,
}: {
  id: number;
  index: number;
  drag: MotionValue<Shift | null>;
  face: StripProps['face'];
}) {
  const slot = useRef<HTMLLIElement>(null);
  const previous = useRef(index);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const zIndex = useMotionValue(0);
  const reduced = useReducedMotion();
  useLayoutEffect(() => {
    const item = slot.current!;
    const moved = previous.current - index;
    previous.current = index;
    let goal = NaN;
    function slide(to: number) {
      if (to === goal) return;
      goal = to;
      if (reduced) x.jump(to);
      else if (x.get() !== to || x.isAnimating())
        animate(x, to, { type: 'spring', stiffness: 610, damping: 40, mass: 0.8 });
    }
    if (moved && !reduced) {
      const row = item.parentElement!;
      const pitch =
        (row.getBoundingClientRect().width - item.getBoundingClientRect().width) /
        (row.children.length - 1);
      x.jump(x.get() + pitch * moved);
    }
    function update(p: Shift | null) {
      if (p?.from === index) {
        goal = NaN;
        x.jump(p.dx);
        zIndex.set(2);
        y.set(reduced ? 0 : -7);
        return;
      }
      y.set(0);
      zIndex.set(0);
      const shift =
        p && p.from < index && index <= p.to ? -1 : p && p.from > index && index >= p.to ? 1 : 0;
      slide(shift * (p?.pitch ?? 0));
    }
    update(drag.get());
    return drag.on('change', update);
  }, [index, drag, x, y, zIndex, reduced]);
  return (
    <motion.li
      ref={slot}
      data-order-index={index}
      className="relative w-(--stock) touch-none"
      style={{ zIndex }}
    >
      {face(id, index, (card) => (
        <motion.span data-order-slide="" className="pointer-events-none block" style={{ x, y }}>
          {card}
        </motion.span>
      ))}
    </motion.li>
  );
}

export function TouchOrder({ className, order, onReorder, face }: StripProps) {
  const row = useRef<HTMLUListElement>(null);
  const origin = useRef<{ from: number; x: number; pitch: number } | undefined>(undefined);
  const drag = useMotionValue<Shift | null>(null);
  const guard = useGestureGuard();
  function cancel() {
    guard.end();
    origin.current = undefined;
    drag.set(null);
  }

  useDrag(
    ({ last, tap, event, canceled, xy }) => {
      const start = origin.current;
      if (!start || tap || canceled || event.type.includes('cancel')) return cancel();
      const { from, pitch } = start;
      const dx = ('clientX' in event ? event.clientX : xy[0]) - start.x;
      const to = Math.min(order.length - 1, Math.max(0, Math.round(from + dx / pitch)));
      if (!last) {
        const clamped = Math.min(
          (order.length - 1 - from) * pitch + 6,
          Math.max(-from * pitch - 6, dx),
        );
        drag.set({ from, to, dx: clamped, pitch });
      } else {
        cancel();
        if (from === to) return;
        const next = order.slice();
        next.splice(to, 0, ...next.splice(from, 1));
        onReorder(next);
      }
    },
    {
      target: row,
      enabled: order.length > 1,
      filterTaps: true,
      tapsThreshold: 5,
      pointer: { keys: false },
    },
  );

  return (
    <ul
      ref={row}
      className={className}
      onPointerCancelCapture={cancel}
      onPointerDownCapture={(e) => {
        const item = (e.target as Element).closest<HTMLElement>('[data-order-index]');
        if (!item || order.length < 2 || !e.isPrimary) return cancel();
        guard.begin(cancel);
        const pitch =
          (e.currentTarget.getBoundingClientRect().width - item.getBoundingClientRect().width) /
          (order.length - 1);
        if (pitch > 0)
          origin.current = { from: Number(item.dataset.orderIndex), x: e.clientX, pitch };
      }}
    >
      {order.map((id, index) => (
        <Slot key={id} drag={drag} id={id} index={index} face={face} />
      ))}
    </ul>
  );
}
