import { useRef, useState } from 'react';
import { motion, Reorder, useReducedMotion } from 'motion/react';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import clsx from 'clsx';
import { useGame, useTable } from '../../app/store';
import { rules } from '../../game/core';
import { stageOrder } from '../../game/selection';
import { Button } from '../../ui/Button';
import { RevealCard, useRevealedCount } from './RevealCard';

export type Future = 'memory' | 'order';

const row = 'flex gap-[clamp(14px,1.6vw,28px)]';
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

export function TopCards({ mode, inline = false }: { mode: Future; inline?: boolean }) {
  const { s } = useTable();
  const cards = mode === 'memory' ? s.p[0].known : (s.pending?.top ?? []);
  const staged = useGame((x) => x.panels.find((p) => p.kind === 'order')?.order);
  const order = staged ?? cards.map((c) => c.id);
  const [picked, setPicked] = useState<number>();
  const movable = order.length > 1;
  const revealed = useRevealedCount(cards.length);
  const strip = useRef<HTMLUListElement>(null);

  function reorder(next: number[]) {
    setPicked(undefined);
    stageOrder(next);
  }

  // Reorder advances one neighbour per frame. A fast release can cross two
  // slots in a single frame, so finish against the stationary row geometry.
  function settle(id: number, x: number) {
    const list = strip.current;
    if (!list || !inline || !movable) return;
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

  if (mode === 'memory') {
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
          <div key={card.id} className="w-(--stock)" title={rules.C[card.type].note}>
            <span className="sr-only">{position(i)}</span>
            <RevealCard revealed={revealed} type={card.type} index={i} />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div id="topCards" data-peek="" role="group" aria-label="重排牌顶" className="relative">
      {inline && <Positions revealed={revealed} count={order.length} />}
      <Reorder.Group
        ref={strip}
        axis="x"
        values={order}
        onReorder={reorder}
        className={inline ? row : 'mt-3 flex gap-2'}
      >
        {order.map((id, i) => {
          const { type } = cards.find((c) => c.id === id)!;
          const name = rules.name(type);
          return (
            <Reorder.Item
              value={id}
              key={id}
              className={clsx('relative touch-none', inline ? 'w-(--stock)' : 'min-w-0 flex-1')}
              tabIndex={inline ? -1 : undefined}
              dragListener={movable}
              onDragStart={() => setPicked(undefined)}
              onDragEnd={(event, info) => {
                if (event.type === 'pointercancel') return;
                settle(id, 'clientX' in event ? event.clientX : info.point.x);
              }}
            >
              {inline ? (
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
                  <RevealCard revealed={revealed} type={type} index={i} selected={picked === id} />
                </button>
              ) : (
                <>
                  <RevealCard revealed={revealed} type={type} index={i} inPlace />
                  <div className="mt-3 flex justify-center gap-1">
                    <Button
                      size="compact"
                      className="px-1.5!"
                      disabled={!i}
                      aria-label={name + ' 左移'}
                      onClick={() => swap(i, i - 1)}
                    >
                      <ChevronLeft size={18} />
                    </Button>
                    <Button
                      size="compact"
                      className="px-1.5!"
                      disabled={i === order.length - 1}
                      aria-label={name + ' 右移'}
                      onClick={() => swap(i, i + 1)}
                    >
                      <ChevronRight size={18} />
                    </Button>
                  </div>
                </>
              )}
            </Reorder.Item>
          );
        })}
      </Reorder.Group>
    </div>
  );
}
