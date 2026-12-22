import { rules } from './core';
import type { Card, State } from './types';
import { bottomMs, fromBottom, motionEnabled, stealMs, tableMotion, takeMs } from './timing';
import { flightTime } from './presentation';

// Only public seat numbers and counts pass to the other players' mini hands.
export interface Transfer {
  from?: number;
  to: number;
  before: number;
  donorCount: number;
  duration: number;
  settledAt: number;
  swap: boolean;
  stealSlot?: number;
  ownerCards?: Card[];
}
export function transfers(before: State, now: State, rate: number): Transfer | undefined {
  if (!motionEnabled() || now.serial !== before.serial + 1) return;
  const { mode, who } = now.event;
  if (!['draw', 'gift', 'steal', 'reclaim', 'swap_hand'].includes(mode)) return;
  const swap = mode === 'swap_hand';
  const from =
    swap || mode === 'gift'
      ? who
      : mode === 'steal'
        ? (before.pending?.target ?? undefined)
        : undefined;
  const to = swap ? before.pending?.target : mode === 'gift' ? before.pending?.source : who;
  const slot = mode === 'steal' && before.phase === 'steal' ? before.pending?.slot : null;
  if (to == null || (!swap && !to && slot == null)) return;
  const desk = tableMotion();
  const duration =
    slot != null
      ? stealMs
      : swap
        ? swapMs(rate)
        : desk && fromBottom(before, now)
          ? bottomMs
          : desk && mode === 'reclaim'
            ? takeMs
            : flightTime(rate).duration;
  const refan = to !== 0 && !swap && now.p[to].h.length > rules.startingHandSize;
  return {
    from,
    to,
    before: before.p[to].h.length,
    donorCount: from == null ? 0 : before.p[from].h.length,
    duration,
    settledAt: duration + (refan ? Math.min(200, duration * 0.6) : 0),
    swap,
    stealSlot: slot ?? undefined,
    // The selected card leaves the hand before its neighbours animate home.
    ownerCards: slot == null ? undefined : rules.stealHand(before),
  };
}

function swapMs(speed: number) {
  return Math.max(360, 740 / Math.max(1, speed));
}

export function trading(transfer?: Transfer) {
  return transfer?.swap && (!transfer.to || transfer.from === 0);
}
