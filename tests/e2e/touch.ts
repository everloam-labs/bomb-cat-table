import type { Locator, Page } from '@playwright/test';

type Point = { x: number; y: number };
export async function centerOf(target: Locator) {
  const box = await target.boundingBox();
  if (!box) throw new Error('Gesture target missing');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

// Playwright exposes native touch streams through CDP. Exercise the same
// pointer path in WebKit and use touchscreen.tap for the surrounding taps.
export async function dragAcross(page: Page, start: Point, end: Point, steps = 7, cancel = false) {
  if (page.context().browser()?.browserType().name() !== 'chromium') {
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(end.x, end.y, { steps });
    await page.mouse.up();
    return;
  }
  const session = await page.context().newCDPSession(page);
  try {
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', point?: Point) =>
      session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: point ? [{ ...point, id: 1 }] : [],
      });
    await touch('touchStart', start);
    for (let i = 1; i <= steps; i++) {
      await touch('touchMove', {
        x: start.x + ((end.x - start.x) * i) / steps,
        y: start.y + ((end.y - start.y) * i) / steps,
      });
    }
    await touch(cancel ? 'touchCancel' : 'touchEnd');
  } finally {
    await session.detach();
  }
}
