import type { State } from '../../game/types';

export interface Spot {
  x: number;
  y: number;
  width: number;
  angle?: number;
}
export const handSpring = { type: 'spring' as const, stiffness: 470, damping: 34, mass: 0.85 };
export const easeFlight = [0.18, 0.65, 0.32, 1] as const;

export function fanPose(index: number, count: number) {
  const offset = index - (count - 1) / 2;
  return {
    angle: offset * Math.min(3, 12 / count),
    rise: Math.abs(offset) * Math.min(5, 18 / count),
  };
}

export function discardPose(index: number, count: number) {
  const offset = index - (count - 1) / 2;
  return { angle: offset * 7, dx: offset * 0.14, scale: count > 3 ? 0.8 : 1 };
}

// Only a completed drag has a release position. Key it to the outgoing snapshot
// so a later turn, reconnection or new game cannot reuse it.
const releases = new WeakMap<State, Map<number, Spot>>();
export function rememberDrop(s: State, ids: number[], at: Spot) {
  releases.set(
    s,
    new Map(ids.map((id, i) => [id, { ...at, x: at.x + (i - (ids.length - 1) / 2) * 5 }])),
  );
}
export function takeDrop(s: State) {
  const drop = releases.get(s);
  releases.delete(s);
  return drop;
}
