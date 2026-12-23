'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { room, surface } = require('./minigame-surface.cjs');
const { rect, intersects } = require('../minigame/ui/layout.js');
const { createInput } = require('../minigame/ui/input.js');
const { overlapDeal, openingPose } = require('../minigame/fx/deal.js');
const opening = require('../minigame/core/opening.js');
const rules = require('../minigame/core/engine.js');

test('the hand opens after the last back arrives, independently of the number of seats', (t) => {
  const ends = new Set();
  for (let seats = 2; seats <= 8; seats++) {
    const plan = opening.plan(seats, { cardsPerSeat: rules.startingHandSize });
    const deal = overlapDeal(plan, seats);
    ends.add(deal.end);
    assert.deepEqual(
      deal.steps.map((x) => [x.seat, x.card]),
      plan.steps.map((x) => [x.seat, x.card]),
    );
    assert.ok(
      deal.steps.every(
        (step, i) =>
          (i === 0 || step.delay > deal.steps[i - 1].delay) &&
          step.delay + step.duration < deal.end,
      ),
    );
    const from = rect(110, 290, 100, 150),
      to = rect(62, 640, 82, 119);
    const hand = rect(14, 632, 362, 160),
      count = rules.startingHandSize;
    for (let i = 0; i < count; ++i) {
      const pose = (elapsed) => openingPose(from, to, hand, i, count, elapsed, -0.05);
      assert.equal(pose(0).back, true);
      assert.equal(pose(700).back, true);
      assert.deepEqual(pose(deal.end).rect, to);
      assert.equal(pose(deal.end).back, false);
    }
  }
  assert.equal(ends.size, 1);
  for (const fast of [{ restored: true }, { reduced: true }])
    assert.deepEqual(overlapDeal(opening.plan(8, fast), 8), { steps: [], end: 0 });
  const h = surface(t, { seats: 8, seed: 42 });
  h.advance(100);
  h.frame();
  assert.equal(h.table.canAct(), false);
  assert.equal(
    h.zones().some((z) => z.id.startsWith('hand-')),
    false,
  );
  assert.equal(h.zone('draw'), undefined);
  h.advance([...ends][0]);
  h.frame();
  assert.ok(h.zone('draw'));
  assert.equal(h.zones().filter((z) => z.id.startsWith('hand-')).length, rules.startingHandSize);
});

test('eight-seat aiming stays private through cancellation and sends exactly one confirmed action', (t) => {
  const h = surface(t, { room: room() }, { width: 320, height: 568 });
  h.tap('hand-1');
  h.tap('play');
  const targets = h.zones().filter((z) => z.id.startsWith('target-'));
  assert.equal(targets.length, 7);
  for (const [i, { rect: area }] of targets.entries()) {
    for (const other of targets.slice(0, i))
      assert.equal(
        intersects(area, other.rect) && area.x < other.rect.x + other.rect.width - 0.01,
        false,
      );
  }
  assert.equal(h.zone('confirm'), undefined);
  h.tap('target-7');
  h.tap('back');
  h.tap('play');
  h.tap('target-5');
  assert.deepEqual(h.sent, []);
  h.tap('confirm');
  assert.deepEqual(h.sent, [['play', { ids: [1], target: 5, wanted: null }]]);
  const pending = { key: 'favor', source: 5, target: 0, negated: true, top: [{ type: 'bomb' }] };
  h.listener().onRoom(room({ phase: 'reaction', serial: 2, pending }));
  h.frame();
  const state = h.table.getView().state;
  assert.equal(state.pending.top, undefined);
  assert.equal(state.pending.negated, true);
  assert.ok(h.calls.dashes.some((d) => d[0] === 5 && d[1] === 6));
  assert.deepEqual(state.p[5].h, [{ type: 'hidden' }]);
});

