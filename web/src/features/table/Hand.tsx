import { motion } from 'motion/react';
import clsx from 'clsx';
import { dealCount } from '../../game/presentation';
import { TurningCard } from './TurningCard';
import { handOf, rules } from '../../game/core';
import { useTable, useGame } from '../../app/store';
import type { Card } from '../../game/types';
import { fanPose, handSpring } from './cardMotion';
import { DragPreview } from './DragPreview';
import { useCardGesture } from './useCardGesture';
import { useHandRail } from './useHandRail';

function HandCard({
  card,
  index,
  count,
  indexed,
}: {
  card: Card;
  index: number;
  count: number;
  indexed: boolean;
}) {
  const selected = useGame((x) => x.choice.ids.includes(card.id));
  const dealing = useGame((x) => x.dealing);
  const pending = useGame((x) => x.dealing && index >= dealCount(x.table!.s, 0, x.dealt));
  const incoming = useGame((x) => x.incoming === card.id);
  const { drag, x, y, handlers } = useCardGesture(card);
  const { angle, rise } = fanPose(index, count);
  return (
    <>
      <motion.button
        type="button"
        {...handlers}
        id={'hand-' + card.id}
        data-hand-id={card.id}
        data-act="pick"
        aria-label={
          pending || incoming ? '翻牌中' : rules.name(card.type) + '，' + rules.C[card.type].hint
        }
        aria-pressed={selected}
        disabled={dealing || incoming}
        className={clsx(
          'hand-card relative shrink-0 rounded-[8%] select-none focus-visible:z-20',
          (pending || incoming) && 'invisible',
          drag && 'opacity-30',
          count > 6 ? 'touch-pan-x' : 'touch-none',
          count <= 4 && (selected ? 'z-10' : 'hover:z-10'),
        )}
        initial={false}
        layout="position"
        layoutDependency={count + '-' + index}
        transition={handSpring}
        whileHover={{ scale: selected ? 1.018 : 1.04 }}
        whileTap={{ scale: 0.985 }}
      >
        <motion.span
          className="block perspective-[900px]"
          initial={false}
          animate={{ y: selected ? -14 : rise, rotate: selected ? 0 : angle }}
          transition={handSpring}
        >
          <TurningCard
            type={card.type}
            covered={pending || incoming}
            selected={selected}
            indexed={indexed}
          />
        </motion.span>
      </motion.button>
      <DragPreview drag={drag} x={x} y={y} type={card.type} />
    </>
  );
}

export function Hand() {
  const { s } = useTable();
  const cards = handOf(s);
  const { row, overlap, onScroll } = useHandRail(s);
  return (
    <div
      id="scrollHand"
      onScroll={onScroll}
      className="hand-scroll flex min-h-0 w-full items-center overflow-x-auto overscroll-x-contain [scrollbar-width:none]"
    >
      <div
        ref={row}
        id="hand"
        role="group"
        aria-label="我的手牌"
        className={clsx(
          'relative mx-auto flex shrink-0 items-center px-4',
          cards.length >= 5 && 'many-cards',
        )}
        style={{ '--count': Math.max(1, cards.length) } as React.CSSProperties}
      >
        {cards.map((c, i) => (
          <HandCard
            key={c.id}
            card={c}
            index={i}
            count={cards.length}
            indexed={overlap && i < cards.length - 1}
          />
        ))}
      </div>
    </div>
  );
}
