import { useCallback, useLayoutEffect, useRef } from 'react';
import { useGame, useTable } from '../../app/store';
import { eventLine } from '../../game/presentation';
import { inspect } from '../../game/selection';

function message(line: string, name: string, mine: boolean) {
  // System messages and some transfers don't start with the acting player's name.
  if (!line.startsWith(name)) return line;
  return (
    <>
      <strong className={mine ? 'text-mint' : 'text-gold'}>{name}</strong>
      {line.slice(name.length)}
    </>
  );
}

export function PlayLog() {
  const { s } = useTable();
  const incoming = useGame((x) => x.incoming);
  const viewport = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const bottom = useRef(0);
  const followLatest = useCallback(() => {
    const box = viewport.current!;
    bottom.current = box.scrollHeight - box.clientHeight;
    if (following.current) box.scrollTop = box.scrollHeight;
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
      className="play-log absolute right-2 row-start-2 row-end-3 touch-pan-y overflow-y-auto overscroll-contain bg-black/35 px-3 text-xs leading-relaxed font-medium wrap-anywhere text-white focus-visible:-outline-offset-4 desk:right-[1.5vw] desk:row-start-3 desk:row-end-4 desk:text-sm desk:leading-relaxed min-[1200px]:px-5 flat:col-start-2 flat:col-end-3 flat:w-[95%] [scrollbar-width:none] [text-shadow:0_1px_3px_black]"
    >
      <ol className="grid gap-1 desk:gap-1.5">
        {s.log
          .slice()
          .reverse()
          .map((event) => {
            const line = eventLine(event, s, incoming);
            const name = s.p[event.who].name;
            const text = message(line, name, event.who === 0);
            const card = event.faces.at(-1);
            return (
              <li key={event.num} title={'第 ' + event.turn + ' 回合'}>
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
          })}
      </ol>
    </div>
  );
}
