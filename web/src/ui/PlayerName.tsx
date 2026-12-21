import type { ReactNode } from 'react';

// Keep the room's disambiguator visible even when an eight-seat layout
// leaves only a few characters for the name. Never derive it from local seats.
export function PlayerName({
  name,
  before,
  after,
}: {
  name: string;
  before?: ReactNode;
  after?: string;
}) {
  const suffix = name.match(/·\d{1,2}$/)?.[0];
  return (
    <span
      title={name}
      className="inline-flex min-w-0 max-w-full items-baseline align-bottom whitespace-pre"
    >
      {before}
      <span className="truncate">{suffix ? name.slice(0, -suffix.length) : name}</span>
      {suffix && (
        <span data-name-suffix="" className="shrink-0 text-gold tabular-nums">
          {suffix}
        </span>
      )}
      {after}
    </span>
  );
}
