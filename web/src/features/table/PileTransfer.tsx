import { motion } from 'motion/react';
import { FlipFace, Packet } from './DeckEffects';
import type { Path } from './flightPaths';

// A separate upper packet occludes the travelling back until it clears the
// edge. A bomb may turn face up only after leaving the bottom of the deck.
export function PileTransfer({ path, onComplete }: { path: Path; onComplete: () => void }) {
  const { from, to, type } = path;
  const returning = path.kind === 'insert';
  const origin = returning ? to : from;
  const end = returning ? from : to;
  const w = origin.width;
  const dx = end.x - origin.x;
  const dy = end.y - origin.y;
  const duration = path.duration / 1000;
  const sequence = (values: number[]) => (returning ? values.reverse() : values);
  const turn = sequence([0, 0, 0, 180, 180]);
  // Observers see a neutral insertion without the private spread.
  const lift = path.packetSize !== 0;
  const base = returning && lift;
  const side = returning && dx >= 0 ? 1 : -1;
  const reach = lift ? w * side : 0;
  return (
    <div
      className="absolute isolate"
      data-effect={returning ? 'insert' : 'bottom'}
      style={{ left: origin.x, top: origin.y }}
    >
      {base && (
        <div
          data-covers-stock=""
          className="absolute -translate-1/2 -rotate-2"
          style={{ width: w }}
        >
          <Packet thick />
        </div>
      )}
      {lift && (
        <motion.div
          data-covers-stock=""
          className="absolute z-[2] -translate-1/2"
          style={{ width: w }}
          initial={{ rotate: -2 }}
          animate={{
            x: sequence([0, -side * 10, -side * 14, 0, 0]),
            y: sequence([0, -16, -21, 0, 0]),
            rotate: sequence([-2, 1, 2, -2, -2]),
          }}
          transition={{ duration }}
        >
          <Packet thick />
        </motion.div>
      )}
      <motion.div
        data-flight={path.kind}
        className="absolute -translate-1/2"
        style={{ width: w }}
        initial={{
          x: from.x - origin.x,
          y: from.y - origin.y,
          scale: from.width / w,
          rotate: from.angle ?? 0,
          zIndex: returning ? 3 : 1,
        }}
        animate={{
          x: sequence([0, reach * 0.18, reach * 1.13, reach * 1.14, dx * 0.52 + reach * 0.53, dx]),
          y: sequence([0, 6, 10, 4, dy * 0.55 - 24, dy]),
          scale: sequence([1, 1, 1, 1, 1.03, end.width / w]),
          rotate: sequence([-2, -4, -9, -8, 3, end.angle ?? 0]),
          zIndex: sequence([1, 1, 1, 3, 3, 3]),
        }}
        transition={{
          duration,
          times: returning ? [0, 0.27, 0.51, 0.61, 0.84, 1] : [0, 0.16, 0.39, 0.49, 0.73, 1],
          ease: 'easeInOut',
        }}
        onAnimationComplete={onComplete}
      >
        {type ? <FlipFace type={type} turn={turn} duration={duration} /> : <Packet />}
      </motion.div>
    </div>
  );
}
