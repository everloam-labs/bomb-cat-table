import { PawPrint, History, Menu, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { discardPose } from './cardMotion';
import { open, patch, useGame, useTable } from '../../app/store';
import { remainingBombs, deckCount, eventLine, flightTime } from '../../game/presentation';
import { rules } from '../../game/core';
import { submit } from '../../game/round';
import { inspect } from '../../game/selection';
import { CardBack } from '../../ui/Artwork';
import { CardView } from '../../ui/CardView';
import { RoundButton } from '../../ui/Button';

export function TableNav() {
  const { s } = useTable();
  const incoming = useGame((x) => x.incoming);
  return (
    <nav
      aria-label="牌桌设置"
      className="absolute top-[max(7px,env(safe-area-inset-top))] right-[max(10px,env(safe-area-inset-right))] z-20 flex items-center gap-2"
    >
      <RoundButton id="ticker" aria-label="查看牌局记录" onClick={() => open('history')}>
        <History size={20} />
      </RoundButton>
      <RoundButton id="menu" aria-label="菜单" onClick={() => open('menu')}>
        <Menu size={20} />
      </RoundButton>
      <span role="status" aria-live="polite" className="sr-only">
        {eventLine(s.event, s, incoming)}
      </span>
    </nav>
  );
}

function Stock() {
  const table = useTable(),
    { s } = table;
  const disabled = useGame(
    (x) => x.dealing || x.choice.targeting || x.waiting || (!!x.room && x.link !== 'open'),
  );
  const left = useGame((x) => deckCount(s, x.dealing ? x.dealt : undefined));
  const bombs = remainingBombs(table);
  const risk = left ? Math.round((bombs / left) * 100) : 0;
  return (
    <div className="pile relative">
      <span
        id="risk"
        className="absolute inset-x-0 -top-[2.15em] mx-auto flex w-max items-center gap-1 rounded-full bg-black/30 px-1 text-[#f4f7ed] desk:px-3 desk:py-0.5 [text-shadow:0_1px_3px_#191711]"
      >
        🔥 {bombs}/{left} ·{' '}
        <strong className={risk >= 33 ? 'text-orange-300' : 'text-gold'}>{risk}%</strong>
        <span className="flex items-end gap-0.5">
          {[0, 15, 33].map((v, i) => (
            <i
              key={v}
              className={'w-0.5 rounded bg-mint ' + (risk < v ? 'opacity-20' : '')}
              style={{ height: 6 + i * 3 + 'px' }}
            />
          ))}
        </span>
      </span>
      <motion.button
        id="stock"
        type="button"
        aria-label="从牌顶摸牌"
        className="relative block size-full -rotate-2 rounded-[9%] border-2 border-[#c1a467] bg-ink shadow-[0_2px_#28253b,0_3px_#ecd2a0,0_4px_#231921,0_6px_#aa915e,0_14px_20px_#160f1499]"
        whileTap={{ scale: 0.97 }}
        disabled={disabled || !table.humanAction() || s.phase !== 'turn'}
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
function Discard() {
  const { s } = useTable();
  const faces = s.face?.faces ?? [];
  const speed = useGame((x) => (x.room ? 1 : x.speed));
  const reduced = useReducedMotion();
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
          <span className="absolute -top-[2.1em] w-max max-w-[135%] truncate rounded-full bg-ink/70 px-2 text-cream">
            {s.p[s.face!.who]?.name} · {rules.name(faces.at(-1)!)}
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
          const placement = { rotate: angle, x: dx * 100 + '%', scale };
          return (
            <motion.button
              key={s.face!.num + '-' + i}
              className="absolute w-full"
              initial={reduced ? false : { ...placement, opacity: 0 }}
              animate={{ ...placement, opacity: 1 }}
              transition={{
                duration: 0.05,
                delay: reduced ? 0 : Math.max(0, (delay + duration - 43) / 1000),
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

export function Board() {
  const { s } = useTable();
  const type = useGame((x) => x.inspector);
  return (
    <section
      id="stage"
      aria-label="牌桌"
      className="relative flex min-h-0 items-center justify-center"
    >
      <div className="flex items-center justify-center gap-[clamp(26px,10vw,115px)] flat:gap-[5vw]">
        <Stock />
        <Discard />
      </div>
      {s.phase === 'defuse' && (
        <div className="absolute bottom-1 rounded-full bg-ink/95 px-3 py-1 text-sm text-gold">
          💥 {s.actor ? s.p[s.actor].name + ' 正在藏炸弹' : '泻火成功 · 把炸弹藏回牌库'}
        </div>
      )}
      {type && (
        <aside
          id="cardInspector"
          className="absolute top-1 right-[3vw] hidden max-h-[calc(100%-4px)] w-[23vw] max-w-72 overflow-y-auto rounded-2xl bg-ink/95 p-3 shadow-xl [@media(min-width:1050px)_and_(min-height:600px)]:block"
        >
          <button
            aria-label="关闭牌面说明"
            className="absolute top-2 right-2"
            onClick={() => patch({ inspector: undefined })}
          >
            <X />
          </button>
          <div className="mx-auto w-[min(12vw,12dvh)]">
            <CardView type={type} />
          </div>
          <p className="mt-2 text-sm font-medium leading-snug desk:text-base">
            {rules.C[type].note}
          </p>
        </aside>
      )}
    </section>
  );
}
