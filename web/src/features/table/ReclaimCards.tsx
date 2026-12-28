import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import clsx from 'clsx';
import { motion, useReducedMotion } from 'motion/react';
import { useGame, useTable } from '../../app/store';
import { rules } from '../../game/core';
import { discardChoices } from '../../game/presentation';
import { submit } from '../../game/round';
import { stageReclaim } from '../../game/selection';
import { CardLift, useCardPreview } from '../../ui/CardLift';
import { CardView } from '../../ui/CardView';
import { discardArc, easeFlight, handSpring, rememberChoice } from './cardMotion';
import { useReclaimGesture } from './useReclaimGesture';

export function useReclaim() {
  const table = useTable();
  const id = useGame((x) => x.panels[0]?.value);
  const cards = discardChoices(table);
  const card = cards.find((c) => c.id === id);
  function confirm() {
    if (!card) return;
    rememberChoice(table.s);
    submit({ action: 'reclaim', discardId: card.id });
  }
  return { cards, card, confirm };
}

export function ReclaimCards({ inline = false }: { inline?: boolean }) {
  const { cards, card } = useReclaim();
  const row = useRef<HTMLDivElement>(null);
  const gesture = useReclaimGesture(row, !inline);
  const reduced = useReducedMotion();
  const preview = useCardPreview();
  const [overlap, setOverlap] = useState(false);
  const count = cards.length;

  useLayoutEffect(() => {
    const rail = row.current!;
    const face = rail.querySelector<HTMLElement>('[data-type]');
    if (!face || !inline) return;
    const measure = () => setOverlap(rail.clientWidth < count * face.offsetWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(rail);
    observer.observe(face);
    return () => observer.disconnect();
  }, [count, inline]);

  // A restored selection may be outside the phone viewport after a resize.
  useLayoutEffect(() => {
    if (!inline)
      row.current
        ?.querySelector('[aria-pressed=true]')
        ?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [inline]);

  return (
    <div
      ref={row}
      role="group"
      aria-label="弃牌堆选一张"
      data-reclaim=""
      {...gesture}
      className={clsx(
        'relative isolate flex h-[calc(var(--slot)*2.35)] items-center select-none',
        inline
          ? 'reclaim-fan pt-[calc(var(--slot)*.4)]'
          : 'touch-pan-x scroll-px-2 gap-2.5 overflow-x-auto overscroll-x-contain px-2 pt-[max(40px,var(--slot)*.4)] [-webkit-overflow-scrolling:touch] [--slot:min(28vw,18dvh,42cqh,126px)] flat:[--slot:min(24dvh,42cqh,98px)] [scrollbar-width:none]',
      )}
      style={{ '--count': count } as CSSProperties}
    >
      {cards.map(({ id, type, count: copies }, i) => {
        const selected = id === card?.id;
        const last = i === count - 1;
        const { angle, rise } = inline ? discardArc(i, count) : { angle: 0, rise: 0 };
        const hover = preview.active === id;
        const indexed = overlap && !last && !selected;
        return (
          <motion.button
            type="button"
            key={id}
            data-reclaim-id={id}
            data-angle={angle}
            data-indexed={indexed || undefined}
            aria-label={rules.name(type) + '，共 ' + copies + ' 张'}
            aria-pressed={selected}
            className={clsx(
              'group relative min-w-0 rounded-lg focus-visible:outline-none',
              inline && !selected && !last ? 'flex-1' : 'w-(--slot) shrink-0',
              !inline && 'first:ml-auto last:mr-auto',
              selected && 'z-10',
              selected && overlap && 'mx-[calc(var(--slot)*.1)] first:ml-0 last:mr-0',
            )}
            {...preview.bind(id)}
            layout={inline && !reduced ? 'position' : false}
            layoutDependency={card?.id}
            transition={handSpring}
            onClick={(event) => {
              if (!inline)
                event.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
              stageReclaim(id);
            }}
            onKeyDown={(event) => {
              if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
              event.preventDefault();
              const next = i + (event.key === 'ArrowRight' ? 1 : -1);
              if (!cards[next]) return;
              (row.current!.children[next] as HTMLButtonElement).focus();
              stageReclaim(cards[next].id);
            }}
          >
            <motion.span
              className="block w-(--slot)"
              initial={reduced || !inline ? false : { x: '125%', opacity: 0 }}
              animate={{ x: '0%', opacity: 1 }}
              transition={{ duration: 0.32, delay: (i / count) * 0.2, ease: easeFlight }}
            >
              <CardLift
                className="relative"
                pose={{
                  x: 0,
                  y: selected ? '-21%' : rise * 100 - (hover ? 6 : 0) + '%',
                  rotate: selected ? 0 : angle,
                  scale: selected ? 1.035 : 1,
                }}
              >
                <CardView
                  className="pointer-events-auto"
                  type={type}
                  selected={selected}
                  indexed={indexed}
                />
                {selected && (
                  <span className="absolute bottom-full left-1/2 mb-1.5 -translate-x-1/2 rounded-full bg-gold px-2 py-0.5 text-xs font-black leading-tight whitespace-nowrap text-ink shadow-lg desk:text-sm">
                    共 {copies} 张
                  </span>
                )}
              </CardLift>
            </motion.span>
          </motion.button>
        );
      })}
    </div>
  );
}
