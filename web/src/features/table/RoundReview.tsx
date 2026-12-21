import * as Tabs from '@radix-ui/react-tabs';
import clsx from 'clsx';
import { ArrowLeft, Bot, Bookmark, ScrollText, Trophy } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { back, patch, useGame } from '../../app/store';
import type { Trace } from '../../game/types';
import { hasTrace, loadTrace } from '../../services/bots';
import { Button } from '../../ui/Button';
import { CardView } from '../../ui/CardView';
import { CardDescription } from '../panels/CodexCards';
import { Standings } from './Standings';
import { HistoryList } from './HistoryList';

function TraceList() {
  const [rows, set] = useState<Trace[] | null>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    void loadTrace(ctrl.signal).then(
      (rows) => {
        if (!ctrl.signal.aborted) set(rows);
      },
      () => {
        if (!ctrl.signal.aborted) set(null);
      },
    );
    return () => ctrl.abort();
  }, [attempt]);
  if (rows === null)
    return (
      <div className="flex flex-col items-center gap-3 py-5">
        <p role="alert">AI 复盘读取失败</p>
        <Button
          size="compact"
          onClick={() => {
            set(undefined);
            retry(attempt + 1);
          }}
        >
          重新读取
        </Button>
      </div>
    );
  if (!rows || !rows.length)
    return (
      <p className="py-8 text-center text-cream/85" role="status">
        {rows ? '本局暂无 AI 决策记录' : '正在读取 AI 复盘…'}
      </p>
    );
  return (
    <ol className="grid gap-3 text-sm">
      {rows.map((line, i) => (
        <li key={i}>
          <h3 className="text-gold">
            {i + 1} · {line.seatName} · {line.personaTitle}
          </h3>
          <p>{line.decision}</p>
          {line.quip && <p>“{line.quip}”</p>}
        </li>
      ))}
    </ol>
  );
}

const tabs = [
  { key: 'finish', label: '本局排名', icon: Trophy, content: Standings },
  { key: 'history', label: '查看牌谱', icon: ScrollText, content: HistoryList },
  { key: 'highlights', label: '我的关键回合', icon: Bookmark, content: HistoryList },
  { key: 'trace', label: 'AI 复盘', icon: Bot, content: TraceList },
] as const;

const scroll =
  'min-h-0 overflow-y-auto overscroll-contain px-1 pb-4 wrap-anywhere [mask-image:linear-gradient(black_calc(100%-14px),transparent)] focus-visible:-outline-offset-4 [scrollbar-color:var(--color-gold)_transparent] [scrollbar-width:thin]';

function CardInfo({ card, label }: { card: string; label: string }) {
  const button = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    button.current?.focus({ preventScroll: true });
  }, []);
  return (
    <>
      <Button ref={button} className="mb-2 shrink-0 self-start" size="compact" onClick={back}>
        <ArrowLeft size={16} aria-hidden />
        {label}
      </Button>
      <div className={scroll} tabIndex={0}>
        <div className="mx-auto w-[min(35vw,21dvh)] flat:float-left flat:mr-3 flat:w-[22dvh]">
          <CardView type={card} />
        </div>
        <CardDescription type={card} />
      </div>
    </>
  );
}

export function RoundReview() {
  const duel = useGame((x) => x.table?.s.n === 2);
  const ai = useGame(hasTrace);
  const visible = tabs.filter((tab) => ai || tab.key !== 'trace');
  const panels = useGame((x) => x.panels);
  const view = visible.find((tab) => tab.key === panels[1]?.kind) ?? tabs[0];
  const card = panels.at(-1)?.card;
  function select(key: string) {
    const tab = visible.find((item) => item.key === key);
    if (!tab) return;
    patch({ panels: tab.key === 'finish' ? [panels[0]] : [panels[0], { kind: tab.key }] });
  }
  return (
    <div
      className={clsx(
        'flex h-full min-h-0 min-w-0 flex-col',
        duel
          ? 'desk:landscape:max-h-[min(45dvh,520px)]'
          : 'desk:landscape:max-h-[min(56dvh,650px)]',
      )}
    >
      <Tabs.Root
        value={view.key}
        onValueChange={select}
        className="flex min-h-0 flex-col"
        hidden={!!card}
      >
        <Tabs.List
          aria-label="本局回顾"
          className={clsx(
            'grid shrink-0 border-b border-gold/40',
            ai ? 'grid-cols-[1fr_1fr_1.5fr_1fr]' : 'grid-cols-[1fr_1fr_1.4fr]',
          )}
        >
          {visible.map(({ key, label, icon: Icon }) => (
            <Tabs.Trigger
              key={key}
              value={key}
              className="flex min-h-10 items-center justify-center gap-1 border-b-[3px] border-transparent text-sm text-cream/80 hover:text-cream data-[state=active]:border-gold data-[state=active]:text-gold focus-visible:-outline-offset-4 desk:min-h-12 desk:gap-2 desk:text-base min-[1100px]:text-lg flat:min-h-9 flat:text-[13px] max-[360px]:text-xs landscape:max-[660px]:text-xs"
            >
              <Icon
                aria-hidden
                className={clsx(
                  'size-[1.1em] max-[366px]:hidden landscape:max-[700px]:hidden',
                  ai && 'max-[1099px]:hidden',
                )}
              />
              {label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        {visible.map(({ key, content: Content }) => (
          <Tabs.Content key={key} value={key} className={scroll}>
            <Content />
          </Tabs.Content>
        ))}
      </Tabs.Root>
      {card && (
        <CardInfo
          card={card}
          label={
            view.key === 'history'
              ? '返回牌谱'
              : view.key === 'highlights'
                ? '返回关键回合'
                : '返回结算'
          }
        />
      )}
    </div>
  );
}
