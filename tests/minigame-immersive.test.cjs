'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { room, surface } = require('./minigame-surface.cjs');
const { faces } = require('../minigame/core/ai-personas.js');

function onFelt(h) {
  const { width, safeArea } = h.metrics;
  for (const { id, rect } of h.zones()) {
    assert.doesNotMatch(id, /^modal-(interior|backdrop|background|panel)$/);
    if (id.endsWith('-backdrop')) continue;
    assert.ok(rect.x >= 0 && rect.x + rect.width <= width + 0.01, id + ' clipped horizontally');
    assert.ok(
      rect.y >= safeArea.top && rect.y + rect.height <= safeArea.bottom + 0.01,
      id + ' outside safe area',
    );
  }
  assert.equal(h.zone('draw'), undefined);
  assert.equal(h.zone('pile'), undefined);
}

const small = { width: 320, height: 568 };
test('a final elimination shows the result without a stale spectating hint', (t) => {
  const h = surface(t, { room: room() }, small);
  const event = { num: 2, who: 0, mode: 'out' };
  const dead = [7, 6, 5, 4, 3, 2, 0];
  const last = room({ phase: 'end', dead, winner: 1, serial: 2, event });
  for (const i of dead) last.state.p[i].alive = false;
  h.listener().onRoom(last);
  h.frame();
  assert.ok(h.zone('history'));
  assert.ok(h.calls.labels.some((s) => s.includes('获胜')));
  assert.ok(h.calls.labels.every((s) => !s.includes('观战')));
});

