import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactElement } from 'react';
import clsx from 'clsx';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useFoldHand } from './useFoldHand';
import { useLayoutMode } from '../../app/desktop';
import { updatePanel, useGame, useTable } from '../../app/store';
import { handOf, rules } from '../../game/core';
import { requestTypes, hintFor } from '../../game/presentation';
import { chooseWanted, pick } from '../../game/selection';
import { Artwork } from '../../ui/Artwork';
import { Button, RoundButton } from '../../ui/Button';
import { CardOption, CardView } from '../../ui/CardView';
import { PendingAction } from '../../ui/PendingAction';

const allVisible = { first: true, last: true, fits: true };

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
  const desk = useLayoutMode() === 'desk';
  const reduced = useReducedMotion();
  const folding = source === 'hand' && !desk;
  const y = useFoldHand(row, folding);
  const [edges, setEdges] = useState(allVisible);
  const needsFit = desk || (folding && children.length > 6);
  useLayoutEffect(() => {
    if (!needsFit) return;
    const el = row.current!;
    // Only a resize can change the rail's extent. Crossing an edge is
    // the only reason to update the arrow buttons during a swipe.
    let limit = 0;
    let fits = true;
    let visible: typeof allVisible | undefined;
    const updateArrows = () => {
      const left = el.scrollLeft;
      const first = left < 1;
      const last = left >= limit - 1;
      if (visible && first === visible.first && last === visible.last && fits === visible.fits)
        return;
      visible = { first, last, fits };
      setEdges(visible);
    };
    const measure = () => {
      fits = el.parentElement!.clientWidth >= el.firstElementChild!.clientWidth;
      // With native scrolling, align every row to the same leading edge.
      // Otherwise centering a short final row can hide a whole card there.
      if (!desk) {
        setEdges((previous) => (previous.fits === fits ? previous : { ...allVisible, fits }));
        return;
      }
      limit = el.scrollWidth - el.clientWidth;
      updateArrows();
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    observer.observe(el.parentElement!);
    observer.observe(el.firstElementChild!);
    if (desk) el.addEventListener('scroll', updateArrows);
    return () => {
      observer.disconnect();
      el.removeEventListener('scroll', updateArrows);
    };
  }, [desk, needsFit]);
  function move(direction: number) {
    const el = row.current!;
    el.scrollBy({
      left: direction * el.clientWidth * 0.85,
      behavior: reduced ? 'instant' : 'smooth',
    });
  }
  const centered = !needsFit || edges.fits;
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
        source === 'hand' && children.length > 12 && 'paged-hand',
        source === 'hand' && children.length > 6 && 'long-hand',
      )}
      style={
        {
          '--columns': columns,
          '--thirds': Math.ceil(children.length / 3),
        } as CSSProperties
      }
    >
      <motion.div
        ref={row}
        style={folding ? { y } : undefined}
        className={clsx(
          'min-w-0 snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-color:var(--color-gold)_transparent] [scrollbar-width:thin] desk:[scrollbar-width:none]',
          folding && 'touch-pan-x',
        )}
      >
        <div
          className={clsx(
            'choice-rows grid w-max gap-y-4 px-2',
            centered && 'justify-center',
            source === 'winner' ? 'py-2' : 'py-3',
          )}
        >
          {rows.map((cards, index) => (
            <div
              key={index}
              className={clsx('flex gap-(--choice-gap)', centered && 'justify-center')}
            >
              {cards.map((child, i) => (
                <motion.div
                  key={child.key}
                  className="w-(--choice-card) snap-center [&>button]:w-full [&>button[aria-pressed=true]]:-translate-y-1"
                  initial={
                    reduced || source === 'winner'
                      ? false
                      : {
                          transform: 'translateY(32px)',
                          opacity: 0,
                        }
                  }
                  animate={{ transform: 'translateY(0px)', opacity: 1 }}
                  transition={{ duration: 0.29, delay: Math.min(i, 5) * 0.035, ease: 'easeOut' }}
                >
                  {child}
                </motion.div>
              ))}
            </div>
          ))}
        </div>
      </motion.div>
      {desk && !centered && (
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

export function HandCards() {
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
      onClick={canChoose ? () => pick(c) : () => updatePanel({ card: c.type })}
    />
  ));
  return <CardRows source="hand">{cards}</CardRows>;
}

export function WantedCards() {
  const wanted = useGame((x) => x.choice.wanted);
  return (
    <div
      role="group"
      aria-label="选择要索取的牌名"
      className="name-choices z-10 grid max-h-full w-full grid-cols-3 gap-1.5 overflow-y-auto overscroll-contain p-1.5 [scrollbar-width:thin] desk:max-h-[min(29dvh,310px)] desk:w-[min(66vw,calc(100vw-var(--stock)*1.6-180px),940px)] desk:grid-cols-5 desk:gap-[min(0.7dvh,8px)]"
    >
      {requestTypes.map((type) => {
        const entry = rules.C[type];
        return (
          <Button
            key={type}
            tone={type === wanted ? 'gold' : 'forest'}
            size="custom"
            aria-pressed={type === wanted}
            className="min-h-11 rounded-xl px-1 desk:min-h-[clamp(32px,5.5dvh,60px)] desk:text-[clamp(14px,1.28vw,18px)] whitespace-nowrap enabled:motion-safe:hover:-translate-y-0.5"
            onClick={() => chooseWanted(type)}
          >
            <Artwork
              name={entry.art}
              className="aspect-square w-6 desk:w-[min(2.65vw,4.2dvh,44px)] rounded-md bg-cream object-contain"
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
      className="grid max-h-full w-[min(94%,440px)] gap-2 overflow-y-auto text-center text-base desk:overflow-visible desk:max-h-none desk:w-[min(38vw,480px)] desk:gap-3 desk:text-lg font-semibold text-balance [text-shadow:0_2px_3px_#000]"
    >
      {s.face && (
        <div className="flex justify-center gap-1 desk:hidden" aria-hidden>
          {s.face.faces.map((type, i) => (
            <CardView key={i} type={type} className="max-w-[min(18%,26cqh,96px)]" />
          ))}
        </div>
      )}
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
