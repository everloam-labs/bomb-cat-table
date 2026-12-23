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
  return (
    <div role="group" aria-label="总人数" id={id} className="grid w-full grid-cols-7 gap-1">
      {sizes.map((n) => (
        <Button
          key={n}
          size="custom"
          tone={n === value ? 'gold' : 'wood'}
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
