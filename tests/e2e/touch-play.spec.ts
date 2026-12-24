import {
  loadLongHand,
  test,
  expect,
  sessions,
  load,
  lastMoves,
  restore,
  tapCard,
  revealTools,
} from './fixtures';
import { privateRoom } from './private-room';
import { centerOf, dragAcross } from './touch';

test('the round marker is the only tool at rest, and pulling the actual stock draws once', async ({
  page,
  browserName,
}) => {
  await restore(page, 42, '', 4);
  const tools = page.getByRole('navigation', { name: '牌桌设置' });
  await expect(tools.getByRole('button')).toHaveCount(1);
  await expect(tools).toContainText('第 1 回合');
  await expect(page.locator('#commands button#draw')).toHaveText('摸牌');
  const pile = page.locator('#stock');
  const start = await centerOf(pile);
  const end = { x: start.x + 28, y: start.y + 108 };
  await dragAcross(page, start, { ...start, y: start.y + 26 });
  await dragAcross(page, start, { ...start, x: start.x + 95, y: start.y + 33 });
  if (browserName === 'chromium') await dragAcross(page, start, end, 5, true);
  expect(await lastMoves(page)).toEqual([]);
  await dragAcross(page, start, end);
  await expect
    .poll(async () => (await lastMoves(page)).filter((m) => m[0] === 'draw'))
    .toEqual([['draw']]);
});

test('a quick tap on a highlighted seat stages a private target without playing first', async ({
  page,
}) => {
  const game = await restore(page, 42, '', 8);
  await tapCard(page, 'target');
  const seat = page.locator('#seat-5');
  await expect(seat).toBeEnabled();
  await seat.tap();
  await expect(seat).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#play')).toHaveText('确认出牌');
  expect(await lastMoves(page)).toEqual([]);
  await page.locator('#stage').tap({ position: { x: 5, y: 5 } });
  await expect(seat).toHaveAttribute('aria-pressed', 'false');
  await page.locator('#seat-2').tap();
  await page.locator('#play').tap();
  expect((await lastMoves(page))[0]).toEqual([
    'play',
    [game.s.p[0].h.find((c) => c.type === 'target')!.id],
    2,
    null,
  ]);
});

test('the mobile rail stays directly selectable without a separate hand button', async ({
  page,
}) => {
  await restore(page, 42, '', 4);
  await expect(page.locator('#hand [data-hand-id]')).toHaveCount(4);
  await tapCard(page, 'reverse');
  await expect(page.locator('#spread, #tableChoices')).toHaveCount(0);
  await expect(page.locator('#play')).toBeEnabled();
  await expect(page.locator('#hand [aria-pressed=true]')).toHaveCount(1);
  expect(await lastMoves(page)).toEqual([]);
});

for (const reduced of [false, true]) {
  test(
    'dragging a duplicate from last to first is local until confirmed, reduced = ' + reduced,
    async ({ page, browserName }) => {
      if (!reduced) await page.emulateMedia({ reducedMotion: 'no-preference' });
      const game = sessions.create(2, 44);
      expect(game.play([game.s.p[0].h.find((c) => c.type === 'alter')!.id])).toBe(true);
      expect(game.advanceBots()).toBe(true);
      const [a, b, c] = game.s.pending!.top!;
      expect(b.type).toBe(c.type);
      await load(page, game);
      const cards = page.locator('#topCards button');
      await expect(cards.locator('[data-type]')).toHaveCount(3);
      await cards.last().scrollIntoViewIfNeeded();
      const from = await centerOf(cards.last());
      const to = await centerOf(cards.first());
      if (browserName === 'chromium') {
        await dragAcross(page, from, to, 8, true);
        await expect(cards.first().locator('[data-type]')).toHaveAttribute('data-type', a.type);
      }
      await dragAcross(page, from, to, 7);
      await expect(cards.first().locator('[data-type]')).toHaveAttribute('data-type', c.type);
      await expect(page.locator('#topCards [aria-pressed=true]')).toHaveCount(0);
      expect((await lastMoves(page)).filter((m) => m[0] === 'alter')).toEqual([]);
      await page.getByText('确认顺序').tap();
      expect((await lastMoves(page)).at(-1)).toEqual(['alter', [c.id, a.id, b.id]]);
    },
  );
}

