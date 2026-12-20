import { createContext, useLayoutEffect } from 'react';
import { motion, useMotionValue, useReducedMotion } from 'motion/react';
import { ArrowLeftRight, Crosshair, Hand, PawPrint } from 'lucide-react';
import { hintFor } from '../../game/presentation';

// Only publish a change of drag target to the table. Pointer positions stay in Motion.
export interface DragTarget {
  kind: string;
  seat?: number;
  card: number;
}
export const PreviewTarget = createContext<(target?: DragTarget) => void>(() => {});

export function targetCue(kind: string) {
  switch (kind) {
    case 'target':
      return { style: 'attack', icon: Crosshair, color: '#ff8858' };
    case 'swap_hand':
      return { style: 'exchange', icon: ArrowLeftRight, color: '#7ddaff' };
    case 'favor':
      return { style: 'request', icon: Hand, color: '#ffcf6f' };
    default:
      return { style: 'take', icon: PawPrint, color: '#dab2ff' };
  }
}

export function targetHint(kind: string, name: string) {
  switch (kind) {
    case 'pair':
      return '从' + name + '手里随机拿 1 张牌';
    case 'swap_hand':
      return '与' + name + '互换全部剩余手牌';
    case 'favor':
      return '由' + name + '选 1 张手牌交给你';
    default:
      return hintFor(kind);
  }
}

export function AttackLine({ seat, card }: { seat: number; card: number }) {
  const d = useMotionValue('');
  const head = useMotionValue('');
  const reduced = useReducedMotion();
  useLayoutEffect(() => {
    const hand = document.getElementById('hand-' + card);
    const end = document.getElementById('seat-' + seat);
    const rail = document.getElementById('scrollHand');
    const controls = document.querySelector('.player-controls');
    if (!hand || !end || !rail || !controls) return;
    const position = () => {
      const slot = hand.getBoundingClientRect();
      const target = end.getBoundingClientRect();
      const bar = controls.getBoundingClientRect();
      const x = target.left + target.width / 2;
      const y = target.bottom + 10;
      const a = Math.max(10, Math.min(innerWidth - 10, slot.left + slot.width / 2));
      const b = slot.top - 15;
      const flat = bar.left > innerWidth * 0.4;
      // Arc around the controls instead of drawing across the button text.
      const side = x < a ? -1 : 1;
      const bend = flat
        ? Math.min(bar.left * 0.8, a - 120)
        : Math.max(12, Math.min(innerWidth - 12, a + side * innerWidth * 0.32));
      const fromY = flat ? b : b - (b - y) * 0.18;
      const toY = y + Math.max(40, (b - y) * 0.34);
      d.set(`M${a} ${b} C${bend} ${fromY} ${x} ${toY} ${x} ${y}`);
      head.set(`M${x} ${y} l-9 14 9 -4 9 4 Z`);
    };
    position();
    const observer = new ResizeObserver(position);
    for (const el of [hand, end, controls, rail]) observer.observe(el);
    window.addEventListener('resize', position);
    rail.addEventListener('scroll', position);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', position);
      rail.removeEventListener('scroll', position);
    };
  }, [seat, card, d, head]);
  return (
    <svg
      data-target-line=""
      aria-hidden
      className="target-line pointer-events-none fixed inset-0 z-[5] size-full"
    >
      <motion.path
        d={d}
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="3"
        strokeDasharray="9 9"
        animate={reduced ? undefined : { strokeDashoffset: [36, 0] }}
        transition={{ duration: 1.1, ease: 'linear', repeat: Infinity }}
      />
      <motion.path
        d={head}
        fill="currentColor"
        stroke="#fff1c8"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}
