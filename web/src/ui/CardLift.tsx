import { useState, type FocusEvent, type PointerEvent, type ReactNode } from 'react';
import { buildTransform, motion, useReducedMotion } from 'motion/react';
import clsx from 'clsx';

// Keep the slot under the pointer while its face moves. A late leave from the
// previous slot must not undo a preview already started on the next card.
export function useCardPreview({ touch = false } = {}) {
  const [active, setActive] = useState<number | null>(null);
  const reduced = useReducedMotion();
  function bind(id: number, onPreview?: () => void) {
    function preview() {
      onPreview?.();
      setActive(id);
    }
    function release() {
      setActive((current) => (current === id ? null : current));
    }
    return {
      onPointerEnter(event: PointerEvent<HTMLButtonElement>) {
        if (event.pointerType === 'touch' ? touch : !event.buttons) preview();
      },
      onPointerLeave: release,
      onPointerCancel: release,
      onFocus(event: FocusEvent<HTMLButtonElement>) {
        if (event.currentTarget.matches(':focus-visible')) preview();
      },
      onBlur: release,
    };
  }
  return { active: reduced ? null : active, bind };
}

interface Props {
  pose: { x: number | string; y: number | string; rotate: number; scale: number };
  className?: string;
  children: ReactNode;
}

export function CardLift({ pose, className, children }: Props) {
  const reduced = useReducedMotion();
  const classes = clsx(
    'pointer-events-none block rounded-[8%/5.5%] group-hover:pointer-events-auto group-focus-visible:outline-3 group-focus-visible:outline-offset-2 group-focus-visible:outline-gold',
    className,
  );
  // Even a zero-duration spring waits for a frame. Commit the lift alongside
  // the selection marker when the player has disabled motion.
  if (reduced)
    return (
      <span className={classes} style={{ transform: buildTransform(pose, {}) }}>
        {children}
      </span>
    );
  return (
    <motion.span
      initial={false}
      animate={pose}
      transition={{ type: 'spring', stiffness: 760, damping: 42, mass: 0.72 }}
      className={classes}
    >
      {children}
    </motion.span>
  );
}