test('tapping a known face puts it back without drawing it', async ({ page }) => {
  await restore(page, 2841);
  await tapCard(page, 'future');
  await page.locator('#play').tap();
  const face = page.locator('#topCards [data-type]').first();
  await face.waitFor();
  const before = await lastMoves(page);
  await face.tap();
  await expect(page.locator('#topCards')).toHaveCount(0);
  expect(await lastMoves(page)).toEqual(before);
});

test('an interrupted pull cannot draw on a later release or leave a floating back', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await restore(page, 42, '', 4);
  const pile = page.locator('#stock');
  const p = await centerOf(pile);
  for (const name of ['resize', 'blur', 'visibilitychange']) {
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.move(p.x, p.y + 84, { steps: 4 });
    await expect(page.locator('[data-pull-card]')).toBeVisible();
    await page.evaluate(
      (type) => (type === 'visibilitychange' ? document : window).dispatchEvent(new Event(type)),
      name,
    );
    await expect(page.locator('[data-pull-card]')).toHaveCount(0);
    await page.mouse.up();
    expect(await lastMoves(page)).toEqual([]);
  }
  await pile.tap();
  expect((await lastMoves(page)).filter((m) => m[0] === 'draw')).toEqual([['draw']]);
});

test('horizontal scrolling on a long hand never stages a swept pair or plays a card', async ({
  page,
  browserName,
}) => {
  await loadLongHand(page);
  const before = await lastMoves(page);
  const rail = page.locator('#scrollHand');
  const hand = page.locator('[data-hand-id]');
  await expect(hand).toHaveCount(13);
  await expect
    .poll(() => rail.evaluate((el) => el.scrollWidth - el.clientWidth))
    .toBeGreaterThan(80);
  const point = await centerOf(rail);
  await rail.evaluate((el) => {
    el.scrollLeft = 0;
  });
  if (browserName === 'chromium')
    await dragAcross(page, { ...point, x: point.x + 82 }, { ...point, x: point.x - 96 }, 16);
  else {
    // Playwright's mobile WebKit has no touch-stream or wheel API.
    await rail.evaluate((el) => el.scrollBy({ left: 160, behavior: 'smooth' }));
  }
  await expect.poll(() => rail.evaluate((el) => el.scrollLeft)).toBeGreaterThan(25);
  await expect(page.locator('[data-drag-preview], [data-hand-id][aria-pressed=true]')).toHaveCount(
    0,
  );
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await lastMoves(page)).toEqual(before);
  await hand.last().tap();
  await expect(hand.last()).toHaveAttribute('aria-pressed', 'true');
  expect(await lastMoves(page)).toEqual(before);
});

for (const table of [false, true]) {
  test(
    'swipe to read cards from the active catalog filter on the ' + (table ? 'table' : 'lobby'),
    async ({ page, browserName }) => {
      const { CODEX_GROUPS: groups } = require('../../shared/card-meta.js');
      const rules = require('../../dist/engine.js');
      const group = groups.at(-1);
      if (table) {
        await restore(page, 22);
        await revealTools(page);
        await page.locator('[data-tool=codex]').tap();
      } else {
        await page.goto('/');
        await page.locator('#lobbyCodex').tap();
      }
      const list = page.locator(table ? '#tableDropdown' : '[data-lobby-page=codex]');
      await list.getByRole('button', { name: new RegExp('^' + group.label) }).tap();
      const name = (i: number) => rules.name(group.types[i]);
      await list.getByRole('button', { name: name(0), exact: true }).tap();
      const info = table
        ? list.locator('div[tabindex="0"]:visible').last()
        : list.getByRole('region', { name: '卡牌用法' });
      const title = list.getByRole('heading', { name: name(0), exact: true });
      await expect(title).toBeVisible();
      const from = await centerOf(info);
      if (browserName === 'chromium') {
        await dragAcross(page, from, { x: from.x - 88, y: from.y }, 6, true);
        await expect(title).toBeVisible();
      }
      await dragAcross(page, from, { x: from.x - 88, y: from.y });
      await expect(list.getByRole('heading', { name: name(1), exact: true })).toBeVisible();
      const p = await centerOf(info);
      await dragAcross(page, p, { x: p.x + 88, y: p.y });
      await expect(title).toBeVisible();
      await list.getByRole('button', { name: table ? '返回卡牌图鉴' : '收起用法' }).tap();
      await expect(list.locator('[data-catalog] [data-type]')).toHaveCount(group.types.length);
      await expect(page.locator('[role=dialog],[data-sheet]')).toHaveCount(0);
    },
  );
}

