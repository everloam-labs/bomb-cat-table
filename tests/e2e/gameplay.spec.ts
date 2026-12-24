import { dragAcross } from './touch';
import {
  test,
  expect,
  restore,
  sessions,
  lastMoves,
  handCard,
  tapCard,
  load,
  resizeWithOpenHand,
} from './fixtures';

test('select, inspect, cancel and play a targeted pair without accidental draws', async ({
  page,
}) => {
  const game = await restore(page, 22);
  const cards = page.locator('[data-hand-id]').filter({ has: page.locator('[data-type="soda"]') });
  await cards.first().tap();
  const drop = page.locator('[data-table-dropdown=codex]');
  await expect(drop).toHaveCount(0);
  await page.getByText('说明', { exact: true }).tap();
  await expect(drop.getByRole('img')).toBeVisible();
  await page.getByText('收起', { exact: true }).tap();
  await expect(drop).toHaveCount(0);
  await expect(cards.first()).toHaveAttribute('aria-pressed', 'true');
  await page.getByText('说明', { exact: true }).tap();
  await expect(drop.getByRole('img')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await cards.last().tap();
  await page.locator('#play').tap();
  await expect(drop).toHaveCount(0);
  await expect(page.locator('#play')).toBeDisabled();
  await page.locator('#seat-1').tap();
  await expect(page.locator('#stock')).toBeDisabled();
  await expect(page.locator('#play')).toBeEnabled();
  await page.getByRole('button', { name: '取消', exact: true }).tap();
  expect(await lastMoves(page)).toEqual([]);
  await page.locator('#play').tap();
  await page.locator('#seat-1').tap();
  await page.locator('#play').tap();
  const ids = game.s.p[0].h
    .filter((c) => c.type === 'soda')
    .map((c) => c.id)
    .sort((a, b) => a - b);
  await expect.poll(async () => (await lastMoves(page))[0]).toEqual(['play', ids, 1, null]);
  await page.reload();
  await expect(page.locator('#arena')).toBeVisible();
  expect((await lastMoves(page))[0]).toEqual(['play', ids, 1, null]);
});

test('long press does not select, upward drag plays once', async ({ page }) => {
  const game = await restore(page, 42, '', 4);
  const card = handCard(page, 'reverse');
  const box = (await card.boundingBox())!;
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await expect(page.locator('#tableDropdown').getByRole('img')).toBeVisible();
  await page.mouse.up();
  await page.getByRole('button', { name: '收起下拉栏' }).tap();
  await expect(card).toHaveAttribute('aria-pressed', 'false');
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y - 110, { steps: 8 });
  await page.mouse.up();
  await expect
    .poll(async () => (await lastMoves(page))[0])
    .toEqual(['play', [game.s.p[0].h.find((c) => c.type === 'reverse')!.id], null, null]);
  expect((await lastMoves(page)).filter((row) => row[0] === 'play')).toHaveLength(1);
  await expect(card).toHaveCount(0);
});

test('reorder and keep known cards private after restoring the round', async ({ page }) => {
  const game = sessions.create(2, 3);
  expect(game.play([game.s.p[0].h.find((c) => c.type === 'alter')!.id])).toBe(true);
  expect(game.advanceBots()).toBeTruthy();
  const ids = game.s.pending!.top!.map((c) => c.id);
  await load(page, game);
  const sheet = page.locator('#stage #tableChoices');
  await expect(sheet.locator('#topCards')).toHaveAccessibleName('重排牌顶');
  await expect(page.locator('[role=dialog], [data-sheet]')).toHaveCount(0);
  await expect(sheet.getByRole('button', { name: /左移|右移/ })).toHaveCount(0);
  await sheet.locator('#topCards button').first().tap();
  await sheet.locator('#topCards button').nth(1).tap();
  await page.getByText('确认顺序').tap();
  await expect(page.locator('#hintline')).toContainText('牌顶已知');
  expect((await lastMoves(page)).at(-1)).toEqual(['alter', [ids[1], ids[0], ids[2]]]);
  await page.reload();
  await page.locator('#hintline button').tap();
  await expect(sheet.locator('[data-type]')).toHaveCount(3);
});

test('respond to a favor with the selected card only', async ({ page }) => {
  const game = await restore(page, 3, 'dbdbbdbbbb');
  const button = page.locator('#play');
  await expect(button).toBeDisabled();
  await tapCard(page, 'defuse');
  await button.tap();
  expect(
    (await lastMoves(page)).some(
      (m) => m[0] === 'gift' && m[1] === game.s.p[0].h.find((c) => c.type === 'defuse')?.id,
    ),
  ).toBe(true);
});

