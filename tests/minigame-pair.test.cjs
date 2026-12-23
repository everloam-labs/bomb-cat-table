'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createRoom, createChannel } = require('../server/room-core.cjs');
const { makeClock, seeded, table } = require('./room-fixture.cjs');
const { createOnlineClient } = require('../minigame/net/online-client.js');
const { createTableController, createTableScene } = require('../minigame/scenes/table-scene.js');
const { drawPlayerHand } = require('../minigame/scenes/table-hand.js');
const { createInput } = require('../minigame/ui/input.js');
const { createPairFan, drawPairFan, TAKE } = require('../minigame/fx/pair-fan.js');
const { computeLayout } = require('../minigame/ui/layout.js');
const { name } = require('../minigame/core/engine.js');

function storage() {
  const data = new Map();
  return { get: (k) => data.get(k), set: (k, v) => data.set(k, v), remove: (k) => data.delete(k) };
}
function playPair(t, type) {
  const hand = t.getView().state.p[0].h;
  const pair = hand.filter((c) => c.type === type).slice(0, 2);
  for (const card of pair) assert.ok(t.toggle(card.id));
  assert.ok(t.pickTarget(1));
  assert.ok(t.playSelection());
}

test('solo blind pick survives a background pause and restore, with no timeout or automatic draw', () => {
  const clock = makeClock(),
    adapter = { storage: storage() };
  const t = createTableController({ adapter, arm: clock.scheduleTimer, disarm: clock.clearTimer });
  t.enter({ seats: 2, seed: 22, noOpening: true });
  playPair(t, 'soda');
  assert.ok(clock.flushOne());
  const before = t.getView().state;
  assert.equal(before.phase, 'steal');
  assert.deepEqual(before.pending, { source: 0, target: 1, key: 'pair', slot: null });
  assert.ok(before.p[1].h.every((c) => c.type === 'hidden' && c.id === undefined));
  assert.equal(t.act('draw'), false);
  assert.equal(t.act('steal', { slot: 0 }), false);
  assert.equal(clock.pending(), 0);
  for (const slot of [2, 1, 3]) assert.ok(t.act('selectSteal', { slot }));
  t.setVisible(false);
  assert.equal(t.act('steal', { slot: 3 }), false);
  t.leave();
  t.enter({ restore: true });
  const restored = t.getView().state;
  assert.equal(restored.pending.slot, 3);
  assert.deepEqual(restored.p, before.p);
  assert.equal(clock.pending(), 0);
  assert.equal(t.act('steal', { slot: 1 }), false);
  assert.ok(t.act('steal', { slot: 3 }));
  assert.equal(t.act('steal', { slot: 3 }), false);
  assert.equal(t.getView().state.p[1].h.length, before.p[1].h.length - 1);
  t.leave();
});

test('solo bot exposes the exact card to its owner for a separate beat even at 4x', () => {
  const clock = makeClock();
  const t = createTableController({ arm: clock.scheduleTimer, disarm: clock.clearTimer });
  t.enter({ seats: 2, seed: 8, noOpening: true });
  t.applyPrefs({ speed: 4, reduced: true });
  assert.ok(t.act('draw'));
  while (t.getView().state.phase !== 'steal') assert.ok(clock.flushOne());
  assert.equal(t.getView().state.pending.slot, null);
  assert.ok(clock.flushOne());
  const pick = t.getView().state.pending;
  const chosen = t.getView().state.p[0].h.find((c) => c.id === pick.selectedId);
  assert.ok(chosen);
  assert.equal(t.canAct(), false);
  assert.ok(clock.delay() >= 800);
  t.setVisible(false);
  assert.equal(clock.pending(), 0);
  t.setVisible(true);
  assert.ok(clock.flushOne());
  assert.ok(!t.getView().state.p[0].h.some((c) => c.id === chosen.id));
  assert.ok(t.getView().state.event.text.includes(name(chosen.type)));
  t.leave();
});

// Exercise the actual minigame socket adapter contract and room channel.
function seat(channel, nickname) {
  let connected;
  const adapter = {
    storage: storage(),
    connectSocket() {
      const peer = channel.connect((msg) => deliver({ data: JSON.stringify(msg) }));
      let deliver;
      return {
        onClose() {},
        onError() {},
        onOpen(fn) {
          connected = fn;
        },
        onMessage(fn) {
          deliver = fn;
        },
        close() {
          peer.close();
        },
        send({ data }) {
          peer.receive(JSON.parse(data));
        },
      };
    },
  };
  const online = createOnlineClient(adapter);
  assert.ok(online.connect({ name: nickname, code: 'PICK' }));
  connected();
  const client = createTableController({ adapter, services: { online } });
  return {
    online,
    client,
    view: () => client.getView().state,
    reconnect() {
      online.refresh();
      connected();
    },
  };
}

