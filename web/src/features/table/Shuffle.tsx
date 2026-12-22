import { memo, useEffect } from 'react';
import { motion } from 'motion/react';
import { mixMs } from '../../game/timing';
import { cue } from '../../services/audio';
import { CardBack } from '../../ui/Artwork';
import type { Spot } from './cardMotion';
import {
  bendStrip,
  bridge,
  paperWidth,
  riffle,
  shuffleFrames,
  shuffleSpace,
  stripHeight,
  strips,
} from './shuffleMotion';

interface Props {
  stock: Spot;
  pile?: Spot;
  count: number;
  onComplete: () => void;
}

const duration = mixMs / 1000;

export const Shuffle = memo(function Shuffle({ stock, pile, count, onComplete }: Props) {
  // Only sample visible layers. The actual order never enters the animation.
  const n = Math.min(count, 10);
  const space = shuffleSpace(stock, pile);
  useEffect(() => {
    if (n < 2) return;
    const sounds = [
      window.setTimeout(() => cue('shuffle'), mixMs * riffle),
      window.setTimeout(() => cue('shuffle'), mixMs * bridge),
      window.setTimeout(() => cue('snap'), mixMs * 0.97),
    ];
    return () => sounds.forEach(clearTimeout);
  }, [n]);
  if (n < 2) return null;
  return (
    <div
      data-effect="shuffle"
      data-covers-stock=""
      className="absolute isolate"
      style={{ left: stock.x, top: stock.y }}
    >
      {[-1, 1].map((side) => (
        <motion.div
          key={side}
          className="absolute -translate-x-1/2 rounded-[50%] bg-[radial-gradient(ellipse,#120c0cc9_24%,transparent_70%)]"
          style={{
            width: space.split * 2.18,
            height: space.split * 1.24,
            top: -space.split * 0.28,
          }}
          initial={{ opacity: 0.42 }}
          animate={{
            x: [
              0,
              space.shift + side * space.fan * 0.72,
              space.shift,
              space.shift + side * space.split * 0.65,
              space.shift * 0.55,
              0,
            ],
            opacity: [0.42, 0.82, 0.58, 0.96, 0.75, 0.58],
          }}
          transition={{ duration, times: [0, 0.16, 0.32, 0.44, 0.72, 1], ease: 'linear' }}
        />
      ))}
      {Array.from({ length: n }, (_, i) => {
        const frames = shuffleFrames(space, i, n);
        const transition = {
          duration,
          times: frames.map((frame) => frame.t),
          // Per-segment easing keeps each release on its own beat.
          ease: frames.map(() => 'easeInOut' as const),
        };
        return (
          <motion.div
            key={i}
            data-flight="shuffle"
            className="absolute aspect-[.69] -translate-1/2"
            style={{ width: paperWidth }}
            initial={{ transform: frames[0].transform }}
            animate={{ transform: frames.map((frame) => frame.transform) }}
            transition={transition}
            onAnimationComplete={i === 0 ? onComplete : undefined}
          >
            {Array.from({ length: strips }, (_, j) => (
              <motion.div
                key={j}
                className="absolute w-full origin-top overflow-hidden"
                style={{ top: stripHeight * j, height: stripHeight + 2 }}
                initial={{ transform: bendStrip(frames[0].lift, j) }}
                animate={{ transform: frames.map((frame) => bendStrip(frame.lift, j)) }}
                transition={transition}
              >
                <div className="absolute aspect-[.69] w-full" style={{ top: -stripHeight * j }}>
                  <CardBack className="size-full border border-[#edcc87]" />
                  {i >= n - 2 && <Foil side={i % 2 ? 1 : -1} />}
                </div>
              </motion.div>
            ))}
          </motion.div>
        );
      })}
      {n > 3 && <EdgeLight space={space} />}
    </div>
  );
});

// A strip of reflected light travels with the changing pitch of the paper.
// Only the top back of each packet needs the extra composited layer.
function Foil({ side }: { side: number }) {
  return (
    <div className="absolute inset-0 overflow-hidden rounded-[9%]">
      <motion.div
        className="absolute -top-1/2 h-[200%] w-full bg-[linear-gradient(#0c0913b8_22%,#180d1200_38%,#ffedaf52_49%,#fff5c517_53%,#11152500_59%,#070916a6_77%)]"
        initial={{ opacity: 0 }}
        animate={{
          opacity: [0, 0.77, 0.22, 1, 0.32, 1, 0.28, 0],
          y: [side * 21, -8, -side * 18, -side * 15, side * 8, -4, 16, 18].map((p) => p + '%'),
        }}
        transition={{ duration, times: [0, 0.17, 0.32, 0.44, 0.62, 0.71, 0.88, 1], ease: 'linear' }}
      />
    </div>
  );
}

function EdgeLight({ space }: { space: ReturnType<typeof shuffleSpace> }) {
  return (
    <svg
      viewBox="-175 -130 350 260"
      className="absolute max-w-none -translate-1/2 overflow-visible"
      style={{ left: space.shift, width: space.fan * 3.5, height: space.fan * 2.6 }}
    >
      {[-1, 1].map((side) => (
        <g key={side} transform={`scale(${side} 1)`}>
          <motion.path
            d="M54 -112 Q139 -103 169 -22"
            fill="none"
            stroke="#ffe098"
            strokeWidth="1.8"
            strokeLinecap="round"
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{
              pathLength: [0, 0.68, 0.05],
              pathOffset: [0, 0.1, 0.95],
              opacity: [0, 0.96, 0],
            }}
            transition={{ delay: duration * 0.085, duration: duration * 0.16, ease: 'easeOut' }}
          />
          <motion.g
            initial={{ opacity: 0 }}
            animate={{
              x: [106, 127, 159],
              y: [-85, -79, -42],
              opacity: [0, 1, 0],
              scale: [0.3, 1, 0.25],
            }}
            transition={{ delay: duration * 0.109, duration: duration * 0.158 }}
          >
            <path fill="#fff4cb" d="M0 -15 Q1 -2 11 0 Q1 2 0 15 Q-1 2 -11 0 Q-1 -2 0 -15Z" />
            <path fill="#ffdb87" d="M14 -12 l3 5 5 2 -5 2 -3 5 -2 -5 -5 -2 5 -2Z" />
          </motion.g>
        </g>
      ))}
    </svg>
  );
}
