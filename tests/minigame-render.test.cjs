'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { room, surface } = require('./minigame-surface.cjs');
const { faces } = require('../minigame/core/ai-personas.js');

test('a stationary sticker only wakes for expiry, including when replaced mid-display', (t) => {
  const h = surface(t, { room: room() });
  const emoteId = Object.keys(faces)[0];
  const show = (seat) => h.listener().onEmote({ seat, emoteId });
  const initial = h.calls.backgrounds;
  assert.equal(h.frames.size, 0);
  show(0);
  h.frame();
  assert.ok(h.calls.labels.includes(faces[emoteId]));
  assert.equal(h.frames.size, 0);
  assert.equal(h.timers.size, 1);
  const old = [...h.timers.values()][0];
  assert.equal(old.at - h.now(), 2400);
  h.advance(1100);
  show(1);
  h.frame();
  old.fn();
  h.advance(2399);
  assert.equal(h.frames.size, 0, 'obsolete expiry must not clear a newer sticker');
  h.advance(1);
  h.frame();
  assert.ok(!h.calls.labels.includes(faces[emoteId]));
  assert.equal(h.calls.backgrounds, initial);
  assert.equal(h.frames.size + h.timers.size, 0);
});

test('reaction wakes on server second boundaries, disables at zero, and cannot submit late', (t) => {
  const h = surface(t, {
    room: room({
      phase: 'reaction',
      reactionId: 31,
      reactionEndsAt: 64507,
      canReact: true,
      pending: { source: 1, target: 0, key: 'favor' },
    }),
  });
  assert.ok(h.zone('nope'));
  assert.equal(h.table.reactionLeft(), 2507);
  assert.ok(h.calls.labels.includes('放过 3秒'));
  for (const ms of [507, 1000, 1000]) {
    h.advance(ms - 1);
    assert.equal(h.frames.size, 0);
    h.advance(1);
    h.frame();
    const left = h.table.reactionLeft();
    if (left) assert.ok(h.calls.labels.includes('放过 ' + Math.ceil(left / 1000) + '秒'));
  }
  assert.equal(h.zone('nope'), undefined);
  assert.equal(h.frames.size + h.timers.size, 0);
  assert.equal(h.table.act('react', { stop: true }), false);
  assert.deepEqual(h.sent, []);
});

test('hiding, changing scene and destroying clear surfaces, held input and wakeups', (t) => {
  const h = surface(t, { noOpening: true, seats: 4, seed: 42 });
  const id = h.zones().find((z) => z.id.startsWith('hand-')).id;
  const face = Object.keys(faces)[0];
  h.table.useEmote(face);
  h.frame();
  const obsolete = [...h.timers.values()][0];
  h.input.start(h.point(id));
  const { manager, surfaces } = h;
  manager.onHide();
  assert.equal(h.frames.size + h.timers.size, 0);
  assert.equal(surfaces[0].width, 1);
  assert.equal(h.input.state.pressedId, null);
  h.advance(800);
  manager.onShow();
  h.frame();
  assert.ok(h.zone('draw'));
  assert.equal(h.timers.size, 1);
  assert.notEqual(surfaces.at(-1), surfaces[0]);
  manager.register('other', { render: () => false });
  manager.go('other');
  h.frame();
  obsolete.fn();
  assert.equal(surfaces.at(-1).width, 1);
  assert.equal(h.frames.size + h.timers.size, 0);
  manager.wakeAt(h.now() + 10, h.now());
  manager.destroy();
  assert.equal(h.timers.size, 0);
});

test('180 drag samples retain the newest coordinates and reuse the unchanging table', (t) => {
  const h = surface(t, { noOpening: true, seats: 8, seed: 42 });
  const id = h.zones().find((z) => z.id.startsWith('hand-')).id;
  const p = h.point(id, 0.15);
  assert.ok(h.input.start(p));
  const initial = h.calls.backgrounds;
  for (let i = 0; i < 180; i++) {
    h.advance(17);
    const x = p.x + i;
    assert.ok(h.input.move({ ...p, time: h.now(), x, y: p.y - 230 }));
    h.frame();
    assert.equal(h.input.state.drag.x, x);
    assert.equal(h.input.state.drag.id, id);
  }
  assert.equal(h.calls.backgrounds - initial, 0);
  assert.equal(h.frames.size, 0);
  h.assets.revision++;
  h.manager.invalidate();
  h.frame();
  assert.equal(h.calls.backgrounds - initial, 1, 'newly decoded artwork repaints the layer');
  h.input.cancel();
  h.frame();
  h.advance(240);
  h.frame();
  h.frame();
  assert.equal(h.input.state.drag, null);
  assert.equal(h.table.getView().state.serial, 1);
  assert.equal(h.frames.size, 0);
  h.tap(id, 0.1);
  assert.equal(h.table.getView().selected.length, 1);
  h.tap('cancel');
  assert.deepEqual(h.table.getView().selected, []);
});

