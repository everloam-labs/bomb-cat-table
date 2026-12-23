import type { Page } from '@playwright/test';
import {
  expect,
  handCard,
  lastMoves,
  load,
  restore,
  sessions,
  test,
  revealTools,
} from './fixtures';

const rules = require('../../dist/engine.js');

async function pauseBeforeBots(page: Page) {
  const now = Date.now();
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 1000);
}

test('a log detail survives a bot response and Back closes just the detail', async ({ page }) => {
  const game = sessions.create(2, 22);
  const pair = game.s.p[0].h.filter((c) => c.type === 'soda').map((c) => c.id);
  expect(game.play(pair, 1)).toBe(true);
  await pauseBeforeBots(page);
  await load(page, game);
  await page
    .getByRole('log')
    .getByRole('button', { name: /打出「对子」/ })
    .tap();
  const detail = page.locator('[data-table-dropdown=codex]');
  await expect(detail.getByRole('heading')).toHaveText(rules.name('soda'));
  expect((await lastMoves(page)).at(-1)?.[0]).toBe('play');
  await page.clock.runFor(1000);
  await expect.poll(async () => (await lastMoves(page)).at(-1)?.[0]).toBe('advanceBots');
  await expect(detail.getByRole('heading')).toHaveText(rules.name('soda'));
  await page.goBack();
  await expect(detail).toHaveCount(0);
  await expect(page.getByRole('log')).toBeVisible();
});

test('reading a discard survives the next bot replacing it on the table', async ({ page }) => {
  await pauseBeforeBots(page);
  const game = await restore(page, 5, 'dbbb', 4);
  const moves = await lastMoves(page);
  const pile = page.locator('#centerPlay');
  const face = pile.locator('[data-discard-face]').last();
  const type = (await face.getByRole('img').getAttribute('data-type'))!;
  await pile.getByRole('button', { name: '查看' + rules.name(type) + '说明' }).tap();
  const drop = page.locator('[data-table-dropdown=codex]');
  await expect(drop.getByRole('heading')).toHaveText(rules.name(type));
  await expect(drop).toContainText(rules.C[type].note);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('[data-hand-id][aria-pressed=true]')).toHaveCount(0);
  expect(await lastMoves(page)).toEqual(moves);
  expect(game.advanceBots()).toBe(true);
  const next = game.s.face!.faces.at(-1)!;
  expect(next).not.toBe(type);
  await page.clock.runFor(1000);
  await expect(face.getByRole('img')).toHaveAttribute('data-type', next);
  await expect(drop.getByRole('heading')).toHaveText(rules.name(type));
  await expect(drop).toContainText(rules.C[type].note);
  await page.keyboard.press('Escape');
  await expect(drop).toHaveCount(0);
});

test('the last draw keeps the open catalogue at the same reading position', async ({ page }) => {
  await pauseBeforeBots(page);
  await restore(page, 8, 'dbbbdbbdi');
  await revealTools(page);
  await page.locator('[data-tool=codex]').tap();
  const reader = page.locator('#tableDropdown [tabindex="0"]');
  const offset = await reader.evaluate((el) => {
    el.scrollTop = el.scrollHeight / 3;
    return el.scrollTop;
  });
  expect(offset).toBeGreaterThan(0);
  await page.clock.runFor(1000);
  await expect(page.locator('#results')).toBeVisible();
  await expect(reader).toBeVisible();
  expect(await reader.evaluate((el) => el.scrollTop)).toBeCloseTo(offset, 0);
  await page.goBack();
  await expect(reader).toHaveCount(0);
  await expect(page.locator('#results')).toBeVisible();
});

test('drawing clears the selection without closing the card being read', async ({ page }) => {
  await pauseBeforeBots(page);
  await restore(page, 0);
  const card = page.locator('[data-hand-id]').first();
  const type = (await card.getByRole('img').getAttribute('data-type'))!;
  await card.tap();
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: '说明', exact: true }).tap();
  await page.locator('#draw').tap();
  await page.clock.runFor(1000);
  await expect(page.locator('#draw')).toBeEnabled();
  await expect(page.locator('[data-hand-id][aria-pressed=true]')).toHaveCount(0);
  await expect(page.locator('#tableDropdown').getByRole('img')).toHaveAttribute('data-type', type);
});

