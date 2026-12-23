import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import { usePairGesture } from './usePairGesture';
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type MotionValue,
} from 'motion/react';
import clsx from 'clsx';
import { Check } from 'lucide-react';
import { useGame, useTable } from '../../app/store';
import { rules } from '../../game/core';
import { stageSteal } from '../../game/selection';
import { stealMs } from '../../game/timing';
import { CardLift, useCardPreview } from '../../ui/CardLift';
import type { Card } from '../../game/types';
import { CardView } from '../../ui/CardView';
import { Packet } from './DeckEffects';
import { handSpots } from './handSpots';
import { rackSpot } from './seatMotion';
import { clamp, spreadTransform, type SpreadPose, type SpreadSize } from './spreadMotion';

interface Fan {
  donor: number;
  count: number;
  slot?: number | null;
  ownerCards?: Card[];
  interactive: boolean;
  closing: boolean;
}

interface FanSize extends SpreadSize {
  homes?: Map<number, SpreadPose>;
  left?: number;
}

interface Slot extends Fan {
  index: number;
  size: MotionValue<FanSize>;
  sweep: MotionValue<number>;
  pull: MotionValue<number>;
  preview: ReturnType<typeof useCardPreview>;
}

function PairCard({
  index,
  count,
  slot,
  ownerCards,
  interactive,
  closing,
  size,
  sweep,
  pull,
  preview,
}: Slot) {
  const chosen = slot === index;
  const card = ownerCards?.[index];
  const transform = useTransform(() => {
    const span = size.get();
    const offset = count > 1 ? (span.travel * index) / (count - 1) : 0;
    const home = card && span.homes?.get(card.id);
    const pose = spreadTransform(span, offset, sweep.get(), 0, home);
    return chosen && pull.get() ? 'translateY(' + pull.get() + 'px) ' + pose : pose;
  });
  const opacity = useTransform(() => (card ? Number(!!size.get().homes) : clamp(sweep.get() * 8)));
  const hovered = interactive && preview.active === index;
  return (
    <motion.button
      type="button"
      data-pair-slot={index}
      data-owner-id={card?.id}
      aria-label={'第 ' + (index + 1) + ' 张' + (card ? '，' + rules.name(card.type) : '')}
      aria-pressed={chosen}
      disabled={!interactive}
      {...(interactive && preview.bind(index))}
      onClick={() => stageSteal(index)}
      className={clsx(
        'group absolute top-0 left-0 w-(--slot) touch-none rounded-[9%] focus-visible:outline-none',
        chosen && 'pointer-events-none z-10',
        closing && chosen && 'invisible',
      )}
      style={{ transform, opacity }}
    >
      <CardLift
        pose={{ x: 0, y: chosen ? '-22%' : hovered ? '-7%' : '0%', rotate: 0, scale: 1 }}
        className={clsx(
          'relative shadow-xl',
          chosen && 'pointer-events-auto! ring-3 ring-gold shadow-[0_0_22px_#ffc14099]',
        )}
      >
        {card ? (
          <CardView type={card.type} indexed={!chosen && count > 5 && index < count - 1} />
        ) : (
          <Packet />
        )}
        {chosen && !closing && (
          <span className="absolute bottom-0 left-1/2 grid w-[24%] aspect-square -translate-x-1/2 translate-y-1/3 place-items-center rounded-full border-2 border-ink bg-gold text-ink shadow-md">
            <Check aria-hidden size="74%" strokeWidth={4} />
          </span>
        )}
      </CardLift>
    </motion.button>
  );
}

