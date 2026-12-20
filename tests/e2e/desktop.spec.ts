import { test, expect, restore } from './fixtures';

test.use({ hasTouch: false, isMobile: false, deviceScaleFactor: 1 });

for (const [width, height] of [
  [900, 600],
  [1024, 640],
  [1280, 720],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
]) {
  test(
    'mouse, readable text and eight-seat geometry at ' + width + '×' + height,
    async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto('/');
      await page.getByRole('button', { name: '8 人局', exact: true }).click();
      const textSize = (selector: string) =>
        page
          .locator(selector)
          .evaluateAll((elements) =>
            Math.min(...elements.map((el) => parseFloat(getComputedStyle(el).fontSize))),
          );
      await expect(page.locator('#lobbyRoster span span')).toHaveCount(8);
      expect(
        await textSize('#lobbyRoster span span, #lobby small, #lobbySeats button'),
      ).toBeGreaterThanOrEqual(14);
      expect(
        await page.locator('#lobbyStart').evaluate((el) => el.getBoundingClientRect().bottom),
      ).toBeLessThan(height);
      await page.locator('#lobbyCodex').click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      expect(await textSize('[data-paper] button, [data-paper] p')).toBeGreaterThanOrEqual(16);
      const crowded = await dialog.locator('[data-type]').evaluateAll((nodes) =>
        nodes
          .filter((card) => {
            const title = card.firstElementChild!;
            return title.scrollWidth > title.clientWidth + 1;
          })
          .map((el) => el.getAttribute('data-type')),
      );
      expect(crowded).toEqual([]);
      await page.keyboard.press('Escape');
      await page.locator('#lobbyStart').click();
      await expect(page.locator('#hintline')).toContainText('向上拖动');
      expect(await textSize('#hintline,#risk,#opponents strong')).toBeGreaterThanOrEqual(16);
      const card = page.locator('[data-hand-id]').first();
      await card.click();
      await expect(card).toHaveAttribute('aria-pressed', 'true');
      const problems = await page.evaluate(() => {
        const rect = (selector: string) =>
          document.querySelector(selector)!.getBoundingClientRect();
        const r = rect('#risk'),
          deck = rect('#stock'),
          rail = rect('#scrollHand'),
          chosen = rect('[aria-pressed="true"][data-hand-id] [data-type]');
        const nav = rect('nav[aria-label="牌桌设置"]');
        const issues: string[] = [];
        const overlaps = (a: DOMRect, b: DOMRect) =>
          a.top < b.bottom && b.top < a.bottom && a.left < b.right && b.left < a.right;
        for (const player of document.querySelectorAll('[data-seat]')) {
          const box = player.getBoundingClientRect();
          if (overlaps(box, r) || overlaps(box, nav) || overlaps(box, deck))
            issues.push(player.id + ' overlaps risk, deck or menu');
        }
        if (chosen.top < rail.top || chosen.bottom > rail.bottom)
          issues.push('raised card clipped');
        if (deck.bottom > rect('#commands').top) issues.push('deck overlaps actions');
        const inspector = document.querySelector('#cardInspector');
        if (
          inspector &&
          inspector.clientWidth &&
          overlaps(inspector.getBoundingClientRect(), rect('#seat-7'))
        )
          issues.push('inspector overlaps players');
        return issues;
      });
      expect(problems).toEqual([]);
      await page.locator('#menu').click();
      await expect(dialog.getByText('继续牌局')).toBeVisible();
      expect(await textSize('[data-sheet] button, [data-sheet] small')).toBeGreaterThanOrEqual(14);
      await dialog.getByText('继续牌局').click();
      await expect(card).toHaveAttribute('aria-pressed', 'true');
    },
  );
}

test('card titles respond to actual overlap after resizing a restored hand', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 850 });
  await restore(page, 1, 'dbdbdb');
  const cards = page.locator('#hand [data-type]');
  await expect(cards).toHaveCount(7);
  const vertical = () =>
    cards.evaluateAll(
      (nodes) =>
        nodes.filter((el) => getComputedStyle(el.firstElementChild!).writingMode === 'vertical-rl')
          .length,
    );
  expect(await vertical()).toBe(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(vertical).toBe(6);
  await page.setViewportSize({ width: 1366, height: 850 });
  await expect.poll(vertical).toBe(0);
  await expect(page.locator('#hand [data-type]')).toHaveCount(7);
});
