'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createRoom } = require('../server/room-core.cjs');
const { rand } = require('./helpers.cjs');

function setup(n, seed = 0) {
  const jobs = new Set();
  const updates = [];
  const room = createRoom('SHOW', {
    rng: rand(seed),
    now: () => 100,
    scheduleTimer: (task) => {
      jobs.add(task);
      return task;
    },
    clearTimer: (task) => jobs.delete(task),
    onBroadcast: (viewer) => updates.push(viewer),
  });
  const seats = Array.from({ length: n }, (_, i) => room.join({ name: '猫' + i }));
  const host = seats[0].token;
  assert.ok(room.configure(host, { maxSeats: n, fillBots: false }).ok);
  assert.ok(room.start(host).ok);
  const state = (i = 0) => room.snapshotFor(seats[i].token).state;
  const faces = (i) =>
    state(i)
      .p[0].h.map((c) => c.type)
      .sort();
  const act = (i, move) => room.act(seats[i].token, move);
  const reveal = (i, mode = 'duel', extra) =>
    act(i, { action: 'revealHand', roundId: state().roundId, mode, ...extra });
  const advance = () => {
    const { phase, actor } = state();
    assert.ok(act(actor, phase === 'defuse' ? { action: 'hide', at: 0 } : { action: 'draw' }).ok);
  };
  const until = (condition) => {
    for (let i = 0; i < 100 && !condition(state()); i++) advance();
    assert.ok(condition(state()));
  };
  return { room, state, seats, faces, act, reveal, advance, until, updates, jobs };
}

test('only survivors can show their own hand, including out of turn, to the whole table', () => {
  const { room, state, seats, faces, reveal, advance, until, updates } = setup(3);
  assert.ok(!reveal(0).ok);
  assert.ok(!reveal(2, 'winner').ok);
  assert.ok(state().p.every((p) => !('publicHand' in p)));
  until((s) => s.dead.length === 1);
  assert.deepEqual(state().dead, [0]);
  assert.equal(state().actor, 1);
  assert.ok(!reveal(0).ok);
  assert.ok(!reveal(2, 'duel', { roundId: null }).ok);
  const { token, connId } = seats[2];
  room.leave(token, connId);
  assert.ok(!reveal(2).ok);
  assert.ok(room.join({ token }).reconnected);
  const before = state();
  updates.length = 0;
  assert.ok(reveal(2, 'duel', { seat: 1, target: 1, cards: ['forged'] }).ok);
  assert.ok(reveal(2).ok);
  assert.deepEqual(updates, [undefined]);
  const visible = faces(2);
  before.p[2].publicHand = visible;
  assert.deepEqual(state(), before);
  assert.deepEqual(state(1).p[1].publicHand, visible);
  assert.deepEqual(state(2).p[0].publicHand, visible);
  assert.equal(state(2).p[2].publicHand, undefined);
  assert.ok(state().p[2].h.every((c) => c.id < 0 && c.type === 'hidden'));
  assert.deepEqual(state().p[2].known, []);
  assert.ok(state().deck.every((c) => c === null));
  advance();
  advance();
  assert.equal(faces(2).length, visible.length + 1);
  assert.deepEqual(state().p[2].publicHand, faces(2));
  assert.ok(reveal(1).ok);
  assert.deepEqual(state(2).p[2].publicHand, faces(1));
  until((s) => s.phase === 'end');
  assert.equal(state().winner, 2);
  assert.equal(state().p[1].publicHand, undefined);
  assert.deepEqual(state().p[2].publicHand, faces(2));
});

