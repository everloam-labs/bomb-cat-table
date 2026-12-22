import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { privateRoom } from './private-room';

// Start before the room resolves the action so even a quick confirmation is
// sampled from the first lift, including frames between the two broadcasts.
async function watchBacks(page: Page) {
  return page.evaluateHandle(() => {
    const center = (el: Element) => {
      const box = el.getBoundingClientRect();
      return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    };
    const artwork = document.querySelector<HTMLImageElement>('#stock img')!.src;
    const frames: { x: number; distance: number }[][] = [];
    const trace = { frames, backsOnly: true, elapsed: 0, done: false };
    let start = 0;
    function sample(time: number) {
      const cards = Array.from(document.querySelectorAll('[data-flight=look]'));
      if (cards.length) {
        start ||= time;
        trace.elapsed = time - start;
        const stock = center(document.getElementById('stock')!);
        trace.backsOnly &&= cards.every(
          (el) => !el.querySelector('[data-type]') && el.querySelector('img')?.src === artwork,
        );
        frames.push(
          cards.map((el) => {
            const { x, y } = center(el);
            return { x, distance: Math.hypot(x - stock.x, y - stock.y) };
          }),
        );
      } else if (frames.length) {
        trace.done = true;
        return;
      }
      requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
    return trace;
  });
}

for (const desktop of [true, false]) {
  test.describe(desktop ? 'desktop observer' : 'phone observer', () => {
    test.use({ reducedMotion: 'no-preference' });
    if (desktop)
      test.use({
        viewport: { width: 1440, height: 900 },
        isMobile: false,
        hasTouch: false,
        deviceScaleFactor: 1,
      });

    for (const action of ['future', 'alter', 'quick alter']) {
      test(
        action + ' shows one left-to-right lift and right-to-left return of backs only',
        async ({ page }) => {
          const observer = await privateRoom(page, action === 'future' ? 10 : 2);
          const trace = await watchBacks(page);
          await observer.resolveAction(action === 'future' ? 'future' : 'alter');
          const backs = page.locator('[data-flight=look]');
          await expect(backs).toHaveCount(3);
          if (action !== 'future') {
            expect(observer.snapshot().state!.pending!.top).toEqual([]);
            if (action === 'alter') {
              observer.broadcast();
              await page.waitForFunction((t) => t.elapsed > 1500 || t.done, trace);
              await expect(backs).toHaveCount(3);
            }
            observer.alter();
            if (action === 'quick alter') {
              await expect(page.locator('[data-effect=arranged]')).toBeAttached();
              observer.draw();
            }
          }
          await page.waitForFunction((t) => t.done, trace);
          const { frames, backsOnly } = await trace.jsonValue();
          expect(backsOnly).toBe(true);
          expect(frames.every((f) => f.length === 3)).toBe(true);

          // Measure each card against its own travel distance. An off-centre
          // player's near card has a shorter path than their far card.
          const peaks = frames[0].map((_, i) => Math.max(...frames.map((f) => f[i].distance)));
          expect(Math.min(...peaks)).toBeGreaterThan(30);
          const away = frames.map((frame) =>
            frame.map((c, i) => Number(c.distance > peaks[i] / 2)).join(''),
          );
          expect(away.filter((s, i) => s !== away[i - 1])).toEqual([
            '000',
            '100',
            '110',
            '111',
            '110',
            '100',
            '000',
          ]);
          const [left, middle, right] = frames.find((frame) =>
            frame.every((c, i) => c.distance > peaks[i] * 0.92),
          )!;
          expect(left.x).toBeLessThan(middle.x);
          expect(middle.x).toBeLessThan(right.x);
          expect(frames.at(-1)!.every((c) => c.distance < 20)).toBe(true);
          await expect(page.locator('[data-peek], [data-flight=look]')).toHaveCount(0);
        },
      );
    }
  });
}

test('a full table on a short phone keeps the acting seat and stock label readable', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const observer = await privateRoom(page, 26, 1, [
    '布丁',
    '花卷',
    '小九',
    '汤圆',
    '团子',
    '黑豆',
    '云朵',
    '雪球',
  ]);
  const trace = await watchBacks(page);
  await observer.resolveAction('alter');
  await page.waitForFunction((t) => t.elapsed > 950 || t.done, trace);
  const seat = page.locator('#seat-' + observer.snapshot().state!.event.who);
  await expect(seat).toContainText('布丁');
  const bottom = await seat.evaluate((el) => el.getBoundingClientRect().bottom);
  const backs = page.locator('[data-flight=look]');
  await expect(backs).toHaveCount(3);
  expect(
    await backs.evaluateAll((els, y) => {
      const risk = document.getElementById('risk')!.getBoundingClientRect();
      return els.every((el) => {
        const box = el.getBoundingClientRect();
        return box.top >= y && (box.bottom <= risk.top || box.top >= risk.bottom);
      });
    }, bottom),
  ).toBe(true);
  observer.alter();
  await expect(backs).toHaveCount(0);
});

test('reduced motion skips the other player’s preview and return', async ({ page }) => {
  const observer = await privateRoom(page, 2);
  await observer.resolveAction('alter');
  await expect(page.locator('#arena')).toContainText('正在重排');
  await expect(page.locator('[data-flight=look]')).toHaveCount(0);
  observer.alter();
  await expect(page.locator('#arena')).toContainText('已重新排好');
  await expect(page.locator('[data-flight=look], [data-peek]')).toHaveCount(0);
});
