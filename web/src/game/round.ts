import { motionEnabled, tableMotion, fromBottom, bottomMs } from './timing';
import { revealMode } from '../../../shared/hand-visibility.mjs';
import {
  useGame,
  playbackRate,
  none,
  notify,
  open,
  patch,
  persistentTool,
  read,
  type Sheet,
} from '../app/store';
import { desktop } from '../app/desktop';
import { addedCard } from './presentation';
import { transfers, trading } from './transfers';
import { brain, onlineView, rules, sessions, soloView } from './core';
import { inviteCode, memoryKey, remember, sessionItem, vault } from './storage';
import type { Move, Room, Session, View } from './types';

export interface SoloContext {
  id: string;
  recorded: boolean;
  revealed: boolean;
  chat: ReturnType<typeof brain.createChat>;
  budget: number;
}
export const contexts = new WeakMap<Session, SoloContext>();

// Sharing is independent of legal moves, replay, targeting and the action lock.
export function revealHand() {
  const { table, solo, send } = read();
  if (!table || blocked() || table.s.p[0].publicHand) return;
  const mode = revealMode(table, 0);
  if (!mode) return;
  if (solo) {
    const ctx = contexts.get(solo)!;
    ctx.revealed = true;
    sessionItem(memoryKey + '.revealed', ctx.id);
    patch({ table: soloView(solo, true) });
  } else {
    const { roundId } = table.s;
    if (roundId === undefined || !send({ type: 'act', action: 'revealHand', roundId, mode }))
      return notify('连接中，请稍后再试');
  }
}

const reset = {
  choice: none,
  tool: undefined,
  panels: [],
  stickers: {},
  waiting: false,
  speech: undefined,
  toast: '',
  dealing: false,
  dealt: 0,
  incoming: undefined,
  transfer: undefined,
  fast: false,
};
export function startSolo(n: number, restored?: Session) {
  const solo = restored ?? sessions.create(n);
  // randomUUID is unavailable on plain HTTP when testing from a phone on the LAN.
  const id =
    (restored && sessionItem(memoryKey + '.aiRound')) ||
    (crypto.randomUUID?.() ??
      Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) =>
        n.toString(16).padStart(8, '0'),
      ).join(''));
  const revealed = !!restored && sessionItem(memoryKey + '.revealed') === id;
  const recorded = !!restored && sessionItem(memoryKey + '.trace') === id;
  contexts.set(solo, {
    id,
    revealed,
    recorded,
    chat: brain.createChat(),
    budget: brain.roundBudget,
  });
  sessionItem(memoryKey + '.aiRound', id);
  remember('seats', n);
  const dealing = !restored && motionEnabled();
  const table = soloView(solo, revealed);
  patch({ ...reset, table, solo, seats: n, round: read().round + 1, dealing, mode: 'solo' });
  if (!restored) vault.save(solo);
  if (restored && desktop.matches && solo.s.serial > 1 && solo.s.phase !== 'end')
    notify('已恢复上一局 · ' + n + ' 人桌');
  promptFor(table);
}
export function restore() {
  if (inviteCode) return;
  const saved = vault.load();
  if (saved) startSolo(saved.s.n, saved);
}
export function home(mode: 'solo' | 'online' = 'solo') {
  if (read().solo) {
    for (const suffix of ['', '.aiRound', '.trace', '.revealed'])
      sessionItem(memoryKey + suffix, null);
  }
  patch({ ...reset, mode, table: null, solo: null, room: null, round: read().round + 1 });
}

function actionChanged(last: View, table: View | null) {
  return (
    !table ||
    last.s.serial !== table.s.serial ||
    last.s.phase !== table.s.phase ||
    last.humanAction() !== table.humanAction() ||
    last.s.reactionId !== table.s.reactionId
  );
}

