import { useLayoutEffect, useRef, useState, memo, useMemo } from 'react';
import { animate } from 'motion/react';
import { animate as animateBack } from 'motion/mini';
import { useGame } from '../../app/store';
import { motionEnabled } from '../../game/timing';
import type { Transfer } from '../../game/transfers';
import { CardBack } from '../../ui/Artwork';
import { easeFlight } from './cardMotion';
import { miniPose, openingGap, openingMs, rackWidth, swapTiming, visibleCards } from './seatMotion';

const { lift, land, overlap } = swapTiming;
const stack = 'translate(0em,0em) rotate(0deg) scale(1)';
function pose(i: number, count: number) {
  const p = miniPose(i, count);
  return 'translate(' + p.x + 'em,' + p.y + 'em) rotate(' + p.angle + 'deg) scale(1)';
}

// Fly the actual miniature out from the stock. Its final keyframe is the
// exact transform it keeps when resting, including under a moving seat.
function deal(
  row: HTMLElement,
  seat: number,
  n: number,
  target: DOMRect,
  box: DOMRect,
  width: number,
) {
  const count = row.children.length;
  const dx = box.left + box.width / 2 - target.left - target.width / 2;
  const dy = box.top + box.height / 2 - target.top - target.height / 2;
  const unit = target.width / rackWidth;
  if (!unit || !box.width) return;
  const scale = (width / unit) * (n > visibleCards ? 0.72 : 0.94);
  const shift = (x: number, y: number, s: number, angle: number) =>
    'translate(' + x + 'px,' + y + 'px) rotate(' + angle + 'deg) scale(' + s + ')';
  const jobs = Array.from(row.children, (node, i) => {
    // Stagger departures, then land together. One wave updates all counters.
    const lag = (seat * (openingGap - 36)) / n;
    const delay = i * openingGap + lag;
    const flight = animateBack(
      node as HTMLElement,
      {
        transform: [
          shift(dx, dy, scale, -2),
          shift(
            dx * 0.38,
            dy * 0.38 - Math.min(21, Math.abs(dy) * 0.09),
            1 + (scale - 1) * 0.37,
            Math.sign(dx) * -8,
          ),
          pose(i, count),
        ],
        opacity: [0, 1, 1],
      },
      {
        delay: delay / 1000,
        duration: (openingMs - lag) / 1000,
        ease: ['easeOut', easeFlight],
        times: [0, 0.48, 1],
        opacity: { delay: delay / 1000, duration: 0.04, times: [0, 0.8, 1] },
      },
    );
    return () => flight.cancel();
  });
  return () => jobs.forEach((stop) => stop());
}

// Read the shared stock once, then measure every destination before any
// animation writes transform or opacity. A resize cancels the whole deal.
export function useOpeningRacks(players: number) {
  const seats = useRef<HTMLDivElement>(null);
  const dealing = useGame((x) => x.dealing);
  useLayoutEffect(() => {
    const stock = document.getElementById('stock');
    if (!dealing || !seats.current || !stock) return;
    const box = stock.getBoundingClientRect();
    const width = stock.offsetWidth;
    const rows = Array.from(seats.current.querySelectorAll<HTMLElement>('[data-rack]'), (row) => ({
      row,
      seat: Number(row.dataset.rack),
      target: row.getBoundingClientRect(),
    }));
    const jobs = rows.map(({ row, seat, target }) => deal(row, seat, players, target, box, width));
    return () => jobs.forEach((stop) => stop?.());
  }, [dealing, players]);
  return seats;
}

