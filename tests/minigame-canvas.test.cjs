'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { createRequire } = require('node:module');
const { runInNewContext } = require('node:vm');
const { createAdapter } = require('../minigame/platform/adapter.js');
const { createGame } = require('../minigame/game.js');
const { installLobby } = require('../minigame/scenes/lobby-scene.js');
const { createFrameLayer } = require('../minigame/ui/frame-layer.js');

function canvas() {
  const calls = [];
  const ctx = {
    scale: (...args) => calls.push(['scale', ...args]),
    drawImage: (source) => calls.push(['blit', source]),
  };
  return { width: 320, height: 568, calls, getContext: () => ctx };
}

test('the first WeChat canvas stays on screen and later createCanvas calls supply layers', (t) => {
  const surfaces = [];
  const adapter = createAdapter({
    createCanvas() {
      const surface = canvas();
      surfaces.push(surface);
      return surface;
    },
  });
  const app = createGame({ adapter });
  t.after(() => app.destroy());
  installLobby(app);
  const { ctx, prepareCanvas } = app.services;
  const screen = surfaces[0];
  const metrics = { width: 390, height: 844, pixelRatio: 2 };
  prepareCanvas(metrics);
  prepareCanvas(metrics);
  assert.deepEqual(screen.calls, [['scale', 2, 2]]);
  assert.equal(surfaces.length, 1);
  const cache = createFrameLayer(adapter);
  const bounds = { width: 125, height: 90, dpr: 2 };
  let paints = 0;
  const paint = (target) => {
    assert.notEqual(target, ctx);
    ++paints;
  };
  cache.paint(ctx, bounds, 'desk', paint);
  cache.paint(ctx, bounds, 'desk', paint);
  assert.equal(surfaces.length, 2);
  const layer = surfaces[1];
  assert.equal(paints, 1);
  assert.deepEqual(layer.calls, [['scale', 2, 2]]);
  assert.deepEqual([layer.width, layer.height], [250, 180]);
  assert.deepEqual(screen.calls.slice(1), [
    ['blit', layer],
    ['blit', layer],
  ]);
  cache.release();
  assert.deepEqual([layer.width, layer.height], [1, 1]);
  assert.equal(adapter.createCanvas(), screen);
  assert.deepEqual([screen.width, screen.height], [780, 1688]);
  prepareCanvas({ ...metrics, width: 320, height: 568, pixelRatio: 3 });
  assert.deepEqual(screen.calls.at(-1), ['scale', 3, 3]);
});

test('an old host cannot resize the visible canvas even if it omits ctx.canvas', () => {
  for (const alias of ['surface', 'context', 'error', 'none']) {
    const screen = canvas();
    let requests = 0;
    const adapter = createAdapter({
      createCanvas() {
        if (++requests === 1 || alias === 'surface') return screen;
        if (alias === 'context') return { ...screen };
        if (alias === 'error') throw Error('no secondary canvas');
        return null;
      },
    });
    const ctx = adapter.createCanvas().getContext('2d');
    const cache = createFrameLayer(adapter);
    for (let i = 0; i < 3; i++)
      cache.paint(ctx, { width: 75, height: 140, dpr: 2 }, 0, (layer) => assert.equal(layer, ctx));
    cache.release();
    assert.equal(requests, 2);
    assert.deepEqual([screen.width, screen.height], [320, 568]);
    assert.deepEqual(screen.calls, []);
  }
});

test('a failure after startup allocated the screen is reported on that same screen', () => {
  const labels = [];
  let count = 0;
  const entry = require.resolve('../minigame/game.js');
  const wx = {
    createCanvas() {
      const id = ++count;
      return {
        getContext: () => ({
          fillRect() {},
          fillText: (text) => labels.push({ id, text }),
        }),
      };
    },
    onWindowResize() {
      throw Error('fixture');
    },
  };
  runInNewContext(readFileSync(entry, 'utf8'), {
    wx,
    module: {},
    require: createRequire(entry),
    console: { error() {} },
  });
  assert.equal(count, 1);
  assert.equal(labels.length, 1);
  assert.equal(labels[0].id, 1);
  assert.match(labels[0].text, /启动失败.*fixture/);
});
