import * as Tabs from '@radix-ui/react-tabs';
import clsx from 'clsx';
import { ArrowLeft, Bot, ScrollText, Trophy } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { back, open, patch, useGame, useTable } from '../../app/store';
import { rules } from '../../game/core';
import { eventLine } from '../../game/presentation';
import type { Trace } from '../../game/types';
import { loadTrace } from '../../services/bots';
import { Avatar } from '../../ui/Artwork';
import { Button } from '../../ui/Button';
import { CardView } from '../../ui/CardView';
import { CardDescription } from '../panels/CodexCards';
import { LogLine } from './PlayLog';
import { Standings } from './Standings';

function HistoryList() {
  const { s } = useTable();
  return (
    <ol className="divide-y divide-cream/15">
      {s.log.map((e) => {
        const card = e.faces.at(-1);
        return (
          <li key={e.num} className="flex items-center gap-2 py-2 text-sm desk:gap-3">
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
              <LogLine line={eventLine(e, s)} state={s} who={e.who} />
            </span>
            <small className="ml-auto text-cream/75">#{e.turn}</small>
          </li>
        );
      })}
    </ol>
  );
}

function TraceList() {
  const [rows, set] = useState<Trace[]>();
  useEffect(() => {
    const ctrl = new AbortController();
    void loadTrace(ctrl.signal).then((rows) => {
      if (!ctrl.signal.aborted) set(rows);
    });
    return () => ctrl.abort();
  }, []);
  if (!rows || !rows.length)
    return (
      <p className="py-8 text-center text-cream/85" role="status">
        {rows ? '本局没有可用的 AI 复盘。' : '正在读取…'}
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
  const panels = useGame((x) => x.panels);
  const view = tabs.find((tab) => tab.key === panels[1]?.kind) ?? tabs[0];
  const card = panels.at(-1)?.card;
  function select(key: string) {
    const tab = tabs.find((item) => item.key === key);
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
          className="grid shrink-0 grid-cols-3 border-b border-gold/40"
        >
          {tabs.map(({ key, label, icon: Icon }) => (
            <Tabs.Trigger
              key={key}
              value={key}
              className="flex min-h-10 items-center justify-center gap-1 border-b-[3px] border-transparent text-sm text-cream/80 hover:text-cream data-[state=active]:border-gold data-[state=active]:text-gold focus-visible:-outline-offset-4 desk:min-h-12 desk:gap-2 desk:text-base min-[1100px]:text-lg flat:min-h-9 flat:text-[13px]"
            >
              <Icon
                aria-hidden
                className="size-[1.1em] max-[366px]:hidden landscape:max-[700px]:hidden"
              />
              {label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        {tabs.map(({ key, content: Content }) => (
          <Tabs.Content key={key} value={key} className={scroll}>
            <Content />
          </Tabs.Content>
        ))}
      </Tabs.Root>
      {card && <CardInfo card={card} label={view.key === 'history' ? '返回牌谱' : '返回结算'} />}
    </div>
  );
}
