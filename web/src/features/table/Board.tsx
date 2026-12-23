import { Info, Layers, PawPrint } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import clsx from 'clsx';
import { discardPose, discardTop, easeFlight, stackAngle } from './cardMotion';
import { useLayoutMode } from '../../app/desktop';
import { RevealNotice, ShownHands } from '../panels/SharedHands';
import { DiscardSpread } from './DiscardSpread';
import { TopCards } from './TopCards';
import { usePeekReturn } from './usePeekReturn';
import { BombPlacement, type PlacementExit } from './BombPlacement';
import { ReclaimCards } from './ReclaimCards';
import { HandCards, ReactionDetails, WantedCards } from './CardChoices';
import { trading } from '../../game/transfers';
import { patch, useGame, playbackRate, useTable, type TableAction } from '../../app/store';
import { remainingBombs, deckCount, flightTime } from '../../game/presentation';
import { rules } from '../../game/core';
import { bottomMs, resolvedBottom, tableMotion } from '../../game/timing';
import { submit } from '../../game/round';
import { inspect } from '../../game/selection';
import { CardBack } from '../../ui/Artwork';
import { Button } from '../../ui/Button';
import { CardView } from '../../ui/CardView';
import { PairSpread } from './PairSpread';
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
function Discard({ compact, expanded }: { compact: boolean; expanded: boolean }) {
  const { s } = useTable();
  const { taken, faces, first, base } = discardTop(s);
  const speed = useGame(playbackRate);
  const count = s.discard.length;
  const top = faces.at(-1);
  const reduced = useReducedMotion();
  const bottom =
    (s.event.mode === 'defuse' || s.event.mode === 'out') && resolvedBottom(s) && tableMotion();
  const stack = s.discard.slice(base, first);
  return (
    <div className="pile relative flex items-center justify-center" id="centerPlay">
      {!top ? (
        <div className="flex size-full flex-col items-center justify-center gap-1 rounded-[10%] compact:text-[10px] compact:whitespace-nowrap border-2 border-dashed border-gold/40 bg-black/10 text-cream/70 phone:gap-2 phone:bg-[#0b271e]/30 phone:shadow-inner phone:[text-shadow:0_1px_2px_black]">
          <PawPrint className="size-[28%]" />
          出牌区
        </div>
      ) : (
        <span
          className={clsx(
            'absolute -top-[2.1em] w-max',
            compact ? 'max-w-[max(135%,120px)]' : 'max-w-[135%] phone:max-w-[min(39vw,150px)]',
          )}
        >
          <Button
            tone="plain"
            size="custom"
            aria-label={'查看' + rules.name(top) + '说明'}
            className="relative flex! max-w-full gap-1! rounded-full border-0! px-1.5 after:absolute after:-inset-y-1 after:inset-x-0 phone:py-0.5 phone:ring-1 phone:ring-gold/25 desk:px-2"
            onClick={() => inspect(top)}
          >
            <span className="truncate">
              {taken ? '弃牌堆' : s.p[s.face!.who]?.name} · {rules.name(top)}
            </span>
            <Info aria-hidden className="size-[.95em] shrink-0 text-gold" />
          </Button>
        </span>
      )}
      <AnimatePresence initial={false}>
        {top && (
          <button
            type="button"
            className="group absolute inset-0 rounded-[8%]"
            aria-label={count ? '展开弃牌堆，共 ' + count + ' 张' : '查看' + rules.name(top)}
            aria-expanded={count ? expanded : undefined}
            onClick={() => (count ? patch({ tool: { kind: 'discard' } }) : inspect(top))}
          >
            {stack.map((c, i) => (
              <span
                key={c.id}
                aria-hidden
                className="absolute inset-0"
                style={{ transform: 'rotate(' + stackAngle(i) + 'deg)' }}
              >
                <CardView type={c.type} />
              </span>
            ))}
            {faces.map((type, i) => {
              const { angle, dx, scale } = discardPose(i, faces.length);
              const { delay, duration } = flightTime(speed, i);
              const arrival = bottom ? bottomMs + i * 140 : delay + duration;
              const placement = { rotate: angle, x: dx * 100 + '%', scale };
              return (
                <motion.span
                  key={s.face!.num + '-' + i}
                  data-discard-face=""
                  className="absolute inset-0"
                  initial={reduced || taken ? false : { ...placement, opacity: 0 }}
                  animate={{ ...placement, opacity: 1 }}
                  transition={{
                    duration: 0.05,
                    delay: reduced ? 0 : Math.max(0, (arrival - 43) / 1000),
                  }}
                >
                  <CardView type={type} />
                  {i === faces.length - 1 && count > 0 && (
                    <b className="absolute bottom-[6%] left-1/2 flex w-max -translate-x-1/2 items-center gap-1 rounded-lg bg-ink px-2 py-0.5 text-gold group-hover:bg-gold group-hover:text-ink">
                      <Layers aria-hidden className="size-[.9em]" />
                      {count} 张
                    </b>
                  )}
                </motion.span>
              );
            })}
          </button>
        )}
      </AnimatePresence>
    </div>
  );
}

