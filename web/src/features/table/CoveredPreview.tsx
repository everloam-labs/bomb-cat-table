import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  peekLiftGapMs,
  peekLiftMs,
  peekReturnGapMs,
  peekReturnMs,
  previewTiming,
} from '../../game/timing';
import { CardBack } from '../../ui/Artwork';
import { desktop } from '../../app/desktop';
import type { Spot } from './cardMotion';
import { useFlightLayer } from './useFlightLayer';

// Only public geometry and counts cross this boundary, even in a solo game.
export interface Preview {
  serial: number;
  mode: 'peek' | 'arrange' | 'arranged';
  fan: Spot;
  stock: Spot;
  remaining: number;
}

// Aim below the active seat. A wide desk can also use the space next to
// its avatar when the stock labels sit directly underneath that seat.
export function previewFan(seat: number, actor: Spot, stock: Spot, remaining: number): Spot {
  const player = document.getElementById('seat-' + seat);
  const badge = player?.querySelector('[data-seat-badge]') ?? player;
  const below = badge?.getBoundingClientRect().bottom ?? actor.y;
  const risk = document.getElementById('risk')?.getBoundingClientRect();
  const label = document.querySelector('#centerPlay > span')?.getBoundingClientRect();
  const { count } = previewTiming(remaining);
  const span = 1.3 + 0.84 * (count - 1);
  const preferred = stock.width * 0.5;
  const halfWidth = (width: number) => (width * span) / 2;
  const center = (width: number) => {
    const edge = halfWidth(width) + 6;
    return Math.max(edge, Math.min(innerWidth - edge, actor.x));
  };
  const edge = halfWidth(preferred) + 6;
  const x = center(preferred);
  const crowded = [risk, label].some((box) => box && box.right > x - edge && box.left < x + edge);
  if (!crowded) return { x, y: below + preferred * 0.74 + 3, width: preferred };
  const labelTop = risk?.top ?? stock.y;
  const room = labelTop - below;
  if (desktop.matches) {
    const avatar = player?.querySelector('.seat-avatar')?.getBoundingClientRect();
    const gap = (avatar?.width ?? 60) / 2 + 12;
    const width = Math.min(preferred, (actor.width - gap * 2) / span);
    if (width >= stock.width * 0.2) {
      const side = actor.x <= innerWidth / 2 ? 1 : -1;
      return { x: actor.x + side * (gap + halfWidth(width)), y: actor.y, width };
    }
  }
  const width = Math.max(stock.width * 0.27, Math.min(preferred, (room - 6) / 1.7));
  const y = Math.min(below + width * 0.74 + 3, labelTop - width * 0.9 - 3);
  // Very short phones have less than one card height between the hand count
  // and the pile captions. Land just below those captions instead.
  const handBottom = player?.getBoundingClientRect().bottom ?? actor.y;
  if (risk && y - width * 0.74 < handBottom) {
    const top = Math.max(risk.bottom, label?.bottom ?? 0, below);
    return { x: center(width), y: top + width * 0.74 + 3, width };
  }
  return { x: center(width), y, width };
}

export function CoveredPreview({
  preview,
  onComplete,
}: {
  preview: Preview;
  onComplete: () => void;
}) {
  const { stock, fan, mode, remaining } = preview;
  const { count, open } = previewTiming(remaining);
  const [ready, setReady] = useState(false);
  // A peek has no public close event. Reordering does, and a fast confirmation
  // must not cut off the last card on its way out.
  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), open);
    return () => clearTimeout(timer);
  }, [open]);
  const returning = ready && mode !== 'arrange';
  return (
    <div data-effect={mode} style={{ left: stock.x, top: stock.y }} className="absolute isolate">
      {Array.from({ length: count }, (_, i) => {
        const offset = i - (count - 1) / 2;
        return (
          <PreviewBack
            key={i}
            index={i}
            count={count}
            from={stock}
            to={{
              x: fan.x + offset * fan.width * 0.84,
              y: fan.y + Math.abs(offset) * fan.width * 0.08,
              width: fan.width,
              angle: offset * 11,
            }}
            returning={returning}
            onComplete={returning && i === 0 ? onComplete : undefined}
          />
        );
      })}
    </div>
  );
}

function PreviewBack({
  index,
  count,
  from,
  to,
  returning,
  onComplete,
}: {
  index: number;
  count: number;
  from: Spot;
  to: Spot;
  returning: boolean;
  onComplete?: () => void;
}) {
  const depth = count - index;
  const delay = returning ? (depth - 1) * peekReturnGapMs : index * peekLiftGapMs;
  const layer = useFlightLayer(returning, delay, depth, count + depth);
  const deck = { x: 0, y: 0, rotate: from.angle, scale: 1 };
  const fan = {
    x: to.x - from.x,
    y: to.y - from.y,
    rotate: to.angle,
    scale: to.width / from.width,
  };
  const arc = Math.min(36, Math.hypot(fan.x, fan.y) * 0.12);
  const timing = { duration: (returning ? peekReturnMs : peekLiftMs) / 1000, delay: delay / 1000 };
  return (
    <motion.div
      data-flight="look"
      className="absolute -translate-1/2"
      style={{ width: from.width, zIndex: layer }}
      initial={deck}
      animate={returning ? { ...deck, y: index * 1.5, rotate: -2 - index } : fan}
      transition={{ ...timing, ease: 'easeInOut' }}
      onAnimationComplete={onComplete}
    >
      <motion.div
        key={returning ? 'close' : 'open'}
        initial={{ y: 0 }}
        animate={{ y: [0, -arc, 0] }}
        transition={{ ...timing, ease: 'easeInOut' }}
      >
        <CardBack className="w-full shadow-lg" />
      </motion.div>
    </motion.div>
  );
}
