import { test, expect } from './fixtures';

const { QUIPS } = require('../../shared/card-meta.js');

test.describe('lobby fan with a mouse', () => {
  test.use({
    viewport: { width: 1440, height: 900 },
    isMobile: false,
    hasTouch: false,
    deviceScaleFactor: 1,
    reducedMotion: 'no-preference',
  });

  test('the leftmost back lifts and returns without replacing the caption', async ({ page }) => {
    await page.goto('/');
    const back = page.getByRole('button', { name: '查看牌背' }).locator('img');
    const caption = page.locator('#lobby [aria-live]');
    const rest = (await back.boundingBox())!;
    const quote = await caption.innerText();
    await page.mouse.move(rest.x + rest.width * 0.3, rest.y + rest.height / 2);
    await expect.poll(async () => (await back.boundingBox())!.y).toBeLessThan(rest.y - 30);
    await expect(caption).toHaveText(quote);
    await page.mouse.move(1, 1);
    await expect.poll(() => back.boundingBox()).toEqual(rest);
  });

  test('side cards slide out from behind their neighbours without changing layers', async ({
    page,
  }) => {
    await page.goto('/');
    const cards = page.locator('#lobby [data-type]');
    await expect(cards).toHaveCount(4);
    const positions = () =>
      cards.evaluateAll((faces) =>
        faces.map((face) => {
          const r = face.getBoundingClientRect();
          const button = face.closest('button')!;
          return {
            x: Math.round(r.x + r.width / 2),
            y: Math.round(r.y + r.height / 2),
            z: getComputedStyle(button).zIndex,
            type: face.getAttribute('data-type')!,
          };
        }),
      );
    const rest = await positions();
    const [left, center, right, outer] = rest;
    // The pointer stays on the original lower edge, below the lifted face.
    await page.mouse.move(outer.x + 12, outer.y + 88);
    const frames = await cards.evaluateAll(async (faces) => {
      const samples = [];
      const start = performance.now();
      do {
        await new Promise(requestAnimationFrame);
        const r = faces.at(-1)!.getBoundingClientRect();
        samples.push({
          x: r.x + r.width / 2,
          y: r.y + r.height / 2,
          layers: faces.map((el) => getComputedStyle(el.closest('button')!).zIndex),
        });
      } while (performance.now() - start < 550);
      return samples;
    });
    expect(new Set(frames.map((f) => f.layers.join()))).toEqual(
      new Set([rest.map((p) => p.z).join()]),
    );
    expect(frames.at(-1)!.x).toBeGreaterThan(outer.x + 20);
    expect(frames.at(-1)!.y).toBeLessThan(outer.y - 30);
    expect((await positions())[2].x).toBeLessThan(right.x - 20);
    await expect(page.locator('#lobby [aria-live]')).toContainText(QUIPS[outer.type]);

    // Interrupt the return by crossing the other cards.
    await page.mouse.move(center.x, center.y);
    await page.mouse.move(left.x - 15, left.y);
    await expect.poll(async () => (await positions())[1].x).toBeGreaterThan(center.x + 15);
    await expect(page.locator('#lobby [aria-live]')).toContainText(QUIPS[left.type]);
    await page.mouse.move(1, 1);
    await expect.poll(positions).toEqual(rest);
  });
});

test('a touch still changes the fan caption with reduced motion', async ({ page }) => {
  await page.goto('/');
  const card = page.locator('#lobby [data-type]').first();
  const before = (await card.boundingBox())!;
  await page.touchscreen.tap(before.x + before.width / 3, before.y + before.height / 2);
  const type = (await card.getAttribute('data-type'))!;
  await expect(page.locator('#lobby [aria-live]')).toContainText(QUIPS[type]);
  expect(await card.boundingBox()).toEqual(before);
});