test('scrolling the cached catalog follows the pointer and keeps the correct detail and return row', (t) => {
  for (const offscreen of [true, false]) {
    const h = surface(t, { noOpening: true, seats: 4, seed: 42 }, { offscreen });
    h.tap('menu');
    h.tap('modal-item-0');
    const row = () => h.zones().find((z) => z.id.startsWith('codex-card-'));
    const first = row().id;
    const p = h.point(first);
    const initial = h.calls.backgrounds;
    const strip = h.surfaces.at(-1);
    h.input.start(p);
    for (let i = 1; i <= 15; i++) {
      h.advance(16);
      assert.ok(h.input.move({ ...p, y: p.y - 24 * i, time: h.now() }));
      h.frame();
      assert.equal(h.zone('codex-grid').scrollOffset(), 24 * i);
    }
    h.advance(120);
    h.input.end({ ...p, y: p.y - 360, time: h.now() });
    h.frame();
    if (offscreen) {
      assert.ok(strip.width > 1);
      assert.equal(h.calls.backgrounds, initial);
    }
    assert.notEqual(row().id, first);
    const item = h.zones().find((z) => z.id.startsWith('codex-card-') && z.rect.height > 130);
    h.tap(item.id);
    assert.ok(!h.zone('next') && !h.zone('prev'));
    const detail = h.point('codex-detail');
    h.input.start(detail);
    h.input.end({ ...detail, x: detail.x - 80 });
    h.frame();
    assert.ok(h.zone('codex-detail'));
    assert.ok(!h.zone('codex-grid'));
    h.tap('all');
    assert.equal(h.zone('codex-grid').scrollOffset(), 360);
    assert.ok(h.zone(item.id));
    h.tap('group-all');
    assert.equal(h.zone('codex-grid').scrollOffset(), 0);
    assert.equal(row().id, first);
    h.tap('codex-done');
    h.tap('continue');
    if (offscreen) assert.equal(strip.width, 1);
    assert.ok(h.zone('draw'));
  }
});

test('hiding or reducing motion mid-deal cancels every queued flight and preserves the turn', (t) => {
  for (const hidden of [true, false]) {
    const h = surface(t, { seats: 8, seed: 42 });
    const before = JSON.stringify(h.table.getView().state);
    h.advance(251);
    h.frame();
    assert.ok(h.timers.size > 0);
    assert.equal(h.zone('draw'), undefined);
    if (hidden) h.manager.onHide();
    else h.table.applyPrefs({ reduced: true });
    assert.equal(h.timers.size, 0);
    h.advance(3000);
    if (hidden) {
      assert.equal(h.frames.size, 0);
      assert.ok(h.surfaces.every((item) => item.width === 1));
      h.manager.onShow();
    }
    h.frame();
    const { state, viewReady, canAct, dealShown } = h.table.getView();
    assert.equal(JSON.stringify(state), before);
    assert.ok(viewReady && canAct && !dealShown);
    assert.equal(h.zones().filter((z) => z.id.startsWith('hand-')).length, state.p[0].h.length);
    assert.ok(h.zone('draw'));
    assert.equal(h.timers.size + h.frames.size, 0);
  }
});

