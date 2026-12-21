import { PawPrint } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import clsx from 'clsx';
import { discardPose, easeFlight } from './cardMotion';
import { TopCards } from './TopCards';
import { BombPlacement, type PlacementExit } from './BombPlacement';
import { ReclaimCards } from './ReclaimCards';
import { HandCards, ReactionDetails, WantedCards } from './CardChoices';
import { trading } from '../../game/transfers';
import { useGame, playbackRate, useTable, type TableAction } from '../../app/store';
import { remainingBombs, deckCount, flightTime } from '../../game/presentation';
import { rules } from '../../game/core';
import { bottomMs, resolvedBottom, tableMotion } from '../../game/timing';
import { submit } from '../../game/round';
import { inspect } from '../../game/selection';
import { CardBack } from '../../ui/Artwork';
import { CardView } from '../../ui/CardView';
import { PublicHands } from './PublicHands';

function Stock({ locked }: { locked: boolean }) {
  const table = useTable(),
    { s } = table;
  const disabled = useGame(
    (x) =>
      trading(x.transfer) ||
      x.dealing ||
      x.choice.targeting ||
      x.waiting ||
      (!!x.room && x.link !== 'open'),
  );
  const left = useGame((x) => deckCount(s, x.dealing ? x.dealt : undefined));
  const bombs = remainingBombs(table);
  const top = s.p[0].known[0]?.type;
  const risk = left ? Math.round((bombs / left) * 100) : 0;
  return (
    <div className="pile relative">
      <span
        id="risk"
        className="absolute left-1/2 -top-[2.15em] -translate-x-1/2 flex w-max items-center gap-1 rounded-full bg-black/30 px-1 text-[#f4f7ed] desk:px-3 desk:py-0.5 [text-shadow:0_1px_3px_#191711]"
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
        id="stock"
        type="button"
        aria-label="从牌顶摸牌"
        className="relative block size-full -rotate-2 rounded-[9%] border-2 border-[#c1a467] bg-ink shadow-[0_2px_#28253b,0_3px_#ecd2a0,0_4px_#231921,0_6px_#aa915e,0_14px_20px_#160f1499]"
        whileTap={{ scale: 0.97 }}
        disabled={locked || disabled || !table.humanAction() || s.phase !== 'turn'}
        onClick={() => submit({ action: 'draw' })}
      >
        <CardBack className="size-full" />
        <b className="absolute bottom-[6%] left-1/2 w-max -translate-x-1/2 rounded-lg bg-ink px-2 py-0.5 text-gold">
          {left} 张
        </b>
      </motion.button>
    </div>
  );
}
function Discard({ compact }: { compact: boolean }) {
  const { s } = useTable();
  const taken = s.face?.mode === 'reclaim' || (s.face?.mode === 'defuse' && s.phase !== 'defuse');
  const faces = taken ? s.discard.slice(-1).map((c) => c.type) : (s.face?.faces ?? []);
  const speed = useGame(playbackRate);
  const reduced = useReducedMotion();
  const bottom =
    (s.event.mode === 'defuse' || s.event.mode === 'out') && resolvedBottom(s) && tableMotion();
  const stack = s.discard.slice(-faces.length - 3).slice(0, -faces.length);
  return (
    <div className="pile relative flex items-center justify-center" id="centerPlay">
      {!faces.length ? (
        <div className="flex size-full flex-col items-center justify-center gap-1 rounded-[10%] border-2 border-dashed border-gold/40 bg-black/10 text-cream/70">
          <PawPrint className="size-[28%]" />
          出牌区
        </div>
      ) : (
        <>
          <span
            className={clsx(
              'absolute -top-[2.1em] w-max truncate rounded-full bg-ink/70 px-2 text-cream',
              compact ? 'max-w-[max(135%,120px)]' : 'max-w-[135%]',
            )}
          >
            {taken ? '弃牌堆' : s.p[s.face!.who]?.name} · {rules.name(faces.at(-1)!)}
          </span>
          {stack.map((c, i) => (
            <span
              key={c.id}
              aria-hidden
              className="absolute w-full"
              style={{ transform: 'rotate(' + (i % 2 ? 5 : -6) + 'deg)' }}
            >
              <CardView type={c.type} />
            </span>
          ))}
        </>
      )}
      <AnimatePresence initial={false}>
        {faces.map((type, i) => {
          const { angle, dx, scale } = discardPose(i, faces.length);
          const { delay, duration } = flightTime(speed, i);
          const arrival = bottom ? bottomMs + i * 140 : delay + duration;
          const placement = { rotate: angle, x: dx * 100 + '%', scale };
          return (
            <motion.button
              key={s.face!.num + '-' + i}
              className="absolute w-full"
              initial={reduced || taken ? false : { ...placement, opacity: 0 }}
              animate={{ ...placement, opacity: 1 }}
              transition={{
                duration: 0.05,
                delay: reduced ? 0 : Math.max(0, (arrival - 43) / 1000),
              }}
              aria-label={'查看' + rules.name(type)}
              onClick={() => inspect(type)}
            >
              <CardView type={type} />
            </motion.button>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

function TableChoices({ action, placement }: { action: TableAction; placement?: PlacementExit }) {
  switch (action) {
    case 'memory':
    case 'order':
      return <TopCards mode={action} inline />;
    case 'placement':
      return <BombPlacement exit={placement} />;
    case 'reclaim':
      return <ReclaimCards inline />;
    case 'wanted':
      return <WantedCards />;
    case 'reaction':
      return <ReactionDetails />;
    case 'hand':
      return <HandCards inline />;
  }
}

export function Board({ action, placement }: { action?: TableAction; placement?: PlacementExit }) {
  const { s } = useTable();
  const spread = placement ? 'placement' : action && action !== 'out' ? action : undefined;
  const slide = {
    layout: true,
    layoutDependency: spread,
    transition: { duration: 0.2, ease: easeFlight },
  };
  return (
    <section
      id="stage"
      aria-label="牌桌"
      className="relative flex min-h-0 items-center justify-center"
    >
      {!spread && <PublicHands />}
      <div
        className={clsx(
          'flex items-center justify-center gap-[clamp(26px,10vw,115px)] flat:gap-[5vw]',
          spread && 'desk:gap-[clamp(52px,4vw,72px)] desk:[&_.pile]:w-[calc(var(--stock)*.8)] ',
        )}
      >
        <motion.div {...slide}>
          <Stock locked={!!action && action !== 'memory'} />
        </motion.div>
        {spread && (
          <div
            key={placement?.serial ?? s.serial}
            id="tableChoices"
            inert={!!placement}
            className="absolute inset-0 flex min-w-0 items-center justify-center desk:relative desk:inset-auto"
          >
            <TableChoices action={spread} placement={placement} />
          </div>
        )}
        <motion.div {...slide} inert={!!action} className={spread && 'opacity-75'}>
          <Discard compact={!!spread} />
        </motion.div>
      </div>
      {s.phase === 'defuse' && !action && !placement && (
        <div className="defuse-notice absolute bottom-1 rounded-full bg-ink/95 px-3 py-1 text-sm text-gold">
          💥 {s.actor ? s.p[s.actor].name + ' 正在藏炸弹' : '泻火成功 · 把炸弹藏回牌库'}
        </div>
      )}
    </section>
  );
}