for (const reduced of [false, true]) {
  test(
    'pulling only the lifted blind pick takes it once, reduced = ' + reduced,
    async ({ page, browserName }) => {
      const game = sessions.create(2, 22);
      const pair = game.s.p[0].h.filter((c) => c.type === 'soda');
      expect(
        game.play(
          pair.map((c) => c.id),
          1,
        ),
      ).toBe(true);
      expect(game.advanceBots(true)).toBe(true);
      if (!reduced) await page.emulateMedia({ reducedMotion: 'no-preference' });
      await load(page, game);
      const row = page.locator('#pairSpread');
      const card = row.locator('[data-pair-slot="1"] > span');
      const other = row.locator('[data-pair-slot="3"] > span');
      await card.tap();
      await expect(row.locator('[aria-pressed=true]')).toHaveAttribute('data-pair-slot', '1');
      await expect(page.locator('#hintline')).toContainText('下拉');
      const start = await centerOf(card);
      const end = { x: start.x + 12, y: start.y + 86 };
      const wrong = await centerOf(other);
      await dragAcross(page, wrong, { ...wrong, y: wrong.y + 90 });
      await dragAcross(page, start, { ...start, y: start.y + 33 });
      if (browserName === 'chromium') await dragAcross(page, start, end, 6, true);
      await expect(row.locator('[data-type]')).toHaveCount(0);
      expect((await lastMoves(page)).filter((m) => m[0] === 'steal')).toEqual([]);
      await dragAcross(page, start, end);
      await expect(row).toHaveCount(0);
      expect((await lastMoves(page)).filter((m) => m[0] === 'steal')).toEqual([['steal', 1]]);
    },
  );
}

test('the waiting hand closes by button, felt or downward pull without playing', async ({
  page,
  browserName,
}) => {
  const room = await privateRoom(page, 3);
  const before = room.snapshot().state!.serial;
  const spread = page.getByRole('button', { name: '查看手牌' });
  const hand = page.getByRole('group', { name: '展开的手牌' });
  await spread.tap();
  await expect(page.locator('#spread')).toHaveCount(0);
  await page.getByRole('button', { name: '收起手牌' }).tap();
  await expect(hand).toHaveCount(0);
  await spread.tap();
  await page.locator('#tableChoices').tap({ position: { x: 5, y: 5 } });
  await expect(hand).toHaveCount(0);
  await spread.tap();
  const p = await centerOf(hand.getByRole('button').first());
  const to = { ...p, y: p.y + 98 };
  await dragAcross(page, p, { ...p, y: p.y + 30 });
  if (browserName === 'chromium') await dragAcross(page, p, to, 6, true);
  await expect(hand).toBeVisible();
  await dragAcross(page, p, to);
  await expect(hand).toHaveCount(0);
  await expect(page.locator('#hand [aria-pressed=true]')).toHaveCount(0);
  expect(room.snapshot().state!.serial).toBe(before);
});

test('dropping a gift requires the requesting seat, not a swipe across the felt', async ({
  page,
  browserName,
}) => {
  const game = await restore(page, 19, 'dbb', 3);
  const source = game.s.pending!.source;
  const hand = page.locator('#hand [data-hand-id]').first();
  const box = (await hand.boundingBox())!;
  const p = { x: box.x + 15, y: box.y + 36 };
  const gift = Number(await hand.getAttribute('data-hand-id'));
  const recipient = await centerOf(page.locator('#seat-' + source));
  const other = await centerOf(page.locator('#seat-' + (source === 1 ? 2 : 1)));
  const before = await lastMoves(page);
  await dragAcross(page, p, other);
  await dragAcross(page, p, { x: 190, y: 370 });
  if (browserName === 'chromium') await dragAcross(page, p, recipient, 6, true);
  expect(await lastMoves(page)).toEqual(before);
  await expect(page.locator('#hand [aria-pressed=true]')).toHaveCount(0);
  await dragAcross(page, p, recipient);
  await expect
    .poll(async () => (await lastMoves(page)).slice(before.length).filter((m) => m[0] === 'gift'))
    .toEqual([['gift', gift]]);
});
