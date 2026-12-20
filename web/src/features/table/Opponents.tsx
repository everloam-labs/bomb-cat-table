import clsx from 'clsx';
import { SpeechBubble } from '../../ui/SpeechBubble';
import { open, useGame, useTable } from '../../app/store';
import type { Player } from '../../game/types';
import { activeSeat } from '../../game/presentation';
import { rules } from '../../game/core';
import { selected, chooseTarget } from '../../game/selection';
import { Avatar } from '../../ui/Artwork';
import { Sticker } from './Social';

function Opponent({
  seat,
  player,
  targetable,
}: {
  seat: number;
  player: Player;
  targetable: boolean;
}) {
  const table = useTable(),
    { s } = table;
  const aimed = useGame((x) => x.choice.aim === seat);
  const speaking = useGame((x) => x.speaking.has((seat + (x.room?.mySeat ?? 0)) % s.n));
  const speech = useGame((x) => x.speech ?? x.table?.s.speech);
  const count = player.h.length;
  const crowded = s.n >= 6;
  const active = activeSeat(table) === seat && player.alive;
  const eliminated = !player.alive && 'opacity-60 grayscale';
  const badge = player.takeover || player.connected === false || active || targetable;
  const align = seat <= s.n / 2 ? 'left' : 'right';
  return (
    <button
      type="button"
      data-seat={seat}
      id={'seat-' + seat}
      disabled={!targetable && !player.publicHand}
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
      <Avatar
        index={player.avatar ?? seat}
        active={active}
        speaking={speaking}
        className={clsx(
          'seat-avatar',
          eliminated,
          targetable && 'ring-2 ring-gold!',
          aimed && 'scale-110 ring-4 ring-mint!',
        )}
      />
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
            {targetable
              ? aimed
                ? '已选'
                : '选 TA'
              : player.takeover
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
      {speech?.seat === seat && (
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

export function Opponents() {
  const table = useTable(),
    { s } = table;
  const choice = useGame((x) => x.choice);
  const kind = choice.targeting ? rules.classify(selected(table, choice.ids)) : null;
  const targets = kind ? table.targets(kind) : [];
  const count = s.n - 1;
  return (
    <div
      id="opponents"
      className="relative z-10 grid w-full items-start"
      aria-label="对手"
      style={
        {
          gridTemplateColumns: 'repeat(' + count + ',minmax(0,1fr))',
          '--players': count,
        } as React.CSSProperties
      }
    >
      {s.p.slice(1).map((p, i) => (
        <Opponent key={i} player={p} seat={i + 1} targetable={targets.includes(i + 1)} />
      ))}
    </div>
  );
}
