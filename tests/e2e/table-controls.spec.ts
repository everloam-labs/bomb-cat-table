import { centerOf, dragAcross } from './touch';
import { expect, lastMoves, restore, tapCard, test } from './fixtures';
import { privateRoom } from './private-room';

for (const [seed, face] of [
  [14, '炸弹'],
  [5, '百搭猫'],
] as const) {
  test('the viewer’s known ' + face + ' replaces the deck-wide proportion', async ({ page }) => {
    await restore(page, seed);
    const badge = page.locator('#risk');
    await expect(badge).toHaveText(/炸弹占比.*1\/21.*5%/);
    await tapCard(page, 'future');
    await page.locator('#play').tap();
    await page.locator('#stage [data-peek]').waitFor();
    await expect(page.locator('[role=dialog], [data-sheet]')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(badge).toHaveText('下一张' + face);
    await expect(page.locator('#hintline')).toContainText('牌顶已知 3 张');
    await page.reload();
    await page.getByRole('button', { name: '知道了' }).tap();
    await expect(badge).toHaveText('下一张' + face);
    await page.locator('#draw').tap();
    if (seed === 14) await expect(page.locator('#bombPlacement')).toBeVisible();
    else await expect(page.locator('#hand [data-type=wild]')).toHaveCount(1);
  });
}

test('an opponent’s peek never changes my private indicator or offers a room-wide speedup', async ({
  page,
}) => {
  const room = await privateRoom(page, 10);
  const before = await page.locator('#risk').textContent();
  await room.resolveAction('future');
  await expect(page.locator('.play-log li').last()).toContainText('看了顶部');
  await expect(page.locator('#risk')).toHaveText(before!);
  expect(room.snapshot().state!.p[0].known).toEqual([]);
  await expect(page.getByText(/加速到我|加速观战/)).toHaveCount(0);
});

test('a temporary speedup stops at a veto before any pass and preserves my saved pace', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('miaoyu.3.speedChoiceR11', '0.5'));
  await restore(page, 2, '', 4);
  await page.locator('#draw').tap();
  await page.getByRole('button', { name: '加速到我' }).tap();
  await expect(page.getByRole('button', { name: '放行' })).toBeEnabled();
  await expect(page.locator('[data-tool=speed]')).toContainText('0.5×');
  expect(await lastMoves(page)).toEqual([['draw'], ['advanceBots'], ['advanceBots']]);
  expect(await page.evaluate(() => localStorage.getItem('miaoyu.3.speedChoiceR11'))).toBe('0.5');
  await page.getByRole('button', { name: '放行' }).tap();
  await expect(page.getByRole('button', { name: '加速到我' })).toBeVisible();
});

test('turn direction persists after the reversal and uses the next live player', async ({
  page,
}) => {
  const game = await restore(page, 42, '', 4);
  const label = page.locator('[data-turn-order]');
  await expect(label).toHaveAttribute('data-seat', '1');
  await expect(label).toContainText(game.s.p[1].name);
  await expect(label.locator('[data-next-mark][aria-label=顺时针]')).toBeVisible();
  await expect(page.locator('.player-bar [data-turn-order]')).toHaveCount(0);
  await tapCard(page, 'reverse');
  await page.locator('#play').tap();
  await expect(page.locator('#draw')).toBeEnabled();
  await expect(label).toHaveAttribute('data-seat', '3');
  await expect(label.locator('[data-next-mark][aria-label=逆时针]')).toBeVisible();
  await expect(label).toContainText(game.s.p[3].name);
});

test('single-card nudges on a dense deck respect both edges, survive rotation and submit once', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const game = await restore(page, 0, 'd', 8);
  const max = game.s.deck.length + 1;
  await expect(page.getByRole('button', { name: /靠近牌/ })).toHaveCount(0);
  const slider = page.getByRole('slider');
  const caption = page.locator('[data-fine-depth]');
  const slide = async (dx: number) => {
    const pt = await centerOf(caption);
    await dragAcross(page, pt, { ...pt, x: pt.x + dx }, 3);
  };
  await page.getByText('牌底', { exact: true }).tap();
  await slide(-18);
  await expect(slider).toHaveValue(String(max));
  await slide(18);
  await expect(slider).toHaveValue(String(max - 1));
  await page.getByText('牌顶', { exact: true }).tap();
  await slide(18);
  await expect(slider).toHaveValue('1');
  for (const step of [2, 3, 4]) {
    await slide(-18);
    await expect(slider).toHaveValue(String(step));
    await expect(caption).toContainText('从顶数第 ' + step + ' / ' + max + ' 张');
  }
  await slide(18);
  await page.setViewportSize({ width: 568, height: 320 });
  await expect(slider).toHaveValue('3');
  await expect(caption).toBeInViewport({ ratio: 0.99 });
  expect(await lastMoves(page)).toEqual([['draw']]);
  await page.getByText('藏在第 3 张', { exact: true }).tap();
  expect((await lastMoves(page)).filter((m) => m[0] === 'insert')).toEqual([['insert', 2]]);
});

test('the table loads only the matching, undistorted artwork for the viewport', async ({
  page,
}) => {
  await restore(page, 1);
  const scene = page.locator('#arena');
  for (const [width, height, art] of [
    [390, 844, 'table-portrait'],
    [844, 390, 'table-wide'],
    [1440, 900, 'bg-table'],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(scene).toHaveCSS('background-image', new RegExp(art));
    const size = await scene.evaluate((el) =>
      getComputedStyle(el).backgroundSize.split(', ').at(-1),
    );
    expect(['100%', '100% auto', 'cover']).toContain(size);
  }
});
