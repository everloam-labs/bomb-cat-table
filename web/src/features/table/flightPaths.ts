import { bottomMs, fromBottom, tableMotion } from '../../game/timing';
import type { State } from '../../game/types';
import { flightTime } from '../../game/presentation';
import { discardPose, gatherDelay, takeChoice, takeDrop, type Spot } from './cardMotion';

export interface Path {
  kind: 'deal' | 'play' | 'draw' | 'insert' | 'gift' | 'steal' | 'swap_hand' | 'reclaim' | 'gather';
  from: Spot;
  to: Spot;
  type?: string;
  indexed?: boolean;
  delay: number;
  duration: number;
  count?: number;
  packetSize?: number;
  handSize?: number;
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
  const desk = tableMotion();
  const bottom = desk && fromBottom(prev, s);
  const drop = takeDrop(prev);
  const choice = who === 0 && mode === 'reclaim' ? takeChoice(prev) : undefined;
  const next: Path[] = [];
  const removed = prev.p[0].h.filter((card) => !now.has(card.id));
  const origin = (id: number) => drop?.get(id) ?? before.get(id);
  const destination = incoming === undefined ? undefined : now.get(incoming);
  const travel = (kind: Path['kind'], from?: Spot, to?: Spot, type?: string, handSize?: number) => {
    if (from && to)
      next.push({
        kind,
        from,
        to,
        type,
        handSize,
        ...flightTime(choice || (desk && handSize) ? 1 : speed),
        ...(bottom ? { duration: bottomMs, packetSize: s.deck.length } : {}),
        ...(desk && mode === 'insert' ? { duration: 530, packetSize: prev.deck.length } : {}),
        incoming: to === destination ? incoming : undefined,
      });
  };
  // Movement uses the prior public action and the viewer's own hand only.
  // No card from another seat's private holding may be mounted in the overlay.
  const source = prev.pending;
  const deck =
    !desk && source?.key === 'bottom'
      ? { ...stock, y: stock.y + stock.width * 0.24, angle: 5 }
      : stock;
  if (mode === 'draw') travel(mode, deck, destination ?? actor);
  if (mode === 'insert') travel(mode, actor, stock);
  if (mode === 'swap_hand') {
    const other = hand(source?.target);
    const target = source?.target;
    if (target == null) return next;
    if (prev.p[who].h.length) travel(mode, actor, other, undefined, prev.p[who].h.length);
    if (prev.p[target].h.length) travel(mode, other, actor, undefined, prev.p[target].h.length);
  }
  if (mode === 'gift' || mode === 'steal') {
    const donor = mode === 'gift' ? who : source?.target;
    const receiver = mode === 'gift' ? source?.source : who;
    const card = donor === 0 && removed.length === 1 ? removed[0] : undefined;
    const from = card ? origin(card.id) : undefined;
    travel(mode, from ?? hand(donor), destination ?? hand(receiver), card?.type);
  }
  if (mode === 'reclaim') {
    if (pile && choice) {
      choice.rest.forEach((face, i, rest) => {
        next.push({
          ...face,
          kind: 'gather',
          to: { ...pile, angle: i % 2 ? 5 : -6 },
          delay: gatherDelay(i, rest.length),
          duration: 410,
        });
      });
    }
    // Draw the recovered face above the sweep. It alone owns the handoff.
    travel(mode, choice?.chosen ?? pile, destination ?? actor, s.event.faces[0]);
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
    const timing = flightTime(speed, i);
    if (bottom) {
      timing.duration = type === 'bomb' ? bottomMs : 270;
      if (type !== 'bomb') timing.delay = bottomMs - 130;
    }
    next.push({
      kind: 'play',
      type,
      from,
      to,
      ...timing,
      packetSize: bottom && type === 'bomb' ? s.deck.length : undefined,
    });
  });
  return next;
}
