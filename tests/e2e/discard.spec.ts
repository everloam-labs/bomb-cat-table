import type { Page } from '@playwright/test';
import { expect, handCard, lastMoves, load, restore, sessions, test } from './fixtures';
import { privateRoom } from './private-room';

const pile = (page: Page) => page.getByRole('button', { name: /^展开弃牌堆/ });
const fan = (page: Page) => page.locator('[data-discard-spread]');
const rowOf = (page: Page) => fan(page).locator('[data-discard-rows]');
const faces = (page: Page) => fan(page).locator('[data-type]');
const types = (page: Page) =>
  faces(page).evaluateAll((cards) => cards.map((c) => c.getAttribute('data-type')));

test('the empty play area cannot open a discard fan', async ({ page }) => {
  await restore(page, 0);
  await page.locator('#centerPlay').tap();
  await expect(pile(page)).toHaveCount(0);
  await expect(fan(page)).toHaveCount(0);
});

test('a single defuse excludes the bomb returned to stock', async ({ page }) => {
  await restore(page, 0, 'dbdbb');
  await pile(page).tap();
  expect(await types(page)).toEqual(['defuse']);
  await fan(page).tap();
  await expect(fan(page)).toHaveCount(0);
  await expect(page.locator('#stock')).toBeEnabled();
});

