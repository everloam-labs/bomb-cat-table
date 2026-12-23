import { memo } from 'react';
import { trading } from '../../game/transfers';
import { motion } from 'motion/react';
import clsx from 'clsx';
import { TurningCard } from './TurningCard';
import { handOf, rules } from '../../game/core';
import { back, useTable, useGame } from '../../app/store';
import type { TableAction } from '../../app/store';
import { CardLift, useCardPreview } from '../../ui/CardLift';
import type { Card } from '../../game/types';
import { fanPose, handSpring } from './cardMotion';
import { DragPreview } from './DragPreview';
import { useCardGesture } from './useCardGesture';
import { useHandRail } from './useHandRail';

const HandCard = memo(
  function HandCard({
    card,
    index,
    count,
    scrollable,
    indexed,
    preview,
    offset,
  }: {
    card: Card;
    index: number;
    count: number;
    scrollable: boolean;
    indexed: boolean;
    preview: ReturnType<typeof useCardPreview>;
    offset: number;
  }) {
    const selected = useGame((x) => x.choice.ids.includes(card.id));
    const dealing = useGame((x) => x.dealing);
    const incoming = useGame((x) => x.incoming === card.id);
    const swapping = useGame((x) => trading(x.transfer));
    const hidden = dealing || incoming || swapping;
    const { drag, x, y, handlers } = useCardGesture(card, scrollable);
    const { angle, rise } = fanPose(index, count);
    const lifted = preview.active === card.id && !drag && !hidden;
    return (
      <>
        <motion.button
          type="button"
          {...handlers}
          {...(!hidden && preview.bind(card.id))}
          id={'hand-' + card.id}
          data-hand-id={card.id}
          data-act="pick"
          aria-label={
            swapping
              ? '换牌中'
              : hidden
                ? '翻牌中'
                : rules.name(card.type) + '，' + rules.C[card.type].hint
          }
          aria-pressed={selected}
          disabled={hidden}
          className={clsx(
            'hand-card group relative z-0 shrink-0 rounded-[8%] select-none focus-visible:outline-none',
            hidden && 'invisible',
            drag && 'opacity-30',
            scrollable ? 'touch-pan-x' : 'touch-none',
          )}
          initial={false}
          layout="position"
          layoutDependency={count + '-' + index}
          transition={handSpring}
          whileTap={{ scale: 0.985 }}
        >
          <CardLift
            className="perspective-[900px] group-aria-pressed:pointer-events-auto pointer-coarse:pointer-events-auto"
            pose={{
              x: offset,
              y: selected ? -14 : lifted ? -9 : rise,
              rotate: selected || lifted ? 0 : angle,
              scale: lifted ? (selected ? 1.015 : 1.035) : 1,
            }}
          >
            {dealing ? (
              <span className="block aspect-[.69]" />
            ) : (
              <TurningCard
                type={card.type}
                covered={incoming || !!swapping}
                selected={selected}
                indexed={indexed}
              />
            )}
          </CardLift>
        </motion.button>
        <DragPreview drag={drag} x={x} y={y} type={card.type} />
      </>
    );
  },
  (a, b) =>
    a.card.id === b.card.id &&
    a.card.type === b.card.type &&
    a.index === b.index &&
    a.count === b.count &&
    a.scrollable === b.scrollable &&
    a.indexed === b.indexed &&
    a.offset === b.offset &&
    (a.preview.active === a.card.id) === (b.preview.active === b.card.id),
);

export function Hand({ action }: { action?: TableAction }) {
  const { s } = useTable();
  const cards = handOf(s);
  const returning = useGame((x) => !!x.transfer?.ownerCards);
  const onTable = returning || (s.phase === 'steal' && s.pending?.target === 0);
  const { row, scrollable, overlap, onScroll, previewOffset } = useHandRail(s);
  const preview = useCardPreview();
  const active = cards.findIndex((card) => card.id === preview.active);
  return (
    <div
      id="scrollHand"
      onScroll={onScroll}
      className="hand-scroll flex min-h-0 w-full items-center overflow-x-auto overscroll-x-contain [scrollbar-width:none]"
    >
      <div
        ref={row}
        id="hand"
        inert={onTable || (!!action && action !== 'memory')}
        onPointerDownCapture={action === 'memory' ? back : undefined}
        onClickCapture={action === 'memory' ? back : undefined}
        role="group"
        aria-label="我的手牌"
        className={clsx(
          'relative mx-auto flex shrink-0 items-center px-4',
          cards.length >= 5 && 'many-cards',
        )}
        style={{ '--count': Math.max(1, cards.length) } as React.CSSProperties}
      >
        {/* Leave only geometry for the face-up cards travelling to and from the table. */}
        {cards.map((c, i) =>
          onTable ? (
            <span
              key={c.id}
              id={'hand-' + c.id}
              className="hand-card invisible aspect-[.69] shrink-0"
            />
          ) : (
            <HandCard
              key={c.id}
              card={c}
              index={i}
              count={cards.length}
              scrollable={scrollable}
              indexed={overlap && i < cards.length - 1}
              preview={preview}
              offset={previewOffset(i, active)}
            />
          ),
        )}
      </div>
    </div>
  );
}