test('a room update refreshes an open discard sheet, hiding or resizing drops all cached layers', (t) => {
  const discard = Array.from({ length: 64 }, (_, i) => ({ type: 'favor', id: 100 + i }));
  const h = surface(t, { room: room({ discard }) });
  h.tap('discard');
  const old = h.surfaces.slice();
  assert.equal(old.length, 3, 'one desk, one player layer and one bounded strip of faces');
  const item = { type: 'nope', id: 200 };
  h.listener().onRoom(room({ discard: [...discard, item], serial: 2 }));
  h.frame();
  assert.ok(h.zone('modal-card-200'));
  assert.ok(h.calls.labels.some((line) => line.includes('65 张')));
  h.manager.resize({ ...h.metrics, width: 375 });
  assert.ok(old.every((layer) => layer.width === 1));
  h.frame();
  assert.ok(h.zone('modal-card-200'));
  h.manager.onHide();
  assert.ok(h.surfaces.every((layer) => layer.width === 1));
  assert.equal(h.timers.size + h.frames.size, 0);
  h.manager.onShow();
  h.frame();
  h.listener().onRoom(
    room({
      discard: [item],
      serial: 3,
      phase: 'reaction',
      canReact: true,
      reactionEndsAt: 68000,
      pending: { key: 'favor', source: 2, target: 0 },
    }),
  );
  h.frame();
  assert.equal(h.zone('modal-card-200'), undefined);
  assert.ok(h.zone('nope'));
  assert.equal(h.surfaces.filter((layer) => layer.width > 1).length, 2);
  assert.deepEqual(h.sent, []);
});

test('press and release repaint the hand independently of the desk and never reuse another turn', (t) => {
  const h = surface(t, { room: room() });
  const baseCount = h.calls.backgrounds;
  const p = h.point('hand-1');
  for (let i = 0; i < 16; ++i) {
    assert.ok(h.input.start({ ...p, time: h.now() }));
    h.frame();
    h.advance(80);
    assert.ok(h.input.end({ ...p, time: h.now() }));
    h.frame();
    assert.equal(h.table.getView().selected.length, 1 - (i % 2));
    assert.ok(h.zone(i % 2 ? 'draw' : 'play'));
    assert.equal(h.calls.backgrounds, baseCount);
  }
  h.input.start({ ...p, time: h.now() });
  h.frame();
  h.listener().onRoom(room({ actor: 1, serial: 2 }));
  h.frame();
  assert.equal(h.calls.backgrounds, baseCount + 1);
  assert.equal(h.input.end({ ...p, time: h.now() }), false);
  assert.equal(h.zone('draw'), undefined);
  assert.equal(h.zone('pile'), undefined);
  assert.deepEqual(h.table.getView().selected, []);
  assert.deepEqual(h.sent, []);
});

test('horizontal swipes retain identity through recycled strips, including direct rendering', (t) => {
  for (const offscreen of [true, false]) {
    const state = room();
    const hand = Array.from({ length: 36 }, (_, i) => ({ type: 'favor', id: 100 + i }));
    state.state.p[0].h = hand;
    const h = surface(t, { room: state }, { offscreen });
    const title = require('../minigame/core/engine.js').C[hand[0].type].name;
    const prints = () => h.calls.labels.filter((s) => s === title).length;
    const visible = prints();
    assert.ok(visible > 1 && visible < hand.length);
    h.tap('hand-100', 0.12);
    assert.equal(prints(), offscreen ? 1 : visible);
    h.tap('hand-100', 0.12);
    assert.equal(prints(), offscreen ? 0 : visible);
    const start = h.point('hand-100', 0.12);
    const max = h.zone('rail-scroll').scrollMax();
    assert.ok(max > 1000);
    const backgrounds = h.calls.backgrounds;
    h.input.start(start);
    for (let i = 1; i <= 90; i++) {
      h.advance(17);
      h.input.move({ ...start, x: start.x - (i * max) / 90, time: h.now() });
      h.frame();
      assert.equal(h.zone('rail-scroll').scrollOffset(), (i * max) / 90);
    }
    h.advance(180);
    h.input.end({ ...start, x: start.x - max, time: h.now() });
    h.frame();
    assert.equal(h.zone('hand-100'), undefined);
    assert.ok(h.zone('hand-135'));
    if (offscreen) {
      assert.equal(h.calls.backgrounds, backgrounds);
      assert.equal(h.surfaces[2].width, 1, 'swiping releases stationary faces');
      assert.equal(h.surfaces.length, 4);
      const strip = h.surfaces[3];
      assert.ok(strip.width * strip.height <= 1.5 * 1024 * 1024);
      assert.ok(strip.width < max * 2);
    }
    h.tap('hand-135');
    assert.deepEqual(h.table.getView().selected, [135]);
    assert.deepEqual(h.sent, []);
    if (offscreen) assert.equal(h.surfaces[3].width, 1);
  }
});
