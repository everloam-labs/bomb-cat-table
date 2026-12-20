import * as Dialog from '@radix-ui/react-dialog';
import { motion } from 'motion/react';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import clsx from 'clsx';
import { Button } from './Button';

interface Props {
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  onClose: () => void;
}
export function Sheet({ title, children, footer, wide = false, onClose }: Props) {
  return (
    <Dialog.Root
      open
      onOpenChange={(value) => {
        if (!value) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-[#0c0e21]/70 backdrop-blur-sm" />
        <Dialog.Content asChild aria-describedby={undefined}>
          <motion.section
            data-sheet=""
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.14 }}
            className={clsx(
              'modal-trim fixed inset-0 z-50 m-auto flex h-fit max-h-[90dvh] w-[calc(100%-24px)] flex-col overflow-hidden rounded-[22px] border-2 border-ink text-cream outline-none! flat:max-h-[94dvh]',
              wide ? 'max-w-[860px] desk:max-w-[960px]' : 'max-w-[470px] desk:max-w-[540px]',
            )}
          >
            <header className="wood flex min-h-14 shrink-0 items-center justify-between gap-2 border-b-2 border-ink px-3 py-2 pl-5 flat:min-h-10 flat:py-1">
              <Dialog.Title className="text-[clamp(16px,5vw,20px)] font-bold tracking-wide desk:text-[23px] text-[#ffe29c]">
                {title}
              </Dialog.Title>
              <Dialog.Close asChild>
                <Button size="circle" className="shrink-0 flat:size-8" aria-label="关闭">
                  <X />
                </Button>
              </Dialog.Close>
            </header>
            <div
              data-paper=""
              className="min-h-0 overflow-y-auto overscroll-contain p-4 text-sm leading-relaxed desk:px-6 desk:py-5 desk:text-base flat:p-3"
            >
              {children}
            </div>
            {footer && (
              <footer className="flex shrink-0 gap-2 px-4 pt-1 pb-4 shadow-[0_-10px_24px_#13241a55] [&>button]:flex-1 flat:py-2">
                {footer}
              </footer>
            )}
          </motion.section>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
