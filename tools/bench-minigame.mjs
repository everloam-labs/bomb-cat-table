// Browser globals below run inside Playwright page callbacks.
/* global Image, devicePixelRatio, document, innerHeight, innerWidth, location, window */
// Run the real CommonJS game modules in Chromium's 2D canvas. Only the wx
// platform, network and storage are replaced. No second implementation of play.
import { measureMiniDepth, measureMiniDiscard, measureMiniPair } from './bench-touch.mjs';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

export async function loadGame(page, root) {
  const source = path.join(root, 'minigame');
  const files = (await readdir(source, { recursive: true }))
    .filter((x) => x.endsWith('.js'))
    .sort();
  const modules = await Promise.all(
    files.map(async (file) => {
      const key = JSON.stringify(file.split(path.sep).join('/'));
      return (
        'registry[' +
        key +
        ']=function(module,exports,require){\n' +
        (await readFile(path.join(source, file), 'utf8')) +
        '\n};'
      );
    }),
  );
  await page.goto('http://127.0.0.1/mini/');
  await page.addScriptTag({ content: 'window.registry={};\n' + modules.join('\n') });
  await page.evaluate(async () => {
    const loaded = new Map();
    function load(key) {
      if (loaded.has(key)) return loaded.get(key).exports;
      const mod = { exports: {} };
      loaded.set(key, mod);
      window.registry[key](mod, mod.exports, (rel) =>
        load(new URL(rel, location.origin + '/' + key).pathname.slice(1)),
      );
      return mod.exports;
    }
    const { createAdapter } = load('platform/adapter.js');
    const { createGame } = load('game.js');
    let screen;
    const adapter = createAdapter({
      createCanvas() {
        if (screen) return document.createElement('canvas');
        screen = document.querySelector('canvas');
        return screen;
      },
      createImage: () => new Image(),
      getSystemInfoSync: () => ({
        windowWidth: innerWidth,
        windowHeight: innerHeight,
        pixelRatio: devicePixelRatio,
        safeArea: { top: 47, bottom: innerHeight - 34, left: 0, right: innerWidth },
      }),
      getMenuButtonBoundingClientRect: () => ({
        left: innerWidth - 98,
        top: 53,
        width: 88,
        height: 32,
      }),
    });
    const app = createGame({ adapter, services: { ai: { status: () => false } } });
    const lobby = load('scenes/lobby-scene.js');
    lobby.installLobby(app);
    const {
      manager,
      services: { input, assets },
    } = app;
    manager.register('table', load('scenes/table-scene.js').createTableScene);
    const setZones = input.setZones;
    const pad = (window.pad = {
      app,
      manager,
      input,
      zones: [],
      face: Object.keys(load('core/ai-personas.js').faces)[0],
      cards: load('core/engine.js').C,
    });
    input.setZones = (zones, scope) => {
      pad.zones = zones;
      setZones(zones, scope);
    };
    pad.tap = (id) => {
      const r = pad.zones.find((z) => z.id === id).rect;
      const p = { x: r.x + r.width / 2, y: r.y + r.height / 2, id: 1 };
      input.start(p);
      input.end(p);
    };
    const render = manager.render.bind(manager);
    const image = assets.imageFor;
    manager.render = (t) => {
      ++pad.paints;
      return render(t);
    };
    assets.imageFor = (kind, id) => {
      if (kind === 'bgTable' || kind === 'bgPortrait' || kind === 'bgLobby') ++pad.backgrounds;
      if (kind === 'emotes' && id === pad.face) pad.lastSticker = pad.paints;
      return image(kind, id);
    };
    pad.reset = () => {
      pad.paints = pad.backgrounds = pad.lastSticker = 0;
    };
    pad.reset();
    lobby.openInitialLobby(app);
    const list = load('assets/manifest.js');
    const groups = ['cards', 'avatars', 'emotes'];
    pad.preload = () =>
      assets.preload(
        ['bgLobby', 'bgTable', 'bgPortrait', 'back']
          .filter((name) => list[name])
          .map((k) => [k])
          .concat(groups.flatMap((k) => Object.keys(list[k]).map((id) => [k, id]))),
      );
  });
  await page.waitForFunction(() => window.pad.zones.some((z) => z.id === 'open-codex'));
}

