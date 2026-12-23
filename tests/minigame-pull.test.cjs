'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { room, surface } = require('./minigame-surface.cjs');

function picking(slot, count = 3) {
  const game = room({ phase: 'steal', pending: { source: 0, target: 1, key: 'pair', slot } });
  game.state.p[1].h = Array.from({ length: count }, () => ({ type: 'hidden' }));
  return game;
}

function fan(t, offscreen, slot = 1, count = 3) {
  const h = surface(t, { room: picking(slot, count) }, { width: 320, height: 568, offscreen });
  h.advance(700);
  h.frame();
  return h;
}

function pull(h, from, dy, interrupt) {
  const to = { ...from, y: from.y + dy };
  assert.ok(h.input.start(from));
  h.advance(20);
  assert.ok(h.input.move(to));
  h.frame();
  interrupt?.();
  h.advance(20);
  h.input.end(to);
  h.frame();
}

for (const offscreen of [true, false]) {
  test('only a new pull on the raised slot can take it once, cache ' + offscreen, (t) => {
    const h = fan(t, offscreen);
    const source = h.point('pair-strip');
    pull(h, h.point('pair-strip', 0.11), 80);
    pull(h, source, 31);
    pull(h, source, 98, () => h.input.cancel());
    pull(h, source, 88, () => h.manager.resize(h.metrics));
    pull(h, source, -64);
    assert.deepEqual(h.sent, []);
    pull(h, h.point('pair-strip'), 80);
    assert.equal(h.zone('pair-strip'), undefined);
    assert.deepEqual(h.sent, [['steal', { slot: 1, serial: 1, roundId: 'test' }]]);
  });

  test('a pick acknowledged under the finger requires a new gesture, cache ' + offscreen, (t) => {
    const h = fan(t, offscreen, null);
    h.tap('pair-strip');
    assert.deepEqual(h.sent, [['selectSteal', { slot: 1, serial: 1, roundId: 'test' }]]);
    pull(h, h.point('pair-strip'), 89, () => {
      h.listener().onRoom(picking(1));
      h.frame();
    });
    assert.equal(h.sent.length, 1);
    pull(h, h.point('pair-strip'), 89);
    assert.deepEqual(h.sent[1], ['steal', { slot: 1, serial: 1, roundId: 'test' }]);
  });

  test(
    'the last card at slot zero can be pulled without revealing its face, cache ' + offscreen,
    (t) => {
      const h = fan(t, offscreen, 0, 1);
      pull(h, h.point('pair-strip'), 70);
      assert.deepEqual(h.sent, [['steal', { slot: 0, serial: 1, roundId: 'test' }]]);
    },
  );
}

for (const offscreen of [true, false]) {
  test(
    'a downward pull folds the hand only from the top and retains the choice, cache ' + offscreen,
    (t) => {
      const game = room();
      game.state.p[0].h = Array.from({ length: 18 }, (_, i) => ({ id: i + 1, type: 'skip' }));
      const h = surface(t, { room: game }, { width: 320, height: 568, offscreen });
      h.tap('expand');
      h.tap('modal-card-1');
      pull(h, h.point('modal-card-1'), 35);
      pull(h, h.point('modal-card-1'), 85, () => h.input.cancel());
      assert.deepEqual(h.table.getView().selected, [1]);
      pull(h, h.point('modal-card-1'), -165);
      assert.ok(h.zone('cards-scroll').scrollOffset() > 0);
      pull(h, h.point('cards-scroll'), 250);
      assert.equal(h.zone('cards-scroll').scrollOffset(), 0);
      pull(h, h.point('modal-card-1'), 85);
      assert.ok(h.zone('expand'));
      assert.deepEqual(h.table.getView().selected, [1]);
      assert.deepEqual(h.sent, []);
    },
  );
}
