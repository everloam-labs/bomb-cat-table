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

export function stackAngle(index: number) {
  return index % 2 ? 5 : -6;
}

export function discardTop(s: State) {
  const taken = s.face?.mode === 'reclaim' || (s.face?.mode === 'defuse' && s.phase !== 'defuse');
  const faces = taken ? s.discard.slice(-1).map((c) => c.type) : (s.face?.faces ?? []);
  // The bomb in an elimination or defuse animation never enters the discard pile.
  const first = s.discard.length - faces.filter((type) => type !== 'bomb').length;
  return { taken, faces, first, base: Math.max(0, first - 3) };
}

// Rise is a fraction of the face height. Short fans have a shallower curve.
export function discardArc(index: number, count: number) {
  const edge = count > 1 ? (index * 2) / (count - 1) - 1 : 0;
  const span = Math.min(1, (count - 1) / 4);
  return { angle: 10 * edge * span, rise: 0.13 * edge ** 2 * span };
}

export function gatherDelay(index: number, count: number) {
  return (count - 1 - index) * Math.min(75, 320 / Math.max(1, count - 1));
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

interface SpreadFace {
  type: string;
  indexed: boolean;
  from: Spot;
}

// Only the visible, public faces survive the panel closing. The engine still
// owns the discard order, including the other copies of the chosen card.
const choices = new WeakMap<State, { chosen?: Spot; rest: SpreadFace[] }>();
export function rememberChoice(s: State) {
  const rail = document.querySelector('[data-reclaim]');
  if (!rail) return;
  // A desktop face can still be sliding in from the right on a fast pick.
  // Only the phone scroller clips its contents.
  const bounds = rail.matches('.reclaim-fan') ? undefined : rail.getBoundingClientRect();
  const rest: SpreadFace[] = [];
  let chosen: Spot | undefined;
  for (const face of rail.querySelectorAll<HTMLElement>('[data-type]')) {
    const box = face.getBoundingClientRect();
    const x = box.left + box.width / 2;
    if (!box.width || (bounds && (x < bounds.left || x > bounds.right))) continue;
    const y = box.top + box.height / 2;
    if (face.dataset.selected === 'true') {
      chosen = { x, y, width: box.width };
    } else {
      const button = face.closest('button')!;
      const angle = Number(button.dataset.angle);
      const from = { x, y, width: face.offsetWidth, angle };
      rest.push({ type: face.dataset.type!, indexed: !!button.dataset.indexed, from });
    }
  }
  choices.set(s, { chosen, rest });
}
export function takeChoice(s: State) {
  const spread = choices.get(s);
  choices.delete(s);
  return spread;
}
