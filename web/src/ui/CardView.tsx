import { Cat, Flame, PawPrint, Scissors, Sparkles, Zap, Shield } from 'lucide-react';
import { memo, type ComponentProps, type CSSProperties, type ReactNode } from 'react';
import clsx from 'clsx';
import { meta, rules } from '../game/core';
import { Artwork } from './Artwork';

function glyph(type: string) {
  const kind = meta.cardKind(type);
  if (kind === 'bomb') return Flame;
  if (kind === 'defuse') return Scissors;
  if (kind === 'cat') return Cat;
  const group = meta.CODEX_GROUPS.find((g) => g.id !== 'all' && g.types.includes(type));
  return group?.id === 'attack'
    ? Zap
    : group?.id === 'control'
      ? Sparkles
      : group?.id === 'core'
        ? Shield
        : PawPrint;
}

interface Props {
  type: string;
  selected?: boolean;
  compact?: boolean;
  indexed?: boolean;
  className?: string;
}
export const CardView = memo(function CardView({
  type,
  selected = false,
  compact = false,
  indexed = false,
  className,
}: Props) {
  const entry = rules.C[type];
  const kind = meta.cardKind(type);
  const stock = meta.CARD_STOCKS[kind];
  const Glyph = glyph(type);
  const ink = kind === 'bomb' ? '#fff8ea' : kind === 'defuse' ? '#173729' : '#2c2223';
  const style = {
    '--hi': stock.stockHi,
    '--paper': stock.faceStock,
    '--low': stock.stockLow,
    '--edge': stock.cutEdge,
    '--glint': stock.laminate,
    '--accent': 'color-mix(in srgb, ' + entry.color + ', ' + ink + ' 44%)',
    color: ink,
  } as CSSProperties;
  return (
    <span
      role="img"
      aria-label={entry.name + '，' + entry.hint}
      className={clsx(
        'paper-face @container relative flex aspect-[.69] w-full flex-col items-center justify-center overflow-hidden rounded-[8%/5.5%] border-2 border-[#251917]',
        className,
      )}
      style={style}
      data-kind={kind}
      data-type={type}
      data-selected={selected}
    >
      {indexed ? (
        <span className="absolute top-[6%] left-[5%] z-10 rounded-[.3em] border border-current/15 bg-(--hi) px-[.13em] py-[.3em] text-[clamp(12px,14cqw,17px)] font-extrabold leading-none tracking-wide shadow-sm [writing-mode:vertical-rl]">
          {entry.name}
        </span>
      ) : (
        <span
          className="absolute inset-x-0 top-[4%] flex h-[17%] items-center justify-center gap-[2cqw] whitespace-nowrap font-black leading-none"
          style={{
            fontSize: compact
              ? '16cqw'
              : entry.name.length >= 5
                ? '14cqw'
                : entry.name.length >= 4
                  ? '16cqw'
                  : '17cqw',
          }}
        >
          {!compact && <Glyph aria-hidden size="1em" strokeWidth={2.4} color="var(--accent)" />}
          {entry.name}
        </span>
      )}
      <Artwork
        name={entry.art}
        className="paper-illustration absolute top-[20%] size-[98cqw] object-contain"
      />
      <span
        aria-hidden
        className="absolute bottom-[5%] flex w-[48%] items-center justify-center gap-[4cqw] text-(--accent) opacity-70"
      >
        <span className="h-px flex-1 bg-linear-to-r from-transparent to-current" />
        <PawPrint size="11cqw" strokeWidth={1.9} />
        <span className="h-px flex-1 bg-linear-to-l from-transparent to-current" />
      </span>
    </span>
  );
});
export function CardGrid({
  children,
  className,
  fitColumns = false,
}: {
  children: ReactNode;
  className?: string;
  fitColumns?: boolean;
}) {
  return (
    <div
      className={clsx(
        'grid items-start gap-x-2 gap-y-3 py-1 desk:gap-x-3 desk:gap-y-5',
        fitColumns
          ? 'grid-cols-[repeat(auto-fill,minmax(102px,1fr))] min-[1100px]:grid-cols-[repeat(auto-fill,minmax(116px,1fr))]'
          : 'grid-cols-3 sm:grid-cols-4 desk:grid-cols-5',
        className,
      )}
    >
      {children}
    </div>
  );
}
export function CardOption({
  type,
  children,
  label,
  onClick,
  selected,
  caption,
  ...props
}: Pick<
  ComponentProps<'figure'>,
  'tabIndex' | 'onPointerEnter' | 'onPointerLeave' | 'onFocus' | 'onBlur' | 'aria-describedby'
> & {
  type: string;
  label?: string;
  onClick?: () => void;
  selected?: boolean;
  caption?: string;
  children?: ReactNode;
}) {
  const Tag = onClick ? 'button' : 'figure';
  return (
    <Tag
      {...props}
      type={onClick ? 'button' : undefined}
      aria-label={label ?? rules.name(type)}
      aria-pressed={onClick ? selected : undefined}
      onClick={onClick}
      className={clsx(
        'flex min-w-0 flex-col items-center gap-1.5 rounded-lg desk:gap-2.5',
        (onClick || props.tabIndex === 0) &&
          'transition-transform hover:brightness-105 desk:motion-safe:hover:-translate-y-1',
      )}
    >
      {children ?? <CardView type={type} selected={selected} />}
      {caption && (
        <span className="text-center text-[11px] leading-[1.25] text-[#d0dfd4] desk:text-[16px] desk:leading-snug">
          {caption}
        </span>
      )}
    </Tag>
  );
}
