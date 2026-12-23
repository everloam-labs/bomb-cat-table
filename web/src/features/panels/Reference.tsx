import clsx from 'clsx';
import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, BookOpen, Layers, X } from 'lucide-react';
import { back, open, useGame } from '../../app/store';
import { rules } from '../../game/core';
import { Button } from '../../ui/Button';
import type { ReferencePage } from '../lobby/useLobbyReference';

import { useCatalogPaging } from './useCatalogPaging';
import { CardDescription, CodexCards } from './CodexCards';
export function MobileReference({ page }: { page: ReferencePage }) {
  const [type, choose] = useState<string>();
  const paging = useCatalogPaging(type, choose);
  const previous = useGame((x) => x.panels.at(-2)?.kind);
  const codex = page === 'codex';
  const Icon = codex ? Layers : BookOpen;
  const title = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    title.current?.focus({ preventScroll: true });
  }, []);
  return (
    <article
      data-lobby-page={page}
      aria-labelledby="referenceTitle"
      className="relative mx-auto flex h-full max-w-3xl flex-col px-[max(9px,env(safe-area-inset-left))] pr-[max(9px,env(safe-area-inset-right))] pt-[max(10px,env(safe-area-inset-top))] pb-[max(10px,env(safe-area-inset-bottom))]"
    >
      <header className="flex shrink-0 items-center justify-center gap-2 py-3 text-gold [text-shadow:0_2px_4px_#120902] compact:py-1 flat:py-0.5">
        <Icon size={20} aria-hidden />
        <h2
          className="text-xl font-black tracking-wide outline-none"
          ref={title}
          tabIndex={-1}
          id="referenceTitle"
        >
          {codex ? '卡牌图鉴' : '玩法速览'}
        </h2>
        {codex && <span className="text-sm text-cream">全 {rules.keys.length} 张手绘</span>}
      </header>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-gold/45 bg-linear-to-b from-[#244438] to-[#0d2a21]">
        <div
          data-paper=""
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-4 text-sm leading-relaxed [scrollbar-width:thin]"
        >
          {codex ? (
            <CodexCards reader={{ type, choose: paging.inspect, close: () => choose(undefined) }} />
          ) : (
            <div className="p-2 pt-4">
              <RuleBook inline />
            </div>
          )}
        </div>
        {type && (
          <section
            key={type}
            {...paging.bind()}
            aria-live="polite"
            aria-label="卡牌用法"
            className="relative touch-pan-y max-h-[26dvh] overflow-auto overscroll-contain border-t border-gold/35 py-2 pr-11 pl-3 text-sm leading-snug text-cream flat:max-h-[34dvh]"
          >
            <div className="flex items-baseline gap-3">
              <h3 className="text-base font-black text-gold">{rules.name(type)}</h3>
              <span className="text-xs text-cream/75">左右滑动换牌</span>
            </div>
            <CardDescription type={type} compact />
            <Button
              size="circle"
              tone="plain"
              className="absolute top-1 right-1"
              aria-label="收起用法"
              onClick={() => choose(undefined)}
            >
              <X size={18} />
            </Button>
          </section>
        )}

        <footer className="flex shrink-0 justify-center gap-3 border-t border-cream/15 p-2 flat:p-1">
          {!codex && <Button onClick={() => open('codex')}>卡牌图鉴</Button>}
          <Button tone="mint" className="min-w-[44%]" onClick={back}>
            <ArrowLeft size={18} aria-hidden />
            {previous === 'rules' ? '返回玩法' : '返回主页'}
          </Button>
        </footer>
      </div>
    </article>
  );
}

export function RuleBook({ inline = false }: { inline?: boolean }) {
  const heading = inline
    ? 'flex items-center gap-2 text-[20px] font-black text-gold before:h-5 before:w-1 before:rounded-full before:bg-gold'
    : 'text-gold';
  const subsection = clsx(heading, inline && 'mt-1 border-t border-cream/15 pt-3');
  return (
    <div className={clsx('grid gap-3', inline && '[&_strong]:text-mint')}>
      <h3 className={clsx(heading, !inline && 'text-lg')}>活到最后就赢了</h3>
      <p>
        每人起手 {rules.startingHandSize} 张牌，其中一张是「{rules.name('defuse')}
        」。轮到你时可以连续出牌，也可以直接摸牌。摸牌后结束一个回合。
      </p>
      <p>
        摸到「{rules.name('bomb')}」会自动消耗一张「{rules.name('defuse')}
        」，再由你秘密选择放回的位置。没有泻火就会出局。
      </p>
      <h3 className={subsection}>选牌与回应</h3>
      <p>点选手牌再按出牌，或向上甩出。长按、右键或按 I 查看牌面。需要指定目标时，点头像后确认。</p>
      <p>{rules.C.nope.note} 攻击会叠加回合，留意桌上的剩余次数。</p>
      <h3 className={subsection}>明牌</h3>
      <p>
        场上只剩两人时，双方随时可以各自选择明牌。全桌都能看到明牌者的手牌，包括之后拿到的牌，直到本局结束。赢家也可以等到结算时再展示剩余手牌。
      </p>
      <h3 className={subsection}>组合出牌</h3>
      {Object.entries(rules.combos).map(([key, combo]) => (
        <p key={key}>
          <strong>{combo.name}</strong> · {combo.hint}
        </p>
      ))}
      <p>同名牌可凑两张或三张。{rules.C.wild.note} 凑五种需要五个不同的牌名。</p>
    </div>
  );
}
