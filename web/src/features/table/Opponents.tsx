import { AttackLine, targetCue, type DragTarget } from './Targeting';
import clsx from 'clsx';
import { SpeechBubble } from '../../ui/SpeechBubble';
import { open, useGame, useTable } from '../../app/store';
import type { Player } from '../../game/types';
import { activeSeat, defusedCount } from '../../game/presentation';
import { rules } from '../../game/core';
import { selected, chooseTarget } from '../../game/selection';
import { Avatar } from '../../ui/Artwork';
import { BombMark } from './BombMark';
import { Sticker } from './Social';

function Opponent({
  seat,
  player,
  targetable,
  cue,
  lock,
  dragging,
}: {
  seat: number;
  player: Player;
  targetable: boolean;
  cue?: ReturnType<typeof targetCue>;
  lock?: number;
  dragging: boolean;
}) {
  const table = useTable(),
    { s } = table;
  const aimed = targetable && lock === seat;
  const speaking = useGame((x) => x.speaking.has((seat + (x.room?.mySeat ?? 0)) % s.n));
  const speech = useGame((x) => x.speech ?? x.table?.s.speech);
  const count = player.h.length;
  const bombed = player.alive ? defusedCount(s, seat) : 0;
  const crowded = s.n >= 6;
  const active = activeSeat(table) === seat && player.alive;
  const eliminated = !player.alive && 'opacity-60 grayscale';
  const badge = !targetable && (player.takeover || player.connected === false || active);
  const align = seat <= s.n / 2 ? 'left' : 'right';
  return (
    <button
      type="button"
      data-seat={seat}
      id={'seat-' + seat}
      disabled={dragging || (!targetable && (!!cue || !player.publicHand))}
      data-focus={
        !cue ? undefined : aimed ? 'locked' : !targetable ? 'off' : lock ? 'other' : 'ready'
      }
      aria-label={
        (targetable ? '选择目标 ' : player.publicHand ? '查看明牌 ' : '') +
        player.name +
        '，' +
        count +
        ' 张牌'
      }
      aria-pressed={targetable ? aimed : undefined}
      onClick={() => (targetable ? chooseTarget(seat) : open('shown'))}
      className={clsx(
        'relative flex min-w-0 flex-col items-center gap-1 text-center text-[#fff5db] [text-shadow:0_1px_4px_black] flat:gap-0',
        !crowded && seat % 2 === 0 && '-translate-y-1.5',
      )}
    >
      <span className="relative inline-flex shrink-0 rounded-[30%]">
        <Avatar
          index={player.avatar ?? seat}
          active={active}
          speaking={speaking}
          className={clsx('seat-avatar', eliminated)}
        />
        {bombed > 0 && <BombMark count={bombed} name={player.name} crowded={crowded} />}
        {aimed && cue && (
          <span
            aria-hidden
            data-target-icon={cue.style}
            className="target-icon absolute grid place-items-center rounded-full"
          >
            <cue.icon className="size-[70%]" strokeWidth={2.6} />
          </span>
        )}
      </span>
      <strong className={clsx('max-w-full truncate leading-tight', eliminated)}>
        {player.name}
      </strong>
      <span className="flex items-center justify-center gap-1 text-[.9em]">
        {player.alive && count > 0 && !player.publicHand && (
          <span aria-hidden className={clsx('flex -space-x-0.5', badge && 'desk:hidden')}>
            {Array.from({ length: Math.min(crowded ? 2 : 4, count) }, (_, i) => (
              <i
                key={i}
                className="h-[1.25em] w-[.82em] rounded-[2px] border border-[#f6b667] bg-[#142c30] shadow-md"
                style={{ transform: 'rotate(' + (i * 10 - 15) + 'deg)' }}
              />
            ))}
          </span>
        )}
        <span
          data-seat-badge={targetable ? '' : undefined}
          className={clsx(
            'rounded-full border border-white/20 bg-[#122e2f] px-1 leading-tight',
            eliminated,
          )}
        >
          {player.publicHand && <span className="text-gold">明 · </span>}
          {player.alive ? count : '出局'}
        </span>
        <Sticker seat={seat} />
        {badge && (
          <span
            data-seat-badge
            className={clsx(
              'absolute top-[104%] rounded-full bg-ink/90 px-1.5 py-0.5 text-[.95em] whitespace-nowrap text-gold',
              'desk:static desk:px-1 desk:py-0 desk:text-[14px] desk:leading-tight',
              eliminated,
              'flat:peer-data-[emote-side]:top-0 flat:peer-data-[emote-side]:px-0.5',
              align === 'left'
                ? 'flat:peer-data-[emote-side]:right-[calc(50%+4dvh+2px)]'
                : 'flat:peer-data-[emote-side]:left-[calc(50%+4dvh+2px)]',
            )}
          >
            {player.takeover
              ? '托管'
              : player.connected === false
                ? '离线'
                : s.phase === 'end'
                  ? '获胜'
                  : s.due > 1
                    ? s.due + ' 回合'
                    : '行动中'}
          </span>
        )}
      </span>
      {!cue && speech?.seat === seat && (
        <SpeechBubble
          key={speech.id ?? speech.text}
          align={seat === 1 ? 'left' : seat === s.n - 1 ? 'right' : undefined}
        >
          {speech.thinking ? '思考中…' : speech.text}
        </SpeechBubble>
      )}
    </button>
  );
}

export function Opponents({ drag }: { drag?: DragTarget }) {
  const table = useTable(),
    { s } = table;
  const choice = useGame((x) => x.choice);
  const kind = choice.targeting ? rules.classify(selected(table, choice.ids)) : drag?.kind;
  const cue = kind ? targetCue(kind) : undefined;
  const lock = choice.targeting ? choice.aim : drag?.seat;
  const card = choice.targeting ? choice.ids.at(-1) : drag?.card;
  const targets = kind ? table.targets(kind) : [];
  const count = s.n - 1;
  return (
    <div
      id="opponents"
      data-aim={cue?.style}
      data-dragging={drag ? '' : undefined}
      className="relative z-10 grid w-full items-start"
      aria-label="对手"
      style={
        {
          gridTemplateColumns: 'repeat(' + count + ',minmax(0,1fr))',
          '--players': count,
          '--aim-color': cue?.color,
        } as React.CSSProperties
      }
    >
      {s.p.slice(1).map((p, i) => (
        <Opponent
          key={i}
          player={p}
          seat={i + 1}
          targetable={targets.includes(i + 1)}
          cue={cue}
          lock={lock}
          dragging={!!drag}
        />
      ))}
      {cue?.style === 'attack' && lock !== undefined && card !== undefined && (
        <AttackLine seat={lock} card={card} />
      )}
    </div>
  );
}