test('three WeChat clients share every preview, preserve the choice on reconnect, and confirm once', (t) => {
  const clock = makeClock();
  const room = createRoom('PICK', { ...clock, rng: seeded(1), onBroadcast: (who) => channel.broadcast(who) });
  const channel = createChannel(room);
  const seats = ['布丁', '花卷', '小九'].map((n) => seat(channel, n));
  const [picker, owner, viewer] = seats;
  t.after(() => {
    for (const seat of seats) {
      seat.client.leave();
      seat.online.disconnect();
    }
    room.stopAllTimers();
  });
  assert.ok(picker.online.send({ type: 'configure', maxSeats: 3, fillBots: false }));
  assert.ok(picker.online.send({ type: 'start' }));
  for (const person of seats) person.client.enter({ mode: 'online' });
  playPair(picker.client, 'leaf');
  assert.equal(viewer.view().phase, 'reaction');
  assert.ok(clock.flushOne());
  const initial = owner.view().p[0].h.slice();
  const order = owner.view().pending.ownerIds;
  assert.deepEqual(new Set(order), new Set(initial.map((c) => c.id)));
  for (const slot of [0, 2, 1]) {
    assert.ok(picker.client.act('selectSteal', { slot }));
    for (const person of seats) {
      const pending = person.view().pending;
      assert.equal(pending.slot, slot);
      assert.ok(!('slots' in pending));
      assert.equal('selectedId' in pending, person === owner);
      assert.equal('ownerIds' in pending, person === owner);
      if (person === owner) {
        assert.deepEqual(pending.ownerIds, order);
        assert.equal(pending.selectedId, order[slot]);
      }
      if (person !== picker) assert.equal(person.client.act('steal', { slot }), false);
    }
    assert.deepEqual(owner.view().p[0].h, initial);
  }
  const id = owner.view().pending.selectedId;
  picker.reconnect();
  owner.reconnect();
  assert.deepEqual(owner.view().pending.ownerIds, order);
  assert.equal(owner.view().pending.selectedId, id);
  assert.equal(picker.view().pending.slot, 1);
  assert.equal(clock.pending(), 0);
  assert.ok(picker.client.act('steal', { slot: 1 }));
  assert.equal(picker.client.act('steal', { slot: 1 }), false);
  assert.equal(picker.view().p[0].h.at(-1).id, id);
  assert.deepEqual(
    owner.view().p[0].h,
    initial.filter((c) => c.id !== id),
  );
  assert.equal(viewer.view().event.text, '布丁从花卷拿到一张牌');
});

test('a late preview cannot confirm the wrong slot or unlock a submitted transfer', () => {
  const { room, clock, play, tokens, act } = table(1);
  room.join({ token: tokens[0], pairChoice: true });
  assert.ok(play(0, 'leaf', 1));
  assert.ok(clock.flushOne());
  const sent = [];
  const online = {
    act: (action, body) => {
      sent.push({ action, ...body });
      return true;
    },
  };
  const t = createTableController({ services: { online } });
  const snapshot = () => room.snapshotFor(tokens[0]);
  t.enter({ room: snapshot() });
  const { roundId, serial } = t.getView().state;
  const deliver = () => {
    const msg = sent.shift();
    assert.ok(act(0, msg.action, msg));
    t.receive(snapshot());
  };
  for (const slot of [1, 3]) assert.ok(t.act('selectSteal', { slot }));
  assert.deepEqual(sent[0], { action: 'selectSteal', slot: 1, roundId, serial });
  deliver();
  assert.equal(t.getView().picking, 3);
  assert.equal(t.act('steal', { slot: 1 }), false);
  assert.equal(t.act('steal', { slot: 3 }), false);
  deliver();
  assert.ok(t.act('steal', { slot: 3 }));
  t.receive(snapshot());
  assert.equal(t.act('steal', { slot: 3 }), false);
  assert.equal(sent.length, 1);
  deliver();
  assert.equal(t.getView().state.phase, 'turn');
  t.leave();
});

const canvasContext = () =>
  new Proxy(
    {},
    {
      get(o, key) {
        return o[key] ?? (() => {});
      },
    },
  );

