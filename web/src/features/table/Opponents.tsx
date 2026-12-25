import {
  TargetBadge,
  TargetLine,
  targetCue,
  type DragTarget,
  type PublicTarget,
  type TargetCue,
} from './Targeting';
import clsx from 'clsx';
import { memo } from 'react';
import { useLayoutMode } from '../../app/desktop';
import { SpeechBubble } from '../../ui/SpeechBubble';
import { none, open, useGame, useTable } from '../../app/store';
import type { Player, State } from '../../game/types';
import { activeSeat, defusedCount } from '../../game/presentation';
import { rules } from '../../game/core';
import { selected, chooseTarget } from '../../game/selection';
import { SeatHand, useOpeningRacks } from './SeatHand';
import { Avatar } from '../../ui/Artwork';
import { PlayerName } from '../../ui/PlayerName';
import { BombMark } from './BombMark';
import { NextMark } from './NextMark';
import { Sticker } from './Social';

function badgeFor(player: Player, active: boolean, s: State) {
  if (player.takeover) return '托管';
  if (player.connected === false) return '离线';
  if (!active || !player.alive) return;
  if (s.phase === 'end') return '获胜';
  return s.due > 1 ? s.due + ' 回合' : '行动中';
}

// Pass only public primitives. Fresh snapshots also replace every untouched
// player object, even when a single opponent drew a card.
interface OpponentProps {
  seat: number;
  n: number;
  name: string;
  avatar: number;
  count: number;
  bombed: number;
  alive: boolean;
  shown: boolean;
  active: boolean;
  nextDir?: 1 | -1;
  badge?: string;
  targetable: boolean;
  cue?: TargetCue;
  source: boolean;
  receiving?: TargetCue;
  lock?: number;
  dragging: boolean;
}

// A phone can light up every eligible seat on a single tap. The badge,
// rack, speech and sticker stay still until the aim is actually locked.
const Opponent = memo(function Opponent({ source, dragging, ...content }: OpponentProps) {
  const { seat, n, name, count, shown, targetable, cue, lock, nextDir } = content;
  const crowded = n >= 6;
  const showing = useGame((x) => x.panels.at(-1)?.kind === 'shown');
  const aimed = targetable && lock === seat;
  return (
    <button
      type="button"
      data-seat={seat}
      data-turn-order={nextDir ? (nextDir === 1 ? 'cw' : 'ccw') : undefined}
      data-effect-source={source || undefined}
      id={'seat-' + seat}
      disabled={dragging || (!targetable && (!!cue || !shown || showing))}
      data-focus={
        !cue ? undefined : aimed ? 'locked' : !targetable ? 'off' : lock ? 'other' : 'ready'
      }
      aria-label={
        (targetable ? '选择目标 ' : shown ? '查看明牌 ' : '') + name + '，' + count + ' 张牌'
      }
      aria-pressed={targetable ? aimed : undefined}
      onClick={() => (targetable ? chooseTarget(seat) : open('shown'))}
      className={clsx(
        'relative flex min-w-0 flex-col items-center gap-1 text-center text-[#fff5db] [text-shadow:0_1px_4px_black] flat:gap-0',
        targetable && !cue && '[&_.seat-avatar]:ring-2 [&_.seat-avatar]:ring-mint/80',
        !crowded && seat % 2 === 0 && '-translate-y-1.5',
      )}
    >
      <SeatContent {...content} targetable={targetable && !!cue} />
    </button>
  );
});

