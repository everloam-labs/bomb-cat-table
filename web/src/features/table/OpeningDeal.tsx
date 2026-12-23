import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { patch, useGame, useTable } from '../../app/store';
import { handOf } from '../../game/core';
import { cue } from '../../services/audio';
import { CardBack } from '../../ui/Artwork';
import { CardView } from '../../ui/CardView';
import { easeFlight, type Spot } from './cardMotion';

const collect = 0.14;
const turnIn = 0.08;
const turnOut = 0.11;
const spread = 0.19;
function packet(x: number, y: number, angle: number) {
  return { transform: `translate(${x}px,${y}px) rotate(${angle}deg)` };
}
const stacked = packet(0, 0, 0);

function finish() {
  patch({ dealing: false });
}

// Keep each back where its flight landed. As the last card reaches the hand,
// fold the fan and flip it as a single packet, swapping sides edge-on.
export function OpeningDeal({ slots }: { slots: Spot[] }) {
  const { s } = useTable();
  const landed = useGame((state) => state.dealt);
  const collectNow = landed === slots.length;
  const [revealed, reveal] = useState(false);
  const cards = handOf(s);
  const width = slots[0].width;
  const x = (slots[0].x + slots.at(-1)!.x) / 2;
  const y = Math.min(...slots.map((slot) => slot.y)) - width * 0.08;

  useEffect(() => {
    if (landed) cue('lift');
  }, [landed]);
  useEffect(() => {
    // A suspended flight or flip must never lock the opening turn.
    const fallback = window.setTimeout(finish, 1500);
    return () => clearTimeout(fallback);
  }, []);

  return (
    <div
      data-opening=""
      className="absolute aspect-[.69] -translate-1/2 perspective-[900px]"
      style={{ left: x, top: y, width }}
    >
      <motion.div
        key={revealed ? 'faces' : 'backs'}
        className="size-full"
        initial={{ transform: revealed ? 'rotateY(-90deg)' : 'rotateY(0deg)' }}
        animate={
          revealed
            ? { transform: 'rotateY(0deg)' }
            : collectNow
              ? { transform: 'rotateY(90deg)' }
              : undefined
        }
        transition={
          revealed
            ? { duration: turnOut, ease: 'easeOut' }
            : { delay: collect, duration: turnIn, ease: 'easeIn' }
        }
        onAnimationComplete={collectNow && !revealed ? () => reveal(true) : undefined}
      >
        {cards.slice(0, landed).map((card, i) => {
          const to = slots[i];
          const fan = packet(to.x - x, to.y - y, to.angle ?? 0);
          return (
            <motion.div
              key={card.id}
              data-flight={revealed ? 'spread' : 'collect'}
              className="absolute inset-0"
              initial={revealed ? stacked : fan}
              animate={collectNow && !revealed ? stacked : fan}
              transition={
                revealed
                  ? { delay: turnOut, duration: spread, ease: easeFlight }
                  : { duration: collect, ease: 'easeInOut' }
              }
              onAnimationComplete={revealed && i === 0 ? finish : undefined}
            >
              {revealed ? <CardView type={card.type} /> : <CardBack className="w-full shadow-xl" />}
            </motion.div>
          );
        })}
      </motion.div>
    </div>
  );
}
