import { DismissableLayer } from '@radix-ui/react-dismissable-layer';
import * as Popover from '@radix-ui/react-popover';
import clsx from 'clsx';
import { memo, useRef, useState, type RefObject } from 'react';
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
import { useLayoutMode } from '../../app/desktop';
import { patch, useGame, type TableTool } from '../../app/store';
import { rules } from '../../game/core';
import { inspect } from '../../game/selection';
import { Button } from '../../ui/Button';
import { CardView } from '../../ui/CardView';
import { CardDescription, CodexCards } from '../panels/CodexCards';
import { useCatalogPaging } from '../panels/useCatalogPaging';
import { RuleBook } from '../panels/Reference';
import { AudioSettings, ComputerSettings, GameSettings, Takeover } from '../panels/Settings';

function ToolBody({ tool }: { tool: TableTool }) {
  switch (tool) {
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

interface Reader {
  tool: TableTool;
  title: string;
  slim: boolean;
  listMounted: boolean;
  backToList: () => void;
}

function Dropdown({ tool, title, slim, listMounted, backToList }: Reader) {
  const card = useGame((x) => x.tool?.card);
  const paging = useCatalogPaging(tool === 'codex' && listMounted ? card : undefined, inspect);
  const reduced = useReducedMotion();
  const scroll =
    'min-h-0 overflow-y-auto overscroll-contain px-3 py-2 text-sm leading-relaxed focus-visible:-outline-offset-4 desk:px-4 desk:py-3 flat:py-1 compact:py-1 [scrollbar-color:var(--color-gold)_transparent] [scrollbar-width:thin]';
  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: -7 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.14 }}
      className={clsx('flex min-h-0', !slim && 'flex-col')}
    >
      <header
        className={clsx(
          'wood shrink-0 items-center border-ink text-gold',
          slim
            ? 'grid grid-cols-2 place-items-center border-r px-1 compact:px-0 flat:grid-cols-1'
            : 'flex gap-2 border-b px-2 pl-3 flat:hidden',
        )}
      >
        {card && (
          <Button
            size="custom"
            tone="plain"
            className="size-8 rounded-full flat:size-7"
            aria-label={'返回' + title}
            onClick={backToList}
          >
            <ChevronLeft size={18} />
          </Button>
        )}
        <h2
          className={clsx(
            'font-extrabold tracking-wide',
            slim
              ? 'col-span-full row-start-2 max-w-20 truncate text-xs compact:sr-only'
              : 'text-base',
          )}
        >
          {card ? rules.name(card) : title}
        </h2>
        <Popover.Close asChild>
          <Button
            size="custom"
            tone="plain"
            aria-label="收起下拉栏"
            className={clsx(
              'rounded-full border-transparent! bg-transparent! shadow-none! hover:bg-black/20! flat:hidden!',
              slim ? 'size-8' : 'ml-auto size-9 desk:size-10',
            )}
          >
            <X size={18} />
          </Button>
        </Popover.Close>
      </header>
      {listMounted && (
        <div hidden={!!card} tabIndex={0} className={scroll}>
          {tool === 'codex' ? <CodexCards onInspect={paging.inspect} /> : <ToolBody tool={tool} />}
        </div>
      )}
      {card && (
        <div
          key={card}
          {...paging.bind()}
          tabIndex={0}
          className={clsx(
            scroll,
            'flex items-start touch-pan-y desk:touch-auto',
            slim
              ? 'flex-1 gap-2 px-2! py-1! leading-snug flat:gap-1 flat:px-1!'
              : 'gap-3 desk:gap-4',
          )}
        >
          <div
            data-reference-face=""
            className={clsx(
              'shrink-0',
              slim
                ? 'w-8 phone:w-[clamp(32px,4.3dvh,44px)] compact:w-5 flat:w-[min(8dvh,29px)]'
                : 'w-[min(10dvh,94px)]',
            )}
          >
            <CardView type={card} />
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-1.5 flat:gap-1">
            <CardDescription type={card} compact collapsible={slim} />
          </div>
        </div>
      )}
    </motion.div>
  );
}

