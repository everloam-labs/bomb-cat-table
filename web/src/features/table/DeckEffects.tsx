import { motion } from 'motion/react';
import { gatherMs, mixMs, turnOverMs } from '../../game/timing';
import { CardBack } from '../../ui/Artwork';
import { CardView } from '../../ui/CardView';
import type { Spot } from './cardMotion';

interface DeckProps {
  stock: Spot;
  count: number;
  onComplete: () => void;
}

export function Packet({ thick = false }: { thick?: boolean }) {
  return (
    <div
      className={
        thick
          ? 'rounded-[9%] border-2 border-[#c1a467] bg-ink shadow-[0_2px_#28253b,0_3px_#ecd2a0,0_5px_#231921,0_7px_#aa915e,0_13px_15px_#160f1499]'
          : 'rounded-[9%] border border-[#c1a467] bg-ink shadow-lg'
      }
    >
      <CardBack className="w-full" />
    </div>
  );
}

export function FlipFace({
  type,
  turn,
  duration,
  delay = 0,
  indexed = false,
  selected = false,
}: {
  type: string;
  turn: number[];
  duration: number;
  delay?: number;
  indexed?: boolean;
  selected?: boolean;
}) {
  return (
    <div className="relative aspect-[.69] perspective-[850px]">
      <motion.div
        className="absolute inset-0 backface-hidden"
        initial={{ rotateY: turn[0] }}
        animate={{ rotateY: turn }}
        transition={{ duration, delay }}
      >
        <Packet />
      </motion.div>
      <motion.div
        className="absolute inset-0 backface-hidden"
        initial={{ rotateY: turn[0] - 180 }}
        animate={{ rotateY: turn.map((angle) => angle - 180) }}
        transition={{ duration, delay }}
      >
        <CardView type={type} indexed={indexed} selected={selected} />
      </motion.div>
    </div>
  );
}

// Roughly square the packets, riffle their inner corners, then cut the top
// packet under the other one. Depth changes only while the halves are apart.
export function Shuffle({ stock, count, onComplete }: DeckProps) {
  const n = Math.min(count, 10);
  const w = stock.width;
  if (n < 2) return null;
  return (
    <div
      data-effect="shuffle"
      data-covers-stock=""
      className="absolute"
      style={{ left: stock.x, top: stock.y }}
    >
      {Array.from({ length: n }, (_, i) => {
        const side = i % 2 ? 1 : -1;
        const layer = Math.floor(i / 2);
        const cut = i < n / 2 ? 1 : -1;
        const depth = (n - i) * 0.65;
        const riffle = 0.33 + layer * 0.035;
        const times = [0, 0.1, 0.18, 0.28, riffle, riffle + 0.085, 0.61, 0.72, 0.81, 0.92, 1];
        return (
          <motion.div
            key={i}
            data-flight="shuffle"
            className="absolute -translate-1/2"
            style={{ width: w }}
            initial={{ rotate: -2, zIndex: i }}
            animate={{
              x: [0, -0.14, 0.1, 0.55, 0.49, 0.16, 0, 0.68, 0.65, 0.06, 0].map(
                (v, k) => v * w * (k >= 7 ? cut : side),
              ),
              y: [
                depth,
                side * 5,
                0,
                -9,
                -15 - layer * 2,
                depth,
                depth,
                -12 * cut,
                14 * cut,
                depth,
                0,
              ],
              rotate: [
                -2,
                -9 * side,
                5 * side,
                9 * side,
                12 * side,
                4 * side,
                -1,
                7 * cut,
                -5 * cut,
                1,
                -2,
              ],
              zIndex: times.map((t) => (t < 0.78 ? i : (i + Math.ceil(n / 2)) % n)),
            }}
            transition={{ duration: mixMs / 1000, times, ease: 'easeInOut' }}
            onAnimationComplete={i === 0 ? onComplete : undefined}
          >
            <Packet />
          </motion.div>
        );
      })}
    </div>
  );
}

