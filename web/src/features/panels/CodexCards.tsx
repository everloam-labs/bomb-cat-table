import * as Popover from '@radix-ui/react-popover';
import clsx from 'clsx';
import { useId, useState } from 'react';
import { useGame } from '../../app/store';
import { meta, rules } from '../../game/core';
import { Button } from '../../ui/Button';
import { CardGrid, CardOption } from '../../ui/CardView';

interface DescriptionProps {
  type: string;
  compact?: boolean;
  collapsible?: boolean;
}
export function CardDescription({ type, compact = false, collapsible }: DescriptionProps) {
  const count = useGame(
    ({ table }) => table && '本局初始 ' + rules.count(type, table.s.n, table.s.legacyDeck) + ' 张',
  );
  const { note, hint } = rules.C[type];
  if (collapsible)
    return (
      <details className="group w-full text-xs leading-snug phone:text-[clamp(12px,3.35vw,15px)] compact:text-[11px] open:pb-1">
        <summary className="cursor-pointer list-none compact:flex compact:min-h-7 compact:leading-tight compact:items-center compact:justify-between compact:gap-1 [&::-webkit-details-marker]:hidden">
          <span className="block text-balance">{hint}</span>
          <span className="flex items-center justify-between gap-1 pt-0.5">
            <span className="text-mint compact:sr-only">{count}</span>
            <span className="shrink-0 whitespace-nowrap text-gold underline underline-offset-2">
              <span className="group-open:hidden">详解</span>
              <span className="hidden group-open:inline">简版</span>
            </span>
          </span>
        </summary>
        <p className="my-2 text-sm">{note}</p>
        <p className="text-gold">“{meta.QUIPS[type]}”</p>
        <p className="text-cream/75">{meta.deckCountSummary(type)}</p>
      </details>
    );
  return (
    <>
      {count && <p className={clsx('text-mint', !compact && 'mt-3 text-center')}>{count}</p>}
      <p className={clsx('text-gold', !compact && 'mt-5 text-center')}>“{meta.QUIPS[type]}”</p>
      <p className={compact ? 'order-first desk:text-base' : 'my-3 text-center'}>{note}</p>
      {!count && <p className="text-center text-xs text-cream/75">{meta.deckCountSummary(type)}</p>}
    </>
  );
}

type Preview = { type: string; anchor: HTMLElement };

function CardTooltip({ preview, id }: { preview: Preview; id: string }) {
  return (
    <Popover.Root open>
      <Popover.Anchor virtualRef={{ current: preview.anchor }} />
      <Popover.Portal>
        {/* Let the pointer pass through the positioning wrapper as well as the text. */}
        <div className="pointer-events-none">
          <Popover.Content
            role="tooltip"
            id={id}
            side="right"
            sideOffset={10}
            collisionPadding={16}
            hideWhenDetached
            onOpenAutoFocus={(event) => event.preventDefault()}
            onCloseAutoFocus={(event) => event.preventDefault()}
            className="z-30 w-80 rounded-2xl border-2 border-gold/80 bg-ink px-4 py-3 text-base leading-relaxed text-balance text-cream shadow-2xl [&>p:first-child]:mt-0"
          >
            <CardDescription type={preview.type} />
            <Popover.Arrow className="fill-gold" width={14} height={8} />
          </Popover.Content>
        </div>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function CodexCards({
  inline = false,
  onInspect,
  reader,
}: {
  inline?: boolean;
  onInspect?: (type: string, pages: string[]) => void;
  reader?: { type?: string; choose: (type: string, pages: string[]) => void; close: () => void };
}) {
  const [preview, setPreview] = useState<Preview>();
  const id = useId();
  const [group, setGroup] = useState(meta.CODEX_GROUPS[0]);
  return (
    <>
      <div
        className={clsx(
          'flex gap-1.5',
          onInspect
            ? 'overflow-x-auto overscroll-contain px-0.5 pt-1 pb-2 [scrollbar-width:thin] desk:flex-wrap'
            : 'mb-2 flex-wrap',
          inline && 'shrink-0 px-4 pt-3 pb-1',
          reader &&
            'sticky top-0 z-10 -mx-3 bg-[#244438] px-3 py-2 shadow-[0_5px_8px_#12251b44] flat:py-1',
        )}
      >
        {meta.CODEX_GROUPS.map((g) => (
          <Button
            key={g.id}
            tone={group.id === g.id ? 'gold' : 'wood'}
            size="compact"
            className={onInspect && 'shrink-0 px-2! text-xs!'}
            onClick={(event) => {
              setPreview(undefined);
              if (reader) {
                event.currentTarget.closest('[data-paper]')?.scrollTo({ top: 0 });
                reader.close();
              }
              setGroup(g);
            }}
            aria-pressed={group.id === g.id}
          >
            {g.label} <small className="opacity-80">{g.types.length}</small>
          </Button>
        ))}
      </div>
      <div
        key={reader ? undefined : group.id}
        data-catalog=""
        className={
          inline
            ? 'min-h-0 overflow-y-auto overscroll-contain px-4 pt-1 pb-5 text-balance [scrollbar-color:var(--color-gold)_transparent] [scrollbar-width:thin]'
            : undefined
        }
      >
        <CardGrid fitColumns={inline} className={onInspect && 'grid-cols-3!'}>
          {group.types.map((type) =>
            reader ? (
              <figure key={type} aria-label={rules.name(type)} className="grid">
                <CardOption
                  type={type}
                  caption={rules.C[type].hint}
                  selected={reader.type === type}
                  onClick={() =>
                    reader.type === type ? reader.close() : reader.choose(type, group.types)
                  }
                />
              </figure>
            ) : (
              <CardOption
                type={type}
                key={type}
                caption={rules.C[type].hint}
                tabIndex={inline ? 0 : undefined}
                aria-describedby={preview?.type === type ? id : undefined}
                onPointerEnter={(event) => {
                  if (inline && event.pointerType === 'mouse')
                    setPreview({ type, anchor: event.currentTarget });
                }}
                onPointerLeave={() => setPreview(undefined)}
                onFocus={(event) => {
                  if (inline && event.currentTarget.matches(':focus-visible'))
                    setPreview({ type, anchor: event.currentTarget });
                }}
                onBlur={() => setPreview(undefined)}
                onClick={onInspect && (() => onInspect(type, group.types))}
              />
            ),
          )}
        </CardGrid>
        {preview && <CardTooltip key={preview.type} preview={preview} id={id} />}
      </div>
    </>
  );
}