test('real touch routing supports repeated scrubs and explicit confirmation without arrows', () => {
  const clock = makeClock(),
    input = createInput();
  let now = 1000,
    zones = [];
  const update = input.setZones;
  input.setZones = (items, key) => {
    zones = items;
    update(items, key);
  };
  const scene = createTableScene(
    {
      adapter: { getSystemInfo: () => ({ width: 390, height: 844 }) },
      manager: { invalidate() {} },
      services: { input, ctx: canvasContext(), assets: { imageFor: () => null } },
    },
    { now: () => now, timer: { arm: clock.scheduleTimer, disarm: clock.clearTimer } },
  );
  const zone = (id) => zones.find((z) => z.id === id);
  const tap = (id) => {
    const r = zone(id).rect;
    const pt = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    assert.ok(input.start(pt));
    input.end(pt);
    scene.render();
  };
  scene.enter({ seats: 2, seed: 22, noOpening: true });
  playPair(scene.table, 'soda');
  clock.flushOne();
  now += 700;
  scene.render();
  assert.ok(!zone('pair-confirm') && !zone('pile'));
  assert.ok(!zone('pair-prev') && !zone('pair-next'));
  const strip = zone('pair-strip').rect;
  const pick = (part) => {
    const p = {x: strip.x + strip.width * part, y: strip.y + strip.height / 2};
    input.start({ ...p, x: p.x - 30 });
    input.end(p);
    scene.render();
  };
  pick(0.35);
  assert.equal(scene.table.getView().state.pending.slot, 1);
  const from = { x: strip.x + 10, y: strip.y + strip.height / 2 };
  assert.ok(input.start(from));
  for (const dx of [30, 130, 180, strip.width - 19]) {
    input.move({ ...from, x: from.x + dx });
    scene.render();
  }
  input.end({ ...from, x: from.x + strip.width - 19 });
  scene.render();
  assert.equal(scene.table.getView().state.pending.slot, 3);
  pick(0.65);
  assert.equal(scene.table.getView().state.pending.slot, 2);
  tap('pair-confirm');
  assert.ok(!zone('draw') && !zone('pair-confirm'));
  now += TAKE + 1;
  scene.render();
  assert.ok(zone('draw') && !zone('pair-strip'));
  scene.exit();
});

test('the fan starts on the owner, follows the same arc, and hands off at the lifted position', () => {
  const { room, tokens, play, clock, state, act } = table(1);
  room.join({ token: tokens[0], pairChoice: true });
  assert.ok(play(0, 'leaf', 1));
  clock.flushOne();
  const { roundId, serial } = state(0);
  const fans = [createPairFan(), createPairFan(), createPairFan()];
  const sync = (time) => fans.forEach((fan, i) => fan.sync({ state: state(i), prefs: {}, roundId }, time));
  const { arena, hand } = computeLayout({ width: 390, height: 844 }).table;
  const plane = {
    arena,
    hand,
    seats: [hand, { x: 70, y: 70, width: 40, height: 60 }, { x: 280, y: 70, width: 40, height: 60 }],
  };
  function render(i, time) {
    const ctx = canvasContext(),
      poses = [];
    let x, y;
    ctx.translate = (cx, cy) => {
      x = cx;
      y = cy;
    };
    drawPairFan(ctx, fans[i].current(time), plane, time, {
      card: (r, c, opts) => poses.push({ x, y, back: opts.back, face: c?.type }),
      landing: i === 0 ? hand : undefined,
    });
    return poses;
  }
  sync(0);
  assert.ok(render(0, 0).every((c) => c.x === 90 && c.y === 100));
  const open = render(0, 700);
  const donor = state(1);
  const faces = donor.pending.ownerIds.map((id) => donor.p[0].h.find((c) => c.id === id).type);
  assert.deepEqual(
    render(1, 700).map((c) => c.face),
    faces,
  );
  assert.ok(open[0].x < open[1].x && open[1].y < open[0].y);
  const slot = 1;
  assert.ok(act(0, 'selectSteal', { slot, serial, roundId }));
  sync(750);
  const id = state(1).pending.selectedId;
  const face = state(1).p[0].h.find((c) => c.id === id).type;
  const chosen = fans.map((_, i) => render(i, 1100));
  for (const i of [0, 2]) assert.ok(chosen[i].every((c) => c.back && !c.face));
  assert.deepEqual(
    chosen[1].slice(0, -1).map((c) => c.face),
    faces.filter((_, i) => i !== slot),
  );
  assert.equal(chosen[1].at(-1).face, face);
  assert.ok(chosen[0].at(-1).y < open[slot].y - 20);
  assert.ok(act(0, 'steal', { slot, serial, roundId }));
  sync(1100);
  for (const i of [0, 1, 2]) assert.deepEqual(render(i, 1100).at(-1), chosen[i].at(-1));
  assert.equal(render(0, 1100 + TAKE - 1).at(-1).face, face);
  assert.ok(render(1, 1100 + TAKE - 1).at(-1).back);
  for (let ms = 0; ms < TAKE; ms += 30) assert.ok(render(2, 1100 + ms).every((c) => c.back && !c.face));
  for (const fan of fans) assert.equal(fan.current(1100 + TAKE), null);
});