export function ExchangeEnds({ stock, count, onComplete }: DeckProps) {
  if (count < 2) return null;
  return (
    <div data-effect="swap_tb" className="absolute" style={{ left: stock.x, top: stock.y }}>
      {[-1, 1].map((side) => (
        <motion.div
          key={side}
          data-flight="swap_tb"
          className="absolute -translate-1/2"
          style={{ width: stock.width }}
          initial={{ rotate: -2 }}
          animate={{
            x: [0, side * 1.09, side * 1.08, 0].map((v) => v * stock.width),
            y: [0, side * 14, -side * 14, 0],
            rotate: [-2, side * 9, -side * 5, -2],
            zIndex: [-side, -side, side, side],
          }}
          transition={{ duration: turnOverMs / 1000, times: [0, 0.32, 0.65, 1] }}
          onAnimationComplete={side > 0 ? onComplete : undefined}
        >
          <Packet />
          <motion.b
            className="absolute top-1/2 left-1/2 -translate-1/2 rounded-full bg-gold px-2 text-nowrap text-ink"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 1, 1, 0] }}
            transition={{ duration: turnOverMs / 1000 }}
          >
            {side < 0 ? '顶 → 底' : '底 → 顶'}
          </motion.b>
        </motion.div>
      ))}
    </div>
  );
}

// The public bomb count is enough. No original positions or deck contents
// are used, even in a local game where the engine knows the shuffled order.
export function GatherBombs({ stock, count, onComplete }: DeckProps) {
  const width = Math.min(stock.width * 0.94, (innerWidth * 0.83) / Math.max(1, count) / 1.12);
  const center = innerWidth / 2;
  const duration = gatherMs / 1000;
  return (
    <div data-effect="catomic" className="absolute isolate" style={{ left: stock.x, top: stock.y }}>
      <motion.div
        className="absolute -translate-1/2"
        style={{ width: stock.width }}
        initial={{ rotate: -2 }}
        animate={{
          x: [0, 12, 0, 0, 0],
          y: [0, -14, 0, 0, 0],
          opacity: [1, 1, 0.12, 0.12, 1],
          zIndex: [count + 1, count + 1, -1, -1, -1],
        }}
        transition={{ duration, times: [0, 0.16, 0.28, 0.7, 0.88] }}
      >
        <Packet thick />
      </motion.div>
      <motion.b
        className="absolute z-20 w-max -translate-x-1/2 rounded-full border border-gold/60 bg-ink px-4 py-1.5 text-lg text-gold shadow-md"
        style={{ left: center - stock.x, bottom: width * 0.8 }}
        initial={{ opacity: 0 }}
        animate={{ y: [6, 0, 0, 5], opacity: [0, 1, 1, 0] }}
        transition={{ duration, times: [0.14, 0.27, 0.73, 0.9] }}
      >
        聚雷术 · {count} 张炸弹回到牌顶
      </motion.b>
      {Array.from({ length: count }, (_, i) => {
        const offset = i - (count - 1) / 2;
        const to = center - stock.x + offset * width * 1.12;
        const step = i / Math.max(1, count - 1);
        return (
          <motion.div
            key={i}
            data-flight="catomic"
            className="absolute -translate-1/2"
            style={{ width: stock.width, zIndex: count - i }}
            initial={{ rotate: -2, opacity: 0 }}
            animate={{
              x: [0, 0, -stock.width * 1.04, to, to, to, 0, 0],
              y: [6, 6, -24 + offset * 6, 0, 0, -14, 0, 0],
              rotate: [-2, -2, -12, 0, 0, 0, -2, -2],
              opacity: [0, 1, 1, 1, 1, 1, 1, 0],
              scale: [
                1,
                1,
                0.96,
                width / stock.width,
                width / stock.width,
                width / stock.width,
                1,
                1,
              ],
            }}
            transition={{
              duration,
              times: [
                0,
                0.01 + step * 0.08,
                0.13 + step * 0.08,
                0.32 + step * 0.07,
                0.65,
                0.71 + (1 - step) * 0.06,
                0.91 + (1 - step) * 0.08,
                1,
              ],
              ease: 'easeInOut',
            }}
            onAnimationComplete={i === 0 ? onComplete : undefined}
          >
            <FlipFace type="bomb" turn={[0, 0, 180, 180, 180, 0, 0]} duration={duration} />
          </motion.div>
        );
      })}
    </div>
  );
}
