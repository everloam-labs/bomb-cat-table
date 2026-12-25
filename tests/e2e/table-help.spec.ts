import { test, expect, restore, handCard, lastMoves, load, sessions } from './fixtures';
import { privateRoom } from './private-room';

const rules = require('../../dist/engine.js');
const { QUIPS, deckCountSummary } = require('../../shared/card-meta.js');

for (const [width, height] of [
  [1366, 768],
  [390, 844],
  [844, 390],
  [568, 320],
]) {
  test(
    'the help button does not shift turn controls at ' + width + '×' + height,
    async ({ page }) => {
      await page.setViewportSize({ width, height });
      const guest = await privateRoom(page, 3);
      const commands = page.locator('#commands');
      await expect(commands.getByText('查看手牌')).toBeVisible();
      const top = () => commands.evaluate((el) => el.getBoundingClientRect().top);
      const before = await top();
      guest.draw();
      await expect(page.locator('#draw')).toBeEnabled();
      await expect(page.getByRole('button', { name: '帮我选牌' })).toBeVisible();
      expect(Math.abs((await top()) - before)).toBeLessThan(1);
    },
  );
}

test('touch instructions stay in the lobby and help only selects a legal combination', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByText(/点牌选中.*上滑直接出/)).toBeVisible();
  const game = await restore(page, 7, '', 4);
  const selected = page.locator('[data-hand-id][aria-pressed=true]');
  const controls = page.getByRole('region', { name: '我的操作区' });
  await expect(controls).not.toContainText(/点牌堆|向下拖动|点牌选中|上滑直接出/);
  await expect(controls.locator('img[src*="/avatar"], #bgmBtn')).toHaveCount(0);
  await expect(controls.locator('#spread')).toHaveCount(0);
  await expect(controls.getByRole('button', { name: '摸牌' })).toBeEnabled();
  await expect(selected).toHaveCount(0);
  const help = page.locator('#commands').getByRole('button', { name: '帮我选牌' });
  await expect(help).toBeVisible();
  await expect(help).toHaveText('');
  await expect(page.locator('#hintline')).toHaveText('');
  await help.tap();
  await expect(selected).toHaveCount(2);
  await expect(controls.locator('#play')).toHaveText('出牌 ×2');
  await expect(controls.locator('#draw')).toBeEnabled();
  const actual = await selected.evaluateAll((els) =>
    els.map((el) => Number(el.getAttribute('data-hand-id'))),
  );
  expect(actual.sort()).toEqual(rules.suggestion(game).ids.sort());
  await page.locator('#play').tap();
  await expect(page.locator('#play')).toBeDisabled();
  await page.locator('#seat-2').tap();
  await expect(page.locator('#play')).toBeEnabled();
  await page.getByRole('button', { name: '取消', exact: true }).tap();
  await expect(selected).toHaveCount(2);
  await page.getByRole('button', { name: '取消', exact: true }).tap();
  await expect(selected).toHaveCount(0);
  expect(await lastMoves(page)).toEqual([]);
});

for (const [index, seed] of [11, 2, 3, 13, 18, 13, 10].entries()) {
  const n = index + 2;
  test(
    'card details match the shared initial composition for ' + n + ' seats',
    async ({ page }) => {
      await restore(page, seed, '', n);
      const type = 'shuffle';
      await handCard(page, type).tap();
      await expect(page.locator('#tableDropdown')).toHaveCount(0);
      await page.getByRole('button', { name: '说明', exact: true }).tap();
      const preview = page.locator('#tableDropdown');
      const summary = preview.locator('summary');
      await expect(summary).toContainText('本局初始 ' + rules.count(type, n) + ' 张');
      await expect(summary).toContainText(rules.C[type].hint);
      await expect(preview.getByText(deckCountSummary(type))).toBeHidden();
      await summary.tap();
      await expect(preview.getByText(QUIPS[type])).toBeVisible();
      await expect(preview.getByText(deckCountSummary(type))).toBeVisible();
      await summary.tap();
      await expect(page.locator('#play')).toBeEnabled();
      expect(await lastMoves(page)).toEqual([]);
    },
  );
}

test('a restored eight-card deal reports the original deck composition', async ({ page }) => {
  const game = sessions.resume(JSON.stringify({ n: 4, v: 2, seed: 9, moves: [] }))!;
  await load(page, game);
  await handCard(page, 'shuffle').tap({ position: { x: 12, y: 30 } });
  await page.getByRole('button', { name: '说明', exact: true }).tap();
  await expect(page.locator('#tableDropdown')).toContainText(
    '本局初始 ' + rules.count('shuffle', 4, true) + ' 张',
  );
});

test('a compact preview leaves the piles, seats, log and actions accessible through rotation', async ({
  page,
}) => {
  await restore(page, 42, '', 8);
  await handCard(page, 'defuse').tap();
  await expect(page.locator('#hintline')).toContainText('自动使用');
  await page.getByRole('button', { name: '说明', exact: true }).tap();
  await expect(page.locator('#play')).toBeDisabled();
  const preview = page.locator('#tableDropdown');
  for (const [width, height] of [
    [320, 568],
    [375, 667],
    [390, 844],
    [568, 320],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(preview.locator('summary')).toBeInViewport({ ratio: 1 });
    await expect
      .poll(
        () =>
          preview.evaluate((el) => {
            const rect = el.getBoundingClientRect();
            const issue = [];
            for (const item of document.querySelectorAll(
              '[data-seat], #risk, #stock, #centerPlay, .play-log, #current, #commands, #hand',
            )) {
              const b = item.getBoundingClientRect();
              if (
                rect.left < b.right &&
                rect.right > b.left &&
                rect.top < b.bottom &&
                rect.bottom > b.top
              )
                issue.push(item.id || item.className);
            }
            return issue;
          }),
        { message: width + '×' + height },
      )
      .toEqual([]);
  }
  await handCard(page, 'target').tap();
  await page.locator('#play').tap();
  await expect(preview).toHaveCount(0);
  await page.locator('#seat-7').tap();
  await expect(page.locator('#play')).toBeEnabled();
  expect(await lastMoves(page)).toEqual([]);
});

test('releasing the previous turn’s button cannot draw when my turn starts', async ({ page }) => {
  const room = await privateRoom(page, 3);
  const view = page.getByRole('button', { name: '查看手牌' });
  const rect = (await view.boundingBox())!;
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await page.mouse.down();
  room.draw();
  const draw = page.locator('#commands button#draw');
  await expect(draw).toBeEnabled();
  const turn = room.snapshot().state!;
  await page.mouse.up();
  await expect(page.locator('#hand [aria-pressed=true], #tableChoices')).toHaveCount(0);
  await expect(draw).toBeEnabled();
  expect(room.snapshot().state!.serial).toBe(turn.serial);
  await draw.tap();
  await expect.poll(() => room.snapshot().state!.serial).toBe(turn.serial + 1);
});

test('a bot passing the same reaction cannot turn a held press into a veto', async ({ page }) => {
  const now = Date.now();
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 1000);
  const game = await restore(page, 12, 'db', 3);
  const view = page.getByRole('button', { name: '查看手牌' });
  const rect = (await view.boundingBox())!;
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await page.mouse.down();
  await page.clock.runFor(1000);
  const veto = page.getByRole('button', { name: '否决', exact: true });
  await expect(veto).toBeEnabled();
  await page.mouse.up();
  await expect(veto).toBeEnabled();
  expect(game.advanceBots()).toBe(true);
  expect(await lastMoves(page)).toEqual(JSON.parse(game.snapshot()).moves);
});
