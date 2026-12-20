import * as Popover from '@radix-ui/react-popover';
import clsx from 'clsx';
import type { ReactElement, ReactNode } from 'react';

interface Props {
  id?: string;
  label: string;
  trigger: ReactElement;
  children: ReactNode;
  className?: string;
  open?: boolean;
  onOpenChange?: (next: boolean) => void;
}

export function Popup({ id, label, trigger, children, className, open, onOpenChange }: Props) {
  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger asChild>{trigger}</Popover.Trigger>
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
    </Popover.Root>
  );
}
export const PopupClose = Popover.Close;