function receive(row: HTMLElement, prior: number, count: number, transfer: Transfer) {
  const full = count > visibleCards;
  const swap = transfer.swap;
  const travel = transfer.duration / 1000;
  const unfold = swap ? travel * land : travel;
  const duration = transfer.settledAt / 1000;
  const controls = Array.from(row.children, (node, i) => {
    const el = node as HTMLElement;
    const from = pose(i, prior),
      to = pose(i, count);
    if (swap || full) {
      const t = unfold / duration;
      const gather = swap ? lift : Math.max(0.1, t - 0.22);
      const transform = [from, stack, stack, to];
      const opacity = [
        Number(i < prior),
        Number(i < prior),
        0,
        0,
        Number(i < count),
        Number(i < count),
      ];
      return animate(el, swap ? { transform, opacity } : { transform }, {
        duration,
        times: [0, gather, t, 1],
        // Per-segment easing leaves contact times on the shared clock.
        ease: ['easeInOut', 'linear', easeFlight],
        opacity: {
          duration,
          ease: 'linear',
          times: [0, lift - overlap, lift, land - overlap, land, 1],
        },
      });
    }
    if (i >= prior)
      return animate(el, { opacity: [0, 0, 1] }, { duration, ease: 'linear', times: [0, 0.96, 1] });
    return animate(el, { transform: [from, to] }, { duration: duration * 0.75, ease: easeFlight });
  });
  return () => controls.forEach((c) => c.cancel());
}

interface Props {
  seat: number;
  count: number;
  shown: boolean;
  alive: boolean;
  targetable: boolean;
}
export const SeatHand = memo(function SeatHand({ seat, count, shown, alive, targetable }: Props) {
  const row = useRef<HTMLSpanElement>(null);
  const previous = useRef(count);
  const dealing = useGame((x) => x.dealing);
  const handoff = useGame((x) =>
    x.transfer?.to === seat || (x.transfer?.swap && x.transfer.from === seat)
      ? x.transfer
      : undefined,
  );
  const prior = handoff?.to === seat ? handoff.before : handoff?.donorCount;
  const [landed, setLanded] = useState<Transfer>();
  const dealt = useGame((x) => x.dealt);
  const waiting = handoff && landed !== handoff;
  const amount = dealing ? dealt : waiting ? prior : count;
  const cards = Math.min(visibleCards, Math.max(count, handoff?.swap ? (prior ?? 0) : 0));
  // During the deal, only the number next to the moving fan changes.
  const backs = useMemo(
    () =>
      Array.from({ length: cards }, (_, i) => (
        <span
          key={i}
          data-mini={i}
          className="absolute top-1/2 left-1/2 block w-[1em] -translate-1/2"
          style={{ transform: pose(i, count), opacity: dealing || i >= count ? 0 : 1 }}
        >
          <CardBack className="block w-full ring-[.035em] ring-gold" />
        </span>
      )),
    [cards, count, dealing],
  );
  useLayoutEffect(() => {
    const last = previous.current;
    previous.current = count;
    if (!row.current || !alive) return;
    if (dealing) return;
    if (!handoff || prior === undefined) {
      if (count >= last || count >= visibleCards || !motionEnabled()) return;
      const close = Array.from(row.current.children, (el, i) =>
        animate(
          el as HTMLElement,
          { transform: [pose(i, last), pose(i, count)] },
          { duration: 0.19, ease: easeFlight },
        ),
      );
      return () => close.forEach((m) => m.cancel());
    }
    const stop = receive(row.current, prior, count, handoff);
    const timer = window.setTimeout(
      () => setLanded(handoff),
      handoff.duration * (handoff.swap ? land : 1),
    );
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [dealing, count, alive, handoff, prior]);
  return (
    <>
      {alive && (
        <span
          id={'rack-' + seat}
          ref={row}
          data-rack={seat}
          data-receiving={waiting ? '' : undefined}
          aria-hidden
          className="seat-hand relative block shrink-0"
          style={{ width: rackWidth + 'em' }}
        >
          {backs}
        </span>
      )}
      <span
        data-seat-count={amount}
        data-seat-badge={targetable ? '' : undefined}
        className="min-w-[1.65em] rounded-full border border-white/20 bg-[#122e2f] px-0.5 leading-tight tabular-nums"
      >
        {shown && <span className="text-gold">明 · </span>}
        {alive ? amount : '出局'}
      </span>
    </>
  );
});
