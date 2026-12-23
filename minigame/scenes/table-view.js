'use strict';

const rules = require('../core/engine.js');
const STAMPS = { save: '泻火', counter: '反制', combo: '巧取', last: '守擂' };
const EVENTS = {
  play: '出牌',
  draw: '摸牌',
  out: '触雷出局',
  nope: '否决',
  defuse: '泻火',
  arranged: '改写牌顶',
  insert: '藏回炸弹',
  attack: '转嫁回合',
  peek: '预见未来',
  shuffle: '洗牌',
  gift: '给牌',
  steal: '拿牌',
  reverse: '反转',
  swap_tb: '交换顶底',
  swap_hand: '互换手牌',
  catomic: '聚雷术',
  reclaim: '收回弃牌',
};
const EFFECT_TEXT = {
  attack: '让对手接额外回合',
  reverse: '改变轮转方向并免摸一次',
  peek: '先看顶部，再决定要不要摸',
  defuse: '消耗一张泻火继续留在桌上',
  nope: '打断当前行动',
  out: '触雷且无泻火',
  swap_hand: '交换出牌后余下的整手牌',
  catomic: '炸弹集中到牌顶',
  insert: '回插位置不公开',
  draw: '摸牌结束当前一回合',
  reclaim: '从公开弃牌堆回收一张',
};
function label(s, i) {
  return i === 0 ? '你' : (s.p[i]?.name ?? '对手');
}
function eventRows(s, { bots = false } = {}) {
  // Summaries use the actual public event, not generated reasoning, model
  // prompts, guessed motives, hands, known cards or hidden insert positions.
  return (s?.log ?? [])
    .filter(
      (e) => EVENTS[e.mode] && (!bots || (e.who > 0 && (!s.p[e.who]?.kind || s.p[e.who].kind === 'bot'))),
    )
    .map((e) => ({
      turn: e.turn,
      seat: label(s, e.who),
      action: EVENTS[e.mode],
      ...(bots && EFFECT_TEXT[e.mode] ? { effect: EFFECT_TEXT[e.mode] } : {}),
      ...(e.faces?.length ? { cards: e.faces.filter((k) => Object.hasOwn(rules.C, k)).map(rules.name) } : {}),
    }));
}