function PairFan(props: Fan) {
  const { donor, closing, interactive, count } = props;
  const { s } = useTable();
  // Give face-up titles room on narrow screens. Long hands switch to the
  // indexed faces rather than shrinking the cards indefinitely.
  const span = 1 + (donor ? 0.84 : 0.96) * (count - 1);
  const row = useRef<HTMLDivElement>(null);
  const preview = useCardPreview();
  const reduced = !!useReducedMotion();
  const size = useMotionValue<FanSize>({
    compact: true,
    width: 1,
    travel: 0,
    start: 0,
    stockY: 0,
    scale: 1,
  });
  const sweep = useMotionValue(reduced ? 1 : 0);

  useLayoutEffect(() => {
    const el = row.current!;
    const measure = () => {
      const box = el.getBoundingClientRect();
      const width = parseFloat(getComputedStyle(el.firstElementChild!).width);
      const from = donor ? rackSpot(donor) : undefined;
      const homes = donor ? undefined : new Map(size.get().homes);
      // Convert the measured (possibly scrolled) hand into fan coordinates.
      // After a take the remaining cards have new destinations. Retain the
      // old pose for the lifted card until Flights measures the handoff.
      if (homes) {
        for (const [id, spot] of handSpots(s)) {
          homes.set(id, {
            x: spot.x - box.left - width / 2,
            y: spot.y - box.top - box.height / 2,
            angle: spot.angle ?? 0,
            zoom: spot.width / width,
          });
        }
      }
      size.set({
        homes,
        left: box.left,
        compact: true,
        width,
        travel: Math.max(0, box.width - width),
        start: (from?.x ?? box.left) - box.left - width / 2,
        stockY: (from?.y ?? box.top) - box.top - box.height / 2,
        scale: (from?.width ?? width) / width,
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [donor, size, s]);

  useLayoutEffect(() => {
    if (reduced) return sweep.jump(closing ? 0 : 1);
    const motion = animate(sweep, closing ? 0 : 1, {
      duration: closing ? (stealMs / 1000) * 0.78 : 0.6,
      delay: closing ? 0.08 : 0,
      ease: [0.32, 0.02, 0.48, 1],
    });
    return () => motion.stop();
  }, [closing, reduced, sweep]);

  const { pull, events } = usePairGesture(row, interactive, (x) => {
    const { left, width, travel } = size.get();
    if (left !== undefined && travel)
      return Math.round(clamp((x - left - width / 2) / travel) * (count - 1));
  });

  return (
    <div
      id="pairSpread"
      role="group"
      aria-label="盲抽手牌"
      data-closing={closing || undefined}
      style={
        donor
          ? undefined
          : ({
              '--face-fit': 'max(18cqw, (100cqw - 12px) / ' + (span + 0.45) + ')',
            } as CSSProperties)
      }
      className={clsx(
        'absolute inset-x-0 top-0 flex items-center justify-center',
        donor ? 'z-10' : 'pointer-events-none z-20',
      )}
    >
      <div
        ref={row}
        {...events}
        className="relative h-[calc(1.45*var(--slot))] w-full translate-y-[16%] touch-none"
        style={{ maxWidth: 'calc(var(--slot) * ' + span + ')' }}
      >
        {Array.from({ length: count }, (_, index) => (
          <PairCard
            key={index}
            {...props}
            index={index}
            size={size}
            sweep={sweep}
            pull={pull}
            preview={preview}
          />
        ))}
      </div>
    </div>
  );
}

export function PairSpread() {
  const { s } = useTable();
  const transfer = useGame((x) => x.transfer);
  const local = useGame((x) => x.choice.stealSlot);
  const busy = useGame((x) => x.waiting || x.paused || (!!x.room && x.link !== 'open'));
  if (s.phase === 'steal') {
    const { target, slot } = s.pending!;
    const interactive = !busy && s.actor === 0 && !s.p[0].takeover;
    return (
      <PairFan
        donor={target!}
        count={s.p[target!].h.length}
        slot={s.p[0].takeover ? slot : (local ?? slot)}
        ownerCards={rules.stealHand(s)}
        interactive={interactive}
        closing={false}
      />
    );
  }
  // Only the donor keeps the remaining faces as they travel back to the rail.
  if (transfer?.stealSlot !== undefined)
    return (
      <PairFan
        donor={transfer.from!}
        ownerCards={transfer.ownerCards}
        count={transfer.donorCount}
        slot={transfer.stealSlot}
        interactive={false}
        closing
      />
    );
  return null;
}
