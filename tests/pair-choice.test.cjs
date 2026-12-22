'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { name, stealHand } = require('../dist/engine.js');
const sessions = require('../dist/session.js');
const { conserve, fixture } = require('./helpers.cjs');
const { table } = require('./room-fixture.cjs');
const { createTableController } = require('../minigame/scenes/table-scene.js');

function pair(game) {
  assert.ok(
    game.play(
      game.s.p[0].h.slice(0, 2).map((c) => c.id),
      1,
    ),
  );
}

test('only a surviving pair opens a blind choice, including a single remaining back', () => {
  const stopped = fixture([['fish', 'fish'], ['nope']]);
  pair(stopped);
  assert.ok(stopped.react(1, true));
  assert.ok(stopped.resolve(true));
  assert.equal(stopped.s.event.mode, 'cancel');
  assert.equal(stopped.selectSteal(0), false);

  const empty = fixture([['fish', 'fish', 'nope'], ['nope']]);
  pair(empty);
  assert.ok(empty.react(1, true));
  assert.ok(empty.react(0, true));
  assert.ok(empty.react(1, false));
  assert.ok(empty.resolve(true));
  assert.equal(empty.s.phase, 'turn');
  assert.match(empty.s.event.text, /没有手牌/);

  const one = fixture([
    ['leaf', 'leaf', 'nope'],
    ['nope', 'skip'],
  ]);
  pair(one);
  assert.ok(one.react(1, true));
  assert.ok(one.react(0, true));
  assert.ok(one.react(1, false));
  assert.ok(one.resolve(true));
  assert.equal(one.s.phase, 'steal');
  assert.equal(one.steal(0), false);
  assert.ok(one.selectSteal(0));
  assert.ok(one.steal(0));
  assert.equal(one.s.p[1].h.length, 0);
  assert.equal(one.s.p[0].h[0].type, 'skip');

  const triple = fixture([['leaf', 'leaf', 'leaf'], ['skip']]);
  assert.ok(triple.play([1, 2, 3], 1, 'skip'));
  assert.ok(triple.react(1, false));
  assert.ok(triple.resolve(true));
  assert.equal(triple.s.phase, 'turn');
  assert.equal(triple.s.event.mode, 'steal');
});

test('replay keeps a private permutation stable and compacts previews without changing legacy results', () => {
  const game = sessions.create(2, 22);
  assert.ok(
    game.play(
      game.s.p[0].h.filter((c) => c.type === 'soda').map((c) => c.id),
      1,
    ),
  );
  const legacy = sessions.resume(game.snapshot());
  assert.ok(legacy.advanceBots());
  assert.equal(legacy.s.event.mode, 'steal');
  assert.deepEqual(sessions.resume(legacy.snapshot()).s, legacy.s);
  const original = structuredClone(game.s.p[1].h);
  assert.ok(game.advanceBots(true));
  assert.equal(game.s.phase, 'steal');
  assert.equal(game.humanAction(), true);
  const slots = game.s.pending.slots.slice();
  assert.deepEqual(new Set(slots), new Set(original.map((c) => c.id)));
  assert.notDeepEqual(
    slots,
    original.map((c) => c.id),
  );
  const serial = game.s.serial;
  for (let i = 0; i < 1500; i++) assert.ok(game.selectSteal(i % slots.length));
  assert.equal(game.s.serial, serial);
  assert.deepEqual(game.s.p[1].h, original);
  assert.deepEqual(game.stealPreview(), { slot: 3 });
  assert.ok(!game.steal(1) && !game.draw() && !game.advanceBots());
  const saved = game.snapshot();
  assert.equal(JSON.parse(saved).moves.length, 3);
  assert.doesNotMatch(saved, /slots|selectedId|ownerIds/);
  const restored = sessions.resume(saved);
  assert.deepEqual(restored.s, game.s);
  assert.ok(restored.steal(3));
  assert.equal(restored.s.p[0].h.at(-1).id, slots[3]);
  assert.deepEqual(
    restored.s.p[1].h,
    original.filter((c) => c.id !== slots[3]),
  );
  assert.equal(restored.steal(3), false);
  assert.deepEqual(sessions.resume(restored.snapshot()).s, restored.s);
  conserve(restored);
});

