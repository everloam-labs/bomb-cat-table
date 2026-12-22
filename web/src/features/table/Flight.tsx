import { useState } from 'react';
import { motion } from 'motion/react';
import { useFlightLayer } from './useFlightLayer';
import { patch, read, useGame } from '../../app/store';
import { CardView } from '../../ui/CardView';
import { CardBack } from '../../ui/Artwork';
import { PileTransfer } from './PileTransfer';
import { FlipFace } from './DeckEffects';
import { easeFlight } from './cardMotion';
import type { Path } from './flightPaths';

export function Flight({ path, onComplete }: { path: Path; onComplete?: () => void }) {
  const { from, to, type, delay, duration } = path;
  const [done, finish] = useState(false);
  const [turned, turn] = useState(false);
  const canceled = useGame((x) => path.incoming !== undefined && path.incoming !== x.incoming);
  const gather = path.kind === 'gather';
  const returning = gather && path.turn === 'cover';
  const layer = useFlightLayer(returning, delay);
  if (done || canceled) return null;
  const complete = () => {
    // Landed backs stay under subsequent cards until the last one touches down.
    if (!returning) finish(true);
    onComplete?.();
    if (path.count && read().dealing && path.count > read().dealt) patch({ dealt: path.count });
    if (path.incoming !== undefined && read().incoming === path.incoming)
      patch({ incoming: undefined });
  };
  if (path.packetSize !== undefined) return <PileTransfer path={path} onComplete={complete} />;
  const width = Math.max(from.width, to.width);
  const turnStart = returning ? 0 : path.turn === 'reveal' ? 0.06 : 0.35;
  const giving = type && (path.kind === 'gift' || path.kind === 'steal');
  const delayed = delay && !gather && !path.turn;
  const arc = Math.min(36, Math.hypot(to.x - from.x, to.y - from.y) * 0.09);
  const timing = { delay: delay / 1000, duration: duration / 1000 };
  return (
    <motion.div
      data-flight={path.kind}
      className="absolute top-0 left-0 origin-center -translate-1/2"
      style={{ width, zIndex: returning ? layer : undefined }}
      initial={{
        x: from.x,
        y: from.y,
        scale: from.width / width,
        rotate: from.angle ?? 0,
        opacity: delayed ? 0 : 1,
      }}
      animate={{
        x: to.x,
        y: to.y,
        scale: to.width / width,
        rotate: gather ? [from.angle ?? 0, (to.angle ?? 0) * 3, to.angle ?? 0] : (to.angle ?? 0),
        opacity: gather && !returning ? [1, 1, 0] : delayed ? [0, 1, 1] : 1,
      }}
      transition={{
        ...timing,
        ease: gather ? 'easeInOut' : easeFlight,
        opacity: { ...timing, times: [0, gather ? 0.82 : 0.055, 1] },
      }}
      onAnimationComplete={complete}
    >
      <motion.div
        initial={{ y: 0 }}
        animate={{ y: [0, -arc, 0] }}
        transition={{ ...timing, ease: 'easeInOut' }}
      >
        {type && path.turn ? (
          <FlipFace
            type={type}
            turn={path.turn === 'reveal' ? [0, 180] : [180, 0]}
            delay={timing.delay + timing.duration * turnStart}
            duration={timing.duration * (returning ? 0.38 : 0.52)}
          />
        ) : giving ? (
          <motion.div
            key={turned ? 'back' : 'face'}
            initial={{ rotateY: turned ? -90 : 0 }}
            animate={{ rotateY: turned ? 0 : 90 }}
            transition={{
              delay: turned ? 0 : timing.duration * 0.2,
              duration: timing.duration * 0.25,
            }}
            onAnimationComplete={turned ? undefined : () => turn(true)}
          >
            {turned ? <CardBack className="w-full shadow-md" /> : <CardView type={type} />}
          </motion.div>
        ) : type ? (
          <CardView type={type} indexed={path.indexed} />
        ) : (
          <CardBack className="relative w-full shadow-xl" />
        )}
      </motion.div>
    </motion.div>
  );
}