test('the winner can show after settlement, and rematches reject delayed consent', () => {
  const { room, state, seats, faces, act, reveal, until } = setup(3);
  until((s) => s.phase === 'end');
  const { winner, serial, roundId } = state();
  assert.equal(winner, 2);
  assert.ok(state().p.every((p) => !('publicHand' in p)));
  assert.ok(!reveal(0, 'winner').ok);
  assert.ok(!reveal(winner, 'duel').ok);
  assert.ok(!act(winner, { action: 'draw' }).ok);
  assert.ok(reveal(winner, 'winner').ok);
  assert.equal(state().serial, serial);
  assert.deepEqual(state(1).p[1].publicHand, faces(winner));
  assert.ok(room.join({ token: seats[0].token }).reconnected);
  assert.deepEqual(state().p[winner].publicHand, faces(winner));
  assert.ok(room.start(seats[0].token).ok);
  until((s) => s.dead.length === 1);
  const survivor = state().actor;
  assert.ok(!reveal(survivor, 'duel', { roundId }).ok);
  assert.ok(state().p.every((p) => !('publicHand' in p)));
  assert.ok(reveal(survivor).ok);
  until((s) => s.phase === 'end');
  assert.ok(room.backToLobby(seats[0].token).ok);
  assert.equal(state(), null);
  assert.ok(!act(survivor, { action: 'revealHand', mode: 'duel', roundId }).ok);
});

test('a reveal during a reaction keeps the deadline and follows the seat after a hand swap', () => {
  const { state, faces, act, reveal, jobs } = setup(2, 1);
  const swap = state().p[0].h.find((c) => c.type === 'swap_hand');
  assert.ok(act(0, { action: 'play', ids: [swap.id], target: 1 }).ok);
  const { reactionId, reactionEndsAt, serial } = state();
  const resolve = [...jobs][0];
  const original = faces(0);
  assert.equal(state().phase, 'reaction');
  assert.ok(reveal(1).ok);
  assert.deepEqual([...jobs], [resolve]);
  assert.equal(state().reactionId, reactionId);
  assert.equal(state().reactionEndsAt, reactionEndsAt);
  assert.equal(state().serial, serial);
  assert.deepEqual(state().p[1].publicHand, faces(1));
  resolve();
  assert.deepEqual(state().p[1].publicHand, original);
  assert.deepEqual(faces(1), original);
  assert.equal(state(1).p[1].publicHand, undefined);
});

test('showing while defusing exposes neither the planted bomb nor the known top', () => {
  const { state, advance, reveal, until, faces } = setup(2);
  until((s) => s.phase === 'defuse');
  const { actor } = state();
  assert.ok(reveal(actor).ok);
  assert.deepEqual(state().p[actor].publicHand, faces(actor));
  advance();
  assert.equal(state(actor).p[0].known[0].type, 'bomb');
  assert.deepEqual(state().p[actor].known, []);
  assert.ok(state().deck.every((c) => c === null));
});

test('bot requests only include opted-in public names, and the AI projection rejects IDs', () => {
  const { name } = require('../dist/engine.js');
  const { models } = require('../dist/ai-personas.js');
  const { project } = require('../server/ai/context.cjs');
  for (const consent of [false, true]) {
    let request;
    const room = createRoom('CATS', {
      rng: rand(0),
      scheduleTimer: () => 1,
      ai: {
        status: () => ({ available: true }),
        decide: async (data) => {
          request = data;
          return null;
        },
      },
    });
    const { token } = room.join({ name: '主人' });
    room.configure(token, { maxSeats: 2, fillBots: true });
    room.start(token, models[0]);
    const state = () => room.snapshotFor(token).state;
    if (consent)
      assert.ok(
        room.act(token, { action: 'revealHand', mode: 'duel', roundId: state().roundId }).ok,
      );
    assert.ok(room.act(token, { action: 'draw' }).ok);
    const player = project(request).publicPlayers[0];
    assert.equal(player.publicHand !== undefined, consent);
    if (consent) assert.deepEqual(player.publicHand, state().p[0].publicHand.map(name));
    assert.ok(!('h' in player || 'known' in player));
    request.publicPlayers[0].publicHand = state().p[0].h;
    assert.equal(project(request), null);
    room.stopAllTimers();
  }
});
