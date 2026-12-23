import type { Page } from '@playwright/test';
import { test, expect, restore, handCard, lastMoves, sessions, load } from './fixtures';

test.use({
  viewport: { width: 1280, height: 860 },
  hasTouch: false,
  isMobile: false,
  deviceScaleFactor: 1,
});

async function onFelt(page: Page) {
  await expect(page.locator('#stage #tableChoices')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('#stock')).toBeDisabled();
  await expect(page.locator('#tableChoices')).toBeInViewport({ ratio: 0.99 });
}

test('move the defused bomb on the backs and commit only the final depth', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 600 });
  const game = await restore(page, 0, 'dbdbb');
  await page.locator('#stock').click();
  await onFelt(page);
  await expect(page.locator('#stock')).toBeHidden();
  await expect(page.locator('#risk')).toBeHidden();
  await expect(page.locator('#centerPlay')).toBeVisible();
  const row = page.locator('#bombPlacement');
  const slider = row.getByRole('slider');
  const count = game.s.deck.length;
  await expect(row.locator('img[src="/art/back.svg"]')).toHaveCount(count - 1);
  await expect(row.locator('[data-type]')).toHaveCount(1);
  const box = (await row.boundingBox())!;
  expect(box.y).toBeGreaterThan(
    await page.locator('#opponents').evaluate((el) => el.getBoundingClientRect().bottom),
  );
  expect(box.y + box.height).toBeLessThan((await page.locator('#current').boundingBox())!.y);
  await page.getByRole('button', { name: '牌顶', exact: true }).click();
  await expect(slider).toHaveValue('1');
  const bomb = (await row.locator('[data-type]').boundingBox())!;
  await page.mouse.move(bomb.x + bomb.width / 2, bomb.y + 40);
  await page.mouse.down();
  await page.mouse.move(box.x + 4, bomb.y + 40, { steps: 12 });
  await page.mouse.up();
  await expect(slider).toHaveValue(String(count));
  await slider.press('Home');
  await expect(slider).toHaveValue('1');
  await page.getByRole('button', { name: '牌底', exact: true }).click();
  await slider.press('ArrowRight');
  await expect(slider).toHaveValue(String(count - 1));
  await page.getByRole('button', { name: '牌局设置' }).click();
  await page.getByRole('button', { name: '收起下拉栏' }).click();
  await expect(slider).toHaveValue(String(count - 1));
  await page.setViewportSize({ width: 390, height: 844 });
  await onFelt(page);
  await expect(slider).toHaveValue(String(count - 1));
  await page.setViewportSize({ width: 1141, height: 829 });
  await onFelt(page);
  await expect(page.locator('#stock')).toBeHidden();
  expect((await lastMoves(page)).at(-1)).toEqual(['draw']);
  await page.locator('.main-action').click();
  expect((await lastMoves(page)).filter((m) => m[0] === 'insert')).toEqual([['insert', count - 2]]);
  await expect(page.locator('[data-effect],[data-flight]')).toHaveCount(0);
  await expect(page.locator('#stock')).toBeVisible();
  await expect(page.locator('#risk')).toBeVisible();
});

test('confirming mid-slide hands the stock straight to the returning fan', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const game = await restore(page, 378, 'dbdbb');
  const stock = page.locator('#stock');
  await stock.click();
  // Confirm on the first frame the action is available, before the slide settles.
  await page.waitForFunction(() => {
    if (!document.querySelector('#bombPlacement')) return false;
    document.querySelector<HTMLButtonElement>('.main-action')!.click();
    return true;
  });
  await page.locator('#bombPlacement [data-flight=insert]').waitFor();
  expect(await stock.isVisible()).toBe(false);
  await expect(page.locator('#bombPlacement')).toHaveCount(0);
  await expect(stock).toBeVisible();
  await expect(stock).toBeEnabled();
  await expect(stock).toHaveText(game.s.deck.length + ' 张');
});

test('choose only previously discarded cards and keep the selected id after resizing', async ({
  page,
}) => {
  const game = sessions.create(2, 1);
  for (const move of 'dbdbdbdbdbbdbbbb')
    expect(move === 'b' ? game.advanceBots() : game.draw()).toBe(true);
  const paid = [1, 23, 17, 7, 6];
  expect(game.play(paid)).toBe(true);
  expect(game.advanceBots()).toBe(true);
  const options = game.reclaimOptions();
  await load(page, game);
  await onFelt(page);
  const choices = page.locator('#tableChoices button:has([data-type])');
  await expect(choices).toHaveCount(new Set(options.map((c) => c.type)).size);
  const submit = page.getByRole('button', { name: '确认取回' });
  await expect(submit).toBeDisabled();
  const card = options[1];
  await page.locator('#tableChoices button:has([data-type="' + card.type + '"])').click();
  await page.setViewportSize({ width: 600, height: 780 });
  await expect(
    page.locator('#stage #tableChoices').locator('[aria-pressed=true] [data-type]'),
  ).toHaveAttribute('data-type', card.type);
  await page.setViewportSize({ width: 1280, height: 860 });
  await onFelt(page);
  await submit.click();
  expect((await lastMoves(page)).at(-1)).toEqual(['reclaim', card.id]);
  await expect(page.locator('#hand-' + card.id)).toBeVisible();
  await expect(page.locator('#draw')).toBeEnabled();
});

