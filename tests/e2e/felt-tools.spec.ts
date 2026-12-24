import { test, expect, restore, revealTools } from './fixtures';

test.use({ reducedMotion: 'no-preference' });

test('mobile emotes and settings hide the piles and log on their first frame', async ({ page }) => {
  await restore(page, 42, '', 5);
  for (const size of [
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(size);
    for (const trigger of ['#faceBtn', '[data-tool=game]']) {
      if (trigger !== '#faceBtn') await revealTools(page);
      const first = await page.locator(trigger).evaluate(async (button) => {
        // Auto-retrying visibility checks miss a deck that disappears during the entrance.
        const visible = () =>
          ['#stock', '#risk', '#centerPlay', '.play-log'].filter(
            (selector) =>
              getComputedStyle(document.querySelector(selector)!).visibility === 'visible',
          );
        const before = visible();
        (button as HTMLButtonElement).click();
        await new Promise(requestAnimationFrame);
        return { before, open: !!document.querySelector('[data-felt-tool]'), behind: visible() };
      });
      expect(first.before).toHaveLength(4);
      expect(first.open).toBe(true);
      expect(first.behind, trigger).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(page.locator('[data-felt-tool]')).toHaveCount(0);
      await expect(page.locator('#stock')).toBeVisible();
      await expect(page.locator('.play-log')).toBeVisible();
    }
  }
});

test('opening emotes cancels a discard fade already in progress', async ({ page }) => {
  await restore(page, 0, 'dbdbb');
  const first = await page.getByRole('button', { name: /^展开弃牌堆/ }).evaluate(async (button) => {
    (button as HTMLButtonElement).click();
    await new Promise(requestAnimationFrame);
    const stock = document.querySelector('#stock')!;
    const log = document.querySelector('.play-log')!;
    const visibility = () => [stock, log].map((el) => getComputedStyle(el).visibility);
    const during = visibility();
    document.getElementById('faceBtn')!.click();
    await new Promise(requestAnimationFrame);
    return { during, behind: visibility() };
  });
  expect(first.during).toEqual(['visible', 'visible']);
  expect(first.behind).toEqual(['hidden', 'hidden']);
  await expect(page.locator('#faces')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#stock')).toBeVisible();
});
