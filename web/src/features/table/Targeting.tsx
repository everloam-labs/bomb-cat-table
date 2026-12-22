import { createContext, useLayoutEffect } from 'react';
import { motion, useMotionValue, useReducedMotion } from 'motion/react';
import { ArrowLeftRight, Crosshair, Hand, PawPrint } from 'lucide-react';
import { handPath, seatPath } from './targetPaths';
import { rules } from '../../game/core';
import { hintFor } from '../../game/presentation';
import type { State } from '../../game/types';

// Only publish a change of drag target to the table. Pointer positions stay in Motion.
export interface DragTarget {
  kind: string;
  seat?: number;
  card: number;
}
export const PreviewTarget = createContext<(target?: DragTarget) => void>(() => {});

export function targetCue(kind: string) {
  switch (kind) {
    case 'target':
      return { style: 'attack', icon: Crosshair, color: '#ff8858' };
    case 'swap_hand':
      return { style: 'exchange', icon: ArrowLeftRight, color: '#7ddaff' };
    case 'favor':
      return { style: 'request', icon: Hand, color: '#ffcf6f' };
    default:
      return { style: 'take', icon: PawPrint, color: '#dab2ff' };
  }
}

export type TargetCue = ReturnType<typeof targetCue>;

// Room snapshots already rotate these public seats into the viewer's order.
// A veto changes the latest event, not the endpoints of the original play.
export function publicTarget(s: State) {
  const q = s.pending;
  if (
    (s.phase !== 'reaction' && s.phase !== 'favor') ||
    !q?.key ||
    !rules.needsTarget(q.key) ||
    q.source === 0 ||
    q.target == null ||
    q.source === q.target
  )
    return;
  const cue = targetCue(q.key);
  return {
    source: q.source,
    seat: q.target,
    negated: !!q.negated,
    cue: q.negated ? { ...cue, color: '#b9b6ad' } : cue,
  };
}

export type PublicTarget = NonNullable<ReturnType<typeof publicTarget>>;

export function TargetBadge({ cue, highlight }: { cue: TargetCue; highlight?: boolean }) {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute inset-0 rounded-[30%]"
      data-receiving-effect={highlight || undefined}
      style={{ color: cue.color }}
    >
      <span
        data-target-icon={cue.style}
        className="target-icon absolute grid place-items-center rounded-full"
      >
        <cue.icon className="size-[70%]" strokeWidth={2.6} />
      </span>
    </span>
  );
}

export function targetHint(kind: string, name: string) {
  switch (kind) {
    case 'pair':
      return '从' + name + '手里盲抽 1 张牌';
    case 'swap_hand':
      return '与' + name + '互换全部剩余手牌';
    case 'favor':
      return '由' + name + '选 1 张手牌交给你';
    default:
      return hintFor(kind);
  }
}

type Line = { seat: number; card: number } | PublicTarget;

export function TargetLine(props: Line) {
  const { seat } = props;
  const card = 'card' in props ? props.card : undefined;
  const source = 'source' in props ? props.source : undefined;
  const negated = 'negated' in props && props.negated;
  const d = useMotionValue('');
  const head = useMotionValue('');
  const startX = useMotionValue(0);
  const startY = useMotionValue(0);
  const reduced = useReducedMotion();
  useLayoutEffect(() => {
    const start = document.getElementById(source === undefined ? 'hand-' + card : 'seat-' + source);
    const end = document.getElementById(seat === 0 ? 'self' : 'seat-' + seat);
    const rail = document.getElementById('scrollHand');
    const controls = document.querySelector('.player-controls');
    const stage = document.getElementById('stage');
    if (!start || !end || !rail || !controls || !stage) return;
    const position = () => {
      const path =
        source === undefined
          ? handPath(
              start.getBoundingClientRect(),
              end.getBoundingClientRect(),
              controls.getBoundingClientRect(),
            )
          : seatPath(start, end, stage);
      startX.set(path.a);
      startY.set(path.b);
      d.set(path.curve);
      head.set(path.head);
    };
    position();
    const observer = new ResizeObserver(position);
    for (const el of [start, end, controls, rail, stage]) observer.observe(el);
    window.addEventListener('resize', position);
    if (card !== undefined) rail.addEventListener('scroll', position);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', position);
      rail.removeEventListener('scroll', position);
    };
  }, [seat, card, source, d, head, startX, startY]);
  return (
    <svg
      data-target-line=""
      data-source={source}
      data-target={seat}
      data-negated={negated || undefined}
      aria-hidden
      className="target-line pointer-events-none fixed inset-0 z-[5] size-full"
    >
      <motion.path
        key={reduced || negated ? 'still' : 'moving'}
        d={d}
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="3"
        strokeDasharray="9 9"
        animate={reduced || negated ? undefined : { strokeDashoffset: [36, 0] }}
        transition={{ duration: 1.1, ease: 'linear', repeat: Infinity }}
      />
      {source !== undefined && (
        <motion.circle
          cx={startX}
          cy={startY}
          r="4"
          fill="currentColor"
          stroke="#fff1c8"
          strokeWidth="1.5"
        />
      )}
      <motion.path
        d={head}
        fill="currentColor"
        stroke="#fff1c8"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}