const SeatContent = memo(function SeatContent({
  seat,
  n,
  name,
  avatar,
  count,
  bombed,
  alive,
  shown,
  active,
  nextDir,
  badge,
  targetable,
  cue,
  receiving,
  lock,
}: Omit<OpponentProps, 'source' | 'dragging'>) {
  const aimed = targetable && lock === seat;
  const icon = aimed ? cue : receiving;
  const speaking = useGame((x) => x.speaking.has((seat + (x.room?.mySeat ?? 0)) % n));
  const speech = useGame((x) => {
    const current = x.speech ?? x.table?.s.speech;
    return current?.seat === seat ? current : undefined;
  });
  const crowded = n >= 6;
  const eliminated = !alive && 'opacity-60 grayscale';
  const align = seat <= n / 2 ? 'left' : 'right';
  return (
    <>
      <span className="relative inline-flex shrink-0 rounded-[30%]">
        <Avatar
          index={avatar}
          active={active}
          speaking={speaking}
          className={clsx(
            'seat-avatar',
            active && alive && 'phone:shadow-[0_0_12px_#ffbe427a]!',
            nextDir && !active && alive && 'seat-avatar-next',
            eliminated,
          )}
        />
        {nextDir && alive && <NextMark dir={nextDir} crowded={crowded} />}
        {bombed > 0 && <BombMark count={bombed} name={name} crowded={crowded} />}
        {icon && <TargetBadge cue={icon} highlight={!!receiving} />}
      </span>
      <strong className={clsx('flex max-w-[calc(100%_-_6px)] leading-tight', eliminated)}>
        <PlayerName name={name} />
      </strong>
      <span className="flex items-center justify-center gap-[.24em] text-[.9em]">
        <SeatHand seat={seat} count={count} shown={shown} alive={alive} targetable={targetable} />
        <Sticker seat={seat} />
        {!targetable && badge && (
          <span
            data-seat-badge
            className={clsx(
              'absolute top-[104%] rounded-full bg-ink/90 px-1.5 py-0.5 text-[.95em] whitespace-nowrap text-gold',
              'desk:top-full desk:px-1 desk:py-0 desk:text-[14px] desk:leading-tight',
              eliminated,
              'flat:peer-data-[emote-side]:top-0 flat:peer-data-[emote-side]:px-0.5',
              align === 'left'
                ? 'flat:peer-data-[emote-side]:right-[calc(50%+4dvh+2px)]'
                : 'flat:peer-data-[emote-side]:left-[calc(50%+4dvh+2px)]',
            )}
          >
            {badge}
          </span>
        )}
      </span>
      {!cue && speech && (
        <SpeechBubble
          key={speech.id ?? speech.text}
          align={seat === 1 ? 'left' : seat === n - 1 ? 'right' : undefined}
        >
          {speech.thinking ? '思考中…' : speech.text}
        </SpeechBubble>
      )}
    </>
  );
});

export function Opponents({
  drag,
  effect,
  nextSeat,
}: {
  drag?: DragTarget;
  effect?: PublicTarget;
  nextSeat?: number;
}) {
  const table = useTable(),
    { s } = table;
  const compact = useLayoutMode() !== 'desk';
  const choice = useGame((x) => {
    const draft = x.choice;
    if (draft.targeting) return draft;
    if (!compact || x.panels.length || draft.five || !draft.ids.length || s.phase !== 'turn')
      return none;
    const key = rules.classify(selected(table, draft.ids));
    return key && rules.needsTarget(key) ? draft : none;
  });
  const selection =
    choice.ids.length && s.phase === 'turn'
      ? rules.classify(selected(table, choice.ids))
      : undefined;
  const kind = choice.targeting ? selection : drag?.kind;
  const quick = !kind && selection && rules.needsTarget(selection) ? selection : undefined;
  const cue = kind ? targetCue(kind) : undefined;
  const lock = choice.targeting ? choice.aim : drag?.seat;
  const card = choice.targeting ? choice.ids.at(-1) : drag?.card;
  const targets = kind ? table.targets(kind) : quick ? table.targets(quick) : [];
  const racks = useOpeningRacks(s.n);
  const count = s.n - 1;
  const active = activeSeat(table);
  return (
    <div
      ref={racks}
      id="opponents"
      data-aim={cue?.style}
      data-dragging={drag ? '' : undefined}
      className="relative z-10 grid w-full items-start"
      aria-label="对手"
      style={
        {
          gridTemplateColumns: 'repeat(' + count + ',minmax(0,1fr))',
          '--players': count,
          '--aim-color': effect?.cue.color ?? cue?.color,
        } as React.CSSProperties
      }
    >
      {s.p.slice(1).map((p, i) => (
        <Opponent
          key={i}
          n={s.n}
          name={p.name}
          avatar={p.avatar ?? i + 1}
          count={p.h.length}
          bombed={p.alive ? defusedCount(s, i + 1) : 0}
          alive={p.alive}
          active={active === i + 1 && p.alive}
          nextDir={nextSeat === i + 1 && p.alive ? (s.dir as 1 | -1) : undefined}
          shown={!!p.publicHand}
          badge={badgeFor(p, active === i + 1, s)}
          seat={i + 1}
          targetable={targets.includes(i + 1)}
          cue={cue}
          source={effect?.source === i + 1}
          receiving={effect?.seat === i + 1 ? effect.cue : undefined}
          lock={lock}
          dragging={!!drag}
        />
      ))}
      {effect ? (
        <TargetLine key={active} {...effect} />
      ) : (
        lock !== undefined &&
        card !== undefined &&
        targets.includes(lock) && <TargetLine seat={lock} card={card} />
      )}
    </div>
  );
}