test('even an immediate confirmation starts face up and covers the departing card near the receiver', () => {
  const fan = createPairFan();
  const state = {
    phase: 'steal',
    serial: 1,
    p: [{ h: [{ id: 5, type: 'soda' }] }, { h: [] }],
    pending: { source: 1, target: 0, slot: null },
  };
  const view = { state, prefs: {} };
  fan.sync(view, 0);
  state.pending = { ...state.pending, slot: 0, selectedId: 5 };
  fan.sync(view, 700);
  state.phase = 'turn';
  state.serial++;
  state.event = { mode: 'steal', who: 1 };
  state.p[0].h = [];
  fan.sync(view, 701);
  const { arena, hand } = computeLayout({ width: 320, height: 568 }).table;
  const plane = { arena, seats: [hand, arena] };
  const faces = [];
  for (const t of [701, 701 + TAKE * 0.4, 701 + TAKE - 1]) {
    drawPairFan(canvasContext(), fan.current(t), plane, t, { card: (r, c) => faces.push(c?.type) });
  }
  assert.deepEqual(faces, ['soda', 'soda', undefined]);
});

test('the owner moves each real face from the rail to its blind slot and the survivors return to new hand positions', () => {
  const { room, tokens, play, clock, state, act } = table(1);
  room.join({ token: tokens[0], pairChoice: true });
  assert.ok(play(0, 'leaf', 1));
  clock.flushOne();
  const { serial, roundId } = state(0);
  const fan = createPairFan(),
    rail = { scroll: 0 };
  const { arena, hand } = computeLayout({ width: 390, height: 844 }).table;
  const plane = { arena, hand, seats: [hand, arena, arena] };
  const sync = (at) => fan.sync({ state: state(1), prefs: {}, roundId }, at);
  function draw(time) {
    const ctx = canvasContext(),
      model = fan.current(time),
      bottom = new Map(),
      middle = [];
    drawPlayerHand({
      ctx,
      view: { state: state(1), selected: [] },
      plane,
      rail,
      fan: model,
      input: { state: {} },
      now: () => time,
      controls: {
        add() {},
        btn() {},
        card(r, c) {
          bottom.set(c.id, [r.x + r.width / 2, r.y + r.height / 2]);
        },
      },
    });
    if (model) {
      assert.equal(bottom.size, 0, 'the bottom hand must not be duplicated');
      let x, y;
      ctx.translate = (cx, cy) => {
        x = cx;
        y = cy;
      };
      drawPairFan(ctx, model, plane, time, {
        card: (_, c) => middle.push({ position: [x, y], face: c?.type }),
      });
    }
    return { bottom, middle };
  }
  const origin = draw(0).bottom;
  sync(1);
  const ids = state(1).pending.ownerIds;
  const start = draw(1).middle;
  assert.deepEqual(
    start.map((c) => c.position),
    ids.map((id) => origin.get(id)),
  );
  const halfway = draw(301).middle,
    open = draw(701).middle;
  for (const [i, c] of halfway.entries()) {
    assert.ok(c.position[1] < start[i].position[1] && c.position[1] > open[i].position[1]);
    assert.ok(c.face && c.face === open[i].face && c.face === start[i].face);
  }
  const msg = { slot: 1, serial, roundId };
  assert.ok(act(0, 'selectSteal', msg));
  sync(720);
  draw(950);
  assert.ok(act(0, 'steal', msg));
  sync(1000);
  const returning = draw(1000 + TAKE - 1).middle.slice(0, -1);
  const end = draw(1000 + TAKE).bottom;
  assert.equal(end.has(ids[1]), false);
  assert.deepEqual(
    returning.map((c) => c.position),
    ids.filter((_, i) => i !== 1).map((id) => end.get(id)),
  );
  assert.deepEqual(
    returning.map((c) => c.face),
    open.filter((_, i) => i !== 1).map((c) => c.face),
  );
});

test('reduced motion shows one final back and removes it only on transfer', () => {
  const fan = createPairFan(),
    state = {
      phase: 'steal',
      serial: 1,
      p: [{ h: [] }, { h: [{}] }],
      pending: { source: 0, target: 1, slot: null },
    };
  const view = { state, prefs: { reduced: true } };
  fan.sync(view, 0);
  const { arena, hand } = computeLayout({ width: 320, height: 568 }).table;
  const plane = { arena, seats: [hand, arena] };
  const visible = [];
  function draw() {
    return drawPairFan(canvasContext(), fan.current(0), plane, 0, {
      card: (r, c, opts) => visible.push(opts.back),
    });
  }
  assert.equal(draw(), false);
  state.pending.slot = 0;
  fan.sync(view, 0);
  assert.equal(draw(), false);
  assert.deepEqual(visible, [true, true]);
  assert.ok(fan.current(50000));
  state.phase = 'turn';
  state.serial++;
  state.event = { mode: 'steal', who: 0 };
  fan.sync(view, 50001);
  assert.equal(fan.current(50001), null);
});
