import { useRef, useState } from 'react';
import { useDrag } from '@use-gesture/react';
import { useLayoutMode } from '../app/desktop';
import { useGestureGuard } from './useGestureGuard';
import { sizes } from '../game/core';
import { Button } from './Button';

export function Seats({
  value,
  onSelect,
  min = 2,
  id,
}: {
  value: number;
  onSelect: (n: number) => void;
  min?: number;
  id?: string;
}) {
  const row = useRef<HTMLDivElement>(null);
  const [preview, show] = useState<number>();
  const bounds = useRef<DOMRect | undefined>(undefined);
  const { begin, end } = useGestureGuard();
  const compact = useLayoutMode() !== 'desk';
  function reset() {
    end();
    bounds.current = undefined;
    show(undefined);
  }
  useDrag(
    ({ first, last, xy: [x, y], canceled, tap, event }) => {
      if (tap) return;
      if (first) {
        bounds.current = row.current?.getBoundingClientRect();
        begin(reset);
      }
      const box = bounds.current;
      if (!box || canceled || event.type.includes('cancel')) return reset();
      const n = sizes[Math.floor(((x - box.left) * sizes.length) / box.width)];
      const valid = n >= min && y >= box.top - 16 && y <= box.bottom + 16;
      if (!last) return show(valid ? n : undefined);
      reset();
      if (valid && n !== value) onSelect(n);
    },
    {
      target: row,
      enabled: compact,
      axis: 'x',
      filterTaps: true,
      tapsThreshold: 7,
      pointer: { keys: false },
    },
  );
  return (
    <div
      ref={row}
      role="group"
      aria-label="总人数"
      id={id}
      className="grid w-full touch-pan-y grid-cols-7 gap-1"
    >
      {sizes.map((n) => (
        <Button
          key={n}
          size="custom"
          tone={n === (preview ?? value) ? 'gold' : 'wood'}
          className="min-h-[43px] rounded-[10px] text-[13px] aria-pressed:-translate-y-0.5 max-[360px]:text-xs phone:min-h-11 compact:min-h-10 tablet:min-h-12 tablet:text-base desk:min-h-12 desk:text-[17px] flat:min-h-9"
          disabled={n < min}
          aria-pressed={n === value}
          aria-label={n + ' 人局'}
          onClick={() => onSelect(n)}
        >
          {n} 人
        </Button>
      ))}
    </div>
  );
}
