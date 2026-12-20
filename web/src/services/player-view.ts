import { read } from '../app/store';
import { handOf, rules } from '../game/core';
import type { Card, View } from '../game/types';
import {
  activeSeat,
  dealCount,
  deckCount,
  eventLine,
  remainingBombs,
  requestTypes,
  discardChoices,
  hintFor,
  rankOf,
} from '../game/presentation';
import { blocked, canPlay } from '../game/round';
import { fivePossible, selected } from '../game/selection';

// Project only what the local player can see. Slots refer to screen order,
// never the underlying IDs, hands of other players, or hidden draw pile.
const present = (type: string) => ({ name: rules.name(type), effect: rules.C[type].note });
const reveal = (cards: Card[]) =>
  cards.map(({ type }, i) => ({ slot: 'p' + (i + 1), ...present(type) }));
const names = {
  detail: 'preview',
  placement: 'place',
  seats: 'seat',
  hand: 'spread',
  out: 'eliminated',
} as const;
function dialogName() {
  const kind = read().panels.at(-1)?.kind;
  return kind && kind in names ? names[kind as keyof typeof names] : (kind ?? null);
}
function actionList(table: View, key: string | null, held: boolean) {
  const { s } = table,
    mine = s.p[0],
    human = table.humanAction();
  const { choice, paused, panels: stack, inspector, solo } = read();
  const panel = stack.at(-1)?.kind;
  const actions: string[] = [],
    panels: string[] = [];
  const block = paused
    ? 'hidden'
    : held
      ? 'pointer'
      : blocked()
        ? 'cooldown'
        : !panel && !human && s.phase !== 'end'
          ? 'computer'
          : null;
  const result = { actions, panels, blocked: block };
  if (held || paused) return result;
  if (panel) panels.push('close');
  else if (!blocked()) {
    if (inspector) panels.push('close');
    if (mine.h.length) panels.push('detail');
    if (choice.targeting) panels.push('cancelTarget');
    if (human) {
      if (s.phase === 'turn' && !choice.ids.length && mine.known.length) panels.push('memory');
      if (s.phase === 'defuse') panels.push('placement');
      if (s.phase === 'alter') panels.push('order');
      if (s.phase === 'reclaim') panels.push('reclaim');
    }
  }
  if (panels.length) actions.push('miao_panel');
  if (blocked()) return result;
  if (
    solo &&
    s.phase !== 'reclaim' &&
    (!panel || ['finish', 'out', 'seats', 'menu'].includes(panel))
  )
    actions.push('miao_restart');
  if (!human) return result;
  if (
    (!panel || panel === 'hand') &&
    !choice.targeting &&
    ['turn', 'favor'].includes(s.phase) &&
    mine.h.length
  )
    actions.push('miao_select');
  if (!panel && s.phase === 'turn') {
    if ((!choice.five || key === 'five') && canPlay(table, key)) actions.push('miao_play');
    if (!choice.targeting) actions.push('miao_draw');
  }
  if (!panel && s.phase === 'reaction') actions.push('miao_react');
  if (!panel && s.phase === 'favor' && choice.ids.length === 1) actions.push('miao_give');
  if (s.phase === 'reclaim' && (!panel || panel === 'reclaim')) actions.push('miao_take_discard');
  if (s.phase === 'alter' && panel === 'order') actions.push('miao_reorder');
  if (s.phase === 'defuse' && (!panel || panel === 'placement')) actions.push('miao_hide');
  return result;
}
function detailFields(table: View) {
  const { s } = table,
    q = s.pending,
    human = table.humanAction(),
    mine = s.p[0];
  const { panels, inspector, choice } = read(),
    panel = panels.at(-1);
  const detail =
    panel?.kind === 'detail'
      ? panel.card
      : !panel && matchMedia('(min-width:1050px) and (min-height:600px)').matches
        ? inspector
        : undefined;
  const visible: Record<string, unknown> = {};
  if (detail) visible.detail = present(detail);
  if (panel?.kind === 'memory') visible.reveal = reveal(mine.known);
  if (s.phase === 'end') visible.result = { winnerSeat: s.winner! + 1, rank: rankOf(table) };
  if (s.attacked && s.phase === 'turn') visible.due = s.due;
  if (!human) return visible;
  if (s.phase === 'turn') {
    if (s.fiveEnabled) visible.fiveAvailable = fivePossible(table);
    if (!choice.ids.length && mine.known.length) visible.knownCount = mine.known.length;
  }
  if (s.phase === 'reaction' && q)
    visible.reaction = {
      sourceSeat: q.source + 1,
      name: q.title,
      targetSeat: q.target === null ? null : q.target + 1,
      negated: q.negated,
      effect: q.key && hintFor(q.key),
    };
  if (s.phase === 'favor' && q) visible.giveTo = q.source + 1;
  if (s.phase === 'reclaim')
    visible.discards = discardChoices(table).map((c, i) => ({
      slot: 'd' + (i + 1),
      ...present(c.type),
      count: c.count,
    }));
  if (s.phase === 'defuse')
    visible.placement = {
      min: 1,
      max: s.deck.length + 1,
      ...(panel?.kind === 'placement' && {
        current: (panel.value ?? Math.floor(s.deck.length / 2)) + 1,
      }),
    };
  if (s.phase === 'alter' && panel?.kind === 'order' && q?.top) {
    const top = q.top;
    visible.reveal = reveal(top);
    visible.stagedOrder = (panel.order ?? top.map((c) => c.id)).map(
      (id) => 'p' + (top.findIndex((c) => c.id === id) + 1),
    );
  }
  return visible;
}

