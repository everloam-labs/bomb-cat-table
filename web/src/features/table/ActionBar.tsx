import clsx from 'clsx';
import { useEffect, useState, type ReactNode } from 'react';
import { useLayoutMode } from '../../app/desktop';
import { trading } from '../../game/transfers';
import { useGame } from '../../app/store';
import { Button } from '../../ui/Button';
export function Seconds() {
  const deadline = useGame((x) => x.table?.s.reactionEndsAt);
  const server = useGame((x) => x.table?.s.serverNow);
  const [text, set] = useState('');
  useEffect(() => {
    if (!deadline || !server) return;
    const end = performance.now() + deadline - server;
    let timer: number | undefined;
    const tick = () => {
      const left = Math.max(0, end - performance.now());
      const seconds = Math.ceil(left / 1000);
      set(' · ' + seconds + 's');
      if (seconds) timer = window.setTimeout(tick, Math.ceil(left - (seconds - 1) * 1000));
    };
    tick();
    return () => window.clearTimeout(timer);
  }, [deadline, server]);
  return deadline ? text : null;
}

type Action = {
  label: ReactNode;
  run: () => void;
  id?: string;
  disabled?: boolean;
  quiet?: boolean;
};
interface BarProps {
  guide?: ReactNode;
  primary?: Action;
  tone?: 'mint' | 'gold' | 'danger';
  left?: Action;
  right?: Action;
  hint?: ReactNode;
}
export function ActionBar({ guide, primary, tone = 'gold', left, right, hint }: BarProps) {
  const busy = useGame(
    (x) => trading(x.transfer) || x.waiting || x.paused || (!!x.room && x.link !== 'open'),
  );
  const inline = useLayoutMode() !== 'desk';
  const notice = useGame((x) => (inline ? x.toast : ''));
  const passive = !guide && !primary && !left && !right;
  const empty = passive && hint == null;
  function item(action: Action, main = false) {
    return (
      <Button
        id={action.id}
        disabled={busy || action.disabled}
        size="custom"
        className={clsx(
          main ? 'main-action' : 'alt-action',
          inline &&
            main &&
            (action.quiet || action.disabled) &&
            'border-transparent! bg-none! bg-transparent! px-1! text-sm! text-gold! shadow-none! disabled:opacity-75 flat:text-xs!',
        )}
        tone={main ? tone : 'wood'}
        onClick={action.run}
      >
        {action.label}
      </Button>
    );
  }
  return (
    <>
      <div
        role="group"
        aria-label="牌桌操作"
        aria-hidden={empty}
        id="commands"
        className="flex justify-center gap-1.5"
      >
        {/* Reserve the same responsive height while the opening hand is in flight. */}
        {passive && <span className="main-action" />}
        {guide}
        {left && item(left)}
        {primary && item(primary, true)}
        {right && item(right)}
      </div>
      <div
        id="hintline"
        className="flex w-full items-center justify-center text-center font-semibold text-[#e1ccb2]"
      >
        {notice ? (
          <span role="status" className="line-clamp-2 max-w-full text-gold">
            {notice}
          </span>
        ) : empty ? (
          <span aria-hidden className="h-lh" />
        ) : passive ? (
          <span className="-translate-y-6 flat:-translate-y-4">{hint}</span>
        ) : (
          hint
        )}
      </div>
    </>
  );
}
