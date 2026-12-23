'use strict';

const assert = require('node:assert/strict');
const { createInput } = require('../minigame/ui/input.js');
const { createTableScene } = require('../minigame/scenes/table-scene.js');
const { SceneManager } = require('../minigame/game.js');

function context(calls) {
  const gradient = () => ({ addColorStop() {} });
  const ctx = {
    globalAlpha: 1,
    createLinearGradient: gradient,
    createRadialGradient: gradient,
    measureText: (value) => ({ width: String(value).length * 12 }),
    fillText: (value) => calls.labels.push(value),
    drawImage: (image) => {
      if (image?.layer) ++calls.blits;
    },
    setLineDash: (values) => {
      if (values?.length) calls.dashes.push(values);
    },
  };
  return new Proxy(ctx, { get: (obj, key) => (key in obj ? obj[key] : () => {}) });
}

function room(changes = {}) {
  const p = Array.from({ length: 8 }, (_, i) => ({
    alive: true,
    avatar: i,
    name: '玩家' + i,
    h: i
      ? [{ type: 'defuse', id: 10 + i }]
      : [
          { type: 'favor', id: 1 },
          { type: 'nope', id: 2 },
        ],
  }));
  return {
    code: 'ABCD',
    phase: 'play',
    state: {
      roundId: 'test',
      n: p.length,
      p,
      phase: 'turn',
      serial: 1,
      actor: 0,
      serverNow: 62000,
      turn: 1,
      due: 1,
      dir: 1,
      deck: [null, null, null],
      discard: [],
      dead: [],
      log: [],
      ...changes,
    },
  };
}

// Drive the real scene, input router and deadline scheduler from one clock.
function surface(t, params, { width = 390, height = 844, offscreen = true } = {}) {
  let time = 12000,
    sequence = 0,
    zones = [],
    listener;
  const frames = new Map(),
    timers = new Map(),
    surfaces = [],
    sent = [];
  const now = () => time;
  const arm = (fn, ms) => {
    timers.set(++sequence, { at: time + ms, fn });
    return sequence;
  };
  const disarm = (key) => timers.delete(key);
  const calls = { labels: [], dashes: [], blits: 0, backgrounds: 0 };
  const metrics = {
    width,
    height,
    pixelRatio: 2,
    safeArea: { top: 47, left: 0, right: width, bottom: height - 34 },
    menuButton: { top: 53, left: width - 98, width: 88, height: 32 },
  };
  const adapter = {
    getSystemInfo: () => metrics,
    createOffscreenCanvas: offscreen
      ? (dimensions) => {
          const layer = { ...dimensions, layer: true, getContext: () => context(calls) };
          surfaces.push(layer);
          return layer;
        }
      : undefined,
  };
  const ctx = context(calls);
  const assets = {
    revision: 0,
    imageFor(kind) {
      if (kind === 'bgPortrait') ++calls.backgrounds;
      return null;
    },
  };
  const online = {
    subscribe(events) {
      listener = events;
      return () => {
        listener = null;
      };
    },
    act(...args) {
      sent.push(args);
      return true;
    },
  };
  const input = createInput({
    now,
    setTimer: arm,
    clearTimer: disarm,
    invalidate: () => manager.invalidate(),
  });
  const register = input.setZones;
  input.setZones = (next, scope) => {
    zones = next;
    register(next, scope);
  };
  const manager = new SceneManager({
    adapter,
    services: { canvas: { getContext: () => ctx }, ctx, assets, online, input },
    setTimer: arm,
    clearTimer: disarm,
    requestFrame(fn) {
      frames.set(++sequence, fn);
      return sequence;
    },
    cancelFrame: (key) => frames.delete(key),
  });
  manager.register('table', (context) =>
    createTableScene(context, { now, timer: { arm, disarm } }),
  );
  manager.go('table', params);
  t.after(() => manager.destroy());
  function frame() {
    assert.equal(frames.size, 1, 'paint requests coalesced');
    const [key, fn] = frames.entries().next().value;
    frames.delete(key);
    calls.labels.length = calls.dashes.length = 0;
    fn(time);
  }
  function advance(ms) {
    const end = time + ms;
    while (timers.size) {
      const [key, job] = [...timers].sort((a, b) => a[1].at - b[1].at)[0];
      if (job.at > end) break;
      timers.delete(key);
      time = job.at;
      job.fn();
    }
    time = end;
  }
  const zone = (id) => zones.find((z) => z.id === id);
  function point(id, fraction = 0.5) {
    assert.ok(zone(id), id + ' missing in ' + zones.map((z) => z.id));
    const r = zone(id).rect;
    return { x: r.x + r.width * fraction, y: r.y + r.height / 2, time, id: 1 };
  }
  function tap(id, fraction) {
    const p = point(id, fraction);
    assert.ok(input.start(p));
    assert.ok(input.end(p));
    frame();
  }
  frame();
  return {
    manager,
    table: manager.current.table,
    input,
    calls,
    frames,
    timers,
    sent,
    metrics,
    surfaces,
    assets,
    now,
    advance,
    frame,
    tap,
    zone,
    point,
    zones: () => zones,
    listener: () => listener,
  };
}

module.exports = { room, surface };