test('a resolved action waits for a mobile reader before laying out the deck', async ({ page }) => {
  await pauseBeforeBots(page);
  const game = sessions.create(2, 3);
  expect(game.play([game.s.p[0].h.find((card) => card.type === 'alter')!.id])).toBe(true);
  await load(page, game);
  await page.locator('#centerPlay').getByRole('button', { name: '查看改写未来说明' }).tap();
  await page.clock.runFor(1000);
  await expect.poll(async () => (await lastMoves(page)).at(-1)?.[0]).toBe('advanceBots');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const drop = page.locator('#tableDropdown');
  await expect(drop.getByRole('heading')).toHaveText(rules.name('alter'));
  await drop.getByRole('button', { name: '收起下拉栏' }).tap();
  await expect(page.locator('#stage #topCards')).toHaveAccessibleName('重排牌顶');
  await expect(page.locator('[role=dialog], [data-sheet]')).toHaveCount(0);
  await page.getByRole('button', { name: '确认顺序' }).tap();
  expect((await lastMoves(page)).at(-1)?.[0]).toBe('alter');
});

test('moving on while reading discards a pending view of the old deck', async ({ page }) => {
  await pauseBeforeBots(page);
  await restore(page, 2841);
  await handCard(page, 'future').tap();
  await page.locator('#play').tap();
  await expect(page.locator('#tableDropdown')).toHaveCount(0);
  await revealTools(page);
  await page.locator('[data-tool=rules]').tap();
  await page.clock.runFor(1000);
  await expect(page.locator('#hintline')).toContainText('牌顶已知');
  await page.locator('#draw').tap();
  await expect(page.locator('#tableDropdown')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#tableDropdown')).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect((await lastMoves(page)).at(-1)?.[0]).toBe('draw');
});

for (const [width, height] of [
  [390, 844],
  [1440, 900],
]) {
  test(
    'one card detail follows the selection and can be collapsed at ' + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height });
      await restore(page, 42, '', 4);
      const drop = page.locator('#tableDropdown');
      const toggle = page.locator('#hintline button');
      const codex = page.locator('[data-tool=codex]');
      const reverse = handCard(page, 'reverse');
      const swap = handCard(page, 'swap_tb');
      async function checkCard(type: string) {
        await expect(drop).toHaveAttribute('data-table-dropdown', 'codex');
        await expect(drop.getByRole('heading')).toHaveText(rules.name(type));
        await expect(drop.getByRole('img')).toHaveAttribute('data-type', type);
        await expect(drop).toContainText(rules.C[type].note);
        await expect(page.locator('#cardInspector, [role=dialog]')).toHaveCount(0);
        await expect(toggle).toHaveText('收起');
        await expect(toggle).toHaveAttribute('aria-controls', 'tableDropdown');
        await expect(toggle).toHaveAttribute('aria-expanded', 'true');
        await expect(codex).toHaveAttribute('aria-expanded', 'true');
      }
      async function checkClosed() {
        await expect(drop).toHaveCount(0);
        await expect(toggle).toHaveText('说明');
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
        await expect(codex).toHaveAttribute('aria-expanded', 'false');
        await expect(swap).toHaveAttribute('aria-pressed', 'true');
      }
      await reverse.click();
      if (width < 900) {
        await expect(drop).toHaveCount(0);
        await toggle.click();
      }
      await checkCard('reverse');
      await swap.click();
      await checkCard('swap_tb');
      await toggle.click();
      await checkClosed();
      await toggle.click();
      await checkCard('swap_tb');
      await drop.getByRole('button', { name: '收起下拉栏' }).click();
      await checkClosed();
      await toggle.click();
      await page.keyboard.press('Escape');
      await checkClosed();
      await toggle.click();
      await page.goBack();
      await checkClosed();
      await toggle.click();
      await drop.getByRole('button', { name: '返回卡牌图鉴' }).click();
      await expect(toggle).toHaveText('说明');
      await expect(drop.getByRole('heading')).toHaveText('卡牌图鉴');
      await toggle.click();
      await checkCard('swap_tb');
      await codex.click();
      await checkClosed();
      await toggle.click();
      await swap.click();
      await expect(drop).toHaveCount(0);
      await expect(swap).toHaveAttribute('aria-pressed', 'false');
      await reverse.click();
      await page.locator('#commands').getByText('取消').click();
      await expect(drop).toHaveCount(0);
      await expect(reverse).toHaveAttribute('aria-pressed', 'false');
      expect(await lastMoves(page)).toEqual([]);
    },
  );
}
