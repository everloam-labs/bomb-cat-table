'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createRoom } = require('../server/room-core.cjs');

function makeClock() {
  let id = 0;
  const jobs = new Map();
  return {
    scheduleTimer(fn, ms) { const k = ++id; jobs.set(k, { fn, ms }); return k; },
    clearTimer(k) { jobs.delete(k); },
    flushOne() {
      const first = jobs.entries().next();
      if (first.done) return false;
      const [k, job] = first.value;
      jobs.delete(k);
      job.fn();
      return true;
    },
    pending() { return jobs.size; }
  };
}

function seeded(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

test('multiplayer room: join, bot fill, strict per-seat privacy, rotated turns and reconnect', () => {
  const clock = makeClock();
  const room = createRoom('TEST', { ...clock, rng: seeded(42) });

  const p1 = room.join({ name: '阿亮' });
  assert.equal(p1.ok, true);
  assert.equal(p1.host, true);
  const p2 = room.join({ name: '小明' });
  assert.equal(p2.ok, true);
  assert.equal(p2.host, false);

  // Only host can configure or start
  assert.equal(room.configure(p2.token, { maxSeats: 4 }).ok, false);
  assert.equal(room.configure(p1.token, { maxSeats: 4, fillBots: true }).ok, true);
  assert.equal(room.start(p2.token).ok, false);
  assert.equal(room.start(p1.token).ok, true);

  const s1 = room.snapshotFor(p1.token);
  const s2 = room.snapshotFor(p2.token);
  assert.equal(s1.phase, 'play');
  assert.equal(s1.state.n, 4);
  assert.equal(s2.state.n, 4);

  // Perspective rotation: each viewer is always index 0 with real hand, others strictly masked
  assert.equal(s1.state.p[0].name, '你');
  assert.equal(s1.state.p[0].displayName, '阿亮');
  assert.equal(s1.state.p[1].name, '小明');
  assert.equal(s2.state.p[0].name, '你');
  assert.equal(s2.state.p[0].displayName, '小明');
  assert.equal(s2.state.p[3].name, '阿亮');

  assert.ok(s1.state.p[0].h.every(c => c.type !== 'hidden' && c.id > 0));
  assert.ok(s1.state.p[1].h.every(c => c.type === 'hidden'));
  assert.ok(s2.state.p[0].h.every(c => c.type !== 'hidden' && c.id > 0));
  assert.ok(s2.state.p[3].h.every(c => c.type === 'hidden'));
  // Deck types are never leaked
  assert.ok(s1.state.deck.every(x => x === null));
  assert.ok(s2.state.deck.every(x => x === null));

  // Seat 1 cannot act on Seat 0's turn
  assert.equal(room.act(p2.token, { action: 'draw' }).ok, false);
  // Seat 0 draws cleanly -> turn passes to Seat 1 (小明)
  assert.equal(room.act(p1.token, { action: 'draw' }).ok, true);

  const afterDrawP1 = room.snapshotFor(p1.token);
  const afterDrawP2 = room.snapshotFor(p2.token);
  assert.equal(afterDrawP1.state.actor, 1);
  assert.equal(afterDrawP2.state.actor, 0);
  // Private draw card name is visible to 阿亮, hidden from 小明
  assert.match(afterDrawP1.state.event.text, /^你摸到「/);
  assert.equal(afterDrawP2.state.event.text, '阿亮摸了一张牌');

  // Disconnect & reconnect with token restores exact seat and cards
  room.leave(p2.token);
  assert.equal(room.snapshotFor(p1.token).state.p[1].connected, false);
  const rejoined = room.join({ name: '小明', token: p2.token });
  assert.equal(rejoined.ok, true);
  assert.equal(rejoined.reconnected, true);
  assert.equal(rejoined.seat, 1);
  assert.equal(room.snapshotFor(p1.token).state.p[1].connected, true);

  // Mid-game new stranger cannot join
  assert.equal(room.join({ name: '路人' }).ok, false);
});

test('multiplayer room: defusedCount increments publicly when a player survives a bomb', () => {
  const clock = makeClock();
  // Find a fast draw sequence where someone draws a bomb and defuses
  const room = createRoom('BOMB', { ...clock, rng: seeded(7) });
  const p1 = room.join({ name: '阿亮' });
  const p2 = room.join({ name: '小明' });
  room.configure(p1.token, { maxSeats: 2, fillBots: false });
  room.start(p1.token);

  let sawDefuse = false;
  for (let step = 0; step < 80; step++) {
    const s1 = room.snapshotFor(p1.token).state;
    const s2 = room.snapshotFor(p2.token).state;
    if (s1.phase === 'end') break;
    if (s1.phase === 'defuse') {
      sawDefuse = true;
      const ownerToken = s1.actor === 0 ? p1.token : p2.token;
      const totalDefused = s1.p[0].defusedCount + s1.p[1].defusedCount;
      assert.ok(totalDefused >= 1, 'defusedCount should reflect bomb survival immediately');
      assert.equal(s2.p[0].defusedCount + s2.p[1].defusedCount, totalDefused);
      assert.equal(room.act(ownerToken, { action: 'hide', at: 0 }).ok, true);
      break;
    }
    const curToken = s1.actor === 0 ? p1.token : p2.token;
    assert.equal(room.act(curToken, { action: 'draw' }).ok, true);
  }
  assert.equal(sawDefuse, true, 'should reach a bomb defuse in 2-player draw loop');
});
