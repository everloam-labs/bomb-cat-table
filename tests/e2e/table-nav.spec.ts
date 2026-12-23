import { test, expect, restore, lastMoves, handCard, revealTools } from './fixtures';

const rules = require('../../dist/engine.js');
const { CODEX_GROUPS: groups } = require('../../shared/card-meta.js');

test('browse card details while choosing a target and play once without losing focus or selection', async ({
  page,
}) => {
  await restore(page, 22);
  const nav = page.getByRole('navigation', { name: '牌桌设置' });
  const drop = page.locator('[data-table-dropdown]');
  const pair = page.locator('[data-hand-id]').filter({ has: page.locator('[data-type="soda"]') });
  await pair.first().tap();
  await expect(drop).toHaveCount(0);
  await page.getByRole('button', { name: '说明', exact: true }).tap();
  await expect(nav.getByRole('button', { name: '卡牌图鉴' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  await drop.getByRole('button', { name: '返回卡牌图鉴' }).tap();
  const group = groups.at(-1);
  await drop.getByRole('button', { name: new RegExp(group.label) }).tap();
  const type = group.types[0];
  await drop.getByRole('button', { name: rules.name(type), exact: true }).tap();
  await expect(drop).toContainText(rules.C[type].note);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const portrait = page.viewportSize()!;
  await page.setViewportSize({ width: 568, height: 320 });
  await expect(drop.getByRole('button', { name: '返回卡牌图鉴' })).toBeInViewport();
  await expect(drop.getByRole('img')).toBeInViewport({ ratio: 0.95 });
  await expect(page.locator('#play')).toBeInViewport();
  await page.setViewportSize(portrait);
  await pair.last().tap();
  await expect(page.locator('[data-hand-id][aria-pressed=true]')).toHaveCount(2);
  await expect(drop.getByRole('heading')).toHaveText(rules.name('soda'));
  await drop.getByRole('button', { name: '返回卡牌图鉴' }).tap();
  await expect(drop.locator('[data-type]')).toHaveCount(group.types.length);
  await page.locator('#play').tap();
  const guide = nav.getByRole('button', { name: '玩法规则' });
  await revealTools(page);
  await guide.tap();
  await expect(drop).toContainText('选牌与回应');
  await expect(guide).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(drop).toHaveCount(0);
  await expect(guide).toBeFocused();
  await page.locator('#seat-1').tap();
  await expect(page.locator('#play')).toBeEnabled();
  await revealTools(page);
  await nav.getByRole('button', { name: '声音设置' }).tap();
  await page.locator('#play').tap();
  await expect(page.locator('#bgm')).toBeVisible();
  await expect
    .poll(async () => (await lastMoves(page)).filter(([move]) => move === 'play'))
    .toHaveLength(1);
  await revealTools(page);
  await nav.getByRole('button', { name: '声音设置' }).tap();
  await page
    .getByRole('log')
    .getByRole('button', { name: /打出「对子」/ })
    .tap();
  await expect(drop.getByRole('heading')).toHaveText(rules.name('soda'));
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.goBack();
  await expect(drop).toHaveCount(0);
  await expect(page.getByRole('log')).toBeVisible();
});

test('settings keep the table geometry through rotations and tool switches', async ({ page }) => {
  await restore(page, 42, '', 8);
  const nav = page.getByRole('navigation', { name: '牌桌设置' });
  const buttons = nav.getByRole('button');
  await expect(buttons).toHaveCount(1);
  await revealTools(page);
  await expect(buttons).toHaveCount(5);
  const guide = nav.getByRole('button', { name: '玩法规则' });
  const drop = page.locator('#tableDropdown');
  const layout = () =>
    page
      .locator(
        '[data-seat], .seat-avatar, [data-seat] strong, [data-seat-badge], #stage, #stock, #risk, #centerPlay, .player-controls, #play, #hand',
      )
      .evaluateAll((nodes) =>
        nodes.map((node) => {
          const { x, y, width, height } = node.getBoundingClientRect();
          return [node.id || node.tagName, x, y, width, height];
        }),
      );
  await handCard(page, 'target').tap();
  await page.locator('#play').tap();
  await revealTools(page);
  await guide.tap();
  await expect(page.locator('[data-seat-badge]')).toHaveCount(7);
  for (const [width, height] of [
    [320, 568],
    [375, 667],
    [390, 844],
    [568, 320],
    [844, 390],
    [900, 600],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const nav = document.querySelector('.table-nav')!;
            const dropdown = document
              .querySelector('[data-table-dropdown]')!
              .getBoundingClientRect();
            const tops = new Set(
              [...nav.querySelectorAll('button')].map((b) => b.getBoundingClientRect().top),
            );
            const issues = [];
            if (
              tops.size !== 1 ||
              dropdown.top < nav.getBoundingClientRect().bottom ||
              dropdown.right > innerWidth ||
              dropdown.bottom > innerHeight ||
              dropdown.left < 0
            )
              issues.push('nav');
            const inline = !!document.querySelector('[data-felt-tool]');
            if (inline !== (innerWidth < 900 || innerHeight < 600)) issues.push('wrong layout');
            if (
              inline &&
              getComputedStyle(document.querySelector('#stock')!).visibility !== 'hidden'
            )
              issues.push('tools cover the deck');
            for (const el of document.querySelectorAll('#stock,#play,#hand,#faceBtn,#bgmBtn')) {
              if (inline && el.id === 'stock') continue;
              const r = el.getBoundingClientRect();
              const point = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
              if (point?.closest('[data-table-dropdown], .table-nav')) issues.push(el.id);
            }
            const point = document.elementFromPoint(
              dropdown.x + dropdown.width / 2,
              dropdown.y + dropdown.height / 2,
            );
            if (!point?.closest('#tableDropdown')) issues.push('covered dropdown');
            return issues;
          }),
        { message: width + '×' + height },
      )
      .toEqual([]);
    const opened = await layout();
    await guide.tap();
    await expect(drop).toHaveCount(0);
    expect(await layout(), width + '×' + height).toEqual(opened);
    await revealTools(page);
    await guide.tap();
    await expect(drop).toBeVisible();
  }
  await page.locator('#seat-1').tap();
  await expect(page.locator('#play')).toBeEnabled();
  await page.locator('#commands').getByText('取消').tap();
  const card = handCard(page, 'reverse');
  await card.tap();
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  await expect(guide).toHaveAttribute('aria-expanded', 'false');
  await expect(drop.getByRole('heading')).toHaveText(rules.name('reverse'));
  await expect(page.locator('#cardInspector')).toHaveCount(0);
  const inspecting = await layout();
  await nav.getByRole('button', { name: '声音设置' }).tap();
  await expect(drop).toHaveAttribute('data-table-dropdown', 'audio');
  await expect(page.getByText('说明', { exact: true })).toBeVisible();
  expect(await layout()).toEqual(inspecting);
  await page.locator('#stage').tap({ position: { x: 5, y: 5 } });
  await expect(drop).toHaveCount(0);
  expect(await layout()).toEqual(inspecting);
  await expect(card).toHaveAttribute('aria-pressed', 'true');
});

test('switch speed and AI and cancel both destructive actions with a pending selection', async ({
  page,
}) => {
  await page.route('**/api/ai-status', (route) => route.fulfill({ json: { available: true } }));
  await restore(page, 42, '', 4);
  const card = handCard(page, 'reverse');
  await card.tap();
  const drop = page.locator('[data-table-dropdown]');
  await revealTools(page);
  await page.getByRole('button', { name: '电脑设置' }).tap();
  await drop.getByRole('button', { name: '2×' }).tap();
  await drop.getByRole('switch').tap();
  await expect(drop.getByRole('switch')).toHaveAttribute('aria-checked', 'false');
  await page.getByRole('button', { name: '牌局设置' }).tap();
  await drop.getByText('换人数').tap();
  await drop.getByRole('button', { name: '6 人局', exact: true }).tap();
  await drop.getByText('取消').tap();
  await drop.getByText('返回主页').tap();
  await drop.getByText('取消').tap();
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-seat]')).toHaveCount(3);
  expect(await lastMoves(page)).toEqual([]);
  await page.reload();
  await revealTools(page);
  await page.getByRole('button', { name: '电脑设置' }).tap();
  await expect(drop.getByRole('switch')).toHaveAttribute('aria-checked', 'false');
  await expect(drop.getByRole('button', { name: '2×' })).toHaveAttribute('aria-pressed', 'true');
});
