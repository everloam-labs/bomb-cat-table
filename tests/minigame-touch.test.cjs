'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createInput, forwardTouch } = require('../minigame/ui/input.js');
const { createAssetPool } = require('../minigame/ui/assets.js');
const { room, surface } = require('./minigame-surface.cjs');

function slide(h, from, to, cancel = false) {
  assert.ok(h.input.start(from));
  h.frame();
  h.advance(32);
  assert.ok(h.input.move(to));
  h.frame();
  h.advance(32);
  assert.ok(cancel ? h.input.cancel(to) : h.input.end(to));
  h.frame();
}

for (const offscreen of [true, false]) {
  const mode = offscreen ? 'cached' : 'direct';
  test(
    mode + ' stock takes one pull or tap and ignores short, lateral and cancelled pulls',
    (t) => {
      for (const tap of [true, false]) {
        const h = surface(t, { room: room() }, { offscreen });
        const pile = h.point('draw');
        const end = { ...pile, y: pile.y + 80 };
        assert.ok(h.zone('draw').rect.height > 90);
        assert.equal(h.zone('pile'), undefined);
        slide(h, pile, { ...pile, y: pile.y + 35 });
        slide(h, pile, { ...end, x: pile.x + 156 });
        slide(h, pile, end, true);
        assert.deepEqual(h.sent, []);
        if (tap) h.tap('draw');
        else slide(h, pile, end);
        assert.equal(h.zone('draw'), undefined);
        assert.deepEqual(h.sent, [['draw', {}]]);
      }
    },
  );

  test(mode + ' lit seats accept a tentative tap or an explicit drop', (t) => {
    const h = surface(t, { room: room() }, { offscreen });
    const from = h.point('hand-1', 0.15);
    h.tap('hand-1', 0.15);
    const seat = h.point('target-4');
    assert.equal(h.zones().filter((z) => z.id.startsWith('target-')).length, 7);
    h.tap('target-5');
    assert.equal(h.table.getView().target, 5);
    h.tap('target-4');
    assert.equal(h.table.getView().target, 4);
    assert.deepEqual(h.sent, []);
    h.tap('confirm');
    assert.deepEqual(h.sent, [['play', { ids: [1], target: 4, wanted: null }]]);
    const dropping = surface(t, { room: room() }, { offscreen });
    slide(dropping, from, seat, true);
    assert.deepEqual(dropping.sent, []);
    slide(dropping, from, seat);
    assert.deepEqual(dropping.sent, h.sent);
    assert.equal(dropping.zone('confirm'), undefined);
  });

  test(mode + ' a tap on bare felt backs out of a target, then clears the hand', (t) => {
    const h = surface(t, { room: room() }, { offscreen });
    h.tap('hand-1', 0.15);
    h.tap('target-4');
    assert.ok(h.zone('confirm'));
    assert.equal(h.zone('draw'), undefined);
    h.tap('leave-target', 0.02);
    assert.equal(h.zone('confirm'), undefined);
    assert.deepEqual(h.table.getView().selected, [1]);
    h.tap('deselect', 0.02);
    assert.deepEqual(h.table.getView().selected, []);
    assert.equal(h.zone('target-4'), undefined);
    assert.equal(h.zone('deselect'), undefined);
    assert.deepEqual(h.sent, []);
  });

  test(mode + ' changes of turn retire the old fingertip even before the next paint', (t) => {
    const h = surface(t, { room: room() }, { offscreen });
    const start = h.point('hand-1', 0.15);
    const point = h.point('draw');
    assert.ok(h.input.start(start));
    h.input.move(point);
    h.frame();
    h.listener().onRoom(room({ serial: 2 }));
    assert.equal(h.input.end(point), false);
    h.frame();
    assert.deepEqual(h.table.getView().selected, []);
    assert.equal(h.zone('confirm'), undefined);
    assert.ok(h.input.start(point));
    h.listener().onRoom(room({ serial: 3, actor: 1 }));
    assert.equal(h.input.end(point), false);
    h.frame();
    assert.deepEqual(h.sent, []);
  });

  test(mode + ' building a five-card set cannot play a single by dragging or expanding', (t) => {
    const data = room({ fiveEnabled: true, discard: [{ id: 56, type: 'attack' }] });
    data.state.p[0].h.push(
      { id: 3, type: 'skip' },
      { id: 4, type: 'attack' },
      { id: 5, type: 'defuse' },
    );
    const h = surface(t, { room: data }, { offscreen });
    h.tap('five');
    h.tap('hand-3', 0.2);
    assert.equal(h.zone('play'), undefined);
    slide(h, h.point('hand-3', 0.2), h.point('draw'));
    assert.deepEqual(h.sent, []);
    h.tap('expand');
    assert.equal(h.zone('play'), undefined);
    h.tap('continue');
    h.tap('hand-1', 0.2);
    assert.equal(h.zone('target-4'), undefined);
    for (const id of [2, 4, 5]) h.tap('hand-' + id, 0.2);
    assert.ok(h.zone('play'));
    assert.deepEqual(h.sent, []);
    h.tap('play');
    assert.equal(h.sent.length, 1);
    assert.equal(h.sent[0][1].ids.length, 5);
  });
}

