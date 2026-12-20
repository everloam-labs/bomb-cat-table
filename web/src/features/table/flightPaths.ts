import type { State } from '../../game/types';
import { flightTime } from '../../game/presentation';
import { discardPose, takeDrop, type Spot } from './cardMotion';

export interface Path {
  kind: 'deal' | 'play' | 'draw' | 'insert' | 'gift' | 'steal' | 'swap_hand' | 'reclaim';
  from: Spot;
  to: Spot;
  type?: string;
  delay: number;
  duration: number;
  count?: number;
  incoming?: number;
}

interface Scene {
  stock: Spot;
  pile?: Spot;
  seat: (index: number) => Spot | undefined;
  before: Map<number, Spot>;
  now: Map<number, Spot>;
  speed: number;
  incoming?: number;
}

export function movePaths(prev: State, s: State, scene: Scene): Path[] {
  const { stock, pile, before, now, speed, incoming } = scene;
  const { who, mode } = s.event;
  const hand = (seat: number | null | undefined) => {
    if (seat == null) return;
    const spot = scene.seat(seat);
    if (spot) return { ...spot, width: stock.width * 0.38 };
  };
  const actor = hand(who);
  const drop = takeDrop(prev);
  const next: Path[] = [];
  const removed = prev.p[0].h.filter((card) => !now.has(card.id));
  const origin = (id: number) => drop?.get(id) ?? before.get(id);
  const destination = incoming === undefined ? undefined : now.get(incoming);
  const travel = (kind: Path['kind'], from?: Spot, to?: Spot, type?: string) => {
    if (from && to)
      next.push({
        kind,
        from,
        to,
        type,
        ...flightTime(speed),
        incoming: to === destination ? incoming : undefined,
      });
  };
  // Movement uses the prior public action and the viewer's own hand only.
  // No card from another seat's private holding may be mounted in the overlay.
  const source = prev.pending;
  const deck =
    source?.key === 'bottom' ? { ...stock, y: stock.y + stock.width * 0.24, angle: 5 } : stock;
  if (mode === 'draw') travel(mode, deck, destination ?? actor);
  if (mode === 'insert') travel(mode, actor, stock);
  if (mode === 'swap_hand') {
    const other = hand(source?.target);
    travel(mode, actor, other);
    travel(mode, other, actor);
  }
  if (mode === 'gift' || mode === 'steal') {
    const donor = mode === 'gift' ? who : source?.target;
    const receiver = mode === 'gift' ? source?.source : who;
    const card = donor === 0 && removed.length === 1 ? removed[0] : undefined;
    const from = card ? origin(card.id) : undefined;
    travel(mode, from ?? hand(donor), destination ?? hand(receiver), card?.type);
  }
  if (mode === 'reclaim') {
    travel(mode, pile, destination ?? actor, s.event.faces[0]);
    return next;
  }
  const face = s.face;
  if (!pile || !face || face.num <= prev.serial || !face.faces.length) return next;
  const seat = hand(face.who);
  if (!seat) return next;
  face.faces.forEach((type, i) => {
    const pose = discardPose(i, face.faces.length);
    const to = {
      ...pile,
      x: pile.x + pile.width * pose.dx,
      width: pile.width * pose.scale,
      angle: pose.angle,
    };
    const at = removed.findIndex((card) => card.type === type);
    const id = at < 0 ? undefined : removed.splice(at, 1)[0].id;
    const spot = id === undefined ? undefined : origin(id);
    const from = type === 'bomb' ? deck : face.who === 0 && spot ? spot : seat;
    next.push({ kind: 'play', type, from, to, ...flightTime(speed, i) });
  });
  return next;
}
