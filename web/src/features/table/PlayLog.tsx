import clsx from 'clsx';
import { type ReactNode, memo, useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useGame, useTable } from '../../app/store';
import { meta, rules } from '../../game/core';
import { eventLine } from '../../game/presentation';
import type { PlayEvent } from '../../game/types';
import { inspect } from '../../game/selection';

type TokenTone = 'self' | 'player' | 'skill' | 'bomb' | 'defuse' | 'cat';

const tokenClass: Record<TokenTone, string> = {
  self: 'font-bold text-mint',
  player: 'font-bold text-[#efe0c6]',
  skill: 'font-extrabold text-[#ffd84d] [text-shadow:0_1px_3px_black,0_0_10px_#ffce4438]',
  bomb: 'font-extrabold text-[#ff6b57] [text-shadow:0_1px_3px_black,0_0_10px_#ff4c3652]',
  defuse: 'font-extrabold text-[#7eeab4]',
  cat: 'font-bold text-[#fff6e5]',
};

const cardTone = new Map<string, Exclude<TokenTone, 'self' | 'player'>>();
for (const type of rules.keys) {
  const kind = meta.cardKind(type);
  cardTone.set(rules.C[type].name, kind === 'action' ? 'skill' : kind);
}
for (const combo of Object.values(rules.combos)) {
  cardTone.set(combo.name, 'skill');
}

const bombName = rules.C.bomb.name;
const defuseName = rules.C.defuse.name;
const nopeName = rules.C.nope?.name;

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const bareKeywords = [bombName, defuseName, nopeName, '出局了！']
  .filter((word): word is string => Boolean(word))
  .sort((a, b) => b.length - a.length);

function bareTone(word: string): Exclude<TokenTone, 'self' | 'player'> {
  if (word === bombName || word === '出局了！') return 'bomb';
  if (word === defuseName) return 'defuse';
  return 'skill';
}

export function isBombEvent(event: PlayEvent) {
  return event.mode === 'defuse' || event.mode === 'out' || event.mode === 'catomic';
}

function renderToken(key: string, tone: TokenTone, text: string) {
  return (
    <span key={key} data-log-token={tone} className={tokenClass[tone]}>
      {text}
    </span>
  );
}

// Only a roster change should invalidate token colors in old rows.
export function useLogTokens() {
  const players = useGame(useShallow((x) => x.table?.s.p.map((p) => p.name) ?? []));
  return useMemo(() => {
    const names = Array.from(new Set(players.filter(Boolean))).sort((a, b) => b.length - a.length);
    const parts: string[] = ['「[^」]+」'];
    if (bareKeywords.length) parts.push(bareKeywords.map(escapeRegExp).join('|'));
    if (names.length) parts.push('(对|与|从|给了|给)(' + names.map(escapeRegExp).join('|') + ')');
    return { players, matcher: new RegExp(parts.join('|'), 'g') };
  }, [players]);
}

type LineProps = { line: string; who: number; tokens: ReturnType<typeof useLogTokens> };

export function LogLine({ line, who, tokens: { players, matcher } }: LineProps) {
  const actor = players[who] ?? '';
  const hasActorPrefix = Boolean(actor) && line.startsWith(actor);
  const rest = hasActorPrefix ? line.slice(actor.length) : line;
  const selfName = players[0] ?? '你';

  const nodes: ReactNode[] = [];
  if (hasActorPrefix) {
    nodes.push(
      <strong
        key="actor"
        data-log-token={who === 0 ? 'self' : 'player'}
        className={tokenClass[who === 0 ? 'self' : 'player']}
      >
        {actor}
      </strong>,
    );
  }

  let cursor = 0;
  for (const match of rest.matchAll(matcher)) {
    const start = match.index ?? 0;
    if (start > cursor) nodes.push(rest.slice(cursor, start));
    const token = match[0];
    if (token.startsWith('「') && token.endsWith('」')) {
      const tone = cardTone.get(token.slice(1, -1)) ?? 'skill';
      nodes.push(renderToken('q-' + start, tone, token));
    } else if (match[1] && match[2]) {
      nodes.push(match[1]);
      nodes.push(renderToken('p-' + start, match[2] === selfName ? 'self' : 'player', match[2]));
    } else {
      nodes.push(renderToken('k-' + start, bareTone(token), token));
    }
    cursor = start + token.length;
  }
  if (cursor < rest.length) nodes.push(rest.slice(cursor));
  return <>{nodes}</>;
}

// Fresh snapshots replace every event. Keep unchanged rows memoized.
const LogRow = memo(function LogRow({
  turn,
  card,
  bombRow,
  ...line
}: LineProps & { turn: number; card?: string; bombRow: boolean }) {
  const text = <LogLine {...line} />;
  return (
    <li
      title={'第 ' + turn + ' 回合'}
      data-log-tone={bombRow ? 'bomb' : undefined}
      className={clsx(
        bombRow &&
          '-ml-2 rounded-[4px] border-l-[2.5px] border-[#ff6b57] bg-linear-to-r from-[#e03a2a]/22 via-[#e03a2a]/5 to-transparent py-0.5 pl-1.5',
      )}
    >
      {card ? (
        <button
          type="button"
          className="block text-left hover:text-cream"
          onClick={() => inspect(card, 'reference')}
        >
          {text}
        </button>
      ) : (
        text
      )}
    </li>
  );
});

export const PlayLog = memo(function PlayLog() {
  const tokens = useLogTokens();
  const { s } = useTable();
  const incoming = useGame((x) => x.incoming);
  const viewport = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const bottom = useRef(0);
  const followLatest = useCallback(() => {
    const box = viewport.current!;
    const height = box.scrollHeight;
    bottom.current = height - box.clientHeight;
    if (following.current) box.scrollTop = height;
  }, []);

  useLayoutEffect(followLatest, [followLatest, s.serial, incoming]);
  useLayoutEffect(() => {
    const box = viewport.current!;
    const resize = new ResizeObserver(followLatest);
    resize.observe(box);
    resize.observe(box.firstElementChild!);
    return () => resize.disconnect();
  }, [followLatest]);

  return (
    <div
      ref={viewport}
      role="log"
      aria-label="牌谱"
      tabIndex={0}
      onScroll={({ currentTarget: box }) => {
        // WebKit can dispatch a scroll for the old size before the resize observer runs.
        if (box.scrollHeight - box.clientHeight === bottom.current)
          following.current = bottom.current - box.scrollTop <= 2;
      }}
      className="play-log absolute right-2 phone:right-[max(18px,6vw)] row-start-2 row-end-3 touch-pan-y overflow-y-auto overscroll-contain bg-black/35 px-3 text-xs leading-relaxed font-medium wrap-anywhere text-[#fff9ee]/80 focus-visible:-outline-offset-4 desk:right-[1.5vw] desk:row-start-3 desk:row-end-4 desk:text-sm desk:leading-relaxed min-[1200px]:px-5 flat:col-start-2 flat:col-end-3 flat:w-[95%] [scrollbar-width:none] [text-shadow:0_1px_3px_black]"
    >
      <ol className="grid gap-1 desk:gap-1.5">
        {s.log
          .slice()
          .reverse()
          .map((event) => (
            <LogRow
              key={event.num}
              line={eventLine(event, s, incoming)}
              who={event.who}
              tokens={tokens}
              turn={event.turn}
              card={event.faces.at(-1)}
              bombRow={isBombEvent(event)}
            />
          ))}
      </ol>
    </div>
  );
});