function begin() {
  const t = table(13);
  const { tokens, room, act, play, clock, state } = t;
  const actor = room.join({ token: tokens[1], pairChoice: true });
  assert.ok(act(0, 'draw'));
  assert.ok(play(1, 'ramen', 1));
  assert.equal(state(0).phase, 'reaction');
  clock.flushOne();
  const { phase, serial, roundId } = state(0);
  assert.equal(phase, 'steal');
  return { ...t, actor, request: { serial, roundId } };
}

test('only the owner resolves a complete fan, even with duplicate faces or a legacy preview', () => {
  const hand = [{id: 1, type: 'leaf'}, {id: 2, type: 'leaf'}, {id: 3, type: 'soda'}];
  const pending = {target: 0, ownerIds: [3, 2, 1], slot: null};
  const state = {phase: 'steal', p: [{h: hand}], pending};
  assert.deepEqual(stealHand(state), [hand[2], hand[1], hand[0]]);
  for (const ownerIds of [undefined, [2, 2, 3], [1, 2, 999], [1, 2]]) {
    Object.assign(pending, {ownerIds, slot: 0, selectedId: 2});
    assert.deepEqual(stealHand(state), [hand[1], hand[0], hand[2]]);
  }
  assert.deepEqual(hand.map(c => c.id), [1, 2, 3]);
  pending.target = 1;
  assert.equal(stealHand(state), undefined);
});

test('three rotated perspectives agree on the selection and only the owner sees its identity', () => {
  const { hand, state, room, tokens, clock, act, request, actor } = begin();
  const initial = hand(2);
  const before = hand(1);
  const order = state(2).pending.ownerIds;
  assert.deepEqual(new Set(order), new Set(initial.map(c => c.id)));
  assert.equal(state(1).pending.ownerIds, undefined);
  assert.equal(state(0).pending.ownerIds, undefined);
  const detached = state(2).pending.ownerIds;
  detached.reverse();
  assert.deepEqual(state(2).pending.ownerIds, order);
  const step = (slot, action = 'selectSteal', who = 1) => act(who, action, { ...request, slot });
  for (const index of [0, 2]) {
    assert.ok(!step(0, 'selectSteal', index));
    assert.ok(!step(0, 'steal', index));
  }
  for (const slot of [null, undefined, -1, 1.25, '1', initial.length]) assert.ok(!step(slot));
  for (const wrong of [{ roundId: 0 }, { serial: 0 }, { serial: undefined }]) {
    assert.ok(!act(1, 'selectSteal', { ...request, slot: 1, ...wrong }));
    assert.ok(!act(1, 'steal', { ...request, slot: 1, ...wrong }));
  }
  assert.ok(!step(0, 'steal'));
  assert.ok(!act(1, 'draw'));
  const seen = [];
  for (let slot = 0; slot < initial.length; slot++) {
    assert.ok(step(slot));
    const chosen = state(2).pending.selectedId;
    assert.equal(order[slot], chosen);
    seen.push(chosen);
    assert.deepEqual(state(1).pending, { key: 'pair', source: 0, target: 1, slot });
    assert.deepEqual(state(0).pending, { key: 'pair', source: 1, target: 2, slot });
    assert.deepEqual(state(2).pending, {
      key: 'pair',
      source: 2,
      target: 0,
      slot,
      selectedId: chosen,
      ownerIds: order,
    });
    assert.deepEqual(hand(1), before);
    assert.deepEqual(hand(2), initial);
    for (const i of [0, 1, 2]) {
      const view = state(i);
      assert.equal(view.serial, request.serial);
      assert.equal(view.event.mode, 'play');
      assert.equal(view.log.length, request.serial);
      assert.ok(view.p.slice(1).every((p) => p.h.every((c) => c.id < 0 && c.type === 'hidden')));
      assert.doesNotMatch(JSON.stringify(view.log), /selectedId|slots|privateType|ownerIds/);
    }
  }
  assert.deepEqual(new Set(seen), new Set(initial.map((c) => c.id)));
  assert.ok(step(1));
  room.leave(tokens[1], actor.connId);
  assert.ok(room.join({ token: tokens[1], pairChoice: true }).reconnected);
  assert.equal(state(2).pending.selectedId, seen[1]);
  assert.deepEqual(state(2).pending.ownerIds, order);
  assert.equal(state(1).pending.slot, 1);
  assert.equal(clock.pending(), 0);
  assert.ok(!step(0, 'steal'));
  assert.ok(step(1, 'steal'));
  assert.ok(!step(1, 'steal'));
  const card = initial.find((c) => c.id === seen[1]);
  assert.deepEqual(hand(1), [...before, card]);
  assert.deepEqual(
    hand(2),
    initial.filter((c) => c.id !== card.id),
  );
  assert.equal(state(2).event.face, card.type);
  assert.ok(state(1).event.text.includes(name(card.type)));
  assert.ok(state(2).event.text.includes(name(card.type)));
  assert.match(state(0).event.text, /拿到一张牌$/);
  assert.ok(!('face' in state(0).event));
  assert.equal(state(0).phase, 'turn');
  assert.equal(state(0).actor, 1);
});