// Let a bomb land or a reader finish before showing an automatic prompt.
// Newer moves and manually opened controls supersede the pending prompt.
function deferPrompt(table: View, kind: Sheet, delay: number | 'untilClosed') {
  const { round, choice } = read();
  const show = () => {
    unsubscribe();
    open(kind);
  };
  const reading = delay === 'untilClosed';
  const timer = reading ? undefined : window.setTimeout(show, delay);
  const unsubscribe = useGame.subscribe((next) => {
    const superseded = reading
      ? next.panels.length > 0 || next.waiting || next.choice !== choice
      : next.panels.some((p) => p.kind === kind);
    if (next.round !== round || actionChanged(table, next.table) || superseded) {
      window.clearTimeout(timer);
      unsubscribe();
    } else if (reading && !next.tool) show();
  });
}
function promptFor(table: View, previous?: View | null) {
  const { s } = table;
  let kind: Sheet | undefined;
  if (s.phase === 'end') kind = 'finish';
  else if (s.event.mode === 'out' && s.event.who === 0) kind = 'out';
  else if (table.humanAction()) {
    if (s.phase === 'alter') kind = 'order';
    else if (s.phase === 'defuse') kind = 'placement';
    else if (s.phase === 'reclaim') kind = 'reclaim';
    else if (s.event.mode === 'peek' && s.event.who === 0) kind = 'memory';
  }
  if (!kind) return;
  if (
    previous &&
    s.serial === previous.s.serial + 1 &&
    motionEnabled() &&
    (kind === 'placement' || (kind === 'finish' && s.event.mode === 'out'))
  ) {
    const flight = tableMotion() && fromBottom(previous.s, s) ? bottomMs : 340;
    const impact = kind === 'placement' ? 370 : desktop.matches ? 720 : 380;
    return deferPrompt(table, kind, flight + impact);
  }
  // On a phone, finish reading a deliberately opened tool before dealing into its space.
  if (persistentTool(false) && !desktop.matches && kind !== 'finish' && kind !== 'placement')
    return deferPrompt(table, kind, 'untilClosed');
  open(kind);
}
function arrivals(table: View) {
  const { table: prev, paused, transfer, incoming } = read();
  const { s } = table;
  if (!prev || paused || !motionEnabled()) return { incoming: undefined, transfer: undefined };
  if (prev.s.serial === s.serial) return { incoming, transfer };
  const rate = read().fast && table.humanAction() ? read().speed : playbackRate(read());
  return { incoming: addedCard(prev.s, s), transfer: transfers(prev.s, s, rate) };
}
export function receive(room: Room) {
  const { table: last, room: old, round } = read();
  if (!room.state) {
    patch({
      ...(last ? reset : {}),
      room,
      table: null,
      solo: null,
      link: 'open',
      mode: 'online',
      waiting: false,
    });
    return;
  }
  const table = onlineView(room.state);
  const next = !last || old?.code !== room.code || last.s.roundId !== table.s.roundId;
  const changed = next || actionChanged(last, table);
  if (next) {
    // A restored or mid-game connection already has a hand. Only a fresh
    // round seen from the lobby or the previous result gets an opening deal.
    const dealing =
      old?.code === room.code &&
      read().link === 'open' &&
      table.s.serial === 1 &&
      table.s.event.mode === 'deal' &&
      motionEnabled();
    patch({
      ...reset,
      dealing,
      round: round + 1,
      table,
      room,
      solo: null,
      link: 'open',
      mode: 'online',
    });
  } else {
    const picking = read().choice.stealSlot;
    const acknowledged =
      picking !== undefined && (table.s.pending?.slot === picking || table.s.p[0].takeover);
    const updates = changed || acknowledged ? { waiting: false, choice: none } : {};
    const panels = changed
      ? read().panels.filter((p) => ['rules', 'codex'].includes(p.kind))
      : read().panels;
    patch({
      room,
      table,
      ...arrivals(table),
      dealing: read().dealing && !changed,
      link: 'open',
      panels,
      ...updates,
    });
  }
  if (changed) promptFor(table, next ? undefined : last);
}

// Table updates invalidate playable IDs, but only playing or giving away the
// selected cards should dismiss their automatic preview.
function afterMove(move?: Move) {
  return {
    choice: none,
    panels: [],
    tool: move ? persistentTool(move.action === 'play' || move.action === 'give') : read().tool,
  };
}
export function commitSolo(game: Session, move?: Move) {
  if (read().solo !== game) return;
  const table = soloView(game, contexts.get(game)?.revealed);
  const previous = read().table;
  vault.save(game);
  patch({
    table,
    ...arrivals(table),
    fast: read().fast && !table.humanAction() && table.s.phase !== 'end',
    ...afterMove(move),
  });
  promptFor(table, previous);
}
function execute(game: Session, m: Move) {
  switch (m.action) {
    case 'draw':
      return game.draw();
    case 'play':
      return game.play(m.ids, m.target, m.wanted);
    case 'steal':
      return game.s.serial === m.serial && game.steal(m.slot);
    case 'give':
      return game.gift(m.cardId);
    case 'react':
      return game.react(0, m.stop);
    case 'reorder':
      return game.alter(m.order);
    case 'hide':
      return game.insert(m.at);
    case 'reclaim':
      return game.reclaim(m.discardId);
  }
}

export function blocked() {
  const { room, link, dealing, paused, waiting, transfer } = read();
  return dealing || trading(transfer) || paused || waiting || Boolean(room && link !== 'open');
}
export function submit(move: Move) {
  const { solo, table, send, room } = read();
  if (!table?.humanAction() || blocked()) return false;
  if (solo) {
    if (!execute(solo, move)) return false;
    commitSolo(solo, move);
    return true;
  }
  if (
    !room ||
    !send({
      type: 'act',
      ...move,
      reactionId: move.action === 'react' ? table.s.reactionId : undefined,
    })
  ) {
    notify('连接中，请稍后再试');
    return false;
  }
  patch({ waiting: true, ...afterMove(move) });
  return true;
}
export function canPlay(table: View, key: string | null) {
  if (!key) return false;
  if (key === 'five') return table.reclaimOptions().length > 0;
  return !rules.needsTarget(key) || table.targets(key).length > 0;
}
