import clsx from 'clsx';
import { rules, deckSize } from '../game/core';
import { Avatar } from './Artwork';
import { PlayerName } from './PlayerName';

interface Member {
  name: string;
  seat: number;
  avatar: number;
  isMe?: boolean;
  isHost?: boolean;
}

type Props =
  { variant: 'lobby' | 'preview'; count: number } | { variant: 'room'; players: Member[] };

export function Roster(props: Props) {
  const online = props.variant === 'room';
  const preview = props.variant === 'preview';
  const players: Member[] = online
    ? props.players
    : rules.names.slice(0, props.count).map((name, seat) => ({
        name,
        seat,
        avatar: seat,
        isMe: seat === 0,
      }));
  return (
    <div
      className={clsx(
        'flex flex-wrap justify-center',
        preview ? 'gap-1' : 'gap-1.5',
        props.variant === 'lobby' && 'desk:justify-start',
        props.variant === 'lobby' &&
          players.length > 4 &&
          'phone:[&>span]:pr-0.5 phone:[&>span>span]:hidden',
      )}
      id={props.variant === 'lobby' ? 'lobbyRoster' : undefined}
      aria-hidden={!online}
    >
      {players.map(({ name, seat, avatar, isMe, isHost }) =>
        preview ? (
          <Avatar index={avatar} key={seat} className="size-[min(8vw,40px)]" />
        ) : (
          <span
            key={seat}
            className={clsx(
              'flex items-center gap-1 rounded-full bg-ink pr-2',
              online
                ? 'max-w-36 py-1 pl-1 text-xs'
                : 'border-2 py-0.5 pl-0.5 text-[11px] shadow-md desk:text-xs tablet:text-sm flat:pr-0.5',
              !online && (isMe ? 'border-gold/55 text-gold' : 'border-black/20'),
            )}
          >
            <Avatar
              index={avatar}
              active={isMe}
              className={
                online
                  ? 'size-6'
                  : 'size-5 desk:size-6 tablet:size-7 rounded-full! border-0! ring-0!'
              }
            />
            {online ? (
              <PlayerName name={name} after={isHost && name !== '房主' ? ' · 房主' : ''} />
            ) : (
              <span className="flat:hidden">{name}</span>
            )}
          </span>
        ),
      )}
    </div>
  );
}

export function DealSummary({ count, detailed = false }: { count: number; detailed?: boolean }) {
  return (
    <>
      每席 {rules.startingHandSize} 张 · {detailed && <>牌库 {deckSize(count)} 张 · </>}
      {rules.name('bomb')} {rules.count('bomb', count)} 张
    </>
  );
}
