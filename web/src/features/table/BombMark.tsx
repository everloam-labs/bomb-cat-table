import clsx from 'clsx';
import { motion } from 'motion/react';
import { useId } from 'react';
import { motionEnabled } from '../../game/timing';

function MiniBomb({ high }: { high: boolean }) {
  const gradId = useId();
  const spark = (
    <g>
      <path
        d="M25.6 1.2 L27 4.4 L30.8 5.2 L27.6 7.4 L28.4 10.8 L25.4 8.7 L22.4 10.2 L23.4 6.9 L20.8 4.4 L24.4 4.5 Z"
        fill="#ff7e24"
        stroke="#221008"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      <circle cx="25.6" cy="5.8" r="2.2" fill="#fff59e" />
      <circle cx="29.4" cy="2.1" r="1" fill="#ffd966" />
    </g>
  );
  const icon = (
    <svg
      aria-hidden
      viewBox="0 0 32 32"
      className={
        high ? 'block size-full overflow-visible' : 'bomb-mark-ico shrink-0 overflow-visible'
      }
    >
      <defs>
        <radialGradient id={gradId} cx="34%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#4e484c" />
          <stop offset="52%" stopColor="#221e22" />
          <stop offset="100%" stopColor="#110f12" />
        </radialGradient>
      </defs>
      <path
        d="M16.5 9.5 Q19.5 4.2 24.5 5.6"
        fill="none"
        stroke="#160f0d"
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <path
        d="M16.5 9.5 Q19.5 4.2 24.5 5.6"
        fill="none"
        stroke="#e5c792"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      {!high && spark}
      <rect
        x="11.2"
        y="8.2"
        width="6.4"
        height="3.4"
        rx="1.2"
        fill="#3a3336"
        stroke="#140f0e"
        strokeWidth="1.4"
      />
      <circle
        cx="14.2"
        cy="20"
        r="10"
        fill={'url(#' + gradId + ')'}
        stroke="#140f0e"
        strokeWidth="1.9"
      />
      <path
        d="M7.6 17 A7.2 7.2 0 0 1 13.4 12.6"
        fill="none"
        stroke="#f5e6c8"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path d="M11.6 20.8 Q14.8 18.8 18.4 20.2 Q15.4 23.6 11.6 20.8 Z" fill="#f23a45" />
      <path
        d="M13.5 20.3 Q15 20.8 16.5 20.1"
        fill="none"
        stroke="#ff9f95"
        strokeWidth="0.7"
        strokeLinecap="round"
      />
    </svg>
  );
  if (!high) return icon;
  return (
    <span aria-hidden className="bomb-mark-ico relative block shrink-0">
      {icon}
      {/* A pulsing SVG group invalidates layout on every beat. Keep its
        original coordinates in a separate, independently composited layer. */}
      <span className="bomb-mark-spark absolute inset-0">
        <svg viewBox="0 0 32 32" className="relative block size-full overflow-visible">
          {spark}
        </svg>
      </span>
    </span>
  );
}

export function BombMark({
  count,
  name,
  self = false,
  crowded = false,
}: {
  count: number;
  name: string;
  self?: boolean;
  crowded?: boolean;
}) {
  if (count <= 0) return null;
  const high = count >= 2;
  const animate = motionEnabled();
  return (
    <motion.span
      key={count}
      aria-hidden
      data-bomb-mark={count}
      data-danger={high ? 'high' : 'warm'}
      title={name + '已踩雷 ' + count + ' 次（用过 ' + count + ' 张泻火）'}
      initial={animate ? { scale: 0.45, rotate: -10 } : false}
      animate={{ scale: 1, rotate: 3 }}
      transition={animate ? { type: 'spring', stiffness: 520, damping: 22 } : { duration: 0 }}
      className={clsx(
        'bomb-mark pointer-events-none absolute z-10 inline-flex items-center leading-none font-black select-none',
        self && 'bomb-mark-self',
        crowded && 'bomb-mark-crowded',
      )}
    >
      <MiniBomb high={high} />
      <span className="bomb-mark-mul">×</span>
      <span className="bomb-mark-num tabular-nums">{count}</span>
    </motion.span>
  );
}