test('eliminated players can still watch or leave an ongoing game', (t) => {
  const h = surface(t, { room: room() });
  const next = room({ actor: 1, serial: 2, dead: [0], event: { mode: 'out', who: 0, num: 2 } });
  next.state.p[0].alive = false;
  h.listener().onRoom(next);
  h.frame();
  assert.ok(h.calls.labels.some((s) => s.includes('观战中')));
  assert.ok(h.zone('spectator-home'));
  assert.equal(h.zone('draw'), undefined);
});

test('the next seat uses a mirrored path for direction without a symbol font', (t) => {
  for (const dir of [1, -1]) {
    const h = surface(t, { room: room({ dir }) }, { width: 320, height: 568, offscreen: false });
    let mirrored = false;
    h.manager.services.ctx.scale = (x, y) => {
      if (x < 0 && y > 0) mirrored = true;
    };
    h.manager.invalidate();
    h.frame();
    assert.equal(mirrored, dir === 1);
    assert.ok(h.calls.labels.includes('下一位 玩家' + (dir === 1 ? 1 : 7)));
    assert.equal(h.calls.labels.some((s) => /[↺↻]/.test(s)), false);
  }
});

test('coordinate-free cancels release the right finger and never commit a later touch end', () => {
  const input = createInput({ reducedMotion: true });
  const point = { identifier: 42, clientX: 50, clientY: 50 };
  input.setZones([
    {
      id: 'stock',
      rect: { x: 0, y: 0, width: 90, height: 90 },
      onTap: () => assert.fail('cancelled tap'),
    },
  ]);
  for (const e of [
    undefined,
    {},
    { changedTouches: [] },
    { changedTouches: [{ identifier: 42 }] },
  ]) {
    forwardTouch(input, 'start', { touches: [point] });
    forwardTouch(input, 'cancel', { changedTouches: [{ identifier: 43 }] });
    assert.equal(input.state.pressedId, 'stock');
    forwardTouch(input, 'cancel', e);
    assert.equal(input.state.pressedId, null);
    forwardTouch(input, 'end', point);
  }
});

test('a background image does not wake the table unless a visible read is waiting for it', () => {
  const images = [],
    changes = [];
  const pool = createAssetPool({
    createImage: () => {
      const image = {};
      images.push(image);
      return image;
    },
    manifest: { cards: ['first', 'second', 'third'] },
    onChange: (...change) => changes.push(change),
  });
  pool.warm('cards', 0);
  pool.warm('cards', 0);
  images[0].onload();
  assert.equal(pool.imageFor('cards', 0), images[0]);
  assert.equal(pool.revision, 0);
  assert.deepEqual(changes, []);
  pool.warm('cards', 1);
  assert.equal(pool.imageFor('cards', 1), null);
  assert.equal(pool.pendingReads, 1);
  images[1].onload();
  pool.warm('cards', 2);
  images[2].onerror();
  assert.equal(pool.status('cards', 2), 'missing');
  assert.deepEqual(changes, [['second', 'ready']]);
  assert.equal(images.length, 3);
  assert.equal(pool.revision, 1);
});