for (const offscreen of [true, false]) {
  const mode = offscreen ? 'cached' : 'direct';
  test(mode + ' gift is private while changing the selection and expanding the hand', (t) => {
    const data = room({
      phase: 'favor',
      actor: 1,
      pending: { source: 1, target: 0, key: 'favor' },
    });
    data.state.p[0].h.push(
      { id: 3, type: 'skip' },
      { id: 4, type: 'defuse' },
      { id: 5, type: 'attack' },
    );
    const h = surface(t, { room: data }, { ...small, offscreen });
    assert.equal(h.zone('give'), undefined);
    const ids = (prefix) =>
      h
        .zones()
        .filter((z) => z.id.startsWith(prefix))
        .map((z) => z.id.slice(prefix.length));
    const order = ids('hand-');
    h.tap('hand-1', 0.15);
    h.tap('hand-2', 0.15);
    assert.deepEqual(h.table.getView().selected, [2]);
    h.tap('expand');
    onFelt(h);
    assert.deepEqual(ids('modal-card-'), order);
    h.tap('modal-card-2');
    assert.equal(h.zone('give'), undefined);
    h.tap('modal-card-1');
    assert.deepEqual(h.sent, []);
    h.tap('give');
    assert.deepEqual(h.sent, [['give', { cardId: 1 }]]);
    assert.equal(h.zone('give'), undefined);
  });

  test(mode + ' reclaim requires a current, unpaid card and a separate confirmation', (t) => {
    const state = {
      phase: 'reclaim',
      fiveEnabled: true,
      pending: { paid: [31] },
      discard: [
        { id: 31, type: 'defuse' },
        { id: 32, type: 'bomb' },
        { id: 33, type: 'skip' },
        { id: 34, type: 'attack' },
      ],
    };
    const h = surface(t, { room: room(state) }, { ...small, offscreen });
    onFelt(h);
    assert.equal(h.zone('modal-card-31'), undefined);
    assert.equal(h.zone('modal-card-32'), undefined);
    assert.equal(h.zone('reclaim'), undefined);
    h.tap('modal-card-33');
    assert.ok(h.zone('reclaim'));
    h.tap('modal-card-33');
    assert.equal(h.zone('reclaim'), undefined);
    h.tap('modal-card-34');
    h.listener().onRoom(room({ ...state, serial: 2 }));
    h.frame();
    assert.equal(h.zone('reclaim'), undefined);
    h.tap('modal-card-34');
    h.tap('modal-card-33');
    assert.deepEqual(h.sent, []);
    h.tap('reclaim');
    assert.deepEqual(h.sent, [['reclaim', { discardId: 33 }]]);
  });

  test(mode + ' order preview swaps two cards and never publishes a partial order', (t) => {
    const top = [
      { id: 201, type: 'skip' },
      { id: 202, type: 'attack' },
      { id: 203, type: 'bomb' },
    ];
    for (const size of [small, { width: 390, height: 844 }]) {
      const h = surface(
        t,
        { room: room({ phase: 'alter', pending: { top } }) },
        { ...size, offscreen },
      );
      onFelt(h);
      const first = h.point('order-201');
      h.tap('order-201');
      h.tap('order-201');
      assert.deepEqual(h.table.getView().ordering, []);
      h.tap('order-201');
      h.tap('order-203');
      assert.deepEqual(h.point('order-203'), first);
      assert.deepEqual(
        top.map((c) => c.id),
        [201, 202, 203],
      );
      assert.deepEqual(h.table.getView().ordering, [203, 202, 201]);
      assert.equal(h.zone('left-203'), undefined);
      assert.equal(h.zone('right-203'), undefined);
      const end = h.point('order-201');
      h.input.start(first);
      h.input.move(end);
      h.frame();
      assert.deepEqual(h.table.getView().ordering, [203, 202, 201]);
      h.input.cancel(end);
      h.frame();
      assert.deepEqual(h.table.getView().ordering, [203, 202, 201]);
      h.input.start(first);
      h.input.end(end);
      h.frame();
      assert.deepEqual(h.table.getView().ordering, [202, 201, 203]);
      h.input.start(end);
      h.input.end(first);
      h.frame();
      assert.deepEqual(h.table.getView().ordering, [203, 202, 201]);
      assert.deepEqual(h.sent, []);
      h.tap('reorder');
      assert.deepEqual(h.sent, [['reorder', { order: [203, 202, 201] }]]);
    }
  });

  test(mode + ' a single remaining card keeps its original position without swap controls', (t) => {
    const top = [{ id: 205, type: 'attack' }];
    const h = surface(
      t,
      { room: room({ phase: 'alter', pending: { top } }) },
      { ...small, offscreen },
    );
    onFelt(h);
    assert.equal(h.zone('order-205'), undefined);
    h.tap('reorder');
    assert.deepEqual(h.sent, [['reorder', { order: [205] }]]);
  });

  test(mode + ' stickers and settings keep the selection, then yield to a forced turn', (t) => {
    const h = surface(t, { room: room() }, { ...small, offscreen });
    h.tap('hand-1', 0.15);
    h.tap('faces');
    onFelt(h);
    for (const key of Object.keys(faces)) {
      const { width, height } = h.zone('emote-pick-' + key).rect;
      assert.ok(width >= 44 && height >= 44);
    }
    h.tap('close-faces');
    h.tap('menu');
    onFelt(h);
    h.tap('modal-close');
    assert.deepEqual(h.table.getView().selected, [1]);
    h.tap('menu');
    h.listener().onRoom(room({ phase: 'defuse', serial: 2, pending: { source: 0 } }));
    h.frame();
    onFelt(h);
    assert.ok(h.zone('hide'));
    assert.equal(h.zone('modal-close'), undefined);
    assert.deepEqual(h.sent, []);
  });
}

test('reconnecting to a defuse starts from the middle and preserves only a matching turn', (t) => {
  const state = { phase: 'defuse', deck: Array(36).fill(null) };
  const h = surface(t, { room: room(state) }, small);
  assert.equal(h.zone('bomb-depth').scrollOffset(), 18);
  h.tap('last');
  h.listener().onRoom(room(state));
  h.frame();
  assert.equal(h.zone('bomb-depth').scrollOffset(), 36);
  h.listener().onRoom(room({ ...state, serial: 2 }));
  h.frame();
  assert.equal(h.zone('bomb-depth').scrollOffset(), 18);
  h.tap('hide');
  assert.deepEqual(h.sent, [['hide', { at: 18 }]]);
});