test('tapping twice in place preserves the hand, turn and public pile, including duplicates', async ({
  page,
}) => {
  const game = await restore(page, 5, 'dbbbbbbdbbbbbbdbbbdbbbbbbbbb', 4);
  const order = game.s.discard.map((c) => c.type);
  expect(new Set(order).size).toBeLessThan(order.length);
  const before = await lastMoves(page);
  const selected = handCard(page, 'skip');
  await selected.tap({ position: { x: 12, y: 38 } });
  await expect(selected).toHaveAttribute('aria-pressed', 'true');
  const box = (await pile(page).boundingBox())!;
  const tap = () => page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await tap();
  await expect(fan(page)).toHaveAccessibleName('收起弃牌堆，共 ' + order.length + ' 张');
  await expect(page.locator('#tableDropdown, [data-reclaim], [role=dialog]')).toHaveCount(0);
  expect(await types(page)).toEqual(order);
  await tap();
  await expect(fan(page)).toHaveCount(0);
  await expect(pile(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(pile(page).locator('[data-type]').last()).toHaveAttribute(
    'data-type',
    order.at(-1)!,
  );
  await expect(selected).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#play')).toBeEnabled();
  expect(await lastMoves(page)).toEqual(before);
});

async function pauseBeforeBots(page: Page) {
  const now = Date.now();
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 1000);
}

test('a required action takes over the felt without waiting for a tap', async ({ page }) => {
  await pauseBeforeBots(page);
  const game = sessions.create(2, 3);
  expect(game.play([game.s.p[0].h.find((card) => card.type === 'alter')!.id])).toBe(true);
  await load(page, game);
  await pile(page).tap();
  await expect(fan(page)).toBeVisible();
  await page.clock.runFor(1000);
  await expect(fan(page)).toHaveCount(0);
  await expect(page.locator('#stage #topCards')).toHaveAccessibleName('重排牌顶');
  await expect(page.locator('[role=dialog], [data-sheet]')).toHaveCount(0);
});

test('the fan follows a bot taking only one copy while open', async ({ page }) => {
  await pauseBeforeBots(page);
  const game = await restore(page, 3, 'dbbdbbbbdbbbbdbbbbbdbbbbbbbdbbbddibbbbbdbb', 3);
  expect(game.s.phase).toBe('reclaim');
  const order = () => game.s.discard.map((c) => c.type);
  await pile(page).tap();
  expect(await types(page)).toEqual(order());
  expect(game.advanceBots()).toBe(true);
  expect(game.s.event.mode).toBe('reclaim');
  await page.clock.runFor(240);
  await expect.poll(() => types(page)).toEqual(order());
  await page.goBack();
  await expect(fan(page)).toHaveCount(0);
  await expect(pile(page).locator('[data-type]').last()).toHaveAttribute(
    'data-type',
    order().at(-1)!,
  );
  await pile(page).tap();
  expect(await types(page)).toEqual(order());
});

test('rotated room updates only expose public discards while reading', async ({ page }) => {
  const room = await privateRoom(page, 488, 1);
  room.draw();
  room.hide(room.snapshot().state!.deck.length);
  room.draw(1);
  room.draw(2);
  await pile(page).tap();
  for (const type of ['future', 'swap_tb']) {
    await room.resolveAction(type);
    await expect.poll(() => types(page)).toEqual(room.snapshot().state!.discard.map((c) => c.type));
    room.broadcast();
    await expect(fan(page)).toHaveCount(1);
  }
  await fan(page).locator('[data-type]').last().tap();
  await expect(fan(page)).toHaveCount(0);
  await expect(pile(page).locator('[data-type]').last()).toHaveAttribute('data-type', 'swap_tb');
});

test('read older discards with the keyboard and retain focus after resizing', async ({ page }) => {
  await restore(page, 3, 'dbbdbbbbdbbbbdbbbbbdbbbbbbbdbbbddibbbbbdbbbb', 3);
  const row = rowOf(page);
  const cards = faces(page);
  await pile(page).focus();
  await page.keyboard.press('Enter');
  await expect(fan(page)).toBeFocused();
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(row).toHaveAttribute('data-overflow', 'true');
  await expect(cards.last()).toBeInViewport({ ratio: 0.99 });
  const offset = () => row.evaluate((node) => node.scrollLeft);
  const end = await offset();
  await page.keyboard.press('ArrowLeft');
  await expect.poll(offset).toBeLessThan(end);
  await page.keyboard.press('ArrowRight');
  await expect.poll(offset).toBeCloseTo(end, 0);
  await page.keyboard.press('Home');
  await expect(cards.first()).toBeInViewport({ ratio: 0.99 });
  await page.setViewportSize({ width: 1280, height: 860 });
  await expect(cards.first()).toBeInViewport({ ratio: 0.99 });
  await page.keyboard.press('End');
  await expect(cards.last()).toBeInViewport({ ratio: 0.99 });
  await page.keyboard.press('Escape');
  await expect(fan(page)).toHaveCount(0);
  await expect(pile(page)).toBeFocused();
});

test('a triple gathers before fanning face up and returns to its original poses', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await restore(page, 314, 'dbb', 3);
  const before = await lastMoves(page);
  const poses = () =>
    pile(page)
      .locator('[data-type]')
      .evaluateAll((cards) => cards.map((card) => card.getBoundingClientRect().x));
  const original = await poses();
  const sample = await pile(page).evaluate(async (button) => {
    (button as HTMLButtonElement).click();
    const spans: number[] = [];
    const start = performance.now();
    do {
      await new Promise(requestAnimationFrame);
      const cards = Array.from(document.querySelectorAll('[data-discard-spread] [data-type]'));
      if (!cards.length) continue;
      const xs = cards.map((card) => {
        const r = card.getBoundingClientRect();
        return r.left + r.width / 2;
      });
      spans.push(Math.max(...xs) - Math.min(...xs));
    } while (performance.now() - start < 800);
    return spans;
  });
  expect(Math.min(...sample)).toBeLessThan(4);
  expect(sample.at(-1)).toBeGreaterThan(180);
  await expect(fan(page).locator('img[src="/art/back.svg"]')).toHaveCount(0);
  await fan(page).click();
  await expect(fan(page)).toHaveCount(0);
  expect(await poses()).toEqual(original);
  expect(await lastMoves(page)).toEqual(before);
  await pile(page).click();
  await fan(page).click();
  await expect(fan(page)).toHaveCount(0);
  await page.getByRole('button', { name: '放行' }).click();
  await expect(pile(page)).toBeVisible();
});

const denseMoves =
  'dbbbbbdbbbbbdbbbbbbbbdbbbbbbbbbdbbbbbbbbbbbbbbbbbdbbbbbbbbbbbbdbbbbbbbbbbbbbbbdibbbbbbbbbbbbbb';

