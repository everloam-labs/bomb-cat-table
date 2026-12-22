import { CoveredPreview, TurnMark } from './TurnEffects';
import { CardBack } from '../../ui/Artwork';
import { useCallback, useState } from 'react';
import { motion } from 'motion/react';
import type { Spot } from './cardMotion';
import { Shuffle } from './Shuffle';
import { ExchangeEnds } from './DeckEffects';
import { Impact } from './Impact';
import { desktop } from '../../app/desktop';

interface Props {
  mode: string;
  stock: Spot;
  pile?: Spot;
  actor?: Spot;
  contact: number;
  count: number;
  landing?: Spot;
}

// Feedback for the existing table events. Motion owns the timeline, and
// React unmounts the whole cue when another action supersedes it.
export function TableEffect({ mode, stock, pile, actor, contact, count, landing }: Props) {
  const [done, finish] = useState(false);
  const complete = useCallback(() => finish(true), []);
  if (done) return null;
  if (mode === 'shuffle')
    return <Shuffle stock={stock} pile={pile} count={count} onComplete={complete} />;
  if (desktop.matches) {
    if (actor && ['peek', 'arrange', 'arranged'].includes(mode))
      return (
        <CoveredPreview
          stock={stock}
          actor={actor}
          mode={mode}
          count={count}
          onComplete={complete}
        />
      );
    if (pile && ['reverse', 'skip', 'nope', 'cancel'].includes(mode))
      return <TurnMark at={pile} mode={mode} onComplete={complete} />;
    if (mode === 'swap_tb')
      return <ExchangeEnds stock={stock} count={count} onComplete={complete} />;
    if (landing && ['insert', 'reclaim', 'defuse', 'out'].includes(mode))
      return <Impact mode={mode} at={landing} delay={contact} onComplete={complete} />;
  } else if (['swap_tb', 'catomic'].includes(mode)) {
    return <CompactShuffle stock={stock} onComplete={complete} />;
  }
  if (mode === 'attack' && pile && actor) {
    const midX = (pile.x + actor.x) / 2;
    const midY = Math.min(pile.y, actor.y) - 24;
    return (
      <>
        {desktop.matches && <TurnMark at={actor} mode={mode} onComplete={complete} />}
        <svg className="absolute inset-0 size-full overflow-visible text-gold" data-effect={mode}>
          <motion.path
            onAnimationComplete={desktop.matches ? undefined : complete}
            d={`M${pile.x} ${pile.y} Q${midX} ${midY} ${actor.x} ${actor.y}`}
            stroke="currentColor"
            fill="none"
            strokeWidth={3}
            strokeLinecap="round"
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: [0, 1, 1], opacity: [0, 0.95, 0] }}
            transition={{ duration: 0.44, times: [0, 0.5, 1] }}
          />
        </svg>
      </>
    );
  }
  if (mode === 'peek') {
    return (
      <motion.div
        onAnimationComplete={complete}
        data-effect={mode}
        className="absolute h-1 -translate-x-1/2 rounded-full bg-mint shadow-[0_0_16px_5px_#b3f7d7aa]"
        style={{ left: stock.x, top: stock.y, width: stock.width * 0.92 }}
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 1, 0], y: [stock.width * 0.6, -stock.width * 0.6] }}
        transition={{ duration: 0.47 }}
      />
    );
  }
  if (!pile || !['play', 'nope', 'defuse', 'out'].includes(mode)) return null;
  const color =
    mode === 'defuse'
      ? 'text-mint'
      : mode === 'out' || mode === 'nope'
        ? 'text-orange-400'
        : 'text-gold';
  return (
    <motion.span
      onAnimationComplete={complete}
      data-effect={mode}
      className={
        'absolute aspect-square -translate-1/2 rounded-full border-2 shadow-[0_0_12px_currentColor] ' +
        color
      }
      style={{ left: pile.x, top: pile.y, width: pile.width }}
      initial={{ opacity: 0, scale: 0.7 }}
      animate={{ opacity: [0, 0.55, 0], scale: [0.7, 1.18, 1.65] }}
      transition={{ duration: mode === 'play' ? 0.22 : 0.38, delay: contact, times: [0, 0.25, 1] }}
    />
  );
}
function CompactShuffle({ stock, onComplete }: { stock: Spot; onComplete: () => void }) {
  return (
    <>
      {[-1, 1].map((side) => (
        <motion.div
          key={side}
          data-flight="shuffle"
          onAnimationComplete={onComplete}
          className="absolute -translate-1/2"
          style={{ left: stock.x, top: stock.y, width: stock.width }}
          initial={{ opacity: 0 }}
          animate={{
            opacity: [0, 1, 1, 0],
            x: [0, side * stock.width * 0.36, 0],
            rotate: [0, side * 8, 0],
          }}
          transition={{ duration: 0.44 }}
        >
          <CardBack className="w-full shadow-xl" />
        </motion.div>
      ))}
    </>
  );
}