export function playerBoard(held: boolean) {
  const { table, round, choice, seats, mode, paused, dealing, dealt, incoming } = read();
  const common = { players: table?.s.n ?? seats, dialog: dialogName(), humanSeat: 1 };
  if (!table || dealing)
    return {
      ...common,
      phase: dealing ? 'dealing' : 'setup',
      turn: dealing ? 1 : 0,
      blocked: dealing ? 'dealing' : paused ? 'hidden' : held ? 'pointer' : 'setup',
      actorSeat: null,
      alive: true,
      hand: table
        ? handOf(table.s)
            .slice(0, dealCount(table.s, 0, dealt))
            .map((c, i) => ({ ...present(c.type), slot: 'h' + (i + 1), selected: false }))
        : [],
      opponents: table
        ? table.s.p.slice(1).map((p, i) => ({
            name: p.name,
            seat: i + 2,
            alive: true,
            count: dealCount(table.s, i + 1, dealt),
          }))
        : [],
      remaining: table ? deckCount(table.s, dealt) : null,
      message: dealing ? '正在按座位发牌' : '选人数后开始发牌',
      recent: [],
      lastPlay: null,
      selected: [],
      selection: null,
      targets: [],
      panels: [] as string[],
      actions: !table && mode === 'solo' && !held && !paused ? ['miao_restart'] : [],
    };
  const { s } = table,
    face = s.face;
  const hand = handOf(s).map((c, i) => ({
    slot: 'h' + (i + 1),
    ...(incoming === c.id ? { name: '翻牌中', effect: '抵达手牌位后显示' } : present(c.type)),
    selected: choice.ids.includes(c.id),
  }));
  const key = rules.classify(selected(table, choice.ids));
  const aim = !!key && rules.needsTarget(key) && s.phase === 'turn' && table.humanAction();
  return {
    ...common,
    phase: s.phase,
    turn: s.turn,
    actorSeat: s.phase === 'end' ? null : (activeSeat(table) ?? s.actor) + 1,
    alive: s.p[0].alive,
    hand,
    remaining: s.deck.length,
    bombs: remainingBombs(table),
    opponents: s.p.slice(1).map((p, i) => ({
      seat: i + 2,
      name: p.name,
      alive: p.alive,
      count: p.alive ? p.h.length : 0,
    })),
    message: eventLine(s.event, s, incoming),
    recent: s.log.slice(0, 5).map((e) => ({
      mark: 'r' + round + '-' + e.num,
      turn: e.turn,
      message: eventLine(e, s, incoming),
    })),
    lastPlay: face
      ? { seat: face.who + 1, cards: face.faces.map(rules.name), message: face.text }
      : null,
    selected: hand.filter((c) => c.selected).map((c) => c.slot),
    selection: key
      ? {
          name: rules.name(key),
          effect: hintFor(key),
          requiresTarget: aim,
          requiresName: key === 'triple',
        }
      : null,
    targets: aim ? table.targets(key).map((i) => i + 1) : [],
    ...(aim && key === 'triple' && { requestNames: requestTypes.map(rules.name) }),
    choosingTarget: choice.targeting,
    targetSeat: choice.aim === undefined ? null : choice.aim + 1,
    requestName: choice.wanted ? rules.name(choice.wanted) : null,
    ...detailFields(table),
    ...actionList(table, key, held),
  };
}
