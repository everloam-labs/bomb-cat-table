import { useEffect, type ReactNode, type RefObject } from 'react';
import { ChevronUp, SlidersHorizontal } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useLayoutMode } from '../../app/desktop';
import { patch, read, useGame } from '../../app/store';
import { Button } from '../../ui/Button';

interface Props {
  nav: RefObject<HTMLElement | null>;
  active: boolean;
  children: ReactNode;
}

export function TableToolStrip({ nav, active, children }: Props) {
  const compact = useLayoutMode() !== 'desk';
  const turn = useGame((x) => (compact ? x.table?.s.turn : undefined));
  const menu = useGame((x) => x.tool?.kind === 'menu');
  const expanded = !compact || menu || active;
  const reduced = useReducedMotion();
  const animate = compact && !reduced;
  const transition = { duration: animate ? 0.2 : 0, ease: 'easeOut' } as const;

  // The bare strip has its own Back entry, but never takes the felt from the game.
  useEffect(() => {
    if (!menu) return;
    function close() {
      if (read().tool?.kind === 'menu') patch({ tool: undefined });
    }
    if (!compact) return close();
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      nav.current?.querySelector<HTMLButtonElement>('[data-round-toggle]')?.focus();
      close();
    }
    function outside(event: MouseEvent) {
      if (nav.current && !event.composedPath().includes(nav.current)) close();
    }
    // Dismiss after the table handles the click so it cannot also clear a selection.
    document.addEventListener('click', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('click', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [compact, menu, nav]);

  return (
    <motion.nav
      ref={nav}
      aria-label="牌桌设置"
      layout={animate}
      layoutDependency={expanded}
      transition={transition}
      className="table-nav absolute z-20 flex items-center rounded-2xl border border-gold/50 bg-ink/95 p-0.5 shadow-lg"
    >
      {compact && (
        <Button
          data-round-toggle=""
          tone="plain"
          size="custom"
          aria-expanded={expanded}
          aria-controls="tableTools"
          aria-label={expanded ? '收起牌桌设置' : '第 ' + turn + ' 回合，展开牌桌设置'}
          onClick={() => patch({ tool: expanded ? undefined : { kind: 'menu' } })}
          className="order-last h-9 rounded-xl border-0! bg-transparent! text-gold shadow-none! hover:bg-white/10! aria-expanded:w-9 aria-[expanded=false]:min-w-28 phone:h-[41px] tablet:h-11 flat:h-8 flat:aria-expanded:w-8"
        >
          {expanded ? (
            <ChevronUp size={18} aria-hidden />
          ) : (
            <motion.span
              className="flex items-center gap-2 px-2 text-sm whitespace-nowrap flat:text-xs"
              initial={animate ? { opacity: 0 } : false}
              animate={{ opacity: 1 }}
              transition={transition}
            >
              第 {turn} 回合
              <SlidersHorizontal aria-hidden size={17} />
            </motion.span>
          )}
        </Button>
      )}
      <motion.div
        id="tableTools"
        hidden={!expanded}
        className="flex min-w-0 items-center"
        initial={false}
        animate={{ opacity: expanded ? 1 : 0, y: expanded ? 0 : -5 }}
        transition={transition}
      >
        {children}
      </motion.div>
    </motion.nav>
  );
}
