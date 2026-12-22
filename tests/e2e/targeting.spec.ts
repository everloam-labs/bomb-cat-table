import type { Page } from '@playwright/test';
import { test, expect, restore, lastMoves, tapCard } from './fixtures';

async function expectLineTo(page: Page, seat: number) {
  const line = page.locator('[data-target-line]');
  const curve = line.locator('path').first();
  await expect(curve).toHaveAttribute('d', /^M/);
  await expect(line.locator('path').last()).toBeVisible();
  const box = (await page.locator('#seat-' + seat).boundingBox())!;
  await expect
    .poll(() =>
      curve.evaluate((path: SVGPathElement) => path.getPointAtLength(path.getTotalLength()).x),
    )
    .toBeCloseTo(box.x + box.width / 2, 0);
}

test('a pair can be retargeted using the seat name or card count before confirmation', async ({
  page,
}) => {
  const game = await restore(page, 785, '', 8);
  const pair = page.locator('[data-hand-id]:has([data-type=ramen])');
  await pair.first().tap();
  await pair.last().tap();
  await page.locator('#play').tap();
  await expect(page.locator('#opponents [data-focus=ready]')).toHaveCount(7);
  await expect(page.locator('#opponents')).not.toContainText('选 TA');
  await expect(page.locator('#play')).toBeDisabled();
  await expect(page.locator('[data-target-line]')).toHaveCount(0);
  await page.locator('#seat-1 strong').tap();
  await expect(page.locator('#current')).toHaveText('对子 · ' + game.s.p[1].name);
  await expect(page.locator('#seat-1 [data-target-icon=take]')).toBeVisible();
  await expect(page.locator('#hintline')).toContainText('盲抽');
  await expectLineTo(page, 1);
  await page.locator('#seat-7 [data-seat-badge]').tap();
  await expect(page.locator('#seat-1')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#seat-7')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#hintline')).toContainText(game.s.p[7].name);
  await expectLineTo(page, 7);
  await page.getByRole('button', { name: '取消', exact: true }).tap();
  await expect(page.locator('[data-target-line]')).toHaveCount(0);
  await expect(page.locator('[data-focus]')).toHaveCount(0);
  await expect(page.locator('#hand [aria-pressed=true]')).toHaveCount(2);
  expect(await lastMoves(page)).toEqual([]);
});

test('targeted actions share a line that follows the seat on rotation', async ({ page }) => {
  await restore(page, 891, '', 8);
  const cancel = page.getByRole('button', { name: '取消', exact: true });
  await tapCard(page, 'target');
  await page.locator('#play').tap();
  await page.locator('#seat-2 .seat-avatar').tap();
  await expect(page.locator('#seat-2 [data-target-icon=attack]')).toBeVisible();
  await expectLineTo(page, 2);
  await page.setViewportSize({ width: 844, height: 390 });
  await expectLineTo(page, 2);
  await cancel.tap();
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [card, icon] of [
    ['favor', 'request'],
    ['swap_hand', 'exchange'],
  ]) {
    await tapCard(page, card);
    await page.locator('#play').tap();
    await page.locator('#seat-3').tap();
    await expect(page.locator('#seat-3 [data-target-icon=' + icon + ']')).toBeVisible();
    await expectLineTo(page, 3);
    await cancel.tap();
    await expect(page.locator('[data-target-line]')).toHaveCount(0);
  }
  expect(await lastMoves(page)).toEqual([]);
});

test('a triple keeps its selected opponent through the card request', async ({ page }) => {
  await restore(page, 16069, '', 8);
  const cards = page.locator('[data-hand-id]:has([data-type=fish])');
  for (const card of await cards.all()) await card.tap();
  await page.locator('#play').tap();
  await page.locator('#seat-5').tap();
  await page.getByRole('button', { name: '泻火', exact: true }).tap();
  await expect(page.locator('#seat-5 [data-target-icon=take]')).toBeVisible();
  await expect(page.locator('#hintline')).toContainText('泻火');
  await expectLineTo(page, 5);
  expect(await lastMoves(page)).toEqual([]);
  await page.locator('#play').tap();
  await expect
    .poll(async () => (await lastMoves(page))[0])
    .toEqual(['play', expect.any(Array), 5, 'defuse']);
  await expect(page.locator('[data-target-line]')).toHaveCount(0);
});
