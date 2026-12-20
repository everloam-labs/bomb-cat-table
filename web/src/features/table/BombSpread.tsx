import { useLayoutEffect, useRef, type ReactNode } from 'react';
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type MotionValue,
} from 'motion/react';
import { foldMs } from '../../game/timing';
import { CardView } from '../../ui/CardView';
import { FlipFace, Packet } from './DeckEffects';

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const smooth = (n: number) => clamp(n) ** 2 * (3 - 2 * clamp(n));
const turnStart = 0.21;
const turnEnd = 0.42;
const seated = 0.61;
const gather = 0.66;

interface Spread {
  max: number;
  slot: number;
  position: MotionValue<number>;
  finish?: () => void;
}

interface Track extends Spread {
  size: MotionValue<{
    compact: boolean;
    width: number;
    travel: number;
    start: number;
    stockY: number;
    scale: number;
  }>;
  open: MotionValue<number>;
  fold: MotionValue<number>;
}

// Reserve space on either side of the chosen slot, even in a dense fan.
// The back crossing the slot slides through it as the depth changes.
function slotOffset(
  index: number | undefined,
  depth: number,
  max: number,
  width: number,
  travel: number,
  pull: number,
  close: number,
) {
  if (!max) return 0;
  // Show the middle of the original artwork and the lower left corner.
  // Equal gaps keep a central selection centred under the finger.
  const extra = Math.max(0, Math.min(width * 0.54, travel * 0.24) - travel / max);
  const left = extra * clamp(depth);
  const right = extra * clamp(max - depth);
  const step = (travel - left - right) / max;
  // Keep the face on its own axis while the backs move aside for the flip.
  if (index === undefined) {
    const resting = depth * step + left;
    return resting + ((depth * travel) / max - resting) * close;
  }
  const side = clamp(index + 1 - depth);
  const slot = (index + side) / max;
  const resting = (index + side) * step + side * (left + right);
  const room = Math.min(width * 0.48, travel * 0.2) * pull;
  const apart = resting + (side - slot) * room;
  return apart + (slot * travel - apart) * close;
}

// A packet travels along the same curve both ways. On the way out it leaves
// each back at its slot. On the way in it picks them up in reverse order.
function pose({ size, position, max, open, fold }: Track, index?: number) {
  const { compact, width, travel, start, stockY, scale } = size.get();
  const d = position.get();
  const t = fold.get();
  const pull = smooth(t / turnStart);
  const insert = smooth((t - turnEnd) / (seated - turnEnd));
  const sweep = open.get() * (1 - smooth((t - gather) / (1 - gather)));
  const front = compact ? travel * sweep : start + (travel - start) * sweep;
  const bomb = index === undefined;
  const close = smooth((t - 0.53) / (gather - 0.53));
  const target = slotOffset(index, d, max, width, travel, pull, close);
  // The phone stock lives inside the row. Slide the origin to the left as
  // the packet opens so the right edge still picks cards up one by one.
  const onStock = compact ? 1 - smooth(sweep * 2) : start ? clamp(front / start) : 0;
  const x = Math.min(target, front) + (compact ? start * onStock : 0);
  const span = Math.min(compact ? 0.72 : 1, travel / (width * 3));
  const edge = travel ? clamp(x / travel) * 2 - 1 : 0;
  const arc = span * (1 - onStock);
  const rise = (0.015 - 0.31 * (1 - edge ** 2)) * arc;
  // The moving packet lifts the next card slightly before picking it up.
  const wave = smooth(1 - Math.abs(front - target) / width) * Math.sin(Math.PI * sweep);
  const y = (rise - 0.055 * wave) * width + stockY * onStock;
  const angle = -2 * onStock + edge * arc * 11;
  // Slide out along the card's own axis. Its base stays in the same radial
  // slot as its neighbours throughout the drag, flip and insertion.
  const exposed = max ? 50 * smooth((open.get() - 0.5) / 0.45) : 0;
  const lift = bomb ? exposed * (1 - pull) + 62 * (pull - insert) : 0;
  const zoom = 1 + (scale - 1) * onStock;
  return `translate3d(${x}px, ${y}px, 0) rotate(${angle}deg) translateY(${-lift}%) scale(${zoom})`;
}

