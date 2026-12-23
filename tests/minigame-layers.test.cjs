'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { room, surface } = require('./minigame-surface.cjs');
const { createFrameLayer } = require('../minigame/ui/frame-layer.js');
const { faces } = require('../minigame/core/ai-personas.js');

test('slow direct rendering keeps the original expiry even if a frame crosses it', (t) => {
  const emoteId = Object.keys(faces)[0];
  for (const wait of [0, 2380]) {
    const h = surface(t, { room: room() }, { offscreen: false });
    const now = h.now();
    h.listener().onEmote({ seat: 0, emoteId });
    h.advance(wait);
    const zones = h.input.setZones;
    // The surface finishes drawing 60 ms after the state was sampled.
    h.input.setZones = (...args) => {
      zones(...args);
      h.advance(60);
      h.input.setZones = zones;
    };
    h.frame();
    assert.ok(h.calls.labels.includes(faces[emoteId]));
    if (h.now() < now + 2400) {
      assert.equal(h.frames.size, 0);
      h.advance(now + 2400 - h.now());
    }
    assert.equal(h.frames.size, 1);
    h.frame();
    assert.ok(!h.calls.labels.includes(faces[emoteId]));
    assert.equal(h.frames.size + h.timers.size, 0);
  }
});

test('missing, broken, oversized or aliased offscreen canvases keep drawing directly', (t) => {
  const bounds = { width: 390, height: 844, dpr: 2 };
  const ctx = {
    canvas: { width: 780, height: 1688 },
    drawImage() {
      throw Error('unsupported');
    },
  };
  const make = (getContext) => ({ ...ctx.canvas, getContext });
  for (const createOffscreenCanvas of [
    undefined,
    () => null,
    () => {
      throw Error('missing');
    },
    () => ctx.canvas,
    () => make(() => ctx),
    () => make(() => ({})),
    () => make(() => ({ setTransform() {}, drawImage() {} })),
  ]) {
    const layer = createFrameLayer({ createOffscreenCanvas });
    for (const key of [0, 0, 1])
      assert.equal(
        layer.paint(ctx, bounds, key, (g) => g),
        ctx,
      );
    layer.release();
    assert.equal(ctx.canvas.width, 780);
  }
  let allocations = 0;
  const layer = createFrameLayer({
    createOffscreenCanvas() {
      allocations++;
    },
  });
  assert.equal(
    layer.paint(ctx, { ...bounds, width: 1500 }, 0, (g) => g),
    ctx,
  );
  assert.equal(allocations, 0);
  const h = surface(t, { room: room() }, { offscreen: false });
  h.tap('hand-1');
  h.tap('play');
  h.tap('target-4');
  h.tap('confirm');
  assert.deepEqual(h.sent, [['play', { ids: [1], target: 4, wanted: null }]]);
});

test('a moving card keeps one print per face, never reads the face of a hidden card', () => {
  const { createMovingCard } = require('../minigame/ui/components/card-view.js');
  const surfaces = [],
    prints = [],
    projected = [];
  let balance = 0;
  const ctx = {
    drawImage(...args) {
      projected.push(args);
    },
    translate() {},
    rotate() {},
    scale() {},
    save() {
      ++balance;
    },
    restore() {
      --balance;
    },
  };
  const adapter = {
    createOffscreenCanvas(dimensions) {
      const surface = {
        ...dimensions,
        getContext: () => ({ drawImage() {}, setTransform() {}, clearRect() {} }),
      };
      surfaces.push(surface);
      return surface;
    },
  };
  const moving = createMovingCard(adapter, (layer, r, options) => {
    prints.push({ angle: options.angle, type: options.back ? null : options.type });
  });
  const back = {
    back: true,
    get type() {
      throw Error('hidden card');
    },
  };
  const rect = { x: 10, y: 28, width: 82, height: 123 };
  for (let i = 0; i < 20; ++i) moving.paint(ctx, { ...rect, width: 50 + i }, back, 2, 0);
  assert.deepEqual(prints, [{ angle: 0, type: null }]);
  for (const [type, revision] of [
    ['favor', 0],
    ['favor', 0],
    ['favor', 1],
    ['target', 1],
  ]) {
    moving.paint(ctx, rect, { type, selected: true, angle: 0.19 }, 2, revision);
  }
  assert.deepEqual(
    prints.map((o) => o.type),
    [null, 'favor', 'favor', 'target'],
  );
  assert.equal(projected.length, 24);
  assert.equal(balance, 0);
  assert.equal(surfaces[0].width, 1);
  moving.release();
  assert.ok(surfaces.every((s) => s.width === 1));
});

function recordingCanvas() {
  const surfaces = [];
  const ctx = {
    setTransform() {},
    clearRect() {},
    beginPath() {},
    rect() {},
    clip() {},
    save() {},
    restore() {},
    translate() {},
    drawImage() {},
  };
  const adapter = {
    createOffscreenCanvas(options) {
      const canvas = { ...options, getContext: () => ({ ...ctx }) };
      surfaces.push(canvas);
      return canvas;
    },
  };
  return { ctx, adapter, surfaces };
}

