import { rules } from './core';
import type { Card, View, State, PlayEvent } from './types';

export function flightTime(speed: number, index = 0) {
  return { delay: index * 26, duration: Math.max(155, 340 / Math.max(speed, 1)) };
}

// Opponents already have their hands. Only our undelivered cards remain in the stock.
export function deckCount(s: State, dealt?: number) {
  return s.deck.length + (dealt === undefined ? 0 : s.openingHand - dealt);
}
// A reconnect can skip several moves. Never replay an old draw as a fresh transfer.
export function addedCard(before: State, now: State) {
  if (
    now.serial !== before.serial + 1 ||
    !['draw', 'gift', 'steal', 'reclaim'].includes(now.event.mode)
  )
    return;
  const known = new Set(before.p[0].h.map((c) => c.id));
  return now.p[0].h.find((c) => !known.has(c.id))?.id;
}

export function eventLine(event: PlayEvent, s: State, incoming?: number) {
  if (incoming === undefined || event.num !== s.serial) return event.text;
  return event.mode === 'draw' ? '你摸到了一张牌' : '你获得了一张牌';
}
export function activeSeat(table: View) {
  const { s } = table;
  if (s.phase === 'end') return s.winner;
  if (s.phase === 'favor') return s.pending?.target;
  if (s.phase === 'reaction')
    return table.humanAction() ? 0 : (s.pending?.chain?.at(-1) ?? s.actor);
  return s.actor;
}

export function remainingBombs(table: View) {
  return Math.max(0, table.alive() - 1 - Number(table.s.phase === 'defuse'));
}

export function defusedCount(s: State, seat: number) {
  const count = s.p[seat]?.defusedCount;
  if (typeof count === 'number' && Number.isInteger(count)) return count;
  return s.log.reduce(
    (sum, event) => sum + Number(event.who === seat && event.mode === 'defuse'),
    0,
  );
}

export const requestTypes = rules.keys.filter((type) => type !== 'bomb');

export function discardChoices(table: View) {
  const byType = new Map<string, Card & { count: number }>();
  for (const card of table.reclaimOptions()) {
    const group = byType.get(card.type);
    if (group) group.count++;
    else byType.set(card.type, { ...card, count: 1 });
  }
  return Array.from(byType.values());
}

export function hintFor(key: string) {
  return (rules.combos[key] ?? rules.C[key])?.hint;
}
export function rankOf(table: View) {
  const { n, dead, winner } = table.s;
  return winner === 0 ? 1 : n - dead.indexOf(0);
}