test('a WeChat owner receives previews, and switching to an old client or takeover cannot strand the round', () => {
  const { room, tokens, clock, state, actor } = begin();
  const client = createTableController();
  client.enter({ room: room.snapshotFor(tokens[2]) });
  assert.equal(client.canAct(), false);
  room.leave(tokens[1], actor.connId);
  assert.ok(room.join({ token: tokens[1] }).reconnected);
  assert.ok(clock.flushOne());
  assert.equal(state(1).phase, 'steal');
  assert.ok(Number.isInteger(state(2).pending.selectedId));
  assert.ok(client.receive(room.snapshotFor(tokens[2])));
  assert.deepEqual(client.getView().state.pending, state(2).pending);
  assert.ok(clock.flushOne());
  assert.equal(state(1).phase, 'turn');
  assert.ok(client.receive(room.snapshotFor(tokens[2])));
  assert.equal(client.getView().state.event.mode, 'steal');
  client.leave();

  const host = table(1);
  host.room.join({ token: host.tokens[0], pairChoice: true });
  assert.ok(host.play(0, 'leaf', 1));
  assert.ok(host.clock.flushOne());
  assert.ok(host.room.toggleTakeover(host.tokens[0], 0).ok);
  assert.ok(host.clock.flushOne());
  assert.equal(host.state(0).phase, 'steal');
  const picked = host.state(1).pending.selectedId;
  assert.ok(host.clock.flushOne());
  assert.equal(host.hand(0).at(-1).id, picked);
  host.room.stopAllTimers();
});

test('showing a bot selection preserves the exact seeded transfer and subsequent decisions', () => {
  const legacy = sessions.create(2, 0);
  for (const step of 'dbdbb') assert.ok(step === 'd' ? legacy.draw() : legacy.advanceBots());
  assert.ok(legacy.draw() && legacy.insert(0));
  const preview = sessions.resume(legacy.snapshot());
  let sawPick = false;
  while (!legacy.humanAction()) {
    assert.ok(legacy.advanceBots());
    assert.ok(preview.advanceBots(true));
    if (preview.s.phase === 'steal') {
      sawPick = true;
      assert.equal(preview.s.pending.slot, null);
      assert.ok(preview.advanceBots());
      assert.equal(preview.stealPreview().selectedId, legacy.s.p[1].h.at(-1).id);
      assert.ok(preview.advanceBots());
    }
    assert.deepEqual(preview.s, legacy.s);
  }
  assert.ok(sawPick);
  assert.deepEqual(sessions.resume(preview.snapshot()).s, legacy.s);
});

test('a Web owner still sees the automatic selection of a legacy room actor', () => {
  const { room, tokens, play, clock, state, hand } = table(1);
  room.join({ token: tokens[1], pairChoice: true });
  assert.ok(play(0, 'leaf', 1));
  assert.ok(clock.flushOne());
  assert.equal(state(1).phase, 'steal');
  assert.ok(clock.flushOne());
  const id = state(1).pending.selectedId;
  assert.ok(hand(1).some((c) => c.id === id));
  assert.ok(clock.flushOne());
  assert.equal(hand(0).at(-1).id, id);
  assert.equal(state(0).phase, 'turn');
  assert.equal(clock.pending(), 0);
});
