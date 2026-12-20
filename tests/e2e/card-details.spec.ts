import { expect, handCard, lastMoves, load, restore, sessions, test } from './fixtures';

const rules = require('../../dist/engine.js');

test('a log detail survives a bot response and Back closes just the detail', async ({ page }) => {
  const game = sessions.create(2, 22);
  const pair = game.s.p[0].h.filter((c) => c.type === 'soda').map((c) => c.id);
  expect(game.play(pair, 1)).toBe(true);
  const now = Date.now();
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 1000);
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

test('the face in the middle opens the same catalog without playing a card', async ({ page }) => {
  await restore(page, 5, 'dbbbbbbdbbbbbbdbbb', 4);
  const moves = await lastMoves(page);
  const face = page.locator('#centerPlay button').last();
  const type = (await face.getByRole('img').getAttribute('data-type'))!;
  await face.tap();
  const drop = page.locator('[data-table-dropdown=codex]');
  await expect(drop.getByRole('heading')).toHaveText(rules.name(type));
  await expect(drop).toContainText(rules.C[type].note);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('[data-hand-id][aria-pressed=true]')).toHaveCount(0);
  expect(await lastMoves(page)).toEqual(moves);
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
