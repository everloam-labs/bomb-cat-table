// Browser globals below run inside Playwright page callbacks.
/* global cancelAnimationFrame, requestAnimationFrame, window */
// Compare builds on one machine with alternating sample order. All requests
// resolve to local assets or fixtures. Wall-clock numbers are not CI gates.
import { chromium } from '@playwright/test';
import { createRequire } from 'node:module';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { measureWeb } from './bench-web.mjs';
import { loadGame, measureMini } from './bench-minigame.mjs';

const { values } = parseArgs({
  options: {
    before: { type: 'string' },
    runs: { type: 'string', default: '3' },
    cpu: { type: 'string', default: '4' },
    only: { type: 'string', default: 'mini,phone,pc' },
  },
});
const runs = Number(values.runs),
  cpu = Number(values.cpu),
  targets = values.only.split(',');
if (
  !Number.isInteger(runs) ||
  runs < 1 ||
  !Number.isFinite(cpu) ||
  cpu < 1 ||
  targets.some((k) => !['mini', 'pc', 'phone'].includes(k))
)
  throw Error('Expected --runs 3 --cpu 4 --only mini,phone,pc [--before path]');
const builds = { current: path.resolve(import.meta.dirname, '..') };
if (values.before) builds.before = path.resolve(values.before);

function snapshot(root) {
  const game = createRequire(import.meta.url)(path.join(root, 'dist/session.js')).create(4, 5);
  for (const step of 'dbbbbbbdbbbbbbdbbb') {
    if (!(step === 'd' ? game.draw() : game.advanceBots())) throw Error('Replay failed');
  }
  if (game.s.p[0].h.length !== 7 || !game.humanAction()) throw Error('Expected a seven-card hand');
  return game.snapshot();
}

// Reach this late position through the real rules. No synthetic deck sizes
// or private room data are needed to exercise two long scrolling surfaces.
function lateGame(root) {
  const game = createRequire(import.meta.url)(path.join(root, 'dist/session.js')).create(8, 13);
  for (let i = 0; i < 183; ++i) {
    const ok = !game.humanAction()
      ? game.advanceBots()
      : game.s.phase === 'reaction'
        ? game.react(0, false)
        : game.draw();
    if (!ok) throw Error('Late-game replay failed at ' + i);
  }
  if (game.s.discard.length !== 51 || game.s.p[0].h.length !== 13 || !game.humanAction())
    throw Error('Late-game fixture changed');
  return game.snapshot();
}

async function routeLocal(route, root) {
  const url = new URL(route.request().url());
  if (url.origin !== 'http://127.0.0.1') return route.abort();
  const name = url.pathname;
  if (name === '/mini/')
    return route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>body{margin:0}canvas{width:100vw;height:100vh;display:block}</style><canvas></canvas>',
    });
  if (name === '/api/ai-status') return route.fulfill({ json: { available: false } });
  if (name.startsWith('/mini/assets/'))
    return route.fulfill({ path: path.join(root, 'minigame', name.slice(6)) });
  if (name !== '/' && !/^\/(assets|art|pwa|core|sfx)\/|^\/manifest\.webmanifest$/.test(name))
    return route.abort();
  return route.fulfill({ path: path.join(root, 'build/web', name === '/' ? 'index.html' : name) });
}

async function metrics(session) {
  const { metrics } = await session.send('Performance.getMetrics');
  return Object.fromEntries(metrics.map((x) => [x.name, x.value]));
}

