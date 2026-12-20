import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { useGame } from '../../app/store';
import { CardView } from '../../ui/CardView';
import { easeFlight } from './cardMotion';
import type { useCardGesture } from './useCardGesture';

type Props = Pick<ReturnType<typeof useCardGesture>, 'x' | 'y' | 'drag'> & { type: string };

// A portal allows the card to travel above the scroll rail without clipping.
export function DragPreview({ x, y, drag, type }: Props) {
  const waiting = useGame((s) => s.waiting);
  return createPortal(
    <AnimatePresence>
      {drag && !waiting && (
        <motion.div
          aria-hidden
          key="drag"
          data-drag-preview=""
          className="pointer-events-none fixed top-0 left-0 z-30 -translate-1/2 drop-shadow-xl"
          style={{ x, y, width: drag.width }}
          initial={{ scale: 1 }}
          animate={{ scale: 1.055 }}
          exit={{ x: drag.origin.x, y: drag.origin.y, scale: 1, opacity: 0 }}
          transition={{ duration: 0.16, ease: easeFlight }}
        >
          <CardView type={type} selected />
          <span className="absolute -top-8 left-1/2 w-max -translate-x-1/2 rounded-full bg-ink px-3 py-1 text-xs text-gold">
            {drag.hint}
          </span>
          {drag.count > 1 && (
            <b className="absolute right-1 bottom-1 rounded-full bg-ink px-2 text-sm text-cream">
              ×{drag.count}
            </b>
          )}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
