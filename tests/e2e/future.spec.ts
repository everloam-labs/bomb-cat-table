import type { Page } from '@playwright/test';
import { test, expect, restore, sessions, load, handCard, lastMoves } from './fixtures';

test.use({
  viewport: { width: 1141, height: 829 },
  hasTouch: false,
  isMobile: false,
  deviceScaleFactor: 1,
});

const faces = (page: Page) =>
  page
    .locator('#topCards [data-type]')
    .evaluateAll((cards) => cards.map((el) => el.getAttribute('data-type')));

async function arrange(page: Page, seed: number, remaining?: number) {
  const game = sessions.create(2, seed);
  for (let i = 0; remaining && i < 60; i++) {
    if (game.humanAction() && game.s.phase === 'turn' && game.s.deck.length === remaining) break;
    if (!game.humanAction()) expect(game.advanceBots()).toBe(true);
    else if (game.s.phase === 'defuse') expect(game.insert(game.s.deck.length)).toBe(true);
    else expect(game.draw()).toBe(true);
  }
  expect(game.play([game.s.p[0].h.find((c) => c.type === 'alter')!.id])).toBe(true);
  expect(game.advanceBots()).toBe(true);
  const top = game.s.pending!.top!;
  await load(page, game);
  await expect(page.locator('#stage #topCards [data-type]')).toHaveCount(remaining ?? 3);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  return top;
}

test('peek lifts backs from the stock and turns faces over from left to right', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const game = await restore(page, 2841);
  await handCard(page, 'future').click();
  const frames = await page.evaluate(async () => {
    document.getElementById('play')!.click();
    const frames = [];
    const start = performance.now();
    while (performance.now() - start < 4500) {
      await new Promise(requestAnimationFrame);
      const row = document.querySelector('#stage #topCards');
      if (!row) continue;
      const center = (el: Element) => {
        const box = el.getBoundingClientRect();
        return box.x + box.width / 2;
      };
      const stock = center(document.getElementById('stock')!);
      const backs = Array.from(row.querySelectorAll('img[src="/art/back.svg"]'), center);
      const count = row.querySelectorAll('[data-type]').length;
      frames.push({ stock, backs, count });
      if (count === 3) break;
    }
    return frames;
  });
  expect(
    frames.some(
      ({ stock, backs }) => backs.length === 3 && backs.every((x) => Math.abs(x - stock) < 35),
    ),
  ).toBe(true);
  expect(frames.some(({ stock, backs }) => backs.some((x) => x > stock + 60))).toBe(true);
  expect([...new Set(frames.map((frame) => frame.count))]).toEqual([0, 1, 2, 3]);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('#topCards button')).toHaveCount(0);
  const top = game.s.deck.slice(0, 3);
  expect(await faces(page)).toEqual(top.map((c) => c!.type));
  await page.keyboard.press('Escape');
  await expect(page.locator('#topCards')).toHaveCount(0);
  await page.locator('#hintline button').click();
  await expect(page.locator('#stage #topCards')).toBeVisible();
  await page.setViewportSize({ width: 900, height: 600 });
  await expect(page.locator('#topCards [data-type]')).toHaveCount(3);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const card = handCard(page, 'nope');
  await card.click();
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#topCards')).toHaveCount(0);
  expect((await lastMoves(page)).map((m) => m[0])).toEqual(['play', 'advanceBots']);
});

test('swaps stay local through menus and resizing, then the left card is drawn first', async ({
  page,
}) => {
  const [a, b, c] = await arrange(page, 3);
  const cards = page.locator('#stage #topCards button');
  await expect(page.locator('#stock')).toBeDisabled();
  await expect(page.locator('#topCards img[src="/art/back.svg"]')).toHaveCount(0);
  await cards.first().click();
  await expect(cards.first()).toHaveAttribute('aria-pressed', 'true');
  await cards.last().click();
  await expect.poll(() => faces(page)).toEqual([c.type, b.type, a.type]);
  await page.getByRole('button', { name: '声音设置' }).click();
  await page.locator('#bgm').press('ArrowLeft');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-table-dropdown]')).toHaveCount(0);
  expect(await faces(page)).toEqual([c.type, b.type, a.type]);
  await page.setViewportSize({ width: 390, height: 844 });
  const dialog = page.getByRole('dialog');
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('#stage #topCards')).toHaveAccessibleName('重排牌顶');
  expect(await faces(page)).toEqual([c.type, b.type, a.type]);
  await expect(page.getByRole('button', { name: /左移|右移/ })).toHaveCount(0);
  await cards.first().click();
  await cards.nth(1).click();
  await page.setViewportSize({ width: 1366, height: 768 });
  await expect(dialog).toHaveCount(0);
  expect(await faces(page)).toEqual([b.type, c.type, a.type]);
  await cards.last().press('ArrowLeft');
  await expect.poll(() => faces(page)).toEqual([b.type, a.type, c.type]);
  expect((await lastMoves(page)).filter((m) => m[0] === 'alter')).toEqual([]);
  await page.getByText('确认顺序').click();
  expect((await lastMoves(page)).at(-1)).toEqual(['alter', [b.id, a.id, c.id]]);
  await expect(page.locator('#topCards')).toHaveCount(0);
  await page.reload();
  await page.locator('#hintline button').click();
  await expect(page.locator('#stage #topCards')).toBeVisible();
  expect(await faces(page)).toEqual([b.type, a.type, c.type]);
  await page.locator('#stock').click();
  await expect(page.locator('#hand-' + b.id)).toBeVisible();
  await expect(page.locator('#topCards')).toHaveCount(0);
});

for (const fast of [false, true]) {
  test(
    fast
      ? 'a fast release across two slots preserves the identity of duplicate cards'
      : 'dragging one of two identical cards preserves its identity and does not also select it',
    async ({ page }) => {
      if (!fast) await page.emulateMedia({ reducedMotion: 'no-preference' });
      const [a, b, c] = await arrange(page, 44);
      expect(b.type).toBe(c.type);
      const cards = page.locator('#stage #topCards button');
      const start = (await cards.last().boundingBox())!;
      const end = (await cards.first().boundingBox())!;
      const y = start.y + start.height / 2;
      await page.mouse.move(start.x + start.width / 2, y);
      await page.mouse.down();
      if (fast) {
        await page.mouse.move(start.x - 8, y);
        await expect(cards.last()).toBeVisible();
      }
      await page.mouse.move(end.x + end.width / 2, y, { steps: fast ? 1 : 25 });
      await page.mouse.up();
      await expect.poll(() => faces(page)).toEqual([c.type, a.type, b.type]);
      await expect(page.locator('#topCards [aria-pressed=true]')).toHaveCount(0);
      await page.getByText('确认顺序').click();
      expect((await lastMoves(page)).at(-1)).toEqual(['alter', [c.id, a.id, b.id]]);
    },
  );
}

for (const [seed, count] of [
  [1, 2],
  [2, 1],
]) {
  test('the last ' + count + ' card(s) can still be confirmed', async ({ page }) => {
    const top = await arrange(page, seed, count);
    await page.keyboard.press('Escape');
    await expect(page.locator('#topCards')).toHaveCount(0);
    await page.getByRole('button', { name: '重排牌顶' }).click();
    await expect(page.locator('#stage #topCards [data-type]')).toHaveCount(count);
    if (count === 1) await expect(page.locator('#topCards button')).toBeDisabled();
    await page.getByText('确认顺序').click();
    expect((await lastMoves(page)).at(-1)).toEqual(['alter', top.map((c) => c.id)]);
  });
}
