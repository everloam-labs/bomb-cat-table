import clsx from 'clsx';
import { motion, useReducedMotion } from 'motion/react';
import type { ReactNode } from 'react';

export type BubblePlacement = {
  left: number;
  top: number;
  width: number;
  height: number;
  tip: number;
  above: boolean;
};

function BubblePaper({ width: w, height: h, above, tip }: BubblePlacement) {
  // Keep the rounded corners intact while the tail follows the avatar.
  const right = tip > w / 2;
  const x = right ? w - tip : tip;
  const r = Math.min(w * 0.24, h * 0.32);
  const b = h * 0.78;
  const side = Math.min(w * 0.09, h * 0.125);
  const start = Math.max(r, x - side);
  const end = Math.min(w - r, start + 2 * side);
  const stroke = Math.max(1.5, h * 0.03);
  const outline = `M${r} ${h * 0.05} Q${w / 2} 0 ${w - r} ${h * 0.05}
    Q${w - stroke} ${h * 0.05} ${w - stroke} ${h * 0.4}
    Q${w - stroke} ${b} ${w - r} ${b}
    H${end} Q${x + side} ${h * 0.91} ${x} ${h * 0.95}
    Q${start + side * 0.3} ${h * 0.87} ${start} ${b}
    H${r} Q${stroke} ${b} ${stroke} ${h * 0.4}
    Q${stroke} ${h * 0.05} ${r} ${h * 0.05}Z`;
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${w} ${h}`}
      className={clsx(
        'absolute inset-0 size-full overflow-visible',
        !above && '-scale-y-100',
        right && '-scale-x-100',
      )}
      stroke="#321c14"
      strokeWidth={stroke}
      strokeLinejoin="round"
    >
      <path
        d={outline}
        fill="#ffb545"
        transform={`translate(0 ${(above ? 1 : -1) * stroke * 1.85})`}
      />
      <path d={outline} fill="#fff6d9" />
    </svg>
  );
}

export function SpeechBubble({
  children,
  align,
  placement,
}: {
  children: ReactNode;
  align?: 'left' | 'right';
  placement?: BubblePlacement;
}) {
  const reduced = useReducedMotion();
  const pop = placement && !reduced;
  return (
    <motion.span
      data-emote-side={placement && (placement.above ? 'above' : 'below')}
      style={
        placement && {
          left: placement.left,
          top: placement.top,
          width: placement.width,
          height: placement.height,
          transformOrigin: placement.tip + 'px ' + (placement.above ? '100%' : '0%'),
        }
      }
      initial={pop ? { opacity: 0, scale: 0.55 } : { opacity: 0 }}
      animate={pop ? { opacity: 1, scale: 1 } : { opacity: 1 }}
      transition={
        pop
          ? { type: 'spring', stiffness: 450, damping: 34, opacity: { duration: 0.12 } }
          : undefined
      }
      exit={{
        opacity: 0,
        ...(pop && { scale: 0.8, y: placement.above ? -5 : 5 }),
        transition: { duration: pop ? 0.22 : 0.1, ease: 'easeIn' },
      }}
      className={clsx(
        'pointer-events-none absolute z-20 text-ink [text-shadow:none]',
        placement
          ? 'peer drop-shadow-[0_3px_3px_#190f0b55] [container-type:inline-size]'
          : [
              'top-[124%] w-max max-w-[min(46vw,225px)] rounded-xl bg-cream px-3 py-1 text-xs shadow-xl',
              align === 'left' && 'left-0',
              align === 'right' && 'right-0',
            ],
      )}
    >
      {placement && <BubblePaper {...placement} />}
      {children}
    </motion.span>
  );
}
