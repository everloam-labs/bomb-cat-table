/* global window, innerWidth, innerHeight */
// Capture both passes in one JS task so no image load, clock callback or
// animation frame can change the scene between the two pixel reads.
import { chromium, webkit } from '@playwright/test';
import { loadGame } from './bench-minigame.mjs';
import { snapshot, lateGame, placement, blindPick, routeLocal } from './bench-fixtures.mjs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const cases = [
  [390, 844, 2],
  [320, 568, 2],
  [430, 932, 3],
  [375, 812, 2.625],
];
const engines = { chromium, webkit };
for (const name of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(engines)) {
  if (!Object.hasOwn(engines, name)) throw Error('Expected chromium or webkit');
  const browser = await engines[name].launch();
  try {
    for (const [width, height, dpr] of cases) {
      const page = await browser.newPage({
        viewport: { width, height },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: dpr,
        serviceWorkers: 'block',
      });
      page.on('pageerror', (e) => {
        console.error(e);
        process.exitCode = 1;
      });
      await page.route('**/*', (route) => routeLocal(route, root));
      await loadGame(page, root);
      await page.evaluate(() => window.pad.preload());
      await page.waitForTimeout(120);
      const result = await page.evaluate(checkFrames, [
        snapshot(root),
        placement(root),
        lateGame(root),
        blindPick(root),
      ]);
      console.log(JSON.stringify({ engine: name, width, height, dpr, ...result }));
      if (result.mismatched || result.patches < 10) process.exitCode = 1;
      await page.close();
    }
  } finally {
    await browser.close();
  }
}

