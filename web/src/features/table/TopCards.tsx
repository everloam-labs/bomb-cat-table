import { TouchOrder } from './TouchOrder';
import { useRef, useState, type ReactNode } from 'react';
import { motion, Reorder, useReducedMotion } from 'motion/react';
import { ChevronDown } from 'lucide-react';
import clsx from 'clsx';
import { useLayoutMode } from '../../app/desktop';
import { back, useGame, useTable } from '../../app/store';
import { rules } from '../../game/core';
import { stageOrder } from '../../game/selection';
import { RevealCard, useRevealedCount } from './RevealCard';

export type Future = 'memory' | 'order';

const row = 'flex gap-[clamp(6px,2cqw,12px)] desk:gap-[clamp(14px,1.6vw,28px)]';
const position = (i: number) => (i ? '第 ' + (i + 1) + ' 张' : '下一张');

function Positions({ count, revealed }: { count: number; revealed: number }) {
  const reduced = useReducedMotion();
  return (
    <div
      aria-hidden
      className={clsx(row, 'pointer-events-none absolute inset-x-0 bottom-full mb-2')}
    >
      {Array.from({ length: count }, (_, i) => (
        <motion.div
          key={i}
          className="flex flex-1 justify-center"
          initial={reduced ? false : { opacity: 0 }}
          animate={{ opacity: i < revealed ? 1 : 0 }}
          transition={{ duration: 0.14 }}
        >
          <span
            className={clsx(
              'flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-sm leading-tight whitespace-nowrap [@media(min-height:676px)]:px-2.5',
              i ? 'bg-black/35 text-cream' : 'bg-gold font-bold text-ink shadow-md',
            )}
          >
            {!i && <ChevronDown size={15} />}
            {position(i)}
          </span>
        </motion.div>
      ))}
    </div>
  );
}

export function TopCards({ mode }: { mode: Future }) {
  const desk = useLayoutMode() === 'desk';
  const { s } = useTable();
  const cards = mode === 'memory' ? s.p[0].known : (s.pending?.top ?? []);
  const staged = useGame((x) => x.panels.find((p) => p.kind === 'order')?.order);
  const order = staged ?? cards.map((c) => c.id);
  const [picked, setPicked] = useState<number>();
  const movable = order.length > 1;
  const revealed = useRevealedCount(cards.length);
  const original = useRef<number[]>([]);
  const strip = useRef<HTMLUListElement>(null);

  function reorder(next: number[]) {
    setPicked(undefined);
    if (next.some((id, i) => order[i] !== id)) stageOrder(next);
  }

  // Reorder advances one neighbour per frame. A fast release can cross two
  // slots in a single frame, so finish against the stationary row geometry.
  function settle(id: number, x: number) {
    const list = strip.current;
    if (!list || !movable) return;
    const bounds = list.getBoundingClientRect();
    const width = list.children[0].clientWidth;
    const pitch = (bounds.width - width) / (order.length - 1);
    if (pitch <= 0) return;
    const nearest = Math.round((x - bounds.left - width / 2) / pitch);
    const index = Math.max(0, Math.min(order.length - 1, nearest));
    const next = order.filter((value) => value !== id);
    next.splice(index, 0, id);
    reorder(next);
  }

  function swap(a: number, b: number) {
    const next = order.slice();
    [next[a], next[b]] = [next[b], next[a]];
    reorder(next);
  }

  function choose(index: number) {
    if (picked === undefined) setPicked(order[index]);
    else if (picked === order[index]) setPicked(undefined);
    else swap(order.indexOf(picked), index);
  }

  function face(id: number, i: number, wrap: (child: ReactNode) => ReactNode = (child) => child) {
    const { type } = cards.find((c) => c.id === id)!;
    const name = i < revealed ? rules.name(type) : '牌背';
    return (
      <button
        type="button"
        disabled={!movable}
        aria-pressed={picked === id}
        aria-label={position(i) + '，' + name}
        className="block w-full touch-none rounded-[8%] enabled:cursor-grab enabled:hover:brightness-105 enabled:active:cursor-grabbing"
        onClick={() => choose(i)}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
          event.preventDefault();
          const to = i + (event.key === 'ArrowLeft' ? -1 : 1);
          if (to >= 0 && to < order.length) swap(i, to);
        }}
      >
        {wrap(<RevealCard revealed={revealed} type={type} index={i} selected={picked === id} />)}
      </button>
    );
  }
  if (mode === 'memory') {
    const Face = desk ? 'div' : 'button';
    return (
      <div
        id="topCards"
        data-peek=""
        role="group"
        aria-label="已知牌顶"
        className={clsx('relative', row)}
      >
        <Positions revealed={revealed} count={cards.length} />
        {cards.map((card, i) => (
          <Face
            key={card.id}
            className="block w-(--stock)"
            title={i < revealed ? rules.C[card.type].note : undefined}
            {...(desk
              ? {}
              : {
                  onClick: back,
                  'aria-label':
                    position(i) +
                    '，' +
                    (i < revealed ? rules.name(card.type) : '牌背') +
                    '，轻点收起',
                })}
          >
            <span className="sr-only">{position(i)}</span>
            <RevealCard revealed={revealed} type={card.type} index={i} />
          </Face>
        ))}
      </div>
    );
  }

  return (
    <div id="topCards" data-peek="" role="group" aria-label="重排牌顶" className="relative">
      <Positions revealed={revealed} count={order.length} />
      {!desk ? (
        <TouchOrder className={row} order={order} onReorder={reorder} face={face} />
      ) : (
        <Reorder.Group ref={strip} axis="x" values={order} onReorder={reorder} className={row}>
          {order.map((id, i) => {
            return (
              <Reorder.Item
                value={id}
                key={id}
                className="relative w-(--stock) touch-none"
                tabIndex={-1}
                dragListener={movable}
                dragMomentum={false}
                onDragStart={() => {
                  original.current = order;
                  setPicked(undefined);
                }}
                onDragEnd={(event, info) => {
                  if (event.type === 'pointercancel') {
                    if (original.current.length) stageOrder(original.current);
                    return;
                  }
                  settle(id, 'clientX' in event ? event.clientX : info.point.x);
                }}
              >
                {face(id, i)}
              </Reorder.Item>
            );
          })}
        </Reorder.Group>
      )}
    </div>
  );
}