test('select the named card for a triple, change it and explicitly confirm', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 600 });
  await restore(page, 99);
  const ids = [15, 17, 18];
  for (const id of ids) await page.locator('#hand-' + id).click({ position: { x: 14, y: 36 } });
  await page.locator('#play').click();
  await page.locator('#seat-1').click();
  await onFelt(page);
  await page.locator('#seat-1').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.locator('#tableChoices').getByRole('button', { name: '泻火', exact: true }).click();
  await expect(page.locator('#hintline')).toContainText('泻火');
  await page.locator('#hintline button').click();
  await page.locator('#tableChoices').getByRole('button', { name: '跳过', exact: true }).click();
  expect(await lastMoves(page)).toEqual([]);
  await page.locator('#play').click();
  expect((await lastMoves(page))[0]).toEqual(['play', ids, 1, 'skip']);
});

test('reading the veto leaves both responses on the felt', async ({ page }) => {
  await restore(page, 10, 'dbdb');
  await page.getByText('详情', { exact: true }).click();
  await onFelt(page);
  await expect(page.locator('#tableChoices')).toContainText('对子');
  await expect(page.getByText('放行', { exact: true })).toBeEnabled();
  await page.getByRole('button', { name: '否决', exact: true }).click();
  expect((await lastMoves(page)).filter((m) => m[0] === 'react')).toEqual([['react', 0, true]]);
});

test('the hand opens in two balanced rows on the felt and keeps picks when folded', async ({
  page,
}) => {
  await page.setViewportSize({ width: 900, height: 600 });
  await restore(page, 1, 'dbdbdb');
  const order = await page
    .locator('#hand [data-type]')
    .evaluateAll((cards) => cards.map((card) => card.getAttribute('data-type')));
  await page.locator('#spread').click();
  await onFelt(page);
  const spread = page.getByRole('group', { name: '展开的手牌' });
  await expect(spread.getByRole('button', { name: '下一组牌' })).toHaveCount(0);
  const faces = await spread.locator('[data-type]').evaluateAll((cards) =>
    cards.map((card) => {
      const { top, bottom, left, right } = card.getBoundingClientRect();
      return { top, bottom, left, right, type: card.getAttribute('data-type') };
    }),
  );
  expect(faces.map((face) => face.type)).toEqual(order);
  expect(faces.map((face) => face.top)).toEqual([
    ...Array(4).fill(faces[0].top),
    ...Array(3).fill(faces[4].top),
  ]);
  expect(faces[0].bottom).toBeLessThan(faces[4].top);
  expect(faces[0].top).toBeGreaterThan(
    await page.locator('#opponents').evaluate((el) => el.getBoundingClientRect().bottom),
  );
  expect(faces[4].bottom).toBeLessThan((await page.locator('#current').boundingBox())!.y);
  expect(faces[0].left + faces[3].right).toBeCloseTo(faces[4].left + faces[6].right, 0);
  await spread.getByRole('button').last().click();
  await page.keyboard.press('Escape');
  await expect(handCard(page, 'defuse')).toHaveAttribute('aria-pressed', 'true');
  await expect(handCard(page, 'defuse')).toBeInViewport();
  await page.getByText('说明', { exact: true }).click();
  await expect(page.locator('#tableDropdown').getByRole('img')).toHaveAttribute(
    'data-type',
    'defuse',
  );
  await expect(page.getByText('收起', { exact: true })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('both rows scroll together for a large hand and fit again on a wider table', async ({
  page,
}) => {
  await page.setViewportSize({ width: 900, height: 600 });
  await restore(page, 1, 'dbdbdbdbdbbdbbbbdbdbdbdbbbdbb');
  await page.locator('#spread').click();
  const spread = page.getByRole('group', { name: '展开的手牌' });
  const cards = spread.locator('[data-type]');
  await expect(cards).toHaveCount(15);
  const next = spread.getByRole('button', { name: '下一组牌' });
  await expect(cards.nth(7)).not.toBeInViewport();
  await next.click();
  await expect(cards.nth(7)).toBeInViewport({ ratio: 0.99 });
  await expect(cards.last()).toBeInViewport({ ratio: 0.99 });
  await spread.getByRole('button', { name: '上一组牌' }).click();
  await expect(cards.first()).toBeInViewport({ ratio: 0.99 });
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(next).toHaveCount(0);
  await expect(cards.nth(7)).toBeInViewport({ ratio: 0.99 });
  await expect(cards.last()).toBeInViewport({ ratio: 0.99 });
});
