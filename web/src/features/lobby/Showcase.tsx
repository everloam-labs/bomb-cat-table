import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { BookOpen, Layers, X } from 'lucide-react';
import clsx from 'clsx';
import { useLayoutEffect, useRef } from 'react';
import { back } from '../../app/store';
import { CardBack } from '../../ui/Artwork';
import { Button } from '../../ui/Button';
import { CodexCards } from '../panels/CodexCards';
import { RuleBook } from '../panels/Reference';
import { Fan } from './Fan';
import { Gather, gatherLayout } from './Gather';
import type { ReferencePage } from './useLobbyReference';

function Reference({ page }: { page: ReferencePage }) {
  const codex = page === 'codex';
  const Icon = codex ? Layers : BookOpen;
  const panel = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (document.querySelector('#lobby nav button:focus-visible')) {
      panel.current?.focus({ preventScroll: true });
    }
  }, []);
  return (
    <section
      ref={panel}
      tabIndex={-1}
      role="dialog"
      aria-labelledby="referenceTitle"
      data-paper=""
      className={clsx(
        'modal-trim pointer-events-auto absolute top-0 right-0 left-[max(-200px,var(--edge))] bottom-[calc(var(--pile)*1.45+22px)] my-auto flex max-h-[min(900px,calc(100%-var(--pile)*1.45-22px))] flex-col overflow-hidden rounded-[22px] border-2 border-ink outline-none!',
        !codex && 'h-fit',
      )}
    >
      <header className="wood flex shrink-0 items-center gap-2.5 border-b-2 border-ink px-4 py-2 text-gold">
        <Icon aria-hidden size={23} />
        <h2 id="referenceTitle" className="text-[22px] font-black tracking-wide">
          {codex ? '卡牌图鉴' : '玩法速览'}
        </h2>
        {codex && (
          <span className="hidden text-[14px] text-cream/85 min-[1100px]:pointer-fine:inline">
            悬停看用法
          </span>
        )}
        <Button size="circle" aria-label="关闭" onClick={back} className="ml-auto">
          <X size={21} />
        </Button>
      </header>
      {codex ? (
        <CodexCards inline />
      ) : (
        <div
          tabIndex={0}
          className="min-h-0 overflow-y-auto overscroll-contain px-6 py-5 text-base leading-relaxed text-[#f4efda] focus-visible:-outline-offset-4"
        >
          <RuleBook inline />
        </div>
      )}
    </section>
  );
}

export function Showcase({ page, mobile }: { page?: ReferencePage; mobile: boolean }) {
  return (
    <div className="pointer-events-none! relative w-full phone:mt-auto phone:flex phone:min-h-[106px] phone:flex-col desk:h-[calc(100dvh-46px)] desk:[--edge:min(0px,623px-50vw)] desk:[--pile:clamp(48px,8dvh,74px)]">
      {mobile ? (
        <div data-lobby-page="fan" className={gatherLayout}>
          <Fan />
        </div>
      ) : (
        <DesktopShowcase page={page} />
      )}
    </div>
  );
}

function DesktopShowcase({ page }: { page?: ReferencePage }) {
  const reduced = useReducedMotion();
  const animate = !reduced;
  const pile = useRef<HTMLButtonElement>(null);
  return (
    <>
      <motion.button
        ref={pile}
        type="button"
        aria-label="展开大厅卡牌"
        aria-hidden={!page}
        disabled={!page}
        onClick={back}
        initial={false}
        animate={{ opacity: page ? 1 : 0 }}
        transition={{ duration: animate ? 0.12 : 0, delay: animate ? (page ? 0.2 : 0.28) : 0 }}
        className="pointer-events-auto absolute bottom-0 left-[calc(var(--edge)+12px)] hidden w-(--pile) rounded-lg drop-shadow-lg enabled:hover:brightness-125 disabled:pointer-events-none desk:block"
      >
        <CardBack className="absolute inset-0 w-full -translate-x-2 -rotate-12 shadow-lg" />
        <CardBack className="absolute inset-0 w-full translate-x-2 rotate-6 shadow-lg" />
        <CardBack className="relative w-full -rotate-3 shadow-lg" />
      </motion.button>
      <AnimatePresence mode="wait" initial={false}>
        <Gather key={page ?? 'fan'} pile={pile} animate={animate} page={page}>
          {page ? <Reference page={page} /> : <Fan />}
        </Gather>
      </AnimatePresence>
    </>
  );
}
