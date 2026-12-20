import { useState } from 'react';
import { motion } from 'motion/react';
import { patch, read, useGame } from '../../app/store';
import { CardView } from '../../ui/CardView';
import { CardBack } from '../../ui/Artwork';
import { PileTransfer } from './PileTransfer';
import { easeFlight } from './cardMotion';
import type { Path } from './flightPaths';

export function Flight({ path }: { path: Path }) {
  const { from, to, type, delay, duration } = path;
  const [done, finish] = useState(false);
  const canceled = useGame((x) => path.incoming !== undefined && path.incoming !== x.incoming);
  if (done || canceled) return null;
  const complete = () => {
    finish(true);
    if (path.count && read().dealing && path.count > read().dealt) patch({ dealt: path.count });
    if (path.incoming !== undefined && read().incoming === path.incoming)
      patch({ incoming: undefined });
  };
  if (path.packetSize !== undefined) return <PileTransfer path={path} onComplete={complete} />;
  const gather = path.kind === 'gather';
  const arc = Math.min(36, Math.hypot(to.x - from.x, to.y - from.y) * 0.09);
  const timing = { delay: delay / 1000, duration: duration / 1000 };
  return (
    <motion.div
      data-flight={path.kind}
      className="absolute top-0 left-0 origin-center -translate-1/2"
      style={{ width: to.width }}
      initial={{
        x: from.x,
        y: from.y,
        scale: from.width / to.width,
        rotate: from.angle ?? 0,
        opacity: delay && !gather ? 0 : 1,
      }}
      animate={{
        x: to.x,
        y: to.y,
        scale: 1,
        rotate: gather ? [from.angle ?? 0, (to.angle ?? 0) * 3, to.angle ?? 0] : (to.angle ?? 0),
        opacity: gather ? [1, 1, 0] : delay ? [0, 1, 1] : 1,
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
        {path.handSize &&
          Array.from({ length: Math.min(3, path.handSize - 1) }, (_, i) => (
            <span
              key={i}
              className="absolute inset-0 origin-bottom-left"
              style={{ transform: 'rotate(' + -11 * (i + 1) + 'deg)' }}
            >
              <CardBack className="w-full shadow-md" />
            </span>
          ))}
        {type ? (
          <CardView type={type} indexed={path.indexed} />
        ) : (
          <CardBack className="relative w-full shadow-xl" />
        )}
      </motion.div>
    </motion.div>
  );
}
