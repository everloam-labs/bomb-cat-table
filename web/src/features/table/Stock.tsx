import { useGestureGuard } from '../../ui/useGestureGuard';
import { useLayoutEffect, useRef, useState } from 'react';
import { useDrag } from '@use-gesture/react';
import { motion, useMotionValue, useReducedMotion } from 'motion/react';
import clsx from 'clsx';
import { useLayoutMode } from '../../app/desktop';
import { read, useGame, useTable } from '../../app/store';
import { trading } from '../../game/transfers';
import { rules } from '../../game/core';
import { remainingBombs, deckCount } from '../../game/presentation';
import { submit } from '../../game/round';
import { CardBack } from '../../ui/Artwork';

// When the player is reading a tool on the felt, the deck is covered.
// Keep a separate draw action available for that case and for desktop.
export function useDrawOnStock() {
  const compact = useLayoutMode() !== 'desk';
  const covered = useGame((x) => !!x.tool && !['faces', 'voice'].includes(x.tool.kind));
  return compact && !covered;
}

function usePullCard(enabled: boolean) {
  const ref = useRef<HTMLButtonElement>(null);
  const suppress = useRef(false);
  const [pulling, show] = useState(false);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const reduced = useReducedMotion();
  const guard = useGestureGuard();
  const origin = useRef<{ serial: number; round: number; x: number; y: number } | undefined>(
    undefined,
  );
  const end = guard.end;
  useLayoutEffect(() => {
    if (!enabled) {
      end();
      origin.current = undefined;
      suppress.current = false;
      show(false);
    }
  }, [enabled, end]);
  function cancel() {
    end();
    origin.current = undefined;
    suppress.current = true;
    show(false);
  }
  useDrag(
    ({ first, last, xy, canceled, event }) => {
      const state = read();
      const px = 'clientX' in event ? event.clientX : xy[0];
      const py = 'clientY' in event ? event.clientY : xy[1];
      if (first && state.table) {
        suppress.current = false;
        origin.current = { serial: state.table.s.serial, round: state.round, x: px, y: py };
        guard.begin(cancel);
      }
      const start = origin.current;
      if (
        !start ||
        canceled ||
        event.type.includes('cancel') ||
        state.table?.s.serial !== start.serial ||
        state.round !== start.round ||
        state.table.s.phase !== 'turn' ||
        state.choice.targeting ||
        state.panels.length
      )
        return cancel();
      const dx = px - start.x,
        dy = py - start.y;
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) suppress.current = true;
      const moved = dy > 6 && dy > Math.abs(dx) * 0.75;
      if (last) {
        end();
        origin.current = undefined;
        show(false);
        if (moved && dy >= 52) submit({ action: 'draw' });
      } else {
        if (moved && !reduced) {
          x.set(dx);
          y.set(dy);
        }
        show(moved && !reduced);
      }
    },
    { target: ref, enabled, pointer: { keys: false } },
  );
  return {
    ref,
    click: (e: React.MouseEvent) => {
      if (e.detail === 0 || !suppress.current) submit({ action: 'draw' });
      suppress.current = false;
    },
    preview: enabled && pulling && (
      <motion.span
        aria-hidden
        data-pull-card=""
        className="pointer-events-none absolute inset-0 z-20 rotate-2 rounded-[9%] border-2 border-gold bg-ink shadow-2xl"
        style={{ x, y }}
      >
        <CardBack className="size-full" />
      </motion.span>
    ),
  };
}

export function Stock({ locked }: { locked: boolean }) {
  const table = useTable(),
    { s } = table;
  const disabled = useGame(
    (x) =>
      trading(x.transfer) ||
      x.dealing ||
      x.paused ||
      x.choice.targeting ||
      x.waiting ||
      (!!x.room && x.link !== 'open'),
  );
  const available = !locked && !disabled && table.humanAction() && s.phase === 'turn';
  const direct = useDrawOnStock() && available;
  const pull = usePullCard(direct);
  const left = useGame((x) => deckCount(s, x.dealing ? x.dealt : undefined));
  const bombs = remainingBombs(table);
  const top = s.p[0].known[0]?.type;
  const risk = left ? Math.round((bombs / left) * 100) : 0;
  return (
    <div className="pile relative">
      <span
        id="risk"
        className="absolute left-1/2 -top-[2.15em] -translate-x-1/2 flex w-max items-center gap-1 rounded-full bg-black/30 px-1 text-[#f4f7ed] phone:bg-[#0c251ee6] phone:px-2 phone:py-0.5 phone:ring-1 phone:ring-gold/25 compact:-top-[1.8em] compact:py-0 compact:px-1 desk:px-3 desk:py-0.5 [text-shadow:0_1px_3px_#191711]"
      >
        {!left ? (
          s.phase === 'defuse' ? (
            '等待藏回'
          ) : (
            '牌堆已空'
          )
        ) : top ? (
          <>
            下一张
            <strong className={top === 'bomb' ? 'text-orange-300' : 'text-mint'}>
              {rules.name(top)}
            </strong>
          </>
        ) : (
          <>
            炸弹占比 {bombs}/{left} ·
            <strong className={risk >= 33 ? 'text-orange-300' : 'text-gold'}>{risk}%</strong>
          </>
        )}
      </span>
      <motion.button
        ref={pull.ref}
        id="stock"
        type="button"
        aria-label={direct ? '摸牌' : '从牌顶摸牌'}
        aria-description={direct ? '轻点牌堆或向下拖动，从牌顶摸一张牌' : undefined}
        className="relative block size-full touch-none -rotate-2 rounded-[9%] border-2 border-[#c1a467] bg-ink shadow-[0_2px_#28253b,0_3px_#ecd2a0,0_4px_#231921,0_6px_#aa915e,0_14px_20px_#160f1499]"
        whileTap={{ scale: 0.97 }}
        disabled={!available}
        onClick={pull.click}
      >
        <CardBack className="size-full" />
        <span
          id={direct ? 'draw' : undefined}
          className={clsx(
            'absolute bottom-[6%] left-1/2 flex w-max -translate-x-1/2 items-center rounded-lg bg-ink px-2 py-0.5 font-bold text-gold',
            direct && 'gap-1.5 ring-1 ring-mint/60 compact:gap-1 compact:px-1 flat:gap-1 flat:px-1',
          )}
        >
          {direct && <span aria-hidden className="text-mint before:content-['摸牌']" />}
          <b>{left} 张</b>
        </span>
      </motion.button>
      {pull.preview}
    </div>
  );
}