test('43 public discards stay on one readable arc with the newest visible', async ({ page }) => {
  const game = await restore(page, 90, denseMoves, 6);
  const order = game.s.discard.map((card) => card.type);
  await pile(page).click();
  await expect(fan(page)).toHaveAccessibleName('收起弃牌堆，共 43 张');
  const row = rowOf(page);
  for (const [width, height] of [
    [1440, 900],
    [900, 600],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(row.locator('[data-type]').first()).not.toBeInViewport();
    await expect(row.locator('[data-type]').last()).toBeInViewport({ ratio: 0.99 });
    const layout = () =>
      row.evaluate((el) => {
        const rect = el.getBoundingClientRect();
        const cards = Array.from(el.querySelectorAll<HTMLElement>('[data-type]'));
        const ys: number[] = [];
        let last = -Infinity;
        for (const card of cards) {
          const box = card.getBoundingClientRect();
          const x = box.left + box.width / 2;
          if (x <= last || box.top < rect.top - 1 || box.bottom > rect.bottom + 1) return false;
          last = x;
          if (x < rect.left || x > rect.right) continue;
          ys.push(box.top + box.height / 2);
          const title = card.firstElementChild!.getBoundingClientRect();
          const hit = document.elementFromPoint(
            (title.left + title.right) / 2,
            (title.top + title.bottom) / 2,
          );
          if (title.left >= rect.left && hit?.closest('[data-type]') !== card) return false;
        }
        return (
          el.scrollHeight === el.clientHeight &&
          el.scrollLeft > 0 &&
          Math.min(ys[0], ys.at(-1)!) - Math.min(...ys) > cards[0].offsetWidth * 0.18
        );
      });
    await expect.poll(layout).toBe(true);
    expect(await types(page)).toEqual(order);
  }
});

test('swiping or dragging never closes the row on release', async ({ page, browserName }) => {
  await restore(page, 90, denseMoves, 6);
  const before = await lastMoves(page);
  await pile(page).tap();
  const row = rowOf(page);
  const offset = () => row.evaluate((el) => el.scrollLeft);
  const end = await offset();
  const box = (await row.boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(55, y);
  await page.mouse.down();
  await page.mouse.move(295, y, { steps: 10 });
  await page.mouse.up();
  await expect.poll(offset).toBeLessThan(end - 200);
  await expect(row.locator('[data-type]').last()).not.toBeInViewport();
  if (browserName === 'chromium') {
    await page.keyboard.press('End');
    await expect.poll(offset).toBe(end);
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }],
      });
    await touch('touchStart', 55);
    for (let i = 1; i <= 12; i++) await touch('touchMove', 55 + i * 20);
    await touch('touchEnd', 295);
    await cdp.detach();
    await expect.poll(offset).toBeLessThan(end - 100);
  }
  await expect(fan(page)).toBeVisible();
  await fan(page).getByText('收起').tap();
  await expect(fan(page)).toHaveCount(0);
  expect(await lastMoves(page)).toEqual(before);
});

test('the visible arc sweeps left to right and can reverse mid-gather', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await pauseBeforeBots(page);
  await restore(page, 90, denseMoves, 6);
  const before = await lastMoves(page);
  const sample = () =>
    faces(page).evaluateAll((cards) =>
      cards.map((c) => Math.round(c.getBoundingClientRect().left)),
    );
  await pile(page).tap();
  await page.clock.runFor(630);
  const opening = await sample();
  await page.clock.runFor(600);
  const spread = await sample();
  await fan(page).click();
  await page.clock.runFor(340);
  const closing = await sample();
  const first = spread.findIndex((x) => x > 0);
  for (const frame of [opening, closing]) {
    expect(frame[first]).toBe(spread[first]);
    expect(frame.at(-1)).toBeGreaterThan(spread[first] + 100);
    expect(frame.at(-1)).toBeLessThan(spread.at(-1)! - 100);
  }
  await fan(page).tap();
  await page.clock.runFor(900);
  expect(await sample()).toEqual(spread);
  await page.keyboard.press('Escape');
  await page.clock.runFor(1200);
  await expect(fan(page)).toHaveCount(0);
  await expect(pile(page)).toBeVisible();
  expect(await lastMoves(page)).toEqual(before);
});