// The room server rotates the viewer to seat zero. Project the allowed
// surface again before giving anything to a renderer, even if a future
// server version accidentally includes additional model or inventory data.
function projectRoom(snapshot) {
  const { code, phase, isHost, maxSeats, fillBots } = snapshot;
  const roster = (snapshot.roster ?? []).map(
    ({ seat, name, kind, connected, avatar, takeover, isHost, isMe }) => ({
      seat,
      name,
      kind,
      connected,
      avatar,
      takeover,
      isHost,
      isMe,
    }),
  );
  const src = snapshot.state;
  if (!src) return { code, phase, isHost, maxSeats, fillBots, roster, state: null };
  const card = (c) => ({ id: c.id, type: c.type });
  const cards = (xs) => (xs ?? []).filter((c) => c && Object.hasOwn(rules.C, c.type)).map(card);
  const int = (n) => (Number.isInteger(n) ? n : undefined);
  const event = (e) =>
    e
      ? {
          num: int(e.num),
          turn: int(e.turn),
          who: int(e.who),
          mode: e.mode,
          text: typeof e.text === 'string' ? e.text.slice(0, 120) : '',
          faces: (e.faces ?? []).filter((k) => Object.hasOwn(rules.C, k)),
        }
      : null;
  const players = (src.p ?? []).map((p, i) => ({
    takeover: !!p.takeover,
    name: String(p.name ?? ''),
    avatar: p.avatar,
    kind: p.kind,
    alive: !!p.alive,
    defusedCount: p.defusedCount,
    nopeCount: p.nopeCount,
    h: i === 0 ? cards(p.h) : Array.from({ length: p.h?.length ?? 0 }, () => ({ type: 'hidden' })),
    known: i === 0 ? cards(p.known) : [],
  }));
  const q = src.pending;
  let pending = null;
  if (q) {
    if (src.phase === 'reaction' || src.phase === 'favor')
      pending = {
        target: int(q.target),
        source: int(q.source),
        key: q.key,
        negated: !!q.negated,
        title: rules.name(q.key) ?? String(q.title ?? ''),
      };
    if (src.phase === 'steal') pending = blindChoice(src, players, q);
    if (src.phase === 'alter') pending = { top: src.actor === 0 ? cards(q.top) : [] };
    if (src.phase === 'reclaim') pending = { paid: (q.paid ?? []).filter(Number.isInteger) };
  }
  const {
    roundId,
    reactionId,
    actor,
    dir,
    due,
    turn,
    serial,
    winner,
    serverNow,
    canReact,
    reactionEndsAt,
    openingHand,
    fiveEnabled,
    speech,
    aiTrace,
  } = src;
  const state = {
    roundId,
    reactionId,
    actor,
    dir,
    due,
    turn,
    serial,
    winner,
    serverNow,
    canReact,
    reactionEndsAt,
    openingHand,
    fiveEnabled,
    deck: Array.from({ length: src.deck?.length ?? 0 }, () => null),
    phase: src.phase,
    n: players.length,
    p: players,
    pending,
    discard: cards(src.discard),
    stamps: (src.stamps ?? []).filter((k) => Object.hasOwn(STAMPS, k)),
    dead: (src.dead ?? []).filter(Number.isInteger),
    event: event(src.event),
    face: event(src.face),
    log: (src.log ?? []).slice(0, 160).map(event).filter(Boolean),
    ...(speech ? { speech } : {}),
    ...(src.phase === 'end' && Array.isArray(aiTrace) ? { aiTrace } : {}),
  };
  return { code, phase, isHost, maxSeats, fillBots, roster, state };
}

// A position is shared with everyone. Only the owner can resolve it to a card,
// and only when that card is still in their own current hand.
function blindChoice(s, players, preview) {
  const { source, target } = s.pending;
  const count = players[target]?.h.length;
  if (source !== s.actor || !Number.isInteger(target) || source === target || !count) return null;
  const { slot, selectedId } = preview;
  const picked = Number.isInteger(slot) && slot >= 0 && slot < count;
  const pending = { key: 'pair', source, target, slot: picked ? slot : null };
  if (target === 0 && Array.isArray(preview.ownerIds) && preview.ownerIds.length === count)
    pending.ownerIds = preview.ownerIds.filter((id) => players[0].h.some((c) => c.id === id));
  if (target === 0 && picked && Number.isInteger(selectedId) && players[0].h.some((c) => c.id === selectedId))
    pending.selectedId = selectedId;
  return pending;
}

function soloChoice(s, preview) {
  const p = s.p.map((player, i) =>
    i ? { ...player, h: player.h.map(() => ({ type: 'hidden' })), known: [] } : player,
  );
  return { ...s, p, deck: s.deck.map(() => null), pending: blindChoice(s, p, preview) };
}

// A draft belongs only to the viewer. Support both sequential choices and
// swapping faces directly on the table without sending intermediate changes.
function orderTopCards(top, draft, id, swapWith) {
  const ids = top.map((c) => c.id);
  if (!ids.includes(id)) return null;
  if (swapWith === undefined)
    return draft.includes(id) ? draft.slice(0, draft.indexOf(id)) : [...draft, id];
  const order = draft.length === ids.length ? [...draft] : ids;
  const a = order.indexOf(id);
  if (a < 0) return null;
  if (Number.isInteger(swapWith?.insert)) {
    if (swapWith.insert < 0 || swapWith.insert >= ids.length) return null;
    order.splice(a, 1);
    order.splice(swapWith.insert, 0, id);
    return order;
  }
  if (id === swapWith || !order.includes(swapWith)) return null;
  const b = order.indexOf(swapWith);
  [order[a], order[b]] = [order[b], order[a]];
  return order;
}

module.exports = { orderTopCards, label, STAMPS, eventRows, projectRoom, soloChoice };
