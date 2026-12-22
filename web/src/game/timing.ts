import { desktop } from '../app/desktop';
import type { State } from './types';

export const bottomMs = 740;
export const gatherMs = 2100;
export const mixMs = 1840;
export const turnOverMs = 860;
export const searchMs = 820;
export const takeMs = 1150;
export const foldMs = 1580;
export const stealMs = 580;
export const peekLiftMs = 360;
export const peekLiftGapMs = 180;
export const peekReturnMs = 420;
export const peekReturnGapMs = 280;

export function previewTiming(remaining: number) {
  const count = Math.min(3, remaining);
  const gaps = Math.max(0, count - 1);
  return {
    count,
    open: peekLiftMs + gaps * peekLiftGapMs + 260,
    close: peekReturnMs + gaps * peekReturnGapMs,
  };
}

// Long public gestures need one readable beat before the next solo bot.
// Room clocks and player actions are never gated on animation completion.
export function motionEnabled() {
  return !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches;
}
export function tableMotion() {
  return desktop.matches && motionEnabled();
}
export function fromBottom(before: State, now: State) {
  return before.pending?.key === 'bottom' && ['draw', 'defuse', 'out'].includes(now.event.mode);
}
// The public play can be followed by one or more counter-vetoes.
export function resolvedBottom(s: State) {
  return s.log.slice(1).find((e) => e.mode !== 'nope')?.faces[0] === 'bottom';
}
export function motionBeat(s: State) {
  if (s.phase === 'steal') return s.pending?.slot == null ? 680 : 860;
  if (s.event.mode === 'insert' && s.event.who === 0 && motionEnabled()) return foldMs + 160;
  if (s.event.mode === 'shuffle' && s.deck.length >= 2 && motionEnabled()) return mixMs;
  if (s.event.who && ['peek', 'arrange', 'arranged'].includes(s.event.mode) && motionEnabled()) {
    const { open, close } = previewTiming(s.deck.length);
    return s.event.mode === 'peek' ? open + close : s.event.mode === 'arrange' ? open : close;
  }
  if (!tableMotion()) return 0;
  switch (s.event.mode) {
    case 'catomic':
      return gatherMs;
    case 'swap_tb':
      return turnOverMs;
    case 'reclaim-ready':
      return searchMs;
    case 'reclaim':
      return takeMs;
    case 'reverse':
    case 'attack':
    case 'cancel':
      return 640;
    case 'out':
      return 1390;
    case 'defuse':
      return 1080;
    case 'insert':
      return 590;
    case 'draw':
      return resolvedBottom(s) ? bottomMs : 0;
    default:
      return 0;
  }
}
