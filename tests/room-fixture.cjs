'use strict';
const { createRoom } = require('../server/room-core.cjs');
const assert = require('node:assert/strict');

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
    delay() { return jobs.values().next().value?.ms; },
    pending() { return jobs.size; }
  };
}

function seeded(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function table(seed, humans = 3, n = humans) {
  const clock = makeClock();
  let time = 1000;
  const room = createRoom('TEST', { ...clock, rng: seeded(seed), now: () => time });
  const players = Array.from({ length: humans }, () => room.join());
  const tokens = players.map(p => p.token);
  room.configure(tokens[0], { maxSeats: n });
  assert.ok(room.start(tokens[0]).ok);
  const state = i => room.snapshotFor(tokens[i]).state;
  const hand = i => state(i).p[0].h;
  const act = (i, action, args) => room.act(tokens[i], { action, ...args }).ok;
  const play = (i, type, target) => act(i, 'play', { ids: hand(i).filter(c => c.type === type).map(c => c.id), target });
  return { room, players, tokens, state, hand, act, play, clock, advance(ms) { time += ms; } };
}

module.exports = { table, seeded, makeClock };
