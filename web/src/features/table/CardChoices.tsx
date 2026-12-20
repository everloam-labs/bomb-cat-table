import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactElement } from 'react';
import clsx from 'clsx';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { open, updatePanel, useGame, useTable } from '../../app/store';
import { handOf, rules } from '../../game/core';
import { requestTypes, hintFor } from '../../game/presentation';
import { chooseWanted, pick } from '../../game/selection';
import { Artwork } from '../../ui/Artwork';
import { Button, RoundButton } from '../../ui/Button';
import { CardGrid, CardOption } from '../../ui/CardView';
import { PendingAction } from '../../ui/PendingAction';

export function CardRows({
  children,
  source,
}: {
  children: ReactElement[];
  source: 'hand' | 'winner';
}) {
  const columns = Math.ceil(children.length / 2);
  const rows =
    source === 'hand' && children.length >= 4
      ? [children.slice(0, columns), children.slice(columns)]
      : [children];
  const row = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const [edges, setEdges] = useState({ first: true, last: true, fits: true });
  useLayoutEffect(() => {
    const el = row.current!;
    const measure = () =>
      setEdges({
        fits: el.parentElement!.clientWidth >= el.firstElementChild!.clientWidth,
        first: el.scrollLeft < 1,
        last: el.scrollLeft + el.clientWidth >= el.scrollWidth - 1,
      });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    observer.observe(el.parentElement!);
    observer.observe(el.firstElementChild!);
    el.addEventListener('scroll', measure);
    return () => {
      observer.disconnect();
      el.removeEventListener('scroll', measure);
    };
  }, []);
  function move(direction: number) {
    const el = row.current!;
    el.scrollBy({
      left: direction * el.clientWidth * 0.85,
      behavior: reduced ? 'instant' : 'smooth',
    });
  }
  return (
    <div
      role="group"
      aria-label={source === 'hand' ? '展开的手牌' : '公开的余牌'}
      className={clsx(
        'relative flex min-w-0 items-center',
        source === 'winner'
          ? 'mx-auto w-fit max-w-full [--choice-gap:6px] [--choice-card:min(15vw,7dvh)] desk:[--choice-card:min(6vw,9dvh)] flat:[--choice-card:10dvh]'
          : 'card-rows',
        rows.length === 2 && 'hand-spread',
      )}
      style={{ '--columns': columns } as CSSProperties}
    >
      <div
        ref={row}
        className="min-w-0 snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none]"
      >
        <div className={clsx('grid w-max gap-y-4 px-2', source === 'winner' ? 'py-2' : 'py-3')}>
          {rows.map((cards, index) => (
            <div
              key={index}
              className={clsx('flex gap-(--choice-gap)', edges.fits && 'justify-center')}
            >
              {cards.map((child, i) => (
                <motion.div
                  key={child.key}
                  className="w-(--choice-card) snap-center [&>button]:w-full [&>button[aria-pressed=true]]:-translate-y-1"
                  initial={
                    reduced || source === 'winner'
                      ? false
                      : {
                          y: 32,
                          opacity: 0,
                        }
                  }
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ duration: 0.29, delay: Math.min(i, 5) * 0.035, ease: 'easeOut' }}
                >
                  {child}
                </motion.div>
              ))}
            </div>
          ))}
        </div>
      </div>
      {!edges.fits && (
        <>
          <RoundButton
            compact
            aria-label="上一组牌"
            disabled={edges.first}
            className="order-first shrink-0"
            onClick={() => move(-1)}
          >
            <ChevronLeft />
          </RoundButton>
          <RoundButton
            compact
            aria-label="下一组牌"
            disabled={edges.last}
            className="shrink-0"
            onClick={() => move(1)}
          >
            <ChevronRight />
          </RoundButton>
        </>
      )}
    </div>
  );
}

export function HandCards({ inline = false }: { inline?: boolean }) {
  const table = useTable();
  const { s } = table;
  const selected = useGame((x) => x.choice.ids);
  const targeting = useGame((x) => x.choice.targeting);
  const canChoose = table.humanAction() && !targeting && ['turn', 'favor'].includes(s.phase);
  const cards = handOf(s).map((c) => (
    <CardOption
      key={c.id}
      type={c.type}
      selected={selected.includes(c.id)}
      onClick={() => {
        if (canChoose) pick(c);
        else if (inline) updatePanel({ card: c.type });
        else open('detail', { card: c.type });
      }}
    />
  ));
  return inline ? <CardRows source="hand">{cards}</CardRows> : <CardGrid>{cards}</CardGrid>;
}

export function WantedCards() {
  const wanted = useGame((x) => x.choice.wanted);
  return (
    <div
      role="group"
      aria-label="选择要索取的牌名"
      className="grid max-h-[min(29dvh,310px)] w-[min(66vw,calc(100vw-var(--stock)*1.6-180px),940px)] grid-cols-5 gap-[min(0.7dvh,8px)] overflow-y-auto p-1.5 [scrollbar-width:thin]"
    >
      {requestTypes.map((type) => {
        const entry = rules.C[type];
        return (
          <Button
            key={type}
            tone={type === wanted ? 'gold' : 'forest'}
            size="custom"
            aria-pressed={type === wanted}
            className="min-h-[clamp(32px,5.5dvh,60px)] rounded-xl px-1 text-[clamp(14px,1.28vw,18px)] whitespace-nowrap enabled:motion-safe:hover:-translate-y-0.5"
            onClick={() => chooseWanted(type)}
          >
            <Artwork
              name={entry.art}
              className="aspect-square w-[min(2.65vw,4.2dvh,44px)] rounded-md bg-cream object-contain"
            />
            {entry.name}
          </Button>
        );
      })}
    </div>
  );
}

export function ReactionDetails() {
  const { s } = useTable();
  const q = s.pending;
  return (
    <section
      aria-label="等待回应"
      className="grid w-[min(38vw,480px)] gap-3 text-center text-lg font-semibold text-balance [text-shadow:0_2px_3px_#000]"
    >
      <p>
        <PendingAction state={s} />
      </p>
      <p className="text-gold">{q?.key && hintFor(q.key)}</p>
      <p className="text-sm">
        {q?.negated ? '已被否决，再出否决可恢复效果。' : '出否决可拦下本次行动。'}
      </p>
    </section>
  );
}
