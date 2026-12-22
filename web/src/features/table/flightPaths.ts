import { departure, rackSpot, visibleCards } from './seatMotion';
import { bottomMs, fromBottom, stealMs, tableMotion } from '../../game/timing';
import type { State } from '../../game/types';
import { flightTime } from '../../game/presentation';
import {
  discardPose,
  gatherDelay,
  stackAngle,
  takeChoice,
  takeDrop,
  type Spot,
} from './cardMotion';

export interface Path {
  kind: 'deal' | 'play' | 'draw' | 'insert' | 'gift' | 'steal' | 'reclaim' | 'gather';
  from: Spot;
  to: Spot;
  type?: string;
  indexed?: boolean;
  delay: number;
  duration: number;
  count?: number;
  packetSize?: number;
  turn?: 'reveal' | 'cover';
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

// The fan is still mounted while the other backs gather. Start the
// handoff on the lifted card, even if its selection spring is unfinished.
function liftedSpot(): Spot | undefined {
  const slot = document.querySelector<HTMLElement>('#pairSpread [aria-pressed=true]');
  const box = slot?.firstElementChild?.getBoundingClientRect();
  if (!slot || !box?.width) return;
  const pose = new DOMMatrixReadOnly(getComputedStyle(slot).transform);
  return {
    x: box.left + box.width / 2,
    y: box.top + box.height / 2,
    width: slot.offsetWidth * Math.hypot(pose.a, pose.b),
    angle: (Math.atan2(pose.b, pose.a) * 180) / Math.PI,
  };
}

export function movePaths(prev: State, s: State, scene: Scene): Path[] {
  const { stock, pile, before, now, speed, incoming } = scene;
  const { who, mode } = s.event;
  const hand = (seat: number | null | undefined, receiving = false) => {
    if (seat == null) return;
    if (seat) {
      const count = (receiving ? s : prev).p[seat].h.length;
      const rack = rackSpot(seat, receiving ? count : Math.min(count, visibleCards));
      if (rack) return rack;
    }
    const spot = scene.seat(seat);
    if (spot) return { ...spot, width: stock.width * 0.38 };
  };
  const actor = hand(who, true);
  const desk = tableMotion();
  const bottom = desk && fromBottom(prev, s);
  const drop = takeDrop(prev);
  const choice = who === 0 && mode === 'reclaim' ? takeChoice(prev) : undefined;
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
        turn: kind === 'reclaim' && who !== 0 ? 'cover' : undefined,
        ...flightTime(choice ? 1 : speed),
        ...(prev.phase === 'steal' && { duration: stealMs }),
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
  if (mode === 'gift' || mode === 'steal') {
    const donor = mode === 'gift' ? who : source?.target;
    const receiver = mode === 'gift' ? source?.source : who;
    const card = donor === 0 && removed.length === 1 ? removed[0] : undefined;
    const from = prev.phase === 'steal' ? liftedSpot() : card ? origin(card.id) : undefined;
    travel(mode, from ?? hand(donor), destination ?? hand(receiver, true), card?.type);
  }
  if (mode === 'reclaim') {
    if (pile && choice) {
      choice.rest.forEach((face, i, rest) => {
        next.push({
          ...face,
          kind: 'gather',
          to: { ...pile, angle: stackAngle(i) },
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
  const rack = face.who ? rackSpot(face.who) : undefined;
  const seat = rack ?? hand(face.who);
  if (!seat) return next;
  const offDeck = Number(face.faces[0] === 'bomb');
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
    const from =
      type === 'bomb'
        ? deck
        : rack
          ? departure(rack, prev.p[face.who].h.length, face.faces.length - offDeck, i - offDeck)
          : (spot ?? seat);
    const timing = flightTime(speed, i);
    if (bottom) {
      timing.duration = type === 'bomb' ? bottomMs : 270;
      if (type !== 'bomb') timing.delay = bottomMs - 130;
    }
    next.push({
      kind: 'play',
      turn: rack && type !== 'bomb' ? 'reveal' : undefined,
      type,
      from,
      to,
      ...timing,
      packetSize: bottom && type === 'bomb' ? s.deck.length : undefined,
    });
  });
  return next;
}
