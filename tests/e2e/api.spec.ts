import { test, expect, restore, lastMoves } from './fixtures';
const { models } = require('../../dist/ai-personas.js');

test('the production server only serves public output and bounded JSON APIs', async ({
  request,
}) => {
  const health = await request.get('/api/health');
  expect(health.headers()['cache-control']).toContain('no-store');
  expect(await health.json()).toMatchObject({ ok: true, online: true });
  for (const route of [
    '/table.js',
    '/style.css',
    '/core/rtc.js',
    '/online.js',
    '/src/main.tsx',
    '/server/local-server.mjs',
    '/dist/engine.js',
  ]) {
    expect((await request.get(route)).status()).toBe(404);
  }
  expect((await request.get('/core/engine.js')).status()).toBe(200);
  expect((await request.post('/api/ai-decide', { data: 'wrong type' })).status()).toBe(403);
  const bad = await request.post('/api/ai-decide', {
    data: '{',
    headers: { 'content-type': 'application/json' },
  });
  expect(bad.status()).toBe(400);
  expect(await bad.json()).toEqual({ fallback: true });
  const large = await request.post('/api/ai-decide', { data: { extra: '猫'.repeat(5500) } });
  expect(large.status()).toBe(413);
  expect(await large.json()).toEqual({ fallback: true });
  expect((await request.get('/api/ai-trace?roundId=a&roundId=b')).status()).toBe(400);
  expect((await request.get('/api/ai-trace?roundId=room-a')).status()).toBe(403);
});

test('the solo brain uses the shared legal choices and only its own hand', async ({ page }) => {
  await page.route('**/api/ai-status', (route) =>
    route.fulfill({ json: { available: true, models } }),
  );
  await page.route('**/api/ai-decide', (route) =>
    route.fulfill({ json: { actionIndex: 0, quip: '慢慢来呀' } }),
  );
  const response = page.waitForResponse('**/api/ai-status');
  const game = await restore(page, 0);
  await response;
  const sent = page.waitForRequest('**/api/ai-decide');
  await page.locator('#draw').tap();
  const data = (await sent).postDataJSON();
  expect(data.model).toBe(models[0]);
  expect(data.myHand).toHaveLength(game.s.p[1].h.length);
  expect(data).not.toHaveProperty('deck');
  for (const player of data.publicPlayers) expect(player).not.toHaveProperty('h');
  expect(data.legalActions[0].index).toBe(0);
  await expect(page.locator('#seat-1')).toContainText('慢慢来呀');
  await expect.poll(() => lastMoves(page)).toEqual([['draw'], ['aiChoice', 0]]);
  await expect(page.locator('#stock')).toBeEnabled();
});

test('an unavailable decision falls back to the local bot and the switch persists', async ({
  page,
}) => {
  await page.route('**/api/ai-status', (route) =>
    route.fulfill({ json: { available: true, models } }),
  );
  let calls = 0;
  await page.route('**/api/ai-decide', (route) => {
    calls++;
    return route.fulfill({ json: { fallback: true } });
  });
  await page.goto('/');
  const toggle = page.locator('#soloAI');
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await toggle.tap();
  await page.reload();
  await expect(toggle).toBeEnabled();
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await toggle.tap();
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await restore(page, 0);
  await page.locator('#draw').tap();
  await expect.poll(() => calls).toBeGreaterThanOrEqual(1);
  await expect.poll(async () => (await lastMoves(page)).length).toBeGreaterThan(1);
  expect((await lastMoves(page))[1][0]).not.toBe('aiChoice');
});
