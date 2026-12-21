import { motion } from 'motion/react';
import { useGame } from '../../app/store';
import { trading, type Transfer } from '../../game/transfers';
import type { State } from '../../game/types';
import { CardBack } from '../../ui/Artwork';
import { CardView } from '../../ui/CardView';
import type { Spot } from './cardMotion';
import { rackSpot, swapTiming, visibleCards } from './seatMotion';

const { lift, land, overlap } = swapTiming;

interface Leg {
  source: number;
  target: number;
  count: number;
  start: Spot;
  end: Spot;
}
interface Exchange {
  transfer: Transfer;
  packets: Leg[];
  width: number;
  sending: { slot: Spot; type: string }[];
  receiving: Spot[];
}

// Use the visible portion of a long, scrolled hand. The cards themselves
// start or finish in their measured slots, including their fan angles.
function bundle(slots: Spot[]) {
  if (!slots.length) return;
  const center = (slots[0].x + slots.at(-1)!.x) / 2;
  return {
    x: Math.min(innerWidth * 0.68, Math.max(innerWidth * 0.32, center)),
    y: Math.min(...slots.map((slot) => slot.y)) - slots[0].width * 0.12,
    width: slots[0].width * 0.84,
  };
}

export function exchange(
  transfer: Transfer,
  prev: State,
  before: Map<number, Spot>,
  now: Map<number, Spot>,
  stock: Spot,
): Exchange {
  const { from, to, before: count, donorCount } = transfer;
  const receiving = trading(transfer) ? [...now.values()] : [];
  const sending = trading(transfer)
    ? Array.from(before, ([id, slot]) => ({
        slot,
        type: prev.p[0].h.find((card) => card.id === id)!.type,
      }))
    : [];
  const packets: Leg[] = [];
  function leg(source: number, target: number, count: number) {
    if (!count) return;
    const start = source ? rackSpot(source) : bundle([...before.values()]);
    const end = target ? rackSpot(target) : bundle(receiving);
    if (start && end) packets.push({ source, target, count, start, end });
  }
  if (from !== undefined) {
    leg(from, to, donorCount);
    leg(to, from, count);
  }
  return { packets, sending, receiving, transfer, width: stock.width * 0.49 };
}

// Route side-to-side traffic below both racks. For a vertical exchange the
// two hands pass to opposite sides of the line joining the participants.
function Crossing({ leg, width, duration }: { leg: Leg; width: number; duration: number }) {
  const { start, end, count, source, target } = leg;
  const across = !!source && !!target;
  const side = across ? (start.x < end.x ? 1 : -1) : source ? -1 : 1;
  const dx = across ? 0 : Math.min(width, innerWidth * 0.11) * side;
  const dy = across ? Math.min(width * (side > 0 ? 2.15 : 0.8), innerHeight * 0.24) : 0;
  const size = Math.min(count, visibleCards);
  const timing = {
    delay: duration * (lift - overlap),
    duration: duration * (land - lift + overlap * 2),
  };
  const fade = overlap / (land - lift + overlap * 2);
  return (
    <motion.div
      className="absolute top-0 left-0 aspect-[.69] -translate-1/2"
      style={{ width }}
      initial={{ x: start.x, y: start.y }}
      animate={{ x: end.x, y: end.y }}
      transition={{ ...timing, ease: 'easeInOut' }}
    >
      <motion.div
        data-flight="swap_hand"
        data-from-seat={source}
        data-to-seat={target}
        className="absolute inset-0"
        initial={{ x: 0, y: 0, scale: start.width / width, rotate: 0, opacity: 0 }}
        animate={{
          x: [0, dx, 0],
          y: [0, dy, 0],
          scale: [start.width / width, 1, end.width / width],
          rotate: [0, side * 10, 0],
          opacity: [0, 1, 1, 0],
        }}
        transition={{
          ...timing,
          ease: 'easeInOut',
          opacity: { ...timing, ease: 'linear', times: [0, fade, 1 - fade, 1] },
        }}
      >
        {Array.from({ length: size }, (_, i) => (
          <motion.span
            key={i}
            className="absolute inset-0 origin-bottom"
            initial={{ rotate: 0 }}
            animate={{ rotate: [0, (i - (size - 1) / 2) * 10, 0] }}
            transition={{ ...timing, ease: 'easeInOut' }}
          >
            <CardBack className="w-full ring-1 ring-gold shadow-md" />
          </motion.span>
        ))}
      </motion.div>
    </motion.div>
  );
}

export function SwapFlight({ plan }: { plan: Exchange }) {
  const { sending, receiving, transfer, packets, width } = plan;
  const active = useGame((x) => x.transfer === transfer);
  if (!active) return null;
  const duration = transfer.duration / 1000;
  const out = packets.find((p) => p.source === 0)?.start;
  const into = packets.find((p) => p.target === 0)?.end;
  return (
    <>
      {out &&
        sending.map(({ type, slot }, i) => (
          <motion.div
            key={'old-' + i}
            data-swap-outgoing=""
            className="absolute top-0 left-0 -translate-1/2"
            style={{ width: slot.width }}
            initial={{ x: slot.x, y: slot.y, rotate: slot.angle, scale: 1 }}
            animate={{
              x: out.x,
              y: out.y,
              rotate: 0,
              scale: out.width / slot.width,
              rotateY: [0, 0, 90],
              opacity: [1, 1, 0],
            }}
            transition={{
              duration: duration * lift,
              ease: 'easeInOut',
              rotateY: { duration: duration * lift, ease: 'easeIn', times: [0, 0.65, 1] },
              opacity: { duration: duration * lift, ease: 'linear', times: [0, 0.84, 1] },
            }}
          >
            <CardView type={type} />
          </motion.div>
        ))}
      {packets.map((leg) => (
        <Crossing key={leg.source} leg={leg} duration={duration} width={width} />
      ))}
      {into &&
        receiving.map((slot, i) => (
          <motion.div
            key={'new-' + i}
            data-swap-arriving=""
            className="absolute top-0 left-0 -translate-1/2"
            style={{ width: slot.width }}
            initial={{
              x: into.x,
              y: into.y,
              rotate: 0,
              scale: into.width / slot.width,
              opacity: 0,
            }}
            animate={{ x: slot.x, y: slot.y, rotate: slot.angle, scale: 1, opacity: [0, 1, 1] }}
            transition={{
              delay: duration * (land - overlap),
              duration: duration * (1 - land + overlap),
              ease: 'easeOut',
              opacity: {
                delay: duration * (land - overlap),
                duration: duration * (1 - land + overlap),
                ease: 'linear',
                times: [0, overlap / (1 - land + overlap), 1],
              },
            }}
          >
            <CardBack className="w-full shadow-md" />
          </motion.div>
        ))}
    </>
  );
}
