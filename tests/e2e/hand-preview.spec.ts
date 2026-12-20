import type { Page } from '@playwright/test';
import { test, expect, restore } from './fixtures';

test.use({
  viewport: { width: 1440, height: 900 },
  isMobile: false,
  hasTouch: false,
  deviceScaleFactor: 1,
  reducedMotion: 'no-preference',
});

function positions(page: Page) {
  return page.locator('#hand [data-hand-id]').evaluateAll((buttons) =>
    buttons.map((button) => {
      const slot = button.getBoundingClientRect();
      const face = button.querySelector('[data-type]')!.getBoundingClientRect();
      return {
        slot: [slot.x, slot.y, slot.width, slot.height],
        layer: getComputedStyle(button).zIndex,
        x: Math.round(face.x + face.width / 2),
        y: Math.round(face.y + face.height / 2),
      };
    }),
  );
}

test('hover lifts only the face and preserves the selected card and hand layers', async ({
  page,
}) => {
  await restore(page, 22);
  const hand = page.locator('#hand [data-hand-id]');
  const rest = await positions(page);
  const last = rest.at(-1)!;
  // Stay just inside the original bottom edge as the card moves away.
  const bottom = last.slot[1] + last.slot[3] - 2;
  await page.mouse.move(last.x, bottom);
  await expect.poll(async () => (await positions(page)).at(-1)!.y).toBeLessThan(last.y - 10);
  const lifted = await positions(page);
  expect(lifted.map((p) => p.slot)).toEqual(rest.map((p) => p.slot));
  expect(lifted.map((p) => p.layer)).toEqual(rest.map((p) => p.layer));
  expect(lifted[2].x).toBeLessThan(rest[2].x);
  await page.mouse.click(last.x, bottom);
  await expect(hand.last()).toHaveAttribute('aria-pressed', 'true');

  await page.mouse.move(rest[0].x, rest[0].y, { steps: 8 });
  await page.mouse.move(rest[2].x, rest[2].y, { steps: 5 });
  await expect.poll(async () => (await positions(page))[2].y).toBeLessThan(rest[2].y - 6);
  expect((await positions(page)).map((p) => p.layer)).toEqual(rest.map((p) => p.layer));
  await expect(hand.last()).toHaveAttribute('aria-pressed', 'true');
  await hand.last().click();
  await page.mouse.move(1, 1);
  await expect.poll(() => positions(page)).toEqual(rest);
});

test('a crowded hand opens a gap without moving the rail or swapping layers', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await restore(page, 17, 'dbdbdbbbdbdbdbdbdb');
  const rest = await positions(page);
  const rail = page.locator('#scrollHand');
  const bounds = () => rail.evaluate((el) => [el.scrollLeft, el.scrollWidth]);
  const before = await bounds();
  const gap = rest[2].x - rest[1].x;
  expect(gap).toBeLessThan(rest[1].slot[2]);
  await page.mouse.move(rest[1].slot[0] + 16, rest[1].y);
  await expect
    .poll(async () => {
      const faces = await positions(page);
      return faces[2].x - faces[1].x;
    })
    .toBeGreaterThan(gap + 20);
  const spread = await positions(page);
  expect(spread.map((p) => p.layer)).toEqual(rest.map((p) => p.layer));
  expect(spread[0].x).toBe(rest[0].x);
  expect(spread.at(-1)!.x).toBe(rest.at(-1)!.x);
  expect(await bounds()).toEqual(before);
  await page.mouse.move(1, 1);
  await expect.poll(() => positions(page)).toEqual(rest);
});
