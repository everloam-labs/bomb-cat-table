import clsx from 'clsx';
import { RotateCcw, RotateCw } from 'lucide-react';

export function NextMark({
  dir,
  crowded = false,
  self = false,
}: {
  dir: 1 | -1;
  crowded?: boolean;
  self?: boolean;
}) {
  const direction = dir === 1 ? '顺时针' : '逆时针';
  return (
    <span
      data-next-mark=""
      aria-label={direction}
      title={'下一位 · ' + direction}
      className={clsx(
        'next-mark pointer-events-none absolute z-10 inline-flex items-center justify-center select-none',
        crowded && 'next-mark-crowded',
        self && 'next-mark-self',
      )}
    >
      {dir === 1 ? (
        <RotateCw aria-hidden strokeWidth={3} />
      ) : (
        <RotateCcw aria-hidden strokeWidth={3} />
      )}
    </span>
  );
}
