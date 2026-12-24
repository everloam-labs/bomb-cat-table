import { test as base, expect, type Page } from '@playwright/test';
import type { Session } from '../../web/src/game/types';
// Replay public moves through the same serializer used by a pre-migration browser.
const sessions: {
  create(n: number, seed: number): Session;
  resume(raw: string): Session | null;
} = require('../../dist/session.js');
export const test = base.extend({
  page: async ({ page, context }, use, info) => {
    const errors: string[] = [];
    context.on('weberror', (err) => errors.push(err.error().message));
    context.on('response', (res) => {
      if (res.status() >= 400) errors.push(res.status() + ' ' + res.url());
    });
    await context.route('**/*', (route) => {
      const target = new URL(route.request().url());
      if (target.hostname === '127.0.0.1') return route.continue();
      errors.push('Unexpected external request ' + target.origin);
      return route.abort();
    });
    await context.addInitScript((checkMusic) => {
      if (location.href === 'about:blank') return;
      if (!checkMusic) localStorage.setItem('miao.bgm', 'off');
      // Clock/volume tests still need a real AudioContext. Silence only the
      // hardware output, keeping the virtual mic and its MediaStream intact.
      const destination = Object.getOwnPropertyDescriptor(
        BaseAudioContext.prototype,
        'destination',
      )!.get!;
      Object.defineProperty(AudioContext.prototype, 'destination', {
        get() {
          const silent = new GainNode(this, { gain: 0 });
          silent.connect(destination.call(this));
          Object.defineProperty(this, 'destination', { value: silent });
          return silent;
        },
      });
      // Seed a fast first game without overwriting a speed chosen before reload.
      const key = 'miaoyu.3.speedChoiceR11';
      if (localStorage.getItem(key) === null) localStorage.setItem(key, '4');
    }, info.tags.includes('@music-controls'));
    await use(page);
    expect(errors).toEqual([]);
  },
});
export { expect, sessions };
export async function restore(page: Page, seed: number, steps: string = '', players = 2) {
  const game = sessions.create(players, seed);
  for (const move of steps) {
    if (move === 'd') expect(game.draw()).toBe(true);
    else if (move === 'b') expect(game.advanceBots()).toBe(true);
    else if (move === 'i') expect(game.insert(0)).toBe(true);
    else throw Error('Unknown fixture step');
  }
  await load(page, game);
  return game;
}
export async function load(page: Page, game: Session) {
  const snapshot = game.snapshot();
  expect(sessions.resume(snapshot)).toBeTruthy();
  await page.addInitScript((raw) => {
    const key = 'miaoyu.game.v2:/';
    if (!sessionStorage.getItem('fixture-loaded')) {
      sessionStorage.setItem(key, raw);
      sessionStorage.setItem('fixture-loaded', 'true');
    }
  }, snapshot);
  await page.goto('/');
  await expect(page.locator('#arena')).toBeVisible();
}
export function lastMoves(page: Page): Promise<unknown[][]> {
  return page.evaluate(() => JSON.parse(sessionStorage.getItem('miaoyu.game.v2:/')!).moves);
}
export function handCard(page: Page, type: string) {
  return page
    .locator('[data-hand-id]')
    .filter({ has: page.locator('[data-type="' + type + '"]') })
    .first();
}
export async function tapCard(page: Page, type: string) {
  const card = handCard(page, type);
  // Hit the exposed edge in an overlapping hand.
  await card.tap({ position: { x: 14, y: 38 } });
  await expect(card).toHaveAttribute('aria-pressed', 'true');
}

// The round indicator opens the compact tool strip without covering the cards
// with a dialog. Desktop and an existing reader already expose every tab.
export async function revealTools(page: Page) {
  const nav = page.locator('.table-nav');
  await expect(nav).toBeVisible();
  if (!(await nav.locator('[data-tool=audio]').isVisible())) {
    await nav.getByRole('button', { name: /展开牌桌设置/ }).click();
    await expect(nav.locator('[data-tool=audio]')).toBeVisible();
  }
}

export async function loadLongHand(page: Page) {
  const game = sessions.create(8, 13);
  for (let step = 0; step < 183; step++) {
    const ok = !game.humanAction()
      ? game.advanceBots()
      : game.s.phase === 'reaction'
        ? game.react(0, false)
        : game.draw();
    expect(ok).toBe(true);
  }
  await load(page, game);
}

// A private hand opened on a wide table stays open as the viewport narrows.
export async function resizeWithOpenHand(page: Page) {
  const compact = page.viewportSize()!;
  await expect(page.locator('#spread')).toHaveCount(0);
  await page.setViewportSize({ width: 1366, height: 850 });
  await page.getByRole('button', { name: '展开手牌' }).tap();
  await page.setViewportSize(compact);
  await expect(page.locator('#spread')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '收起手牌' })).toBeVisible();
}