test('bomb placement uses deck bottom on the left, top on the right, and a distinct confirm step', (t) => {
  for (const count of [0, 1, 7, 88]) {
    for (const at of new Set([0, count, Math.floor(count / 2)])) {
      const state = room({ phase: 'defuse', deck: Array(count).fill(null) });
      const h = surface(t, { room: state }, { width: 320, height: 568 });
      if (count) {
        assert.ok(h.zone('last').rect.x < h.zone('top').rect.x);
        h.tap('last');
        assert.equal(h.zone('deeper'), undefined);
        h.tap('top');
        assert.equal(h.zone('shallower'), undefined);
        h.tap('bomb-depth', at === 0 ? 0.99 : at === count ? 0.01 : 0.5);
        assert.equal(h.zone('mid'), undefined);
        assert.equal(h.zone('bomb-depth').scrollOffset(), at);
        const origin = h.point('bomb-fine');
        const step = at === 0 ? -18 : 18;
        const adjust = (dx) => {
          h.input.start(origin);
          h.input.end({ ...origin, x: origin.x + dx });
          h.frame();
        };
        adjust(step);
        assert.equal(h.zone('bomb-depth').scrollOffset(), at - Math.sign(step));
        adjust(-step);
        assert.equal(h.zone('bomb-depth').scrollOffset(), at);
      } else assert.equal(h.zone('bomb-depth'), undefined);
      assert.deepEqual(h.sent, []);
      h.tap('hide');
      assert.deepEqual(h.sent, [['hide', { at }]]);
      assert.equal(h.zone('hide'), undefined);
      h.manager.destroy();
    }
  }
});

test('long public discard keeps duplicates, scroll position and the original order without playing', (t) => {
  const discard = Array.from({ length: 111 }, (_, i) => ({ id: 120 + i, type: rules.cats[0] }));
  const h = surface(t, { room: room({ discard }) });
  const state = h.table.getView().state;
  h.tap('discard');
  assert.ok(h.zone('modal-card-230') && h.zone('modal-card-229'));
  const p = h.point('modal-card-230');
  h.input.start(p);
  h.input.move({ ...p, y: p.y - 230 });
  h.frame();
  assert.equal(h.zone('modal-card-230'), undefined);
  assert.equal(h.input.move({ ...p, y: p.y - 525 }), true);
  h.advance(180);
  h.input.end({ ...p, y: p.y - 525, time: h.now() });
  h.frame();
  const cards = () =>
    h
      .zones()
      .filter((z) => z.id.startsWith('modal-card-'))
      .map((z) => [z.id, z.rect.y]);
  const before = cards();
  assert.ok(before.length > 0 && before.length < discard.length);
  h.tap(before[1][0]);
  h.tap('modal-close');
  assert.deepEqual(cards(), before);
  assert.deepEqual(state.discard, discard);
  assert.deepEqual(h.sent, []);
});

test('a recycled row can continue scrolling, never transfer a tap or momentum across modal pages', () => {
  let offset = 0;
  const input = createInput({ autoLongPress: false });
  const grid = {
    id: 'grid',
    kind: 'scroll',
    rect: rect(0, 0, 320, 420),
    axis: 'y',
    scrollMax: 1000,
    onScroll: (n) => {
      offset = n;
    },
    onTap: () => assert.fail('stale tap'),
  };
  const row = { ...grid, id: 'row', scrollParent: 'grid' };
  const p = { x: 55, y: 180, time: 0 };
  input.setZones([grid, row], 'cards');
  input.start(p);
  input.setZones([grid], 'cards');
  assert.equal(input.end(p), false);
  input.setZones([grid, row], 'cards');
  input.start(p);
  input.move({ ...p, y: 130, time: 22 });
  input.setZones([grid], 'cards');
  input.end({ ...p, y: 80, time: 40 });
  assert.equal(offset, 100);
  assert.equal(input.tick(60), true);
  assert.ok(offset > 100);
  input.setZones([grid], 'history');
  assert.equal(input.tick(80), false);
  assert.equal(input.state.scroll, null);
});

