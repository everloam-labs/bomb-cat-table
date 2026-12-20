import { motion } from 'motion/react';
import { useEffect, useState } from 'react';

const poses = {
  idle: { rotate: 0, scale: 1, y: 0 },
  open: { rotate: -9, scale: 1.08, y: -1 },
  sent: { rotate: 8, scale: 1.1, y: -2 },
  done: { rotate: -4, scale: 0.96, y: 1 },
};

function Expression({ mood }: { mood: keyof typeof poses }) {
  switch (mood) {
    case 'idle':
      return <path d="M9 11v2m8-1 3-1m-11 6q5 6 10-1" />;
    case 'open':
      return (
        <>
          <g fill="#fff9df" strokeWidth="1.4">
            <ellipse cx="9.5" cy="11" rx="3.4" ry="4" />
            <ellipse cx="18.5" cy="11" rx="3.4" ry="4" />
          </g>
          <path strokeWidth="3" d="M10 9.5v.6m9-.6v.6" />
          <path d="M9 18q5 5 11-1" />
        </>
      );
    case 'sent':
      return (
        <>
          <path d="M6 9l4 2-4 2m16-4-4 2 4 2" />
          <path fill="#482320" d="M7.5 16q7 1 13-1c-1 10-11 11-13 1Z" />
          <path fill="#ff8275" stroke="none" d="M10.5 20q3-3.5 7-.6-3.2 4-7 .6Z" />
          <path stroke="#ffda82" d="M22 2l1-3m2 5 3-2" />
        </>
      );
    case 'done':
      return (
        <>
          <path stroke="#f28c67" strokeWidth="3" d="M6.5 16h2m11 0h2" />
          <path d="M6 11q2.5 3 5 0m6 0q2.5 3 5 0m-12 6q2 3 4 0 2 3 4 0" />
        </>
      );
  }
}

export function EmoteFace({ open, playing }: { open: boolean; playing: boolean }) {
  const [recent, setRecent] = useState(false);
  useEffect(() => {
    if (playing || open) {
      setRecent(playing);
      return;
    }
    if (!recent) return;
    const timer = window.setTimeout(() => setRecent(false), 1000);
    return () => clearTimeout(timer);
  }, [playing, open, recent]);
  const mood = open ? 'open' : playing ? 'sent' : recent ? 'done' : 'idle';
  return (
    <motion.svg
      data-mood={mood}
      aria-hidden
      viewBox="0 0 28 28"
      fill="none"
      stroke="#352118"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-full overflow-visible"
      initial={false}
      animate={poses[mood]}
      transition={{ type: 'spring', stiffness: 500, damping: 22 }}
    >
      <path fill="#ffda82" d="M14 2C30 1 30 26 14 26S-2 3 14 2Z" />
      <Expression mood={mood} />
    </motion.svg>
  );
}
