import * as Popover from '@radix-ui/react-popover';
import { DismissableLayer } from '@radix-ui/react-dismissable-layer';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { useRef, type ReactElement, type ReactNode } from 'react';
import { useLayoutMode } from '../app/desktop';
import { patch, useGame } from '../app/store';

interface Props {
  id: 'faces' | 'voice';
  label: string;
  trigger: ReactElement;
  children: ReactNode;
  className?: string;
}

export function Popup({ id, label, trigger, children, className }: Props) {
  const anchor = useRef<HTMLButtonElement>(null);
  const open = useGame((x) => x.tool?.kind === id);
  const inline = useLayoutMode() !== 'desk';
  const playing = useGame((x) => !!x.table);
  const target = inline && open && document.getElementById(playing ? 'arena' : 'roomAudio');
  const change = (next: boolean) => {
    patch((x) => (next ? { tool: { kind: id } } : x.tool?.kind === id ? { tool: undefined } : x));
  };
  return (
    <Popover.Root open={open} onOpenChange={change}>
      <Popover.Trigger
        asChild
        ref={anchor}
        aria-haspopup={inline ? false : 'dialog'}
        aria-controls={id}
      >
        {trigger}
      </Popover.Trigger>
      {inline ? (
        target &&
        createPortal(
          <DismissableLayer
            id={id}
            aria-label={label}
            role="region"
            data-felt-tool={playing ? '' : undefined}
            className={
              playing
                ? 'felt-tool grid content-center'
                : 'grid max-h-[26dvh] grid-cols-2 gap-2 overflow-y-auto overscroll-contain py-1 text-[13px] [&>button]:min-h-11'
            }
            onDismiss={() => change(false)}
            onEscapeKeyDown={() => anchor.current?.focus({ preventScroll: true })}
            onInteractOutside={(event) => {
              if (event.target instanceof Node && anchor.current?.contains(event.target))
                event.preventDefault();
            }}
          >
            {children}
          </DismissableLayer>,
          target,
        )
      ) : (
        <Popover.Portal>
          <Popover.Content
            side="top"
            align="center"
            sideOffset={8}
            collisionPadding={10}
            id={id}
            aria-label={label}
            className={clsx(
              'z-30 grid max-h-[90dvh] overflow-auto rounded-xl text-cream shadow-xl',
              className,
            )}
          >
            {children}
          </Popover.Content>
        </Popover.Portal>
      )}
    </Popover.Root>
  );
}
export const PopupClose = Popover.Close;
