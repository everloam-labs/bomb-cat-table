import * as Popover from '@radix-ui/react-popover';
import clsx from 'clsx';
import { useId, useState } from 'react';
import { open } from '../../app/store';
import { meta, rules } from '../../game/core';
import { Button } from '../../ui/Button';
import { CardGrid, CardOption } from '../../ui/CardView';

export function CardDescription({ type, compact = false }: { type: string; compact?: boolean }) {
  return (
    <>
      <p className={clsx('text-gold', !compact && 'mt-5 text-center')}>“{meta.QUIPS[type]}”</p>
      <p className={compact ? 'order-first desk:text-base' : 'my-3 text-center'}>
        {rules.C[type].note}
      </p>
      <p className={clsx('text-xs text-cream/75', !compact && 'text-center')}>
        {meta.deckCountSummary(type)}
      </p>
    </>
  );
}

type Preview = { type: string; anchor: HTMLButtonElement };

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
}: {
  inline?: boolean;
  onInspect?: (type: string) => void;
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
        )}
      >
        {meta.CODEX_GROUPS.map((g) => (
          <Button
            key={g.id}
            tone={group.id === g.id ? 'gold' : 'wood'}
            size="compact"
            className={onInspect && 'shrink-0 px-2! text-xs!'}
            onClick={() => {
              setPreview(undefined);
              setGroup(g);
            }}
            aria-pressed={group.id === g.id}
          >
            {g.label} <small className="opacity-80">{g.types.length}</small>
          </Button>
        ))}
      </div>
      <div
        key={group.id}
        data-catalog=""
        className={
          inline
            ? 'min-h-0 overflow-y-auto overscroll-contain px-4 pt-1 pb-5 text-balance [scrollbar-color:var(--color-gold)_transparent] [scrollbar-width:thin]'
            : undefined
        }
      >
        <CardGrid fitColumns={inline} className={onInspect && 'grid-cols-3!'}>
          {group.types.map((type) => (
            <CardOption
              type={type}
              key={type}
              caption={rules.C[type].hint}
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
              onClick={() => {
                setPreview(undefined);
                if (onInspect) onInspect(type);
                else open('detail', { card: type });
              }}
            />
          ))}
        </CardGrid>
        {preview && <CardTooltip key={preview.type} preview={preview} id={id} />}
      </div>
    </>
  );
}