export async function measureMini(page, snapshot, measure, placement, late, pair) {
  const result = {};
  const scenario = async (name, fn, observeFrames = true) => {
    await page.evaluate(() => window.pad.reset());
    const metrics = await measure(fn, observeFrames);
    const counts = await page.evaluate(() => {
      const { paints, backgrounds } = window.pad;
      return { paints, backgrounds };
    });
    if (counts.paints < (name.endsWith('Open') ? 1 : 2))
      throw Error('Scene did not paint: ' + name);
    result[name] = { ...metrics, ...counts };
  };
  await page.waitForTimeout(500);
  await scenario('wxCatalogOpen', async () => {
    const { tap, app } = window.pad;
    const start = performance.now();
    tap('open-codex');
    do {
      await window.nextFrame();
      if (performance.now() - start > 8000) throw Error('Missing catalog');
    } while (!window.pad.zones.some((z) => z.id === 'codex-grid'));
    const names = window.pad.zones
      .filter((z) => z.id.startsWith('codex-card-'))
      .map((z) => z.id.slice('codex-card-'.length));
    if (!names.length) throw Error('Empty grid');
    const { assets } = app.services;
    const entries = names.map((id) => ['cards', window.pad.cards[id].art]);
    await assets.preload(entries);
    if (entries.some(([kind, id]) => assets.status(kind, id) !== 'ready'))
      throw Error('Catalog image missing');
    await window.nextFrame();
    await window.nextFrame();
  });
  await page.evaluate(() => window.pad.preload());
  await page.waitForTimeout(350);
  await scenario('wxCatalog', async () => {
    const { zones, input } = window.pad;
    const r = zones.find((z) => z.id === 'codex-grid').rect;
    const p = { x: r.x + 1, y: r.y + r.height - 1, id: 1 };
    input.start(p);
    for (let i = 0; i < 60; i++) {
      input.move({ ...p, y: p.y - ((i + 1) * r.height) / 65 });
      await window.nextFrame();
    }
    if (zones.find((z) => z.id === 'codex-grid').scrollOffset() < r.height / 2)
      throw Error('The catalog did not scroll');
    input.cancel();
    await window.nextFrame();
  });
  await scenario('wxOpening', async () => {
    const { manager } = window.pad;
    manager.go('table', { mode: 'solo', seats: 8, seed: 42, aiEnabled: false });
    const start = performance.now();
    do {
      await window.nextFrame();
      if (performance.now() - start > 12000) throw Error('Opening did not finish');
    } while (!window.pad.zones.some((z) => z.id === 'draw'));
  });
  await page.evaluate((raw) => {
    const { app, manager } = window.pad;
    app.adapter.storage.set('miao.table.v1', raw);
    manager.go('table', { mode: 'solo', restore: true });
  }, snapshot);
  await page.waitForFunction(() => window.pad.zones.some((z) => z.id.startsWith('hand-')));
  await page.waitForTimeout(400);
  await scenario('wxSelection', async () => {
    const { input, manager } = window.pad;
    const r = window.pad.zones.find((z) => z.id.startsWith('hand-')).rect;
    const point = { id: 1, x: r.x + 10, y: r.y + 40 };
    for (let i = 0; i < 16; ++i) {
      await window.nextFrame();
      input.start(point);
      // Keep the pressed state visible for at least one frame.
      await window.nextFrame();
      await new Promise((resolve) => setTimeout(resolve, 38));
      input.end(point);
      await window.nextFrame();
      await window.nextFrame();
      if (manager.current.table.getView().selected.length !== 1 - (i % 2))
        throw Error('Unexpected selection');
      await new Promise((resolve) => setTimeout(resolve, 75));
    }
  });
  await scenario('wxDrag', async () => {
    const { zones, input } = window.pad;
    const r = zones.find((z) => z.id.startsWith('hand-')).rect;
    const p = { id: 1, x: r.x + 14, y: r.y + 40 };
    input.start(p);
    for (let i = 0; i < 90; i++) {
      input.move({ ...p, x: p.x + 75 + (i % 30) * 4, y: p.y - 180 - Math.sin(i / 10) * 40 });
      if (!input.state.drag) throw Error('Card lost while dragging');
      await window.nextFrame();
    }
    input.cancel();
    await new Promise((resolve) => setTimeout(resolve, 340));
  });
  // No polling or frame sampler while the game should be asleep.
  await scenario(
    'wxSticker',
    async () => {
      const { manager, face } = window.pad;
      if (!manager.current.table.useEmote(face)) throw Error('Sticker unavailable');
      await new Promise((resolve) => setTimeout(resolve, 2600));
      const { lastSticker, paints } = window.pad;
      if (!lastSticker) throw Error('Sticker failed to appear');
      // A slow frame can straddle the expiry time in older builds. Keep the
      // sample and distinguish a stuck sticker from a genuinely idle scene.
      window.pad.stickerStuck = Number(lastSticker === paints);
    },
    false,
  );
  result.wxSticker.stuck = await page.evaluate(() => window.pad.stickerStuck);
  await measureMiniDepth(page, placement, scenario);
  await measureMiniDiscard(page, late, scenario);
  if (!result.wxDiscardScroll) delete result.wxDiscardOpen;
  await measureMiniPair(page, pair, scenario);
  await page.evaluate(() => window.pad.app.destroy());
  return result;
}
