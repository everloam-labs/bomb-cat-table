import { test, expect, restore, load, sessions, lastMoves, revealTools } from './fixtures';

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
  await expect(results.getByRole('tab', { name: 'AI 复盘' })).toHaveCount(0);
  await results.getByRole('tab', { name: '我的关键回合' }).click();
  const key = results.getByRole('tabpanel', { name: '我的关键回合' });
  await expect(key.locator('li').first()).toContainText('你摸到炸弹，成功泻火');
  await expect(key).not.toContainText('你摸到「否决」');
  await key.getByRole('button', { name: /^查看/ }).first().click();
  await results.getByRole('button', { name: '返回关键回合' }).click();
  await key.getByRole('button', { name: /定位第 2 回合/ }).click();
  const mark = history.locator('li[aria-current]');
  await expect(mark).toContainText('团子从你拿到');
  await expect(mark).toBeInViewport({ ratio: 0.99 });
  expect(await tabs.boundingBox()).toEqual(position);
  await page.keyboard.press('Escape');
  await expect(ranking).toBeVisible();
  await revealTools(page);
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

test('an eight-seat finish keeps the full ranking, revealed hand and next actions reachable', async ({
  page,
}) => {
  const game = sessions.create(8, 334);
  const { s } = game;
  for (let i = 0; i < 200 && s.phase !== 'end'; i++) {
    if (!game.humanAction()) game.advanceBots();
    else if (s.phase === 'favor') game.gift(s.p[0].h[0].id);
    else game.draw();
  }
  expect(s.winner).toBe(0);
  await load(page, game);
  const results = page.locator('#results');
  const rows = results.getByRole('rowheader');
  await expect(rows).toHaveText([0, ...s.dead.slice().reverse()].map((seat) => s.p[seat].name));
  await results.getByText('展示剩余手牌').click();
  const hand = results.getByRole('region', { name: '赢家手牌' });
  const cards = hand.locator('[data-type]');
  await expect(cards).toHaveCount(s.p[0].h.length);
  await expect(hand.getByRole('button', { name: /上一组牌|下一组牌/ })).toHaveCount(0);
  const rail = hand.locator('.choice-rows');
  await rail.evaluate((el) => (el.parentElement!.scrollLeft = el.scrollWidth));
  await expect(cards.first()).not.toBeInViewport();
  await rail.evaluate((el) => (el.parentElement!.scrollLeft = 0));
  await expect(cards.first()).toBeInViewport();
  await cards.first().click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await results.getByRole('button', { name: '返回结算' }).click();
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [568, 320],
    [844, 390],
    [900, 600],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(results.getByText('再来一局')).toBeInViewport({ ratio: 1 });
    await rows.last().scrollIntoViewIfNeeded();
    await expect(rows.last()).toBeInViewport({ ratio: 0.95 });
    const layout = await results.evaluate((el) => {
      const box = (selector: string) => el.querySelector(selector)!.getBoundingClientRect();
      const header = box('header');
      const review = box('[role=tablist]');
      return {
        overlap: header.right > review.left && header.bottom > review.top,
        covered:
          Math.max(header.bottom, box('[role=tabpanel]:not([hidden])').bottom) > box('footer').top,
        overflow: el.scrollWidth > el.clientWidth,
      };
    });
    expect(layout, width + ' × ' + height).toEqual({
      overlap: false,
      covered: false,
      overflow: false,
    });
  }
});

test('a trace for this round distinguishes loading, retry, missing rows and actual decisions', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const key = 'miaoyu.game.v2:/';
    sessionStorage.setItem(key + '.aiRound', 'current-round');
    sessionStorage.setItem(key + '.trace', 'current-round');
  });
  let requests = 0;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/ai-trace?*', async (route) => {
    expect(new URL(route.request().url()).searchParams.get('roundId')).toBe('current-round');
    expect(route.request().headers()['x-final-seats']).toBe('10');
    if (++requests === 1) {
      await gate;
      return route.abort('failed');
    }
    if (requests === 2) return route.fulfill({ json: { aiTrace: [] } });
    return route.fulfill({
      json: { aiTrace: [{ seatName: '团子', personaTitle: '谨慎', decision: '用跳过免摸一轮' }] },
    });
  });
  await page.setViewportSize({ width: 320, height: 568 });
  await restore(page, 8, 'dbbbdbbdib');
  const tab = page.getByRole('tab', { name: 'AI 复盘' });
  await expect(tab).toBeInViewport({ ratio: 1 });
  expect(requests).toBe(0);
  await tab.tap();
  const trace = page.getByRole('tabpanel', { name: 'AI 复盘' });
  await expect(trace).toContainText('正在读取');
  release();
  await expect(trace.getByRole('alert')).toContainText('读取失败');
  await trace.getByRole('button', { name: '重新读取' }).tap();
  await expect(trace).toContainText('暂无 AI 决策记录');
  await page.getByRole('tab', { name: '本局排名' }).tap();
  await tab.tap();
  await expect(trace).toContainText('用跳过免摸一轮');
  await expect(page.getByRole('button', { name: '再来一局' })).toBeInViewport({ ratio: 1 });
  expect(requests).toBe(3);
});

test('an older trace never opens on a new ordinary round', async ({ page }) => {
  await page.addInitScript(() => {
    const key = 'miaoyu.game.v2:/';
    sessionStorage.setItem(key + '.aiRound', 'current-round');
    sessionStorage.setItem(key + '.trace', 'earlier-round');
  });
  const requested: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/ai-trace')) requested.push(request.url());
  });
  await restore(page, 8, 'dbbbdbbdib');
  await page.getByRole('tab', { name: '我的关键回合' }).tap();
  await expect(page.getByRole('tab', { name: 'AI 复盘' })).toHaveCount(0);
  expect(requested).toEqual([]);
});
