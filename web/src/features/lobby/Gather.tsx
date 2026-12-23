import clsx from 'clsx';
import { motion, PresenceContext, usePresence } from 'motion/react';
import {
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { CardView } from '../../ui/CardView';
import { CardBack } from '../../ui/Artwork';
import type { ReferencePage } from './useLobbyReference';

function visibleCards(container: HTMLElement, pile: DOMRect) {
  const viewport = container.querySelector('[data-catalog]')?.getBoundingClientRect();
  const fan = !viewport;
  const cards = container.querySelectorAll<HTMLElement>(fan ? '[data-fan-angle]' : '[data-type]');
  return Array.from(cards).flatMap((card) => {
    const rect = card.getBoundingClientRect();
    const width = fan ? card.offsetWidth * Number(card.dataset.fanScale) : rect.width;
    if (!width || (viewport && (rect.bottom <= viewport.top || rect.top >= viewport.bottom)))
      return [];
    const top = viewport ? Math.max(0, viewport.top - rect.top) : 0;
    const bottom = viewport ? Math.max(0, rect.bottom - viewport.bottom) : 0;
    const clipped = top || bottom;
    return [
      {
        type: fan
          ? card.querySelector<HTMLElement>('[data-type]')?.dataset.type
          : card.dataset.type,
        fan,
        width,
        zIndex: fan ? Number(card.style.zIndex) : 1,
        spread: {
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
          scale: 1,
          rotate: Number(card.dataset.fanAngle ?? 0),
          ...(clipped && { clipPath: `inset(${top}px -10px ${bottom}px -10px)` }),
        },
        stacked: {
          x: pile.left + pile.width / 2,
          y: pile.top + pile.height / 2,
          scale: pile.width / width,
          rotate: -3,
          ...(clipped && { clipPath: 'inset(0px -10px 0px -10px)' }),
        },
      },
    ];
  });
}

interface Props {
  children: ReactNode;
  pile: RefObject<HTMLButtonElement | null>;
  animate: boolean;
  page?: ReferencePage;
}

// Only the visible faces travel outside the scroll clip. Measure again on exit
// so a filtered or scrolled catalog folds from its current positions.
export const gatherLayout =
  'grid w-full min-w-0 items-center phone:min-h-0 phone:flex phone:flex-col desk:absolute desk:inset-0';

export function Gather({ children, pile, animate, page }: Props) {
  const [present, remove] = usePresence();
  const [initial] = useState(useContext(PresenceContext)?.initial === false);
  const container = useRef<HTMLDivElement>(null);
  const [paths, setPaths] = useState<ReturnType<typeof visibleCards>>([]);
  const settle = useCallback(() => {
    setPaths([]);
    remove?.();
  }, [remove]);

  useLayoutEffect(() => {
    if (
      !animate ||
      page === 'rules' ||
      !container.current ||
      document.hidden ||
      (initial && present)
    ) {
      settle();
      return;
    }
    const stack = pile.current?.getBoundingClientRect();
    const next = stack?.width ? visibleCards(container.current, stack) : [];
    if (!next.length) {
      settle();
      return;
    }
    setPaths(next);
    const fallback = window.setTimeout(settle, 550);
    window.addEventListener('resize', settle);
    document.addEventListener('visibilitychange', settle);
    return () => {
      clearTimeout(fallback);
      window.removeEventListener('resize', settle);
      document.removeEventListener('visibilitychange', settle);
    };
  }, [present, initial, animate, page, pile, settle]);

  const interrupt = present && paths.length ? settle : undefined;
  return (
    <>
      <motion.div
        ref={container}
        data-lobby-page={page ?? 'fan'}
        inert={!present}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: animate ? 0.12 : 0 }}
        onPointerDownCapture={interrupt}
        onScrollCapture={interrupt}
        onKeyDownCapture={interrupt}
        className={clsx(
          gatherLayout,
          paths.length && '[&_[data-fan-angle]]:invisible [&_[data-catalog]]:invisible',
        )}
      >
        {children}
      </motion.div>
      {paths.length > 0 && (
        <div aria-hidden className="pointer-events-none fixed inset-0 z-20">
          {paths.map(({ type, fan, width, zIndex, spread, stacked }, i) => (
            <motion.div
              key={String(present) + i}
              data-gather={present ? 'expand' : 'collect'}
              className="absolute top-0 left-0 -translate-1/2"
              style={{ width, zIndex }}
              initial={present ? stacked : spread}
              animate={present ? spread : stacked}
              transition={{
                duration: 0.32,
                delay: (0.12 * (present ? i : paths.length - 1 - i)) / paths.length,
                ease: [0.32, 0, 0.2, 1],
              }}
              onAnimationComplete={i === (present ? paths.length - 1 : 0) ? settle : undefined}
            >
              {type ? <CardView type={type} compact={fan} /> : <CardBack className="w-full" />}
            </motion.div>
          ))}
        </div>
      )}
    </>
  );
}
