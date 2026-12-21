import { ChevronRight } from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';
import { open, patch, useGame, useTable } from '../../app/store';
import { rules } from '../../game/core';
import { eventLine } from '../../game/presentation';
import type { PlayEvent } from '../../game/types';
import { Avatar } from '../../ui/Artwork';
import { CardView } from '../../ui/CardView';
import { LogLine, useLogTokens } from './PlayLog';

// Both clients number the viewer as seat zero. An attack is recorded against
// the receiving seat. A stolen card is identified only for the two parties.
function highlights(log: PlayEvent[]) {
  const moments = log.filter((event) => {
    if (event.who !== 0) return event.mode === 'steal' && !!(event.face || event.privateType);
    return [
      'play',
      'attack',
      'defuse',
      'nope',
      'cancel',
      'out',
      'gift',
      'steal',
      'reclaim',
    ].includes(event.mode);
  });
  if (moments.length) return moments;
  const lastDraw = log.find((e) => e.who === 0 && e.mode === 'draw');
  return lastDraw ? [lastDraw] : [];
}

function locate(value: number) {
  patch(({ panels }) => ({ panels: [panels[0], { kind: 'history', value }] }));
}

export function HistoryList() {
  const { s } = useTable();
  const tokens = useLogTokens();
  const panel = useGame((x) => x.panels[1]);
  const personal = panel?.kind === 'highlights';
  const selected = panel?.value;
  const mark = useRef<HTMLLIElement>(null);
  useLayoutEffect(() => {
    if (selected === undefined) return;
    mark.current?.focus({ preventScroll: true });
    mark.current?.scrollIntoView({ block: 'center' });
  }, [selected]);
  const entries = personal ? highlights(s.log) : s.log;
  if (!entries.length)
    return (
      <p role="status" className="py-6 text-center text-cream/80">
        当前牌谱中没有你的关键行动
      </p>
    );
  return (
    <ol className="divide-y divide-cream/15">
      {entries.map((e) => {
        const card = e.faces.at(-1);
        const current = selected === e.num;
        const line = eventLine(e, s);
        return (
          <li
            key={e.num}
            ref={current ? mark : undefined}
            tabIndex={current ? -1 : undefined}
            aria-current={current || undefined}
            className="flex items-center gap-2 py-2 text-sm outline-none aria-current:rounded-lg aria-current:bg-gold/15 aria-current:ring-1 aria-current:ring-gold desk:gap-3"
          >
            {card ? (
              <button
                className="w-9 shrink-0 desk:w-11"
                aria-label={'查看' + rules.name(card)}
                onClick={() => open('detail', { card })}
              >
                <CardView type={card} />
              </button>
            ) : (
              <Avatar index={s.p[e.who]?.avatar ?? e.who} className="size-9 desk:size-11" />
            )}
            <span className="text-[#fff9ee]/85">
              <LogLine line={line} tokens={tokens} who={e.who} />
            </span>
            {personal ? (
              <button
                className="ml-auto flex min-h-10 shrink-0 items-center text-xs text-mint"
                aria-label={'定位第 ' + e.turn + ' 回合，' + line}
                onClick={() => locate(e.num)}
              >
                #{e.turn} · 牌谱
                <ChevronRight size={14} aria-hidden />
              </button>
            ) : (
              <small className="ml-auto shrink-0 text-cream/75">#{e.turn}</small>
            )}
          </li>
        );
      })}
    </ol>
  );
}