function TableChoices({ action, placement }: { action: TableAction; placement?: PlacementExit }) {
  const desk = useLayoutMode() === 'desk';
  switch (action) {
    case 'reveal':
      return (
        <section className="max-h-full overflow-y-auto overscroll-contain px-3 text-sm leading-relaxed">
          <RevealNotice inline />
        </section>
      );
    case 'shown':
      return <ShownHands />;
    case 'memory':
    case 'order':
      return <TopCards mode={action} />;
    case 'placement':
      return <BombPlacement exit={placement} />;
    case 'reclaim':
      return <ReclaimCards inline={desk} />;
    case 'wanted':
      return <WantedCards />;
    case 'reaction':
      return <ReactionDetails />;
    case 'hand':
      return <HandCards />;
  }
}

export function Board({ action, placement }: { action?: TableAction; placement?: PlacementExit }) {
  const { s } = useTable();
  const browsing = useGame((x) => x.tool?.kind === 'discard');
  const taking = useGame((x) => x.transfer?.stealSlot !== undefined);
  const picking = s.phase === 'steal' || taking;
  const peek = usePeekReturn();
  const choice = peek?.inlineWidth ? peek.mode : action;
  const spread = placement ? 'placement' : choice && choice !== 'out' ? choice : undefined;
  // Only the desktop layout moves the piles apart for inline choices.
  const desk = useLayoutMode() === 'desk';
  const slide = {
    layout: desk,
    layoutDependency: spread,
    transition: { duration: 0.2, ease: easeFlight },
  };
  return (
    <section
      id="stage"
      data-decision={spread}
      aria-label="牌桌"
      className="relative flex min-h-0 items-center justify-center"
    >
      {!spread && (picking ? <PairSpread /> : <PublicHands />)}
      <div
        data-piles=""
        className={clsx(
          'flex items-center justify-center gap-[var(--pile-gap,clamp(26px,10vw,115px))] flat:gap-[5vw]',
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
            role="region"
            aria-labelledby="current"
            inert={!!placement}
            className="absolute inset-0 flex min-w-0 items-center justify-center desk:relative desk:inset-auto"
          >
            {peek?.inlineWidth ? (
              <div style={{ width: peek.inlineWidth }} />
            ) : (
              <TableChoices action={spread} placement={placement} />
            )}
          </div>
        )}
        <motion.div {...slide} inert={!!action || !!placement} className={spread && 'opacity-75'}>
          <Discard compact={!!spread} expanded={browsing} />
        </motion.div>
      </div>
      {peek?.flights}
      {!action && !placement && !picking && s.discard.length > 0 && (
        <AnimatePresence>{browsing && <DiscardSpread />}</AnimatePresence>
      )}
      {s.phase === 'defuse' && !action && !placement && (
        <div className="defuse-notice absolute bottom-1 rounded-full bg-ink/95 px-3 py-1 text-sm text-gold">
          💥 {s.actor ? s.p[s.actor].name + ' 正在藏炸弹' : '泻火成功 · 把炸弹藏回牌库'}
        </div>
      )}
    </section>
  );
}
