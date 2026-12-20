import { test, expect, restore, lastMoves } from './fixtures';

test('review stays on the felt through card details, rotation and back navigation', async ({
  page,
}) => {
  const game = await restore(page, 8, 'dbbbdbbdib');
  const results = page.locator('#arena').getByRole('region', { name: '本局结算' });
  const ranking = results.getByRole('table', { name: '本局排名' });
  const moves = await lastMoves(page);
  await expect(results.getByRole('heading', { name: '你赢了！' })).toBeVisible();
  await expect(ranking.getByRole('rowheader')).toHaveText(['你', game.s.p[1].name]);
  await expect(results).toContainText('今夜集章');
  await expect(page.locator('[data-sheet]')).toHaveCount(0);
  await results.getByRole('tab', { name: '查看牌谱' }).tap();
  const history = results.getByRole('tabpanel', { name: '查看牌谱' });
  const card = history.getByRole('button').last();
  await card.scrollIntoViewIfNeeded();
  const offset = await history.evaluate((el) => el.scrollTop);
  expect(offset).toBeGreaterThan(0);
  await card.tap();
  await expect(results.getByRole('button', { name: '返回牌谱' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(history).toBeHidden();
  await page.goBack();
  await expect(history).toBeVisible();
  expect(await history.evaluate((el) => el.scrollTop)).toBeCloseTo(offset, 0);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(history).toBeVisible();
  const tabs = results.getByRole('tablist');
  const position = await tabs.boundingBox();
  await results.getByRole('tab', { name: 'AI 复盘' }).click();
  await expect(results.getByRole('tabpanel')).toContainText('本局没有可用的 AI 复盘');
  expect(await tabs.boundingBox()).toEqual(position);
  await page.keyboard.press('Escape');
  await expect(ranking).toBeVisible();
  await page.getByRole('button', { name: '声音设置' }).click();
  await expect(page.locator('#tableDropdown')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#tableDropdown')).toBeHidden();
  await expect(ranking).toBeVisible();
  await results.getByRole('button', { name: '回看牌桌' }).click();
  await expect(page.locator('#centerPlay')).toBeVisible();
  await page.getByText('查看结算').click();
  await expect(ranking).toBeVisible();
  expect(await lastMoves(page)).toEqual(moves);
  await results.getByText('返回主页').click();
  await expect(page.locator('#lobby')).toBeVisible();
});