test('public arrows, stickers and log clear the deck labels from two through eight players', () => {
  const { computeLayout, bottom } = require('../minigame/ui/layout.js');
  const { tablePlane, drawSticker, logBounds } = require('../minigame/scenes/table-surface.js');
  const { publicRoute } = require('../minigame/scenes/table-targeting.js');
  const messages = [];
  const ctx = new Proxy(
    { globalAlpha: 1, fillText: (text) => messages.push(text) },
    { get: (o, k) => o[k] ?? (() => {}) },
  );
  const media = { imageFor: () => ({ width: 64, height: 64 }) };
  let routes = 0;
  for (const [width, height, top, pad] of [
    [320, 568, 20, 0],
    [320, 568, 47, 34],
    [360, 640, 24, 16],
    [375, 667, 20, 0],
    [375, 812, 44, 34],
    [390, 844, 47, 34],
    [414, 896, 48, 34],
    [430, 932, 59, 34],
    [768, 1024, 24, 20],
  ]) {
    const layout = computeLayout({
      width,
      height,
      safeArea: { top, bottom: height - pad },
      menuButton: { left: width - 98, top: top + 6, width: 88, height: 32 },
    });
    for (let n = 2; n <= 8; ++n) {
      const state = { p: Array(n), log: Array(4) };
      const plane = tablePlane(layout, state);
      const { pile, captionY, tagWidth, seats, compact } = plane;
      const left = pile.x + (pile.width - tagWidth) / 2;
      const rack = Math.max(...seats.slice(1).map((face) => bottom(face) + (compact ? 16 : 21)));
      const label = rect(left, captionY, tagWidth, pile.y - captionY);
      function clear(x, y) {
        assert.ok(
          y >= rack + 3 && (x < left - 2.99 || y < captionY - 2.99),
          width + 'px table with ' + n + ' seats',
        );
      }
      for (let seat = 0; seat < n; seat++) {
        const view = {
          state,
          viewReady: true,
          emote: { seat, until: 1000, text: '稳如老狗', id: 'cool' },
        };
        messages.length = 0;
        const bubble = drawSticker({ ctx, view, plane, media, at: 1 });
        if (seat && (n === 2 || (n === 3 && width >= 390))) {
          assert.deepEqual(messages, [view.emote.text], width + 'px ' + n + '-player sticker');
          for (const other of seats.slice(1)) assert.equal(intersects(bubble, other), false);
          assert.ok(bubble.x >= plane.arena.x && bubble.x + bubble.width <= width);
          assert.ok(bubble.y >= layout.header.y + 44);
        }
        for (const area of [pile, plane.discard, label, logBounds(view, plane)])
          if (area) assert.equal(intersects(area, bubble), false);
        for (let target = 0; target < n; ++target) {
          if (seat === target) continue;
          ++routes;
          const { a, b, cx, cy, start = a, end = b } = publicRoute(plane, seat, target);
          clear(a.x, a.y);
          clear(b.x, b.y);
          for (let i = 0; i <= 32; ++i) {
            const t = i / 32,
              u = 1 - t;
            clear(
              u * u * start.x + 2 * t * u * cx + t * t * end.x,
              u * u * start.y + 2 * t * u * cy + t * t * end.y,
            );
          }
        }
      }
    }
  }
  assert.equal(routes, 1512);
});

test('small screens keep distinct seat names and wrap Chinese punctuation with the text', () => {
  const { drawName } = require('../minigame/ui/components/avatar.js');
  const { lines } = require('../minigame/scenes/codex-modal.js');
  const printed = [];
  const ctx = {
    save() {},
    restore() {},
    measureText: (s) => ({ width: Array.from(s).length * 12 }),
    fillText: (s) => printed.push(s),
  };
  for (const name of ['团子', '蓝莓味小饼干', '🐱蓝莓味小饼干·2', '🐱蓝莓味小饼干·3']) {
    drawName(ctx, name, 0, 0, { maxWidth: 48, size: 12 });
  }
  assert.deepEqual(printed.splice(0), ['团子', '蓝莓味…', '🐱…·2', '🐱…·3']);
  const description = '可以摸牌。\n点「摸牌」，结束回合。';
  lines(ctx, description, 0, 0, 48, 20, 10);
  assert.equal(printed.join(''), description.replace('\n', ''));
  for (const row of printed) {
    assert.doesNotMatch(row, /^[，。」]|「$/);
    assert.ok(ctx.measureText(row).width <= 48);
  }
});
