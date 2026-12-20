import clsx from 'clsx';
import { Ban, Bomb, Scissors } from 'lucide-react';
import { useTable } from '../../app/store';
import type { State } from '../../game/types';
import { Avatar } from '../../ui/Artwork';

const stamps = { save: '泻火', counter: '反制', combo: '巧取', last: '守擂' };

function Stamps({ s }: { s: State }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-1 text-xs desk:gap-2">
      今夜集章 {s.stamps.length}/{Object.keys(stamps).length}
      {Object.entries(stamps).map(([key, label]) => (
        <span
          key={key}
          className={clsx(
            'rounded-lg border px-1.5 py-0.5 desk:px-2 desk:py-1',
            s.stamps.includes(key)
              ? '-rotate-3 border-gold bg-gold/15 text-gold'
              : 'border-cream/25 text-cream/70',
          )}
        >
          {label}
        </span>
      ))}
    </div>
  );
}

function Awards({ s }: { s: State }) {
  function best(key: 'defusedCount' | 'nopeCount') {
    const max = Math.max(...s.p.map((p) => p[key] ?? 0));
    return max
      ? s.p
          .filter((p) => p[key] === max)
          .map((p) => p.name)
          .join('、')
      : '';
  }
  const awards = [
    { title: '拆弹专家', icon: Scissors, names: best('defusedCount') },
    { title: '头号冤种', icon: Bomb, names: s.p[s.dead[0]]?.name },
    { title: '杠精之王', icon: Ban, names: best('nopeCount') },
  ];
  return (
    <dl className="grid gap-1.5 px-1 text-[13px] desk:gap-2 desk:px-3 desk:text-base">
      {awards.map(
        ({ title, icon: Icon, names }) =>
          names && (
            <div key={title} className="flex gap-3 desk:gap-5">
              <dt className="flex shrink-0 items-center gap-1.5 self-start text-gold">
                <Icon aria-hidden className="size-[1em]" />
                {title}
              </dt>
              <dd className="wrap-anywhere">{names}</dd>
            </div>
          ),
      )}
    </dl>
  );
}

export function Standings() {
  const { s } = useTable();
  const seats = [s.winner!, ...s.dead.slice().reverse()];
  const crowded = seats.length >= 6;
  return (
    <div className="grid gap-3 desk:gap-[2dvh]">
      <table
        aria-label="本局排名"
        className={clsx(
          'w-full table-fixed text-center text-sm tabular-nums',
          !crowded && 'desk:text-lg',
        )}
      >
        <thead className="text-xs text-cream/75">
          <tr className="h-7 desk:h-9">
            <th className="w-[15%]">名次</th>
            <th className="pl-2 text-left">玩家</th>
            <th className="w-[16%]">泻火</th>
            <th className="w-[16%]">否决</th>
          </tr>
        </thead>
        <tbody>
          {seats.map((seat, i) => {
            const player = s.p[seat];
            return (
              <tr
                key={seat}
                className={clsx(
                  'border-b border-cream/15',
                  !i
                    ? 'bg-linear-to-r from-transparent via-gold/20 to-transparent text-gold'
                    : !seat && 'text-mint',
                )}
              >
                <td className="font-black italic">#{i + 1}</td>
                <th
                  scope="row"
                  className={clsx(
                    'pl-2 text-left',
                    crowded ? 'py-0.5 desk:py-[.4dvh]' : 'py-1.5 desk:py-[.75dvh] flat:py-1',
                  )}
                >
                  <span className="flex items-center gap-2 desk:gap-3">
                    <Avatar
                      index={player.avatar ?? seat}
                      active={!i}
                      className={
                        crowded
                          ? 'size-6 desk:size-[clamp(24px,3.8dvh,48px)]'
                          : 'size-7 desk:size-[clamp(30px,4.5dvh,52px)] flat:size-6'
                      }
                    />
                    <span className="truncate" title={player.name}>
                      {player.name}
                    </span>
                  </span>
                </th>
                <td>{player.defusedCount ?? 0}</td>
                <td>{player.nopeCount ?? 0}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <Awards s={s} />
      <Stamps s={s} />
    </div>
  );
}
