import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { patch, read, useGame } from '../../app/store';
import { CardView } from '../../ui/CardView';
import { CardBack } from '../../ui/Artwork';
import { cue } from '../../services/audio';
import { easeFlight, type Spot } from './cardMotion';
import type { Path } from './flightPaths';

export function Flight({ path }: { path: Path }) {
  const { from, to, type, delay, duration } = path;
  const [done, finish] = useState(false);
  const canceled = useGame((x) => path.incoming !== undefined && path.incoming !== x.incoming);
  useEffect(() => {
    if (!path.count) return;
    const sound = setTimeout(() => cue('lift'), delay);
    return () => clearTimeout(sound);
  }, [delay, path.count]);
  if (done || canceled) return null;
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
        opacity: delay ? 0 : 1,
      }}
      animate={{
        x: to.x,
        y: to.y,
        scale: 1,
        rotate: to.angle ?? 0,
        opacity: delay ? [0, 1, 1] : 1,
      }}
      transition={{ ...timing, ease: easeFlight, opacity: { ...timing, times: [0, 0.055, 1] } }}
      onAnimationComplete={() => {
        finish(true);
        if (path.count && read().dealing && path.count > read().dealt) patch({ dealt: path.count });
        if (path.incoming !== undefined && read().incoming === path.incoming)
          patch({ incoming: undefined });
      }}
    >
      <motion.div
        initial={{ y: 0 }}
        animate={{ y: [0, -arc, 0] }}
        transition={{ ...timing, ease: 'easeInOut' }}
      >
        {type ? <CardView type={type} /> : <CardBack className="w-full shadow-xl" />}
      </motion.div>
    </motion.div>
  );
}

export function Shuffle({ stock, onComplete }: { stock: Spot; onComplete: () => void }) {
  return (
    <>
      {[-1, 1].map((side) => (
        <motion.div
          key={side}
          data-flight="shuffle"
          onAnimationComplete={onComplete}
          className="absolute -translate-1/2"
          style={{ left: stock.x, top: stock.y, width: stock.width }}
          initial={{ opacity: 0 }}
          animate={{
            opacity: [0, 1, 1, 0],
            x: [0, side * stock.width * 0.36, 0],
            rotate: [0, side * 8, 0],
          }}
          transition={{ duration: 0.44 }}
        >
          <CardBack className="w-full shadow-xl" />
        </motion.div>
      ))}
    </>
  );
}
