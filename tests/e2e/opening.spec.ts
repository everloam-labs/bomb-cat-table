import { expect, test } from './fixtures';

test.use({ reducedMotion: 'no-preference' });

test('everyone gets a fan from the stock, only my hand flips at a full table', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '8 人局', exact: true }).tap();
  const frames = await page.locator('#lobbyStart').evaluate(async (start: HTMLButtonElement) => {
    start.click();
    const then = performance.now();
    const frames = [];
    do {
      await new Promise(requestAnimationFrame);
      const cards = Array.from(document.querySelectorAll('[data-opening] [data-flight]'));
      const centers = cards.map((card) => {
        const box = card.getBoundingClientRect();
        return box.left + box.width / 2;
      });
      if (
        document.querySelector('[data-flight=deal] [data-type], [data-flight=collect] [data-type]')
      )
        throw Error('A face was visible during the deal');
      frames.push({
        time: performance.now() - then,
        flights: document.querySelectorAll('[data-flight=deal]').length,
        counts: Array.from(document.querySelectorAll('[data-seat-count]'), (el) =>
          Number(el.textContent),
        ),
        flying: Array.from(document.querySelectorAll('[data-rack]')).filter((row) =>
          Array.from(row.children).some((node) => {
            const r = node.getBoundingClientRect();
            return (
              Number(getComputedStyle(node).opacity) > 0 &&
              r.top > row.getBoundingClientRect().bottom + 8
            );
          }),
        ).length,
        opponents: Array.from(document.querySelectorAll('#opponents [data-seat]'), (seat) =>
          seat.getAttribute('aria-label'),
        ),
        stock: parseInt(document.querySelector('#stock b')!.textContent!),
        count: cards.length,
        faces: document.querySelectorAll('[data-opening] [data-type]').length,
        width: centers.length ? Math.max(...centers) - Math.min(...centers) : 0,
        status: document.getElementById('current')!.textContent,
        ready: !!document.getElementById('draw'),
      });
    } while (!frames.at(-1)!.ready && performance.now() - then < 2000);
    return frames;
  });

  const hand = page.locator('#hand [data-type]');
  const count = await hand.count();
  const width = (await hand.first().boundingBox())!.width;
  expect(frames[0].flights).toBe(count);
  expect(frames[0].opponents).toHaveLength(7);
  expect(Math.max(...frames.map((f) => f.flying))).toBe(7);
  await expect(page.locator('[data-rack] [data-mini]')).toHaveCount(7 * count);
  await expect(page.locator('[data-rack] [data-type]')).toHaveCount(0);
  for (const frame of frames) {
    expect(frame.status).toBe(frame.ready ? '你先手' : '');
    expect(frame.opponents).toEqual(frames.at(-1)!.opponents);
    const landed = frame.ready ? count : frame.count;
    expect(frame.counts).toEqual(Array(7).fill(landed));
    expect(frame.stock).toBe(frames.at(-1)!.stock + (count - landed) * 8);
  }
  expect(frames.some((f) => f.count > 0 && f.count < count && !f.faces)).toBe(true);
  const backs = frames.filter((f) => f.count === count && !f.faces);
  expect(backs[0].width).toBeGreaterThan(width);
  expect(backs.at(-1)!.width).toBeLessThan(width / 4);
  const front = frames.filter((f) => f.faces > 0);
  expect(front.every((f) => f.faces === count && !f.ready)).toBe(true);
  expect(front[0].width).toBeLessThan(width / 4);
  expect(front.at(-1)!.width).toBeGreaterThan(width);
  expect(frames.at(-1)!.ready).toBe(true);
  expect(frames.at(-1)!.time).toBeLessThan(2000);
  await expect(page.locator('[data-opening], [data-flight]')).toHaveCount(0);
});

test('resizing during the deal clears the overlay and leaves one playable hand', async ({
  page,
}) => {
  await page.goto('/');
  await page.locator('#lobbyStart').tap();
  await page.locator('[data-flight=collect]').first().waitFor({ state: 'attached' });
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator('[data-opening], [data-flight]')).toHaveCount(0);
  await expect(page.locator('#draw')).toBeEnabled();
  const card = page.locator('#hand [data-hand-id]').first();
  await card.tap();
  await expect(card).toHaveAttribute('aria-pressed', 'true');
});
