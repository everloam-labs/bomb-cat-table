import type { Page } from '@playwright/test';
import { expect, lastMoves, restore, tapCard, test } from './fixtures';
import { privateRoom } from './private-room';

test.use({ reducedMotion: 'no-preference' });

async function shuffle(page: Page, seed = 11, steps = '') {
  const game = await restore(page, seed, steps);
  await tapCard(page, 'shuffle');
  await page.locator('#play').tap();
  // Wait for the veto window to resolve even when no animation is expected.
  await expect
    .poll(async () => (await lastMoves(page)).slice(-2).map(([move]) => move))
    .toEqual(['play', 'advanceBots']);
  return game.s.deck.length;
}

test('a phone tap draws through the face-down shuffle and immediately clears it', async ({
  page,
}) => {
  await shuffle(page);
  const covered = page.locator('body:has([data-covers-stock]) #stock');
  await expect(covered).toHaveCSS('opacity', '0');
  const cards = page.locator('[data-effect=shuffle] [data-flight=shuffle]');
  const faceDown = await cards.evaluateAll((packets) => {
    const back = document.querySelector<HTMLImageElement>('#stock img')!.src;
    return (
      packets.length > 1 &&
      packets.every((packet) => {
        const images = Array.from(packet.querySelectorAll('img'));
        return (
          images.length &&
          images.every((img) => img.src === back) &&
          !packet.querySelector('[data-type]')
        );
      })
    );
  });
  expect(faceDown).toBe(true);
  await covered.tap();
  expect(await page.locator('[data-effect=shuffle]').count()).toBe(0);
  expect((await lastMoves(page)).filter(([move]) => move === 'draw')).toHaveLength(1);
});

test('the bridge springs down from the bottom while the top is still bowed', async ({ page }) => {
  await shuffle(page);
  await page.waitForFunction(() => {
    const backs = document.querySelectorAll('[data-flight=shuffle]');
    if (backs.length < 2) return false;
    // Measure across the printed surface, excluding the flat bounds of its container.
    const rise = (card: Element) => {
      const paper = Array.from(card.children, (strip) => strip.getBoundingClientRect());
      const middle = paper[Math.floor(paper.length / 2)];
      return Math.min(paper[0].top, paper.at(-1)!.top) - middle.top;
    };
    const width = document.getElementById('stock')!.offsetWidth;
    return rise(backs[backs.length - 1]) > width * 0.17 && Math.abs(rise(backs[0])) < width * 0.05;
  });
  await expect(page.locator('[data-effect=shuffle]')).toHaveCount(0);
  await expect(page.locator('#stock')).toHaveCSS('opacity', '1');
});

test('a repeated room snapshot keeps the same shuffle until the host draws', async ({ page }) => {
  const guest = await privateRoom(page, 0);
  await guest.resolveAction('shuffle');
  const first = await page
    .locator('[data-flight=shuffle]')
    .first()
    .evaluateHandle((card) => card);
  guest.broadcast();
  const preserved = await first.evaluate(async (card) => {
    await new Promise(requestAnimationFrame);
    return card.isConnected;
  });
  expect(preserved).toBe(true);
  guest.draw();
  await expect(page.locator('#draw')).toBeEnabled();
  expect(await page.locator('[data-effect=shuffle]').count()).toBe(0);
});

for (const [remaining, seed, steps] of [
  [1, 572, 'dbdbdbdbbbdbdbdibbdbbbbdbdbdb'],
  [2, 28, 'dbdbdbdbbbdbdbdbbdibbdbbbbdbdbbb'],
  [3, 328, 'dbdbdbdbbbdbdbdbdibbbbbbdbdbbbb'],
] as const) {
  test(`a shuffle with ${remaining} remaining never invents extra cards`, async ({ page }) => {
    expect(await shuffle(page, seed, steps)).toBe(remaining);
    expect(await page.locator('[data-flight=shuffle]').count()).toBe(
      remaining === 1 ? 0 : remaining,
    );
    await expect(page.locator('[data-covers-stock]')).toHaveCount(0);
    await expect(page.locator('#stock')).toBeEnabled();
  });
}

test('reduced motion resolves a full shuffle without covering the stock', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await shuffle(page);
  expect(
    await page.locator('[data-effect=shuffle], [data-flight=shuffle], [data-covers-stock]').count(),
  ).toBe(0);
  await expect(page.locator('#stock')).toBeEnabled();
});

test('a mobile picker hides an ongoing shuffle without interrupting it', async ({ page }) => {
  await shuffle(page);
  const packets = page.locator('[data-flight=shuffle]');
  await expect(packets.first()).toBeVisible();
  await page.locator('#faceBtn').tap();
  await expect(page.locator('#faces')).toBeVisible();
  await expect(packets.first()).toHaveCSS('visibility', 'hidden');
  await expect(packets).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('#stock')).toBeVisible();
  await expect(page.locator('#draw')).toBeEnabled();
});