function checkFrames([replay, placement, late, pair]) {
  const { app, manager, tap, input } = window.pad;
  const { ctx, assets } = app.services;
  const { canvas } = ctx;
  const clock = Date.now;
  let time = clock();
  Date.now = () => time;
  const stats = {
    pixelWidth: canvas.width,
    pixelHeight: canvas.height,
    matched: 0,
    patches: 0,
    rounded: 0,
    mismatched: 0,
    differences: [],
    cases: {},
  };
  const revision = Object.getOwnPropertyDescriptor(assets, 'revision').get;
  let generation = 0;
  Object.defineProperty(assets, 'revision', { get: () => revision.call(assets) + generation });
  const draw = ctx.drawImage;
  let area = 0;
  ctx.drawImage = function (image, ...rest) {
    if (image.width === canvas.width && image.height === canvas.height && rest.length === 8) {
      stats.patches++;
      area += (rest[2] * rest[3]) / (canvas.width * canvas.height);
    }
    return draw.call(this, image, ...rest);
  };
  const screen = () =>
    new Uint32Array(ctx.getImageData(0, 0, canvas.width, canvas.height).data.buffer);
  const render = () => manager.render();
  function compare(label) {
    const tick = input.tick;
    input.tick = () => false;
    render();
    const before = screen();
    // A clean resize also flushes all cached layers. During a live
    // drag, use an asset generation change to force a full projection
    // without resetting the input router and losing its finger.
    if (manager.currentName === 'lobby') {
      // Resizing the lobby deliberately cancels any live swipe. Invalidate
      // its desk and grid without changing the seat count or input scope.
      manager.current.setSeats(manager.current.view().seats);
      manager.current.getCodex().release();
    } else if (label === 'counts' || label === 'pair') manager.resize();
    else {
      generation++;
      if (label === 'selection') {
        // Keep the immediate post-input pass in direct mode in both renders.
        // A second idle paint would use different alpha rounding on the offscreen layer.
        const table = manager.current.table;
        const selected = table.getView().selected.join();
        const id = Number(card.slice('hand-'.length));
        if (!table.toggle(id) || !table.toggle(id) || table.getView().selected.join() !== selected)
          throw Error('Selection changed between paints');
      }
    }
    ctx.clearRect(0, 0, innerWidth + 1, innerHeight + 1);
    render();
    const after = screen();
    input.tick = tick;
    let changes = 0,
      xmin = Infinity,
      xmax = 0,
      ymin = Infinity,
      ymax = 0,
      peak = 0;
    for (let i = 0; i < before.length; i++) {
      if (before[i] === after[i]) continue;
      changes++;
      const x = i % canvas.width,
        y = Math.floor(i / canvas.width);
      xmin = Math.min(x, xmin);
      xmax = Math.max(x, xmax);
      ymin = Math.min(y, ymin);
      ymax = Math.max(y, ymax);
      for (let shift = 0; shift < 32; shift += 8)
        peak = Math.max(
          peak,
          Math.abs(((before[i] >>> shift) & 255) - ((after[i] >>> shift) & 255)),
        );
    }
    if (changes) {
      // Permit only sparse 8-bit channel rounding at fractional device
      // coordinates. Always report it separately from fully identical frames.
      if (changes <= 4 && peak === 1) stats.rounded++;
      else stats.mismatched++;
      if (stats.differences.length < 15)
        stats.differences.push({
          label,
          i: stats.cases[label],
          changes,
          xmin,
          xmax,
          ymin,
          ymax,
          peak,
        });
    } else stats.matched++;
    stats.cases[label] = (stats.cases[label] || 0) + 1;
    time += 17;
    input.tick(time);
  }
  const zone = (id) => window.pad.zones.find((z) => z.id === id);
  const point = (id, s = 0.5, t = 0.5) => {
    const box = zone(id)?.rect;
    if (!box) throw Error('Missing ' + id + ' in ' + window.pad.zones.map((z) => z.id));
    return { id: 1, x: box.x + s * box.width, y: box.y + t * box.height };
  };
  const load = (raw) => {
    app.adapter.storage.set('miao.table.v1', raw);
    manager.go('table', { mode: 'solo', restore: true });
    render();
    time += 1200;
    render();
  };
  function touch(method, p) {
    if (!input[method]({ ...p, time }))
      throw Error(
        'Missed ' +
          method +
          ' ' +
          JSON.stringify([p, input.state, window.pad.zones.map((z) => z.id), stats.cases]),
      );
  }
  tap('open-codex');
  render();
  const from = point('codex-grid', 0.35, 0.75);
  touch('start', from);
  for (const d of [8, 40.25, 60, 195, 425.8, 810, 534.1, 219, 0]) {
    touch('move', { ...from, y: from.y - d });
    compare('catalog');
  }
  input.cancel({ time });
  render();
  manager.go('table', { mode: 'solo', seats: 8, seed: 42, aiEnabled: false });
  render();
  const opening = manager.current.table.getView();
  for (let i = 1; i <= opening.state.openingHand; ++i)
    for (let seat = 1; seat < opening.state.n; ++seat) {
      opening.dealShown[seat] = i;
      compare('counts');
    }
  load(replay);
  const card = window.pad.zones.find((z) => z.id.startsWith('hand-')).id;
  const hand = point(card, 0.15, 0.3);
  for (let i = 0; i < 4; i++) {
    touch('start', hand);
    compare('press');
    touch('end', hand);
    compare('selection');
  }
  touch('start', hand);
  for (const [dx, dy] of [
    [0, -36],
    [3, -156],
    [87, -168],
    [160, -207],
    [110, -202],
    [210, -325],
    [19, -435],
    [162, -530],
    [148, -345],
    [93, -274],
    [25, -90],
    [4, -46],
  ]) {
    touch('move', { ...hand, x: hand.x + dx, y: hand.y + dy });
    compare('drag');
  }
  input.cancel({ time });
  for (let i = 0; i < 15; i++) compare('return');
  const stock = point('draw');
  touch('start', stock);
  render();
  for (const [dx, dy] of [
    [0, 12],
    [25, 82],
    [55, 176],
    [80, 225],
    [80, 50],
    [90, 40],
    [5, 285],
    [1, 35],
  ]) {
    touch('move', { ...stock, x: stock.x + dx, y: stock.y + dy });
    compare('pull');
  }
  input.cancel({ time });
  for (let i = 0; i < 15; i++) compare('pull-back');
  load(late);
  const rail = point('rail-scroll', 0.75, 0.65);
  touch('start', rail);
  for (const dx of [15, 85, 150, 235.3, 317, 487, 553, 602, 320.5, 30]) {
    touch('move', { ...rail, x: rail.x - dx });
    compare('scroll');
  }
  input.cancel({ time });
  render();
  tap('discard');
  render();
  for (let i = 0; i < 11; i++) {
    time += 55;
    compare('unfold');
  }
  const row = point('cards-scroll');
  touch('start', row);
  for (const dx of [14, 51, 73, 218, 843, 930, 1523, 2055, 2580, 860, 120, 0]) {
    touch('move', { ...row, x: row.x + dx });
    compare('discard');
  }
  input.cancel({ time });
  render();
  load(placement);
  const fan = point('bomb-depth');
  touch('start', fan);
  for (const dx of [-112, -161, -103, -70, -15, 120, 169, 93, 32, 10]) {
    touch('move', { ...fan, x: fan.x + dx });
    compare('depth');
  }
  input.cancel({ time });
  load(pair);
  for (const slot of [0, 1, 2, 3, 0]) {
    if (!manager.current.table.act('selectSteal', { slot })) throw Error('Pair fixture failed');
    time += 72;
    compare('pair');
  }
  stats.coverage = area / stats.patches;
  Date.now = clock;
  app.destroy();
  return stats;
}
