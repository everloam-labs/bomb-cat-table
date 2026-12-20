import { motion } from 'motion/react';
import { Ban, Check, RotateCcw, RotateCw, SkipForward, Zap } from 'lucide-react';
import { useTable } from '../../app/store';
import { CardBack } from '../../ui/Artwork';
import type { Spot } from './cardMotion';

type Cue = { mode: string; onComplete: () => void };

export function TurnMark({ mode, at, onComplete }: Cue & { at: Spot }) {
  const { s } = useTable();
  const clock = s.dir === 1;
  const restore = mode === 'nope' && !s.pending?.negated;
  const Icon =
    mode === 'reverse'
      ? clock
        ? RotateCw
        : RotateCcw
      : mode === 'skip'
        ? SkipForward
        : mode === 'attack'
          ? Zap
          : restore
            ? Check
            : Ban;
  const label =
    mode === 'reverse'
      ? clock
        ? '顺时针'
        : '逆时针'
      : mode === 'skip'
        ? '跳过摸牌'
        : mode === 'attack'
          ? '连打 ' + s.due + ' 回合'
          : mode === 'cancel'
            ? '已拦截'
            : restore
              ? '反否决'
              : '否决';
  const reverse = mode === 'reverse';
  return (
    <motion.div
      data-effect={mode}
      className="absolute flex -translate-1/2 items-center gap-1.5 rounded-full border-2 border-current bg-ink/95 px-3 py-1.5 text-lg font-black text-nowrap shadow-xl"
      style={{
        left: Math.max(85, Math.min(innerWidth - 85, at.x)),
        top: at.y + (mode === 'attack' ? at.width * 0.45 : 0),
        color:
          mode === 'attack' || mode === 'cancel' || (mode === 'nope' && !restore)
            ? '#ff9f86'
            : '#ffe392',
      }}
      initial={{ opacity: 0, scale: 1.5, rotate: -9 }}
      animate={{
        opacity: [0, 1, 1, 0],
        scale: [1.5, 0.94, 1, 1],
        rotate: [-9, -5, -5, 0],
        y: [2, 0, 0, -18],
      }}
      transition={{ duration: 0.63, delay: mode === 'attack' ? 0.26 : 0, times: [0, 0.2, 0.76, 1] }}
      onAnimationComplete={onComplete}
    >
      <motion.span
        animate={{ rotate: reverse ? (clock ? 300 : -300) : 0 }}
        transition={{ duration: 0.5 }}
      >
        <Icon size={24} />
      </motion.span>
      {label}
    </motion.div>
  );
}

// The active player sees their actual preview in TopCards. The other seats
// see backs only, even for the shared single-player engine.
export function CoveredPreview({
  mode,
  stock,
  actor,
  count,
  onComplete,
}: Cue & { stock: Spot; actor: Spot; count: number }) {
  const putBack = mode === 'arranged';
  const n = Math.min(3, count);
  return (
    <div data-effect={mode} style={{ left: stock.x, top: stock.y }} className="absolute">
      {Array.from({ length: n }, (_, i) => {
        const offset = i - (n - 1) / 2;
        const x = (actor.x - stock.x) * 0.66 + offset * stock.width * 0.37;
        const y = (actor.y - stock.y) * 0.55;
        const away = { x, y, rotate: offset * 13, scale: 0.58 };
        const deck = { x: 0, y: 0, rotate: -2, scale: 1 };
        return (
          <motion.div
            key={i}
            data-flight="look"
            className="absolute -translate-1/2"
            style={{ width: stock.width }}
            initial={putBack ? away : deck}
            animate={
              putBack
                ? deck
                : {
                    x: [0, x, x, 0],
                    y: [0, y, y, 0],
                    rotate: [-2, away.rotate, away.rotate, -2],
                    scale: [1, 0.58, 0.58, 1],
                  }
            }
            transition={{ duration: putBack ? 0.35 : 0.69, delay: i * 0.052 }}
            onAnimationComplete={i === n - 1 ? onComplete : undefined}
          >
            <CardBack className="w-full shadow-md" />
          </motion.div>
        );
      })}
    </div>
  );
}