test('private cards lift from the pile, turn one by one and settle at the slot', () => {
  const { peekPose } = require('../minigame/fx/deal.js');
  const from = { x: 48, y: 282, width: 74, height: 104 };
  const to = { x: 266, y: 225, width: 96, height: 139 };
  const start = peekPose(from, to, 0, 0);
  assert.ok(start.back);
  assert.equal(start.x, 85);
  assert.equal(start.y, 334);
  const first = peekPose(from, to, 0, 238);
  const second = peekPose(from, to, 1, 238);
  const third = peekPose(from, to, 2, 238);
  assert.ok(!first.back && second.back && third.back);
  assert.ok(first.x > second.x && second.x > third.x);
  assert.ok(first.width < to.width / 2);
  assert.ok(first.y < start.y);
  assert.equal(peekPose(from, to, 2, 610), null);
});

for (const reduced of [false, true]) {
  test('a live private reveal ends on its own and never posts a move, reduced=' + reduced, (t) => {
    const h = surface(t, { room: room({ actor: 1 }) });
    if (reduced) {
      h.table.applyPrefs({ reduced: true });
      h.frame();
    }
    const top = [
      { id: 91, type: 'attack' },
      { id: 92, type: 'favor' },
      { id: 93, type: 'defuse' },
    ];
    const event = { num: 2, who: 0, mode: 'arrange' };
    h.listener().onRoom(room({ phase: 'alter', serial: 2, pending: { top }, event }));
    h.frame();
    if (!reduced) {
      assert.equal(h.zone('reorder'), undefined);
      assert.equal(h.frames.size, 1);
      h.advance(241);
      h.frame();
      assert.equal(h.zone('reorder'), undefined);
      h.advance(420);
      h.frame();
    }
    assert.ok(h.zone('reorder'));
    assert.equal(h.frames.size, 0);
    assert.deepEqual(h.sent, []);
    h.tap('reorder');
    assert.deepEqual(h.sent, [['reorder', { order: [91, 92, 93] }]]);
  });
}

test('a hand limit notice uses the existing hint line and stops rendering after it expires', (t) => {
  const data = room();
  data.state.p[0].h.push({ id: 3, type: 'skip' }, { id: 4, type: 'defuse' });
  const h = surface(t, { room: data }, small);
  for (const id of [1, 2, 3, 4]) h.tap('hand-' + id, 0.15);
  assert.ok(h.calls.labels.some((x) => x.includes('常规最多选')));
  assert.equal(h.frames.size, 0);
  h.advance(2700);
  h.frame();
  assert.ok(!h.calls.labels.some((x) => x.includes('常规最多选')));
  assert.equal(h.frames.size, 0);
  assert.deepEqual(h.sent, []);
});

for (const amount of [7, 9, 13]) {
  test('expanded hand keeps complete rows or a scrollable end for ' + amount + ' cards', (t) => {
    const data = room();
    for (let id = 3; id <= amount; id++) data.state.p[0].h.push({ id, type: 'attack' });
    const h = surface(t, { room: data });
    h.tap('expand');
    onFelt(h);
    const grid = h.zone('cards-scroll');
    const cards = () => h.zones().filter((z) => z.id.startsWith('modal-card-'));
    if (amount === 13) {
      assert.ok(grid.scrollMax() > 0);
      grid.onScroll(grid.scrollMax());
      h.frame();
    } else {
      assert.equal(grid.scrollMax(), 0);
      assert.equal(cards().length, amount);
      for (const { rect } of cards()) assert.equal(rect.height, cards()[0].rect.height);
    }
    const last = cards().at(-1);
    assert.ok(last.rect.height >= 140);
    assert.ok(last.rect.y + last.rect.height <= grid.rect.y + grid.rect.height);
    h.tap(last.id);
    assert.deepEqual(h.table.getView().selected, [Number(last.id.slice('modal-card-'.length))]);
    assert.deepEqual(h.sent, []);
  });
}
