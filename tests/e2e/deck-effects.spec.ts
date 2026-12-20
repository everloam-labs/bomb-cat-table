import type { Page } from '@playwright/test';
import { test, expect, restore, load, sessions, lastMoves, handCard } from './fixtures';

test.use({
  viewport: { width: 1280, height: 860 },
  hasTouch: false,
  isMobile: false,
  deviceScaleFactor: 1,
  reducedMotion: 'no-preference',
});

async function play(page: Page, type: string, seed: number, n = 2) {
  const game = await restore(page, seed, '', n);
  await handCard(page, type).click();
  await page.locator('#play').click();
  return game;
}

test('a shuffle makes two separate cuts with only backs, then restores the live stock', async ({
  page,
}) => {
  await play(page, 'shuffle', 11);
  const split = await page.evaluate(async () => {
    const transitions: boolean[] = [];
    const start = performance.now();
    while (performance.now() - start < 5000) {
      await new Promise(requestAnimationFrame);
      const packets = Array.from(document.querySelectorAll('[data-flight=shuffle]'));
      if (!packets.length) {
        if (transitions.length) break;
        continue;
      }
      if (packets.some((el) => el.querySelector('[data-type]'))) throw Error('face exposed');
      const lefts = packets.map((el) => el.getBoundingClientRect().left);
      const apart =
        Math.max(...lefts) - Math.min(...lefts) >
        document.getElementById('stock')!.offsetWidth * 0.72;
      if (transitions.at(-1) !== apart) transitions.push(apart);
    }
    return transitions;
  });
  expect(split.filter(Boolean)).toHaveLength(2);
  await expect(page.locator('#stock')).toHaveCSS('opacity', '1');
  await page.locator('#stock').click();
  expect((await lastMoves(page)).some((m) => m[0] === 'draw')).toBe(true);
});

test('bottom draw passes behind the lifted upper packet and never exposes a hidden face', async ({
  page,
}) => {
  const game = await play(page, 'bottom', 0);
  const id = game.s.deck.at(-1)!.id;
  const escaped = await page.waitForFunction(
    () => {
      const top = document.querySelector('[data-effect=bottom] [data-covers-stock]');
      const under = document.querySelector('[data-effect=bottom] [data-flight=draw]');
      if (!top || !under) return false;
      const a = top.getBoundingClientRect(),
        b = under.getBoundingClientRect();
      return (
        a.x - b.x > a.width * 0.58 &&
        b.y > a.y &&
        !under.querySelector('[data-type]') &&
        document.querySelector('#hand [aria-label="翻牌中"]') !== null
      );
    },
    undefined,
    { timeout: 5000 },
  );
  expect(await escaped.jsonValue()).toBe(true);
  await expect(page.locator('#hand-' + id + ' [data-type]')).toBeVisible();
  await expect(page.locator('[data-effect=bottom]')).toHaveCount(0);
});

test('bottom bomb lands before the placement spread, then the card returns face down', async ({
  page,
}) => {
  await play(page, 'bottom', 89);
  await expect(page.locator('[data-effect=bottom] [data-type=bomb]')).toHaveCount(1);
  await expect(page.locator('#bombPlacement')).toHaveCount(0);
  await expect(page.locator('[data-effect=defuse] svg')).not.toHaveCount(0);
  await expect(page.locator('#bombPlacement')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: '牌顶', exact: true }).click();
  await page.locator('.main-action').click();
  const insert = page.locator('[data-flight=insert]');
  await expect(insert.locator('[data-type=bomb]')).toHaveCount(1);
  await expect(insert.locator('[src="/art/back.svg"]')).toHaveCount(1);
  expect((await lastMoves(page)).some((m) => m[0] === 'insert' && m[1] === 0)).toBe(true);
  await expect(insert).toHaveCount(0);
});

test('all remaining bombs turn face up together and return to the top before the bot moves', async ({
  page,
}) => {
  const game = await play(page, 'catomic', 25, 5);
  const expected = game.alive() - 1;
  const cards = page.locator('[data-flight=catomic]');
  await expect(cards.locator('[data-type=bomb]')).toHaveCount(expected);
  await page.waitForFunction(
    (n) => {
      const faces = Array.from(
        document.querySelectorAll('[data-flight=catomic] [data-type=bomb]'),
        (c) => c.getBoundingClientRect(),
      );
      return (
        faces.length === n &&
        faces.every((r, i) => r.width > 100 && (i === 0 || r.left > faces[i - 1].right))
      );
    },
    expected,
    { timeout: 4500 },
  );
  expect((await lastMoves(page)).filter((m) => m[0] === 'advanceBots')).toHaveLength(1);
  await page.waitForFunction(
    (n) => {
      const stock = document.getElementById('stock')!.getBoundingClientRect();
      const row = Array.from(document.querySelectorAll('[data-flight=catomic]'));
      return (
        row.length === n &&
        row.every((el) => Math.abs(el.getBoundingClientRect().x - stock.x) < stock.width * 0.43)
      );
    },
    expected,
    { timeout: 4500 },
  );
  await expect(cards).toHaveCount(0);
});

test('watch a five-card search before the bot publicly takes one eligible discard', async ({
  page,
}) => {
  const game = await restore(page, 3, 'dbbdbbbbdbbbbdbbbbbdbbbbbbbdbbbddibbbbbd', 3);
  expect(game.advanceBots() && game.advanceBots()).toBe(true);
  const eligible = [...new Set(game.reclaimOptions().map((c) => c.type))];
  const spread = page.locator('[data-effect=search]');
  await expect(spread).toContainText('正在翻找弃牌');
  expect(
    await spread
      .locator('[data-type]')
      .evaluateAll((els) => els.map((e) => e.getAttribute('data-type'))),
  ).toEqual(eligible);
  await expect(spread.locator('[data-selected=true]')).toHaveCount(0);
  expect(game.advanceBots()).toBe(true);
  await expect(spread.locator('[data-flight=reclaim] [data-selected=true]')).toHaveAttribute(
    'data-type',
    game.s.event.faces[0],
  );
  await expect(spread).toContainText('取回「泻火」');
  await expect(spread).toHaveCount(0);
});

test('the player sees the explosion before the final results and never on re-opening them', async ({
  page,
}) => {
  await restore(page, 0, 'dbdbbdibbbbbb');
  await page.locator('#draw').click();
  const hit = page.locator('[data-effect=out]');
  await expect(hit.locator('path').first()).toBeAttached();
  const results = page.locator('#arena #results');
  await expect(results).toHaveCount(0);
  await expect(results).toContainText('获胜');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.getByText('查看结算').click();
  await expect(results).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(hit).toHaveCount(0);
});

test('resize cancels a public reveal without locking the next draw', async ({ page }) => {
  const game = sessions.create(2, 11);
  expect(game.play([game.s.p[0].h.find((c) => c.type === 'shuffle')!.id])).toBe(true);
  await load(page, game);
  await expect(page.locator('[data-effect=shuffle]')).toHaveCount(1);
  await page.setViewportSize({ width: 960, height: 675 });
  await expect(page.locator('[data-effect=shuffle]')).toHaveCount(0);
  await expect(page.locator('#stock')).toHaveCSS('opacity', '1');
  await page.locator('#stock').click();
  expect((await lastMoves(page)).filter((m) => m[0] === 'draw')).toHaveLength(1);
});
