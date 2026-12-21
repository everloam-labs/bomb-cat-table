import * as Popover from '@radix-ui/react-popover';
import clsx from 'clsx';
import { useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  Gauge,
  Layers,
  PawPrint,
  SlidersHorizontal,
  Volume2,
  X,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { patch, useGame, type TableTool } from '../../app/store';
import { rules } from '../../game/core';
import { inspect } from '../../game/selection';
import { Button } from '../../ui/Button';
import { CardView } from '../../ui/CardView';
import { CardDescription, CodexCards } from '../panels/CodexCards';
import { RuleBook } from '../panels/Reference';
import { AudioSettings, ComputerSettings, GameSettings, Takeover } from '../panels/Settings';

function ToolBody({ tool }: { tool: TableTool }) {
  switch (tool) {
    case 'codex':
      return <CodexCards onInspect={(card) => inspect(card, 'reference')} />;
    case 'rules':
      return <RuleBook />;
    case 'audio':
      return <AudioSettings />;
    case 'speed':
      return <ComputerSettings />;
    case 'takeover':
      return <Takeover />;
    case 'game':
      return <GameSettings />;
  }
}

function Dropdown({ tool, title }: { tool: TableTool; title: string }) {
  const card = useGame((x) => x.tool?.card);
  // A hand click needs only one face. Once opened, keep the list's filter and scroll position.
  const [listMounted, setListMounted] = useState(!card);
  const reduced = useReducedMotion();
  const scroll =
    'min-h-0 overflow-y-auto overscroll-contain px-3 py-2 text-sm leading-relaxed focus-visible:-outline-offset-4 desk:px-4 desk:py-3 flat:py-1 [scrollbar-color:var(--color-gold)_transparent] [scrollbar-width:thin]';
  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: -7 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.14 }}
      className={clsx('flex min-h-0 flex-col', card && 'flat:flex-row')}
    >
      <header
        className={clsx(
          'wood flex shrink-0 items-center gap-2 border-b border-ink px-2 pl-3 text-gold',
          card
            ? 'flat:flex-col flat:justify-center flat:gap-0 flat:border-r flat:border-b-0 flat:px-1'
            : 'flat:hidden',
        )}
      >
        {card && (
          <Button
            size="custom"
            tone="plain"
            className="size-8 rounded-full"
            aria-label={'返回' + title}
            onClick={() => {
              setListMounted(true);
              patch({ tool: { kind: 'codex' } });
            }}
          >
            <ChevronLeft size={18} />
          </Button>
        )}
        <h2 className="text-base font-extrabold tracking-wide flat:max-w-20 flat:truncate flat:text-xs">
          {card ? rules.name(card) : title}
        </h2>
        <Popover.Close asChild>
          <Button
            size="custom"
            tone="plain"
            aria-label="收起下拉栏"
            className="ml-auto size-9 rounded-full border-transparent! bg-transparent! shadow-none! hover:bg-black/20! desk:size-10 flat:hidden!"
          >
            <X size={18} />
          </Button>
        </Popover.Close>
      </header>
      {listMounted && (
        <div hidden={!!card} tabIndex={0} className={scroll}>
          <ToolBody tool={tool} />
        </div>
      )}
      {card && (
        <div
          key={card}
          tabIndex={0}
          className={clsx(
            scroll,
            'flex items-start gap-3 desk:gap-4 flat:flex-1 flat:gap-2 flat:leading-snug',
          )}
        >
          <div className="w-[min(9dvh,76px)] shrink-0 desk:w-[min(10dvh,94px)] flat:w-[min(9dvh,44px)]">
            <CardView type={card} />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5 flat:gap-1">
            <CardDescription type={card} compact />
          </div>
        </div>
      )}
    </motion.div>
  );
}

export function TableNav() {
  const online = useGame((x) => !!x.room);
  const speed = useGame((x) => (x.fast ? 4 : x.speed));
  const tool = useGame((x) => x.tool?.kind);
  const showingCard = useGame((x) => !!x.tool?.card);
  const nav = useRef<HTMLElement>(null);
  const items: { key: TableTool; icon: typeof Layers; name: string; title: string }[] = [
    { key: 'codex', icon: Layers, name: '图鉴', title: '卡牌图鉴' },
    { key: 'rules', icon: BookOpen, name: '规则', title: '玩法规则' },
    { key: 'audio', icon: Volume2, name: '声音', title: '声音设置' },
    online
      ? { key: 'takeover', icon: PawPrint, name: '托管', title: '电脑托管' }
      : { key: 'speed', icon: Gauge, name: '电脑', title: '电脑设置' },
    {
      key: 'game',
      icon: SlidersHorizontal,
      name: online ? '房间' : '牌局',
      title: online ? '房间设置' : '牌局设置',
    },
  ];
  const current = items.find((item) => item.key === tool);
  return (
    <Popover.Root
      open={!!current}
      onOpenChange={(open) => {
        if (!open) patch({ tool: undefined });
      }}
    >
      <Popover.Anchor asChild>
        <nav
          ref={nav}
          aria-label="牌桌设置"
          className="table-nav absolute top-[max(6px,env(safe-area-inset-top))] right-[max(10px,env(safe-area-inset-right))] z-20 flex items-center rounded-2xl border border-gold/50 bg-ink/95 p-0.5 shadow-lg"
        >
          {items.map(({ key, icon: Icon, name, title }) => (
            <Button
              key={key}
              data-tool={key}
              tone="plain"
              size="custom"
              aria-label={title}
              title={title}
              aria-expanded={tool === key}
              aria-controls={tool === key ? 'tableDropdown' : undefined}
              onClick={() => patch({ tool: tool === key ? undefined : { kind: key } })}
              className="h-9 w-(--tool-button) flex-col gap-0.5! rounded-xl border-0! bg-transparent! text-xs leading-none shadow-none! hover:bg-white/10! aria-expanded:bg-gold! aria-expanded:text-ink! desk:w-auto desk:flex-row desk:gap-1.5! desk:px-3 desk:text-sm flat:size-8"
            >
              <Icon aria-hidden className="size-[17px] desk:size-[18px]" />
              <span className="flat:hidden">{name}</span>
              {key === 'speed' && (
                <span className="hidden text-xs opacity-80 desk:inline">{speed}×</span>
              )}
            </Button>
          ))}
        </nav>
      </Popover.Anchor>
      {current && (
        <Popover.Content
          side="bottom"
          align="end"
          sideOffset={7}
          collisionPadding={10}
          role="region"
          id="tableDropdown"
          data-table-dropdown={current.key}
          data-showing-card={showingCard || undefined}
          aria-label={current.title}
          onOpenAutoFocus={(event) => {
            if (!nav.current?.querySelector(':focus-visible')) event.preventDefault();
          }}
          onEscapeKeyDown={() =>
            nav.current?.querySelector<HTMLButtonElement>('[aria-expanded=true]')?.focus()
          }
          onInteractOutside={(event) => {
            // Let the same press play a card or switch tools. Bare felt dismisses the dropdown.
            const target = event.target;
            if (
              target instanceof Element &&
              target.closest('#arena :is(button, input, nav, #hand)')
            )
              event.preventDefault();
          }}
          className="table-dropdown z-35 flex flex-col overflow-hidden rounded-2xl border border-gold/60 bg-linear-to-b from-[#264b3d] to-[#152920] text-cream shadow-2xl outline-none"
        >
          <Dropdown key={current.key} tool={current.key} title={current.title} />
        </Popover.Content>
      )}
    </Popover.Root>
  );
}