test('a cached asset repaints after its decode and ignores subsequent unrelated decodes', () => {
  const { createAssetPool } = require('../minigame/ui/assets.js');
  const { ctx, adapter } = recordingCanvas();
  const queue = [];
  const assets = createAssetPool({
    createImage() {
      const image = {};
      queue.push(image);
      return image;
    },
    manifest: { hero: 'hero.png', sticker: 'sticker.png', missing: 'missing.png' },
  });
  const layer = createFrameLayer(adapter, { assets });
  let draws = 0;
  function paint(kind) {
    return layer.paint(ctx, { width: 180, height: 225, dpr: 2 }, kind, () => {
      ++draws;
      return assets.imageFor(kind);
    });
  }
  assert.equal(paint('hero'), null);
  assert.equal(paint('hero'), null);
  assert.equal(draws, 1);
  queue[0].onload();
  assert.equal(paint('hero'), queue[0]);
  assets.imageFor('sticker');
  queue[1].onload();
  assert.equal(paint('hero'), queue[0]);
  assert.equal(draws, 2);
  assert.equal(paint('missing'), null);
  queue[2].onerror();
  assert.equal(paint('missing'), null);
  assert.equal(paint('missing'), null);
  assert.equal(draws, 4, 'a missing file settles on the fallback');
  layer.release();
});

test('row cache clips hit areas, reuses art independently of IDs, and updates changed rows only', () => {
  const { createCardRows } = require('../minigame/ui/card-rows.js');
  const { ctx, adapter, surfaces } = recordingCanvas();
  const area = { x: 12, y: 150, width: 330, height: 252 };
  const cache = createCardRows(adapter);
  const renders = [],
    hits = [];
  const pictures = new Map();
  const cards = Array.from({ length: 111 }, (_, i) => ({
    type: i % 9 < 3 ? 'favor' : 'nope',
    id: i,
    selected: false,
    x: (i % 3) * 110,
    y: 8,
    width: 102,
    height: 105,
  }));
  function paint(scroll) {
    renders.length = hits.length = 0;
    cache.paint(ctx, {
      area,
      count: cards.length,
      pitch: 126,
      scroll,
      item: (i) => cards[i],
      hit(i, rect) {
        assert.ok(rect.y >= area.y && rect.y + rect.height <= area.y + area.height);
        hits.push(cards[i].id);
      },
      media: { imageFor: (_, art) => pictures.get(art) },
      render(target, item) {
        assert.notEqual(target, ctx);
        renders.push(item.id);
      },
    });
  }
  paint(0);
  assert.deepEqual(renders, [0, 1, 2, 3, 4, 5]);
  paint(0);
  assert.equal(renders.length, 0);
  pictures.set(require('../minigame/core/engine.js').C.favor.art, {});
  paint(0);
  assert.deepEqual(renders, [0, 1, 2]);
  cards[4].selected = true;
  paint(0);
  assert.deepEqual(renders, [3, 4, 5]);
  paint(126 * 3);
  assert.deepEqual(renders, [12, 13, 14]);
  assert.deepEqual(hits, [9, 10, 11, 12, 13, 14]);
  for (let offset = 0; offset < 35 * 126; offset += 37) paint(offset);
  paint(35 * 126);
  assert.deepEqual(hits, [105, 106, 107, 108, 109, 110]);
  assert.equal(surfaces.length, 1);
  const { width, height } = surfaces[0];
  assert.ok(width * height <= 2 * 1024 * 1024);
  assert.ok(height < area.height * 4, 'no full-length bitmap');
  cache.release();
  assert.equal(surfaces[0].width, 1);
});

test('the deal only paints local faces after the flip and releases them before play', (t) => {
  const { C } = require('../minigame/core/engine.js');
  for (const offscreen of [true, false]) {
    const h = surface(t, { seats: 8, seed: 42 }, { offscreen });
    const names = h.table.getView().state.p[0].h.map((c) => C[c.type].name);
    const titles = () => h.calls.labels.filter((s) => names.includes(s)).sort();
    h.advance(950);
    h.frame();
    assert.deepEqual(titles(), []);
    const layers = h.surfaces.length;
    h.advance(160);
    h.frame();
    assert.deepEqual(titles(), names.sort());
    assert.equal(h.zone('draw'), undefined);
    const faces = h.surfaces.slice(layers);
    assert.equal(faces.length, Number(offscreen));
    const blits = h.calls.blits;
    h.advance(70);
    h.frame();
    assert.deepEqual(titles(), offscreen ? [] : names);
    if (offscreen) {
      assert.ok(h.calls.blits >= blits + names.length);
      assert.equal(h.calls.labels.length, 0, 'unchanged counts also use the cached layer');
      ++h.assets.revision;
      h.advance(50);
      h.frame();
      assert.deepEqual(titles(), names, 'repaint when missing artwork arrives');
    }
    h.advance(250);
    h.frame();
    assert.ok(h.zone('draw'));
    assert.ok(faces.every((image) => image.width === 1));
    assert.deepEqual(titles(), names);
  }
});