function sampler(page, session) {
  return async (task, sampleFrames = true) => {
    await page.evaluate((track) => {
      window.nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
      window.rectReads = 0;
      const times = [],
        inputs = [];
      let length = 0,
        handle = 0,
        previous;
      const observer = new PerformanceObserver((list) => {
        length += list.getEntries().length;
      });
      observer.observe({ type: 'longtask' });
      function sample(t) {
        if (previous !== undefined) times.push(t - previous);
        previous = t;
        handle = requestAnimationFrame(sample);
      }
      if (track) handle = requestAnimationFrame(sample);
      window.press = async (el, delay = 110) => {
        await window.nextFrame();
        const start = performance.now();
        el.click();
        await window.nextFrame();
        inputs.push(performance.now() - start);
        await new Promise((done) => setTimeout(done, delay));
      };
      const start = performance.now();
      const p95 = (list) => list.sort((a, b) => a - b)[Math.ceil(list.length * 0.95) - 1];
      window.finish = () => {
        if (track) cancelAnimationFrame(handle);
        length += observer.takeRecords().length;
        observer.disconnect();
        const stats = { elapsedMs: performance.now() - start, longTasks: length };
        if (track)
          Object.assign(stats, {
            frames: times.length,
            maxFrameMs: Math.max(...times),
            frameP95Ms: p95(times),
            over25ms: times.filter((t) => t > 25).length,
          });
        if (inputs.length) stats.nextFrameP95Ms = p95(inputs);
        if (track) stats.rectReads = window.rectReads;
        return stats;
      };
    }, sampleFrames);
    const a = await metrics(session);
    const details = await page.evaluate(task);
    const b = await metrics(session);
    const stats = await page.evaluate(() => window.finish());
    return {
      ...stats,
      ...details,
      mainMs: (b.TaskDuration - a.TaskDuration) * 1000,
      scriptMs: (b.ScriptDuration - a.ScriptDuration) * 1000,
      layouts: b.LayoutCount - a.LayoutCount,
    };
  };
}

async function run(browser, root, target, seed) {
  const pc = target === 'pc';
  const context = await browser.newContext({
    viewport: pc ? { width: 1440, height: 900 } : { width: 390, height: 844 },
    isMobile: !pc,
    hasTouch: !pc,
    deviceScaleFactor: pc ? 1 : 2,
    serviceWorkers: 'block',
    reducedMotion: 'no-preference',
  });
  try {
    const errors = [];
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    page.setDefaultTimeout(12000);
    await page.route('**/*', (route) => routeLocal(route, root));
    const session = await context.newCDPSession(page);
    await session.send('Performance.enable');
    await session.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    const measure = sampler(page, session);
    const raw = snapshot(root);
    if (target === 'mini') await loadGame(page, root);
    const result =
      target === 'mini'
        ? await measureMini(page, raw, measure)
        : await measureWeb(page, raw, measure, lateGame(root), seed);
    if (errors.length) throw Error(errors.join('\n'));
    return result;
  } finally {
    await context.close();
  }
}

function median(rows) {
  if (typeof rows[0] === 'object')
    return Object.fromEntries(
      Object.keys(rows[0]).map((key) => [key, median(rows.map((r) => r[key]))]),
    );
  const sorted = rows.sort((a, b) => a - b);
  return (sorted[Math.floor(rows.length / 2)] + sorted[Math.ceil(rows.length / 2) - 1]) / 2;
}
const browser = await chromium.launch({ args: ['--mute-audio'] });
try {
  const samples = {};
  for (let i = 0; i < runs; i++)
    for (const target of targets) {
      const order = Object.keys(builds);
      if (i % 2 === 0) order.reverse();
      for (const label of order) {
        console.error(label, target, i + 1, '/', runs);
        const result = await run(browser, builds[label], target, 42 + i);
        if (result.wxSticker?.stuck) {
          if (label === 'current') throw Error('Sticker still visible after expiry');
          console.warn('Baseline sticker still visible after expiry, retained in samples');
        }
        samples[label] ??= {};
        (samples[label][target] ??= []).push(result);
      }
    }
  const medians = Object.fromEntries(
    Object.entries(samples).map(([k, s]) => [
      k,
      Object.fromEntries(Object.entries(s).map(([device, rows]) => [device, median(rows)])),
    ]),
  );
  console.log(
    JSON.stringify(
      { chromium: browser.version(), runs, cpu, medians, samples },
      (_, n) => (typeof n === 'number' ? Math.round(n * 100) / 100 : n),
      2,
    ),
  );
} finally {
  await browser.close();
}
