import { useLayoutEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import clsx from 'clsx';
import { TurningCard } from './TurningCard';
import { easeFlight } from './cardMotion';

interface Props {
  type: string;
  index: number;
  selected?: boolean;
  inPlace?: boolean;
}

// Allow the stock to slide aside before lifting the first back.
const liftDelay = (index: number) => 0.18 + index * 0.14;
export const flipDelay = (index: number) => liftDelay(index) + 0.12;

// Measure the settled slot and stock before paint. Only the inner card flies,
// leaving Motion's drag target and the other slots in their final positions.
export function RevealCard({ type, index, selected = false, inPlace = false }: Props) {
  const slot = useRef<HTMLSpanElement>(null);
  const reduced = useReducedMotion();
  const [slotIndex] = useState(index);
  const delay = liftDelay(slotIndex);
  const [origin, setOrigin] = useState<{ x: number; y: number; scale: number }>();
  const [covered, cover] = useState(!reduced);

  useLayoutEffect(() => {
    const stock = document.getElementById('stock');
    const deck = stock?.getBoundingClientRect();
    const target = slot.current?.getBoundingClientRect();
    const settle = () => {
      setOrigin(undefined);
      cover(false);
    };
    if (reduced || document.hidden || !stock || !deck?.width || !target?.width) {
      settle();
      return;
    }
    // A phone sheet clips movement beyond its edges. Keep the same turn order
    // in the settled slots there, without flying through the sheet border.
    if (!inPlace) {
      setOrigin({
        x: deck.left + deck.width / 2 - target.left - target.width / 2,
        y: deck.top + deck.height / 2 - target.top - target.height / 2,
        scale: stock.offsetWidth / target.width,
      });
    }
    const flip = window.setTimeout(() => cover(false), flipDelay(slotIndex) * 1000);
    window.addEventListener('resize', settle);
    document.addEventListener('visibilitychange', settle);
    return () => {
      clearTimeout(flip);
      window.removeEventListener('resize', settle);
      document.removeEventListener('visibilitychange', settle);
    };
  }, [slotIndex, reduced, inPlace]);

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
        <TurningCard type={type} covered={covered} selected={selected} indexed={false} />
      </motion.span>
    </span>
  );
}
