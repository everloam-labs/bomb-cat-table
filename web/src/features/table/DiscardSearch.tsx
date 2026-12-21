import { motion } from 'motion/react';
import { searchMs, takeMs } from '../../game/timing';
import { CardView } from '../../ui/CardView';
import { FlipFace } from './DeckEffects';
import { rules } from '../../game/core';
import { discardArc, gatherDelay, type Spot } from './cardMotion';

export interface Search {
  pile: Spot;
  options: string[];
  player: string;
  seat: Spot;
  taken?: string;
}

// Keep the same keyed cards on the felt from the start of a search to
// the public result. Never highlight a particular card before confirmation.
export function DiscardSearch({ search, onComplete }: { search: Search; onComplete: () => void }) {
  const { pile, options, player, seat, taken } = search;
  const width = Math.min(pile.width * 0.85, innerWidth * 0.13);
  const gap = Math.min(width * 0.78, (innerWidth * 0.68) / Math.max(1, options.length - 1));
  const center = innerWidth / 2;
  const duration = takeMs / 1000;
  return (
    <div data-effect="search" className="absolute" style={{ left: center, top: pile.y }}>
      <motion.span
        className="absolute w-max max-w-[68vw] -translate-x-1/2 truncate rounded-full bg-ink px-3 py-1 text-base text-gold shadow-xl"
        style={{ bottom: width * 0.93 }}
        initial={{ opacity: 0 }}
        animate={{ opacity: taken ? [1, 1, 0] : 1 }}
        transition={{ duration: taken ? duration : 0.2 }}
      >
        {player}
        {taken ? ' 取回「' + rules.name(taken) + '」' : ' 正在翻找弃牌'}
      </motion.span>
      {options.map((type, i) => {
        const offset = i - (options.length - 1) / 2;
        const x = gap * offset;
        const { angle, rise } = discardArc(i, options.length);
        const y = (rise * width) / 0.69;
        const chosen = type === taken;
        const step = i / Math.max(1, options.length - 1);
        const stack = pile.x - center;
        const target = chosen
          ? {
              x: [x, 0, 0, seat.x - center],
              y: [y, 0, 0, seat.y - pile.y],
              rotate: [angle, 0, 0, seat.angle ?? 0],
              scale: [1, 1.14, 1.14, seat.width / width],
              opacity: [1, 1, 1, 0],
            }
          : taken
            ? {
                x: stack,
                y: 0,
                rotate: 0,
                opacity: 0,
              }
            : {
                x,
                y: [0, -13, y],
                rotate: angle,
                opacity: 1,
              };
        return (
          <motion.div
            key={type}
            data-flight={chosen ? 'reclaim' : undefined}
            className="absolute -translate-1/2"
            style={{ width, zIndex: chosen ? options.length : i }}
            initial={{ x: stack, y: 0, rotate: 0, opacity: 0 }}
            animate={target}
            transition={
              chosen
                ? {
                    duration,
                    times: [0, 0.25, 0.67, 1],
                    ease: 'easeInOut',
                    opacity: { duration, times: [0, 0.25, 0.98, 1] },
                  }
                : {
                    duration: taken ? 0.36 : (searchMs / 1000) * 0.61,
                    delay: taken ? gatherDelay(i, options.length) / 1000 : step * 0.24,
                    ease: 'easeOut',
                  }
            }
            onAnimationComplete={chosen ? onComplete : undefined}
          >
            {chosen ? (
              <FlipFace
                type={type}
                turn={[180, 0]}
                selected
                delay={duration * 0.72}
                duration={duration * 0.2}
              />
            ) : (
              <CardView type={type} indexed={i < options.length - 1 && gap < width * 0.76} />
            )}
          </motion.div>
        );
      })}
    </div>
  );
}
