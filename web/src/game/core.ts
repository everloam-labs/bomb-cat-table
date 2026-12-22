import { publicHand } from '../../../shared/hand-visibility.mjs';
import type { Card, Session, State, View } from './types';

// One typed boundary around the browser exports of the shared UMD modules.
// The same files run unchanged in Node and the synchronized WeChat package.
interface Rules {
  C: Record<string, { name: string; hint: string; note: string; art: number; color: string }>;
  keys: string[];
  names: string[];
  startingHandSize: number;
  stealHand(state: State): Card[] | undefined;
  cats: string[];
  singles: string[];
  combos: Record<string, { name: string; hint: string }>;
  count(type: string, n: number, legacy?: boolean): number;
  name(type: string): string;
  classify(cards: Card[]): string | null;
  match(cards: Card[]): boolean;
  needsTarget(key: string): boolean;
  interval(state: State, speed: number, changed?: boolean): number;
  suggestion(view: View): { ids: number[]; message: string };
  game(n: number, rng: () => number, loaded: State): View;
}
interface Stock {
  stockHi: string;
  faceStock: string;
  stockLow: string;
  stockBorder: string;
  artMat: string;
  artKeyline: string;
  laminate: string;
  cutEdge: string;
}
interface Meta {
  cardKind(type: string): 'bomb' | 'defuse' | 'cat' | 'action';
  CARD_STOCKS: Record<string, Stock>;
  QUIPS: Record<string, string>;
  CODEX_GROUPS: { id: string; label: string; types: string[] }[];
  deckCountSummary(type: string): string;
}
interface Pick {
  key: string;
  desc: string;
  args: unknown[];
}
interface Chat {
  recentQuips: string[][];
  tableChat: string[];
  emote(name: string, id: string): void;
  say(i: number, name: string, key: string, text: string, time: number): string;
}
interface Brain {
  roundBudget: number;
  models: string[];
  faces: Record<string, string>;
  createChat(): Chat;
  responder(game: View): number | undefined;
  choices(game: View, i: number, phase?: string): Pick[];
  payload(
    game: View,
    i: number,
    persona: string,
    picks: Pick[],
    emote?: string,
    recent?: string[],
    chat?: string[],
  ): { publicPlayers: { publicHand?: string[] }[] };
}
interface Sessions {
  create(n: number): Session;
  vault(
    get: () => Storage,
    key: string,
  ): { load(): Session | null; save(session: Session): boolean };
}
export interface Deal {
  seat: number;
  card: number;
  delay: number;
  duration: number;
}
interface Opening {
  plan(n: number, options: { cardsPerSeat: number }): { steps: Deal[]; end: number };
  botBeat(ms: number, options: { speed: number; mode: string }): number;
}
const shared = window as typeof window & {
  NightMarket: Rules;
  MiaoCardMeta: Meta;
  MiaoSession: Sessions;
  MiaoAI: Brain;
  MiaoOpening: Opening;
};
export const {
  NightMarket: rules,
  MiaoCardMeta: meta,
  MiaoSession: sessions,
  MiaoAI: brain,
  MiaoOpening: opening,
} = shared;
export const sizes = rules.names.slice(1).map((_, i) => i + 2);
export const deckSize = (n: number) =>
  rules.keys.reduce((sum, key) => sum + rules.count(key, n), 0) - n * rules.startingHandSize;
// React views are immutable snapshots. Share one ordered hand per snapshot
// across the rail, hit testing, landing measurements and auxiliary panels.
const ordered = new WeakMap<State, readonly Card[]>();
export function handOf(s: State) {
  let cards = ordered.get(s);
  if (!cards) {
    cards = s.p[0].h.slice().sort((a, b) => rank(a) - rank(b) || a.id - b.id);
    ordered.set(s, cards);
  }
  return cards;
}
const rank = (c: Card) => (c.type === 'defuse' ? rules.keys.length : rules.keys.indexOf(c.type));

export function soloView(game: Session, revealed = false): View {
  // Engine methods mutate in place. Give React a stable snapshot between moves.
  const s = structuredClone(game.s);
  if (s.phase === 'steal' && s.pending) {
    const { source, target, key } = s.pending;
    s.pending = { source, target, key, ...game.stealPreview() };
  }
  if (revealed) s.p[0].publicHand = publicHand(game, 0);
  return { ...game, s };
}

// Masked online snapshots expose the read-only engine queries. The only
// write path in a room is an action sent to the authoritative server.
export function onlineView(snapshot: State): View {
  const { s, humanAction, responder, alive, targets, reclaimOptions, next } = rules.game(
    snapshot.n,
    Math.random,
    snapshot,
  );
  return { s, humanAction, responder, alive, targets, reclaimOptions, next };
}