for (const offscreen of [true, false]) {
  test(
    'the discard arc keeps the reading position during updates, detail and resize, cache ' +
      offscreen,
    (t) => {
      const discard = Array.from({ length: 111 }, (_, i) => ({
        id: i + 51,
        type: i % 2 ? 'favor' : 'attack',
      }));
      const h = surface(t, { room: room({ discard }) }, { offscreen });
      h.tap('discard');
      h.advance(810);
      h.frame();
      const row = () => h.zone('cards-scroll');
      const visible = () =>
        h
          .zones()
          .filter((z) => z.id.startsWith('modal-card-'))
          .map((z) => z.id);
      assert.equal(row().axis, 'x');
      assert.equal(visible().at(-1), 'modal-card-161');
      const scroll = (amount) => {
        const p = h.point('cards-scroll', 0.35);
        const to = { ...p, x: p.x + amount };
        assert.ok(h.input.start(p));
        h.input.move(to);
        h.frame();
        h.advance(120);
        h.input.end({ ...to, time: h.now() });
        h.frame();
      };
      scroll(435);
      const at = row().scrollOffset();
      const cards = visible();
      assert.ok(cards.length > 3 && cards.length < 15);
      assert.ok(!cards.includes('modal-card-161'));
      h.tap(cards[2]);
      assert.equal(row(), undefined);
      h.tap('modal-close');
      assert.deepEqual(visible(), cards);
      assert.equal(row().scrollOffset(), at);
      h.listener().onRoom(room({ discard: [...discard, { id: 162, type: 'favor' }], serial: 2 }));
      h.frame();
      assert.deepEqual(visible(), cards);
      h.manager.resize({
        ...h.metrics,
        width: 320,
        safeArea: { ...h.metrics.safeArea, right: 320 },
      });
      h.frame();
      assert.ok(visible().includes(cards[2]));
      scroll(row().scrollMax());
      assert.equal(row().scrollOffset(), 0);
      assert.equal(visible()[0], 'modal-card-51');
      scroll(-row().scrollMax());
      assert.equal(visible().at(-1), 'modal-card-162');
      h.tap('close');
      h.advance(560);
      h.frame();
      if (h.frames.size) h.frame();
      assert.ok(h.zone('draw'));
      assert.deepEqual(h.sent, []);
    },
  );
}

test('only dropping a gift onto the requesting player can transfer it directly', (t) => {
  const { computeLayout } = require('../minigame/ui/layout.js');
  const { tablePlane } = require('../minigame/scenes/table-surface.js');
  for (const offscreen of [true, false]) {
    const data = room({
      phase: 'favor',
      actor: 7,
      pending: { source: 7, target: 0, key: 'favor' },
    });
    const h = surface(t, { room: data }, { offscreen, width: 320, height: 568 });
    const plane = tablePlane(computeLayout(h.metrics), data.state);
    const from = h.point('hand-1', 0.15);
    const over = (r) => ({ ...from, x: r.x + r.width / 2, y: r.y + r.height / 2 });
    const to = over(plane.seats[7]);
    slide(h, from, over(plane.arena));
    slide(h, from, over(plane.seats[5]));
    slide(h, from, to, true);
    assert.deepEqual(h.sent, []);
    assert.deepEqual(h.table.getView().selected, []);
    h.tap('hand-2', 0.15);
    slide(h, from, to);
    assert.deepEqual(h.sent, [['give', { cardId: 1 }]]);
    assert.equal(h.zone('give'), undefined);
  }
});