// Hinge at the left edge. The shadow separates first, then the light travels
// off the free right edge as the packet settles flat on the stock.
function LiftEdge({ children, fold }: { children: ReactNode; fold: MotionValue<number> }) {
  // Use the insertion clock so the top cannot lift before the bomb lands.
  const times = [0, seated, 0.7, 0.83, 0.94, 1];
  const opacity = useTransform(fold, times, [0, 0, 0.8, 0.65, 0.2, 0]);
  const x = useTransform(fold, times, [0, 0, 5, 6, 1, 0]);
  const y = useTransform(fold, times, [0, 0, 9, 8, 2, 0]);
  const rotateY = useTransform(fold, times, [0, 0, -26, -19, -7, 0]);
  const rotateZ = useTransform(fold, times, [0, 0, -9, -6, -2, 0]);
  const shine = useTransform(fold, times, [0, 0, 0.95, 0.58, 0.18, 0]);
  return (
    <div className="perspective-[580px]">
      <motion.div
        className="absolute inset-0 rounded-[9%] bg-black/65 blur-[6px]"
        style={{ opacity, x, y }}
      />
      <motion.div data-lift-edge="" className="relative origin-left" style={{ rotateY, rotateZ }}>
        {children}
        <motion.div
          className="absolute inset-0 rounded-[9%] bg-linear-to-l from-amber-100/60 via-amber-100/10 via-20% to-transparent to-50% shadow-[inset_-2px_0_2px_#fff4c0]"
          style={{ opacity: shine }}
        />
      </motion.div>
    </div>
  );
}

function SpreadCard({ track, index }: { track: Track; index?: number }) {
  const { slot, max, open, position, finish } = track;
  const bomb = index === undefined;
  const top = bomb ? slot === max : index === max - 1 && slot < max;
  const transform = useTransform(() => pose(track, index));
  const zIndex = useTransform(() => {
    // The face sits in the chosen layer throughout preview and insertion.
    const layer = Math.round(position.get());
    if (bomb) return layer;
    return index < layer ? index : index + 1;
  });
  const opacity = useTransform(() => (track.size.get().compact ? 1 : clamp(open.get() * 16)));
  const card = !bomb ? (
    <Packet />
  ) : finish ? (
    <FlipFace
      type="bomb"
      indexed
      turn={[180, 90, 0]}
      delay={(turnStart * foldMs) / 1000}
      duration={((turnEnd - turnStart) * foldMs) / 1000}
    />
  ) : (
    <CardView type="bomb" indexed selected />
  );
  return (
    <motion.div
      data-flight={bomb && finish ? 'insert' : undefined}
      data-spread-card={bomb ? 'bomb' : index}
      className="absolute top-0 left-0 w-(--slot)"
      style={{ transform, zIndex, opacity }}
    >
      {finish && top ? <LiftEdge fold={track.fold}>{card}</LiftEdge> : card}
    </motion.div>
  );
}

export function BombSpread(props: Spread) {
  const row = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const size = useMotionValue({
    compact: false,
    width: 1,
    travel: 0,
    start: 0,
    stockY: 0,
    scale: 1,
  });
  const open = useMotionValue(reduced ? 1 : 0);
  const fold = useMotionValue(0);
  const { finish, max } = props;
  const track = { ...props, open, fold, size };

  useLayoutEffect(() => {
    const el = row.current!;
    const stock = document.getElementById('stock')!;
    const choices = el.closest('#tableChoices')!;
    const line = choices.parentElement!;
    const measure = () => {
      const compact = getComputedStyle(choices).position === 'absolute';
      const rowWidth = parseFloat(getComputedStyle(el).width);
      const width = parseFloat(getComputedStyle(el.firstElementChild!).width);
      const travel = Math.max(0, rowWidth - width);
      // Measure the flex line instead of the pile while it slides aside.
      const lineBox = line.getBoundingClientRect();
      const rowBox = el.getBoundingClientRect();
      size.set({
        compact,
        width,
        travel,
        start: lineBox.left + stock.offsetWidth / 2 - rowBox.left - width / 2,
        stockY: lineBox.top + lineBox.height / 2 - rowBox.top - rowBox.height / 2,
        scale: stock.offsetWidth / width,
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    observer.observe(choices);
    observer.observe(stock);
    return () => observer.disconnect();
  }, [size]);

  useLayoutEffect(() => {
    if (reduced) return open.jump(1);
    const fan = animate(
      open,
      1,
      finish ? { duration: 0.12 } : { delay: 0.16, duration: 0.72, ease: [0.32, 0.02, 0.48, 1] },
    );
    const close =
      finish &&
      animate(fold, 1, {
        duration: foldMs / 1000,
        ease: 'linear',
        onComplete: finish,
      });
    return () => {
      fan.stop();
      close?.stop();
    };
  }, [finish, fold, open, reduced]);

  return (
    <div
      ref={row}
      aria-hidden
      className="pointer-events-none absolute inset-x-0 bottom-[calc(var(--slot)*.1)] isolate h-[calc(var(--slot)*1.45)]"
      data-effect={finish ? 'insert' : undefined}
    >
      {Array.from({ length: max }, (_, i) => (
        <SpreadCard key={i} index={i} track={track} />
      ))}
      <SpreadCard track={track} />
    </div>
  );
}
