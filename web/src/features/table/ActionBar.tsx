import { useEffect, useState, type ReactNode } from 'react';
import { useGame } from '../../app/store';
import { Button } from '../../ui/Button';
export function Seconds() {
  const deadline = useGame((x) => x.table?.s.reactionEndsAt);
  const server = useGame((x) => x.table?.s.serverNow);
  const [text, set] = useState('');
  useEffect(() => {
    if (!deadline || !server) return;
    const end = performance.now() + deadline - server;
    const tick = () => set(' · ' + Math.max(0, Math.ceil((end - performance.now()) / 1000)) + 's');
    tick();
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, [deadline, server]);
  return deadline ? text : null;
}

type Action = { label: ReactNode; run: () => void; id?: string; disabled?: boolean };
interface BarProps {
  primary?: Action;
  tone?: 'mint' | 'gold' | 'danger';
  left?: Action;
  right?: Action;
  hint?: ReactNode;
}
export function ActionBar({ primary, tone = 'gold', left, right, hint }: BarProps) {
  const busy = useGame((x) => x.waiting || x.paused || (!!x.room && x.link !== 'open'));
  function item(action: Action, main = false) {
    return (
      <Button
        id={action.id}
        disabled={busy || action.disabled}
        size="custom"
        className={main ? 'main-action' : 'alt-action'}
        tone={main ? tone : 'wood'}
        onClick={action.run}
      >
        {action.label}
      </Button>
    );
  }
  return (
    <>
      <div role="group" aria-label="牌桌操作" id="commands" className="flex justify-center gap-1.5">
        {left && item(left)}
        {primary && item(primary, true)}
        {right && item(right)}
      </div>
      <div
        id="hintline"
        className="flex w-full items-center justify-center text-center font-semibold text-[#e1ccb2]"
      >
        {hint}
      </div>
    </>
  );
}
