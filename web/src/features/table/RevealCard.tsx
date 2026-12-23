import { useLayoutEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import clsx from 'clsx';
import { TurningCard } from './TurningCard';
import { easeFlight } from './cardMotion';

interface Props {
  type: string;
  index: number;
  revealed: number;
  selected?: boolean;
  inPlace?: boolean;
}

// Allow the stock to slide aside before lifting the first back.
const interval = 0.14;
const liftDelay = (index: number) => 0.18 + index * interval;

// A long task can make three independent timers expire together. Schedule
// the next turn only once React has committed the preceding one.
export function useRevealedCount(size: number) {
  const reduced = useReducedMotion();
  const [count, reveal] = useState(() => (reduced ? size : 0));
  useLayoutEffect(() => {
    if (count >= size) return;
    const finish = () => reveal(size);
    if (reduced || document.hidden) {
      finish();
      return;
    }
    const delay = count ? interval : liftDelay(0) + 0.12;
    const timer = window.setTimeout(() => reveal(count + 1), delay * 1000);
    document.addEventListener('visibilitychange', finish);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', finish);
    };
  }, [count, reduced, size]);
  return reduced ? size : count;
}

// Measure the settled slot and stock before paint. Only the inner card flies,
// leaving Motion's drag target and the other slots in their final positions.
export function RevealCard({ type, index, revealed, selected = false, inPlace = false }: Props) {
  const slot = useRef<HTMLSpanElement>(null);
  const reduced = useReducedMotion();
  const [slotIndex] = useState(index);
  const delay = liftDelay(slotIndex);
  const [origin, setOrigin] = useState<{ x: number; y: number; scale: number }>();

  useLayoutEffect(() => {
    // Phone sheets turn cards in place. A viewport change may cancel a lift
    // without changing which faces have been revealed.
    if (inPlace || reduced || document.hidden) return;
    const stock = document.getElementById('stock');
    const deck = stock?.getBoundingClientRect();
    const target = slot.current?.getBoundingClientRect();
    if (!stock || !deck?.width || !target?.width) return;
    setOrigin({
      x: deck.left + deck.width / 2 - target.left - target.width / 2,
      y: deck.top + deck.height / 2 - target.top - target.height / 2,
      scale: stock.offsetWidth / target.width,
    });
    const settle = () => setOrigin(undefined);
    window.addEventListener('resize', settle);
    document.addEventListener('visibilitychange', settle);
    return () => {
      window.removeEventListener('resize', settle);
      document.removeEventListener('visibilitychange', settle);
    };
  }, [reduced, inPlace]);

  return (
    <span ref={slot} className="block aspect-[.69] w-full perspective-[900px]">
      <motion.span
        key={origin ? 'lift' : 'still'}
        data-reveal=""
        className={clsx('block', !inPlace && 'pointer-events-none')}
        initial={origin ? { ...origin, rotate: -2, opacity: 0 } : false}
        animate={
          origin
            ? {
                x: 0,
                y: [origin.y, -22, 0],
                scale: [origin.scale, 1.06, 1],
                rotate: 0,
                opacity: [0, 1, 1],
              }
            : undefined
        }
        transition={{
          delay,
          duration: 0.42,
          ease: easeFlight,
          opacity: { delay, duration: 0.06 },
          y: { delay, duration: 0.42, ease: 'easeInOut' },
        }}
      >
        <TurningCard
          type={type}
          covered={slotIndex >= revealed}
          selected={selected}
          indexed={false}
        />
      </motion.span>
    </span>
  );
}
