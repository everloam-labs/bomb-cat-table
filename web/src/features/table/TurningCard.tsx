import { AnimatePresence, motion } from 'motion/react';
import { CardBack } from '../../ui/Artwork';
import { CardView } from '../../ui/CardView';

// A single side is mounted at a time. Swapping edge-on avoids WebKit painting
// a composited reverse side on top of the face after a 3D transform.
export function TurningCard({
  type,
  covered,
  selected,
  indexed,
}: {
  type: string;
  covered: boolean;
  selected: boolean;
  indexed: boolean;
}) {
  return (
    <AnimatePresence initial={false} mode="wait">
      {covered ? (
        <motion.span
          key="back"
          className="block"
          exit={{ rotateY: 90 }}
          transition={{ duration: 0.08, ease: 'easeIn' }}
        >
          <CardBack className="w-full" />
        </motion.span>
      ) : (
        <motion.span
          key="face"
          className="block"
          initial={{ rotateY: -90 }}
          animate={{ rotateY: 0 }}
          transition={{ duration: 0.14, ease: 'easeOut' }}
        >
          <CardView type={type} selected={selected} indexed={indexed} />
        </motion.span>
      )}
    </AnimatePresence>
  );
}
