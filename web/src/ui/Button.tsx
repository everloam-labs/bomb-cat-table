import clsx from 'clsx';
import type { ComponentProps } from 'react';
import { cue } from '../services/audio';

const tones = {
  wood: 'wood text-cream',
  gold: 'burnished',
  mint: 'jade',
  danger: 'bg-rose-900 text-white shadow-md',
  plain: 'text-cream bg-ink/70 shadow-lg',
  forest: 'bg-linear-to-b from-[#2d5546] to-[#1a392f] text-cream shadow-md',
};
const sizes = {
  normal: 'min-h-11 rounded-2xl px-3 text-[15px] desk:min-h-12 desk:text-base',
  compact: 'min-h-9 rounded-full px-3 text-[13px] desk:min-h-10 desk:text-[16px]',
  circle: 'size-10 rounded-full desk:size-11',
  hero: 'min-h-[52px] rounded-2xl px-3 text-xl desk:min-h-14',
  custom: '',
};
type Props = ComponentProps<'button'> & {
  tone?: keyof typeof tones;
  size?: keyof typeof sizes;
};
export function Button({ tone = 'wood', size = 'normal', className, onClick, ...props }: Props) {
  return (
    <button
      type="button"
      {...props}
      onClick={(e) => {
        cue('tap');
        onClick?.(e);
      }}
      className={clsx(
        'inline-flex min-w-0 items-center justify-center gap-1.5 border-2 border-ink font-bold transition-[filter,translate] enabled:hover:brightness-110 enabled:active:translate-y-0.5 disabled:opacity-55',
        tones[tone],
        sizes[size],
        className,
      )}
    />
  );
}
export function RoundButton({
  compact = false,
  className,
  ...props
}: ComponentProps<'button'> & { compact?: boolean }) {
  return (
    <Button
      tone="plain"
      size="custom"
      className={clsx(
        'rounded-full border-cream/40',
        compact
          ? 'size-7 phone:size-[clamp(30px,9vw,40px)] desk:size-9 [&>svg]:size-[70%]'
          : 'size-[38px] desk:size-11 flat:size-8',
        className,
      )}
      {...props}
    />
  );
}
