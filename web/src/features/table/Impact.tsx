import { motion } from 'motion/react';
import { ShieldCheck } from 'lucide-react';
import type { Spot } from './cardMotion';

interface Props {
  mode: string;
  at: Spot;
  delay: number;
  onComplete: () => void;
}

function Fireball({ delay }: { delay: number }) {
  return (
    <>
      {Array.from({ length: 7 }, (_, i) => {
        const angle = (i * 2 * Math.PI) / 7;
        return (
          <motion.circle
            key={i}
            r={i % 2 ? 12 : 14}
            fill={i % 2 ? '#775452' : '#493336'}
            stroke="#25171c"
            strokeWidth="1.5"
            initial={{ opacity: 0, scale: 0 }}
            animate={{
              x: Math.cos(angle) * 37,
              y: Math.sin(angle) * 29 - 9,
              scale: [0, 1, 0.86],
              opacity: [0, 1, 0],
            }}
            transition={{ delay: delay + 0.06, duration: 0.6 }}
          />
        );
      })}
      <motion.g
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: [0, 1.08, 0.84, 1.12], opacity: [0, 1, 1, 0], rotate: [-7, 3, -3, 9] }}
        transition={{ duration: 0.48, delay, times: [0, 0.2, 0.5, 1] }}
      >
        <path
          fill="#ff6a23"
          stroke="#381522"
          strokeWidth="2.4"
          strokeLinejoin="round"
          d="M-42 -8 -21 -13 -34 -37 -9 -23 3 -46 12 -21 40 -34 26 -9 48 1 25 9 31 38 9 22 -7 43 -14 21 -40 31 -26 8 -47 3Z"
        />
        <path
          fill="#ffdb52"
          d="M-27 -4 -13 -9 -20 -24 -4 -15 4 -29 10 -13 25 -21 16 -5 31 1 17 8 20 23 5 14 -5 27 -10 13 -27 20 -15 5Z"
        />
        <path
          fill="#fff5c4"
          d="M-16 -11 -2 -6 5 -15 7 -4 19 0 7 4 5 14 -4 8 -12 12 -9 2 -18 -2 -9 -4Z"
        />
      </motion.g>
    </>
  );
}

// One finite burst at the physical landing point. All geometry is relative
// to the card, including the outward streaks and falling embers.
export function Impact({ mode, at, delay, onComplete }: Props) {
  const boom = mode === 'out';
  const saved = mode === 'defuse';
  const color = boom ? '#ff903a' : saved ? '#98ffcf' : mode === 'reclaim' ? '#ffdc75' : '#9ddaff';
  const count = boom ? 18 : 10;
  return (
    <motion.div
      data-effect={mode}
      className="absolute aspect-square -translate-1/2"
      style={{ width: Math.max(90, at.width) * (boom ? 2.45 : 1.9), left: at.x, top: at.y }}
      initial={{ opacity: 0 }}
      animate={{ opacity: [0, 1, 1, 0] }}
      transition={{ duration: boom ? 0.72 : 0.52, delay, times: [0, 0.04, 0.84, 1] }}
      onAnimationComplete={onComplete}
    >
      <svg viewBox="-50 -50 100 100" className="size-full overflow-visible">
        <motion.circle
          r={34}
          fill="none"
          stroke={color}
          strokeWidth="1.3"
          initial={{ opacity: 0, scale: 0.48 }}
          animate={{ opacity: [0, 1, 0], scale: [0.48, 1, 1.42] }}
          transition={{ delay, duration: 0.42 }}
        />
        {boom && <Fireball delay={delay} />}
        {Array.from({ length: count }, (_, i) => {
          const angle = ((i + 0.3) * Math.PI * 2) / count;
          const distance = (boom ? 62 : 47) - (i % 3) * 5;
          const x = Math.cos(angle) * distance,
            y = Math.sin(angle) * distance;
          return (
            <motion.path
              key={i}
              d={boom ? 'M-1 -6 1 -6 1.4 2 0 7 -1.4 2Z' : 'M0 -5 1 -1 4 0 1 1 0 5 -1 1 -4 0 -1 -1Z'}
              fill={i % 2 ? color : '#fff8cb'}
              initial={{ x: x * 0.35, y: y * 0.35, opacity: 0 }}
              animate={{
                x: [x * 0.35, x * 0.92, x],
                y: [y * 0.35, y * 0.86, y + (boom ? 10 : 1)],
                rotate: boom ? (angle * 180) / Math.PI + 90 : 80,
                opacity: [0, 1, 0],
                scale: [0.55, 1, 0.3],
              }}
              transition={{
                delay: delay + (i % 3) * 0.026,
                duration: boom ? 0.57 : 0.41,
                ease: 'easeOut',
              }}
            />
          );
        })}
      </svg>
      {saved && (
        <motion.div
          className="absolute top-1/2 left-1/2 -translate-1/2 rounded-full border-2 border-mint bg-ink/90 p-2 text-mint shadow-xl"
          initial={{ scale: 0.3 }}
          animate={{ scale: [0.3, 1.14, 1] }}
          transition={{ delay, duration: 0.26 }}
        >
          <ShieldCheck size={Math.max(28, at.width * 0.32)} />
        </motion.div>
      )}
    </motion.div>
  );
}