function ToolPanel({
  tool,
  title,
  nav,
}: {
  tool: TableTool;
  title: string;
  nav: RefObject<HTMLElement | null>;
}) {
  const showingCard = useGame((x) => !!x.tool?.card);
  const reviewing = useGame((x) => x.panels[0]?.kind === 'finish');
  const layout = useLayoutMode();
  const followsSelection = useGame((x) => !!x.tool?.card && x.tool.followsSelection);
  // Keep a catalog and its scroll position mounted through card details and results.
  const [listMounted, setListMounted] = useState(!showingCard);
  const slim = showingCard && layout !== 'desk' && !listMounted && !reviewing;
  const pinned = !reviewing && followsSelection && !listMounted;
  function backToList() {
    setListMounted(true);
    patch({ tool: { kind: 'codex' } });
  }
  const panel = {
    role: 'region',
    id: 'tableDropdown',
    'data-table-dropdown': tool,
    'data-showing-card': showingCard || undefined,
    'data-summary': slim || undefined,
    'aria-label': title,
    onEscapeKeyDown: () =>
      nav.current?.querySelector<HTMLButtonElement>('[aria-expanded=true]')?.focus(),
    onInteractOutside: (event: Event) => {
      // Let the same press play a card or switch tools. Bare felt dismisses the dropdown.
      const target = event.target;
      if (target instanceof Element && target.closest('#arena :is(button, input, nav, #hand)'))
        event.preventDefault();
    },
    className:
      'table-dropdown z-35 flex flex-col overflow-hidden rounded-2xl border border-gold/60 bg-linear-to-b from-[#264b3d] to-[#152920] text-cream shadow-2xl outline-none',
    children: (
      <Dropdown
        tool={tool}
        title={title}
        slim={slim}
        listMounted={listMounted}
        backToList={backToList}
      />
    ),
  };
  if (layout !== 'desk') {
    return (
      <DismissableLayer
        {...panel}
        data-felt-tool={slim ? undefined : ''}
        className={clsx(slim ? 'felt-summary' : 'felt-tool', 'flex flex-col justify-center')}
        onDismiss={() => patch({ tool: undefined })}
      />
    );
  }
  if (pinned) {
    return (
      <div className="table-pinned absolute z-35 will-change-transform">
        <DismissableLayer {...panel} onDismiss={() => patch({ tool: undefined })} />
      </div>
    );
  }
  return (
    <>
      <Popover.Anchor virtualRef={nav} />
      <Popover.Content
        {...panel}
        side="bottom"
        align="end"
        sideOffset={7}
        collisionPadding={10}
        onOpenAutoFocus={(event) => {
          if (!nav.current?.querySelector(':focus-visible')) event.preventDefault();
        }}
      />
    </>
  );
}

export const TableNav = memo(function TableNav() {
  const layout = useLayoutMode();
  const turn = useGame((x) => (layout !== 'desk' ? x.table?.s.turn : undefined));
  const online = useGame((x) => !!x.room);
  const speed = useGame((x) => (x.fast ? 4 : x.speed));
  const tool = useGame((x) => x.tool?.kind);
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
      <nav
        ref={nav}
        aria-label="牌桌设置"
        data-folded={layout !== 'desk' && !current ? '' : undefined}
        className="table-nav absolute z-20 flex items-center rounded-2xl border border-gold/50 bg-ink/95 p-0.5 shadow-lg"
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
            className="h-9 phone:h-[41px] tablet:h-11 w-(--tool-button) flex-col gap-0.5! rounded-xl border-0! bg-transparent! text-xs leading-none shadow-none! hover:bg-white/10! aria-expanded:bg-gold! aria-expanded:text-ink! desk:w-auto desk:flex-row desk:gap-1.5! desk:px-3 desk:text-sm flat:size-8"
          >
            {key === 'game' && turn && !current ? (
              <span className="flex items-center gap-2 px-2 text-sm font-bold whitespace-nowrap text-gold flat:text-xs">
                第 {turn} 回合
                <Icon aria-hidden size={17} />
              </span>
            ) : (
              <>
                <Icon aria-hidden className="size-[17px] desk:size-[18px]" />
                <span className="flat:hidden">{name}</span>
              </>
            )}
            {key === 'speed' && (
              <span className="hidden text-xs opacity-80 desk:inline">{speed}×</span>
            )}
          </Button>
        ))}
      </nav>
      {current && (
        <ToolPanel key={current.key} tool={current.key} title={current.title} nav={nav} />
      )}
    </Popover.Root>
  );
});
