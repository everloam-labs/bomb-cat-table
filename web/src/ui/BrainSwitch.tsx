import { useGame } from '../app/store';
import { toggleBrain } from '../services/bots';

export function BrainSwitch({ id }: { id: string }) {
  const active = useGame((x) => x.available && x.ai);
  const available = useGame((x) => x.available);
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={active}
      disabled={!available}
      onClick={toggleBrain}
      className="wood flex min-h-10 shrink-0 items-center gap-2 rounded-2xl border-2 border-ink px-2 text-[13px] leading-tight disabled:opacity-80 desk:min-h-12 desk:px-3 desk:text-base"
    >
      <span>
        AI 大脑
        <small className="block font-medium desk:text-[14px]">
          {active ? '智能电脑' : '普通电脑'}
        </small>
      </span>
      <span className="flex h-5 w-9 items-center rounded-full bg-ink p-0.5 shadow-inner">
        <span
          className={
            'burnished size-4 rounded-full transition-transform ' +
            (active ? 'translate-x-3.5' : '')
          }
        />
      </span>
    </button>
  );
}
