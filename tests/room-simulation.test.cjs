'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { rand } = require('./helpers.cjs');
const { createRoom } = require('../server/room-core.cjs');

// Trigger real room timers with a virtual clock. In particular, seat zero is
// normally reserved for the player by the shared engine and must not stall.
test('all seats under takeover finish 140 rooms, including the host slot', () => {
  const phases = new Set();
  let earlyExits = 0;
  for (let seats = 2; seats <= 8; seats++) {
    for (let seed = 1; seed <= 20; seed++) {
      let now = 0;
      const jobs = new Map();
      const room = createRoom('AUTO', {
        rng: rand(100000 * seats + seed),
        now: () => now,
        scheduleTimer(fn, ms) {
          jobs.set(fn, ms);
          return fn;
        },
        clearTimer(fn) {
          jobs.delete(fn);
        },
      });
      const { token } = room.join({ name: '房主', pairChoice: true });
      assert.ok(room.configure(token, { maxSeats: seats, fillBots: true }).ok);
      assert.ok(room.start(token).ok);
      assert.ok(room.toggleTakeover(token, 0).ok);
      let state = room.snapshotFor(token).state;
      let exit;
      for (let step = 0; step < 1000 && state.phase !== 'end'; step++) {
        phases.add(state.phase);
        assert.ok(state.log.length <= 80);
        assert.equal(jobs.size, 1, 'timer count at ' + [seats, seed, step, state.phase]);
        const [[act, ms]] = jobs;
        jobs.delete(act);
        now += ms;
        act();
        state = room.snapshotFor(token).state;
        if (state.event.who === 0 && state.event.mode === 'out') exit = state.event;
        assert.ok(state.deck.every((c) => c === null));
        assert.ok(state.p.slice(1).every((p) => p.h.every((c) => c.type === 'hidden')));
      }
      assert.equal(state.phase, 'end');
      if (exit && state.serial - exit.num >= 80) {
        earlyExits++;
        assert.deepEqual(
          state.log.find((e) => e.num === exit.num),
          exit,
        );
        assert.ok(state.log.every((e) => !('privateType' in e)));
        for (const entry of state.log.filter((e) => e.who && e.mode === 'draw')) {
          assert.ok(!entry.face);
          assert.match(entry.text, /一张牌$/);
        }
      }
      assert.equal(state.dead.length, seats - 1);
      assert.equal(jobs.size, 0);
      assert.ok(room.backToLobby(token).ok);
      assert.equal(room.getMeta().players, 1);
      room.stopAllTimers();
    }
  }
  for (const phase of ['turn', 'reaction', 'defuse', 'steal', 'favor', 'alter', 'reclaim'])
    assert.ok(phases.has(phase), phase + ' not exercised');
  assert.ok(earlyExits > 0);
});
