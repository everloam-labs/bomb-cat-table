import { expect, lastMoves, load, sessions, test } from './fixtures';
import type { Page } from '@playwright/test';

// Six turns of public moves produce 18 distinct choices including duplicates.
async function openDiscards(page: Page) {
  const game = sessions.create(6, 90);
  for (let i = 0; i < 6; i++) {
    expect(game.draw()).toBe(true);
    while (!game.humanAction()) expect(game.advanceBots()).toBe(true);
  }
  expect(game.play([7, 51, 55, 13, 30])).toBe(true);
  expect(game.advanceBots()).toBe(true);
  await load(page, game);
  const options = game.reclaimOptions();
  const ids = [...new Set(options.map((c) => c.type))].map(
    (type) => options.find((c) => c.type === type)!.id,
  );
  const row = page.getByRole('group', { name: '弃牌堆选一张' });
  const cards = row.getByRole('button');
  await expect(cards).toHaveCount(ids.length);
  return { row, cards, ids, options, confirm: page.getByRole('button', { name: '确认取回' }) };
}

test('a swipe browses, a hold scrubs both ways and only confirmation takes one copy', async ({
  page,
}) => {
  const { row, cards, ids, confirm } = await openDiscards(page);
  await expect(row).toHaveCSS('touch-action', 'pan-x');
  const box = (await row.boundingBox())!;
  const y = box.y + box.height * 0.6;
  const center = box.x + box.width / 2;
  await page.mouse.move(center, y);
  await page.mouse.down();
  await page.mouse.move(center - 100, y, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => row.evaluate((el) => el.scrollLeft)).toBeGreaterThan(80);
  await expect(confirm).toBeDisabled();
  await row.evaluate((el) => (el.scrollLeft = 0));
  const start = (await cards.first().boundingBox())!;
  const x = start.x + start.width / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await expect(cards.first()).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.move(center, y);
  await expect(cards.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect(cards.nth(1)).toContainText('共 2 张');
  await page.mouse.move(x, y);
  await expect(cards.first()).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.move(box.x + box.width - 5, y);
  await expect.poll(() => row.evaluate((el) => el.scrollLeft)).toBeGreaterThan(140);
  await page.mouse.up();
  const selected = row.locator('[aria-pressed=true]');
  await expect(selected).toHaveCount(1);
  const id = Number(await selected.getAttribute('data-reclaim-id'));
  expect(ids.indexOf(id)).toBeGreaterThan(2);
  expect((await lastMoves(page)).at(-1)).toEqual(['advanceBots']);
  await cards.nth(1).tap();
  await expect(cards.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await confirm.tap();
  expect((await lastMoves(page)).at(-1)).toEqual(['reclaim', ids[1]]);
  await expect(page.locator('#hand-' + ids[1])).toBeVisible();
  await expect(page.locator('[data-flight]')).toHaveCount(0);
});

test('all titles remain readable on a compact fan and the picked face is lifted', async ({
  page,
}) => {
  await page.setViewportSize({ width: 900, height: 600 });
  const { row, cards, ids, options, confirm } = await openDiscards(page);
  expect(ids.length).toBeGreaterThan(15);
  await expect(confirm).toBeDisabled();
  await expect(row.getByRole('button', { name: '下一组牌' })).toHaveCount(0);
  const face = cards.nth(5).locator('[data-type]');
  const before = (await face.boundingBox())!;
  await expect(face.locator('span').first()).toHaveCSS('writing-mode', 'vertical-rl');
  await cards.nth(5).click();
  const picked = (await face.boundingBox())!;
  expect(picked.y).toBeLessThan(before.y - before.height * 0.15);
  const type = await face.getAttribute('data-type');
  await expect(cards.nth(5)).toContainText(
    '共 ' + options.filter((c) => c.type === type).length + ' 张',
  );
  const visible = () =>
    row.locator('[data-type] > span:first-child').evaluateAll((labels) =>
      labels.map((label) => {
        const r = label.getBoundingClientRect();
        const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return hit?.closest('button') === label.closest('button');
      }),
    );
  expect(await visible()).toEqual(ids.map(() => true));
  await cards.nth(5).press('ArrowRight');
  await expect(cards.nth(6)).toHaveAttribute('aria-pressed', 'true');
  await page.setViewportSize({ width: 900, height: 900 });
  await expect.poll(visible).toEqual(ids.map(() => true));
  await page.setViewportSize({ width: 1280, height: 860 });
  await expect(row).toBeInViewport({ ratio: 1 });
  expect(await visible()).toEqual(ids.map(() => true));
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(cards.nth(6)).toBeInViewport({ ratio: 0.98 });
  await confirm.tap();
  expect((await lastMoves(page)).at(-1)).toEqual(['reclaim', ids[6]]);
});

test('the rightmost face returns first and the chosen card flies separately', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const { row, cards, ids, confirm } = await openDiscards(page);
  await cards.nth(5).click();
  await expect(row.locator('[aria-pressed=true]')).toHaveCount(1);
  const types = await row
    .locator('[aria-pressed=false] [data-type]')
    .evaluateAll((faces) => faces.map((f) => f.getAttribute('data-type')));
  const evidence = await confirm.evaluate(async (button) => {
    (button as HTMLButtonElement).click();
    const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    await frame();
    const rest = Array.from(document.querySelectorAll<HTMLElement>('[data-flight=gather]'));
    const positions = () => rest.map((el) => el.getBoundingClientRect().x);
    const start = positions();
    const faces = rest.map((el) => el.querySelector('[data-type]')?.getAttribute('data-type'));
    const taken = document
      .querySelector('[data-flight=reclaim] [data-type]')
      ?.getAttribute('data-type');
    const time = performance.now();
    while (performance.now() - time < 135) await frame();
    return { start, mid: positions(), faces, taken };
  });
  expect(evidence.faces).toEqual(types);
  expect(evidence.taken).toBeTruthy();
  expect(evidence.faces).not.toContain(evidence.taken);
  expect(evidence.mid[0]).toBeCloseTo(evidence.start[0], 0);
  expect(Math.abs(evidence.mid.at(-1)! - evidence.start.at(-1)!)).toBeGreaterThan(5);
  await expect(page.locator('[data-flight]')).toHaveCount(0);
  await expect(page.locator('#hand-' + ids[5])).toBeVisible();
  await expect(page.locator('#draw')).toBeEnabled();
});