test('veto and prevent a duplicate response', async ({ page }) => {
  await restore(page, 10, 'dbdb');
  await page.getByText('详情', { exact: true }).tap();
  await expect(page.locator('#stage #tableChoices')).toContainText('对子');
  await expect(page.locator('[role=dialog], [data-sheet]')).toHaveCount(0);
  await page.getByText('收起详情', { exact: true }).tap();
  await page.getByRole('button', { name: '否决', exact: true }).tap();
  expect((await lastMoves(page)).filter((m) => m[0] === 'react')).toEqual([['react', 0, true]]);
});

test('five distinct cards and public discard recovery', async ({ page }) => {
  const game = await restore(page, 0, 'dbdbb');
  await page.getByText('凑五种').tap();
  const types = new Set(game.s.p[0].h.map((c) => c.type));
  expect(types.size).toBe(5);
  for (const type of types) await tapCard(page, type);
  await page.locator('#play').tap();
  const sheet = page.locator('#stage #tableChoices');
  await expect(sheet.locator('[data-reclaim]')).toHaveAccessibleName('弃牌堆选一张');
  await expect(page.locator('[role=dialog], [data-sheet]')).toHaveCount(0);
  await sheet.locator('button:has([data-type])').first().tap();
  await page.getByText('确认取回').tap();
  await expect(page.locator('[data-hand-id]')).toHaveCount(2);
  expect((await lastMoves(page)).at(-1)?.[0]).toBe('reclaim');
});

test('draw, defuse, place, play to settlement and start another game', async ({ page }) => {
  await restore(page, 0, 'dbdbb');
  await page.locator('#stock').tap();
  const dialog = page.getByRole('dialog');
  await expect(page.locator('#stage #bombPlacement')).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await page.getByText('牌顶', { exact: true }).tap();
  await expect(page.locator('#bombPlacement').getByRole('slider')).toHaveValue('1');
  await page.getByRole('button', { name: '藏在第 1 张' }).tap();
  await expect(page.locator('#draw')).toBeEnabled({ timeout: 10000 });
  await page.locator('#draw').tap();
  const results = page.getByRole('region', { name: '本局结算' });
  await expect(results.getByRole('heading')).toContainText('获胜');
  await expect(dialog).toHaveCount(0);
  await results.getByRole('tab', { name: '查看牌谱' }).tap();
  await expect(results.getByRole('tabpanel')).toContainText('出局');
  await expect(dialog).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(results.getByRole('table')).toBeVisible();
  await results.getByText('再来一局').tap();
  await expect(page.locator('#draw')).toBeEnabled();
  expect(await lastMoves(page)).toEqual([]);
});

test('older eight-card sessions restore with an expandable hand', async ({ page }) => {
  const game = sessions.resume(JSON.stringify({ n: 4, v: 2, seed: 9, moves: [] }))!;
  await load(page, game);
  await expect(page.locator('[data-hand-id]')).toHaveCount(8);
  await resizeWithOpenHand(page);
  await expect(page.locator('#stage #tableChoices').locator('[data-type]')).toHaveCount(8);
  await page.locator('#stage #tableChoices').locator('button:has([data-type])').first().tap();
  await page.getByRole('button', { name: '收起手牌' }).tap();
  await expect(page.locator('#hand button[aria-pressed=true]')).toHaveCount(1);
});

test('horizontal sweep forms a pair, then drag directly onto a valid opponent', async ({
  page,
}) => {
  const game = await restore(page, 22);
  const twins = page.locator('[data-hand-id]:has([data-type=soda])');
  const first = (await twins.first().boundingBox())!,
    last = (await twins.last().boundingBox())!;
  const middle = first.y + first.height * 0.5;
  await dragAcross(
    page,
    { x: first.x + first.width / 2, y: middle },
    { x: last.x + last.width / 2, y: middle },
    10,
  );
  await expect(page.locator('#hand [aria-pressed=true]')).toHaveCount(2);
  await expect(page.locator('#tableDropdown')).toHaveCount(0);
  await page.getByText('说明', { exact: true }).tap();
  await expect(page.locator('#tableDropdown')).toBeVisible();
  const target = (await page.locator('#seat-1').boundingBox())!;
  await page.mouse.move(first.x + first.width * 0.5, middle);
  await page.mouse.down();
  await page.mouse.move(target.x + target.width / 2, target.y + 15, { steps: 8 });
  await expect(page.locator('#tableDropdown')).toHaveCount(0);
  await expect(page.getByText('松手指定 ' + game.s.p[1].name)).toBeVisible();
  await expect(page.locator('[data-target-line] path').first()).toHaveAttribute('d', /^M/);
  await page.mouse.up();
  await expect(page.locator('[data-target-line]')).toHaveCount(0);
  await expect
    .poll(async () => (await lastMoves(page))[0])
    .toEqual([
      'play',
      game.s.p[0].h
        .filter((c) => c.type === 'soda')
        .map((c) => c.id)
        .sort((a, b) => a - b),
      1,
      null,
    ]);
});
