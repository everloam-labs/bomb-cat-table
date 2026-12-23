import type { Card } from '../../web/src/game/types';
import type { Page } from '@playwright/test';
import { expect, lastMoves, load, sessions, test } from './fixtures';
import { privateRoom } from './private-room';

type PeekWindow = typeof window & { peekFrames: Promise<string[]> };

async function peek(page: Page, action: 'future' | 'alter' = 'future', stalled = false) {
  const game = sessions.create(2, action === 'future' ? 2841 : 3);
  expect(game.play([game.s.p[0].h.find((c) => c.type === action)!.id])).toBe(true);
  expect(game.advanceBots()).toBe(true);
  const top = action === 'future' ? game.s.p[0].known : game.s.pending!.top!;
  // The first flip can finish before navigation and the arena assertion
  // return to Playwright. Sample actual frames from the first mounted row.
  await page.addInitScript((count) => {
    async function record() {
      const states = new Set<string>();
      let start: number | undefined;
      while (start === undefined || performance.now() - start < 2000) {
        await new Promise(requestAnimationFrame);
        const row = document.querySelector('[data-peek]');
        if (!row) continue;
        start ??= performance.now();
        const faces = row.querySelectorAll<HTMLElement>('[data-type]');
        states.add(Array.from(faces, (face) => face.dataset.type).join());
        if (faces.length === count) break;
      }
      return [...states];
    }
    (window as PeekWindow).peekFrames = record();
  }, top.length);
  await load(page, game);
  await expect(page.locator('[data-peek]')).toBeAttached();
  if (stalled) {
    // Run overdue callbacks together, as when a long task blocks the first reveal.
    await page.clock.fastForward(700);
    await page.clock.resume();
  }
  if (await page.evaluate(() => !matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    const turns = await page.evaluate(() => (window as PeekWindow).peekFrames);
    const types = top.map((c) => c.type);
    expect(turns).toContain(types[0]);
    expect(turns).toContain(types.slice(0, 2).join());
    expect(turns.at(-1)).toBe(types.join());
  }
  const faces = page.locator('[data-peek] [data-type]');
  await expect(faces).toHaveCount(3);
  await faces.last().scrollIntoViewIfNeeded();
  return top;
}

async function checkReturn(page: Page, name: string, top: Card[]) {
  const close = page.getByRole('button', { name, exact: true });
  const paths = await close.evaluate(async (button: HTMLButtonElement) => {
    const center = (el: Element) => {
      const b = el.getBoundingClientRect();
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    };
    // Both seeds have three distinct faces, independent of the flight stacking order.
    const cards = Array.from(document.querySelectorAll('[data-peek] [data-type]'), (face) => ({
      type: face.getAttribute('data-type'),
      origin: center(face),
      frames: [] as { moved: number; remaining: number; covered: boolean; layer: number }[],
    }));
    button.click();
    // Sample the committed origin before the first animation tick. A slow
    // browser can already be partway through the arc at its first callback.
    await Promise.resolve();
    const start = performance.now();
    while (performance.now() - start < 2500) {
      if (document.querySelector('[data-flight=look]')) throw Error('duplicate seat preview');
      const flights = document.querySelectorAll('[data-peek-return] [data-flight=gather]');
      if (!flights.length && cards[0].frames.length) break;
      const stock = center(document.getElementById('stock')!);
      for (const flight of flights) {
        const face = flight.querySelector('[data-type]')!;
        const card = cards.find((c) => c.type === face.getAttribute('data-type'))!;
        const { x, y } = center(flight);
        const transform = getComputedStyle(face.parentElement!).transform;
        card.frames.push({
          moved: Math.hypot(x - card.origin.x, y - card.origin.y),
          remaining: Math.hypot(x - stock.x, y - stock.y),
          covered: transform !== 'none' && new DOMMatrixReadOnly(transform).m33 < 0,
          layer: Number(getComputedStyle(flight).zIndex),
        });
      }
      await new Promise(requestAnimationFrame);
    }
    return cards;
  });
  expect(paths.map((p) => p.type)).toEqual(top.map((c) => c.type));
  for (const { frames } of paths) {
    expect(frames[0].moved).toBeLessThan(15);
    expect(frames.some((f) => f.moved > 20 && f.remaining > 20)).toBe(true);
    expect(frames.at(-1)!.covered).toBe(true);
    expect(frames.at(-1)!.remaining).toBeLessThan(20);
  }
  // Earlier backs stay on the stock while the next one flies above the row.
  const [left, middle, right] = paths.map((p) => p.frames);
  expect(right.some((r, i) => r.covered && r.layer > middle[i].layer && middle[i].moved < 2)).toBe(
    true,
  );
  expect(
    middle.some(
      (m, i) => m.covered && m.layer > left[i].layer && right[i].remaining < 8 && left[i].moved < 2,
    ),
  ).toBe(true);
  expect(
    left.some(
      (l, i) => l.covered && l.remaining > 20 && middle[i].remaining < 8 && right[i].remaining < 8,
    ),
  ).toBe(true);
  await expect(page.locator('[data-peek-return], [data-peek]')).toHaveCount(0);
}

for (const desktop of [true, false]) {
  test.describe(desktop ? 'desktop peek' : 'phone peek', () => {
    if (desktop)
      test.use({
        viewport: { width: 1440, height: 900 },
        isMobile: false,
        hasTouch: false,
        deviceScaleFactor: 1,
      });

    test('closing turns the cards face down from right to left and returns them to stock', async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      const top = await peek(page);
      const before = await lastMoves(page);
      await checkReturn(page, desktop ? '收起' : '知道了', top);
      expect(await lastMoves(page)).toEqual(before);
      await page.locator('#draw').click();
      await expect(page.locator('#hand-' + top[0].id)).toBeVisible();
    });

    test('confirming returns the reordered faces and the new leftmost card is drawn first', async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      const [a, b, c] = await peek(page, 'alter');
      const before = await lastMoves(page);
      if (desktop) {
        const buttons = page.locator('#topCards button');
        await buttons.first().click();
        await buttons.nth(1).click();
      } else {
        const cards = page.locator('#topCards button');
        await cards.first().tap();
        await cards.nth(1).tap();
      }
      const first = page.locator('[data-peek] [data-type]').first();
      await expect(first).toHaveAttribute('data-type', b.type);
      // The slot is stationary on touch. Wait for the printed face to settle
      // here; the next test deliberately confirms while it is still sliding.
      if (!desktop)
        await page.waitForFunction(() =>
          Array.from(document.querySelectorAll('[data-order-slide]')).every((el) => {
            const style = getComputedStyle(el).transform;
            return style === 'none' || Math.abs(new DOMMatrixReadOnly(style).m41) < 0.1;
          }),
        );
      await first.scrollIntoViewIfNeeded();
      await checkReturn(page, '确认顺序', [b, a, c]);
      expect(await lastMoves(page)).toEqual([...before, ['alter', [b.id, a.id, c.id]]]);
      await page.locator('#draw').click();
      await expect(page.locator('#hand-' + b.id)).toBeVisible();
    });

    test('confirming mid-swap finishes the slide before collecting the new rightmost card', async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      const [a, b, c] = await peek(page, 'alter');
      const middle = page.locator('#topCards li').nth(1);
      if (desktop) await middle.getByRole('button').press('ArrowRight');
      else {
        await middle.getByRole('button').tap();
        await page.locator('#topCards li').last().getByRole('button').tap();
      }
      const confirm = page.getByRole('button', { name: '确认顺序' });
      const order = await confirm.evaluate(async (button: HTMLButtonElement) => {
        button.click();
        const start = performance.now();
        while (performance.now() - start < 1500) {
          await new Promise(requestAnimationFrame);
          const flights = Array.from(document.querySelectorAll('[data-peek-return] [data-flight]'));
          const lifted = flights.filter((el) => getComputedStyle(el).zIndex === '1');
          if (!lifted.length) continue;
          const type = (el: Element) => el.querySelector<HTMLElement>('[data-type]')?.dataset.type;
          flights.sort((x, y) => x.getBoundingClientRect().left - y.getBoundingClientRect().left);
          return { row: flights.map(type), lifted: lifted.map(type) };
        }
      });
      expect(order).toEqual({ row: [a.type, c.type, b.type], lifted: [b.type] });
    });
  });
}

test('overdue reveals still show one new face at a time', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const now = Date.now();
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 1000);
  await peek(page, 'future', true);
});

test('a viewport resize during phone sheet entry keeps the staggered reveal', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    // A phone can deliver the initial viewport notification after the sheet mounts.
    const observer = new MutationObserver(() => {
      if (!document.querySelector('#stage [data-peek] [data-reveal]')) return;
      observer.disconnect();
      window.dispatchEvent(new Event('resize'));
      window.performance.mark('peek-resized');
    });
    observer.observe(document, { childList: true, subtree: true });
  });
  await peek(page, 'alter');
  expect(await page.evaluate(() => performance.getEntriesByName('peek-resized').length)).toBe(1);
});

test('dismissing an unconfirmed order leaves the choice open for later', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await peek(page, 'alter');
  const before = await lastMoves(page);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: '重排牌顶' })).toBeVisible();
  expect(await page.locator('[data-peek-return]').count()).toBe(0);
  expect(await lastMoves(page)).toEqual(before);
});

test('room acknowledgment keeps one private return until the user reopens the deck', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 840 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const room = await privateRoom(page, 4, 0, ['布丁', '花卷']);
  await room.resolveAction('alter');
  await expect(page.locator('#topCards [data-type]')).toHaveCount(3);
  await page.getByRole('button', { name: '确认顺序' }).click();
  await expect(page.locator('#draw')).toBeEnabled();
  expect(room.snapshot().state!.event.mode).toBe('arranged');
  room.broadcast();
  await expect(page.locator('[data-peek-return] [data-flight=gather]')).toHaveCount(3);
  expect(await page.locator('[data-flight=look]').count()).toBe(0);
  await page.locator('#hintline button').click();
  await expect(page.locator('[data-peek-return]')).toHaveCount(0);
  await expect(page.locator('#topCards [data-type]')).toHaveCount(3);
});

test('reduced motion closes a peek immediately without a return flight', async ({ page }) => {
  await peek(page);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-peek]')).toHaveCount(0);
  expect(await page.locator('[data-peek-return]').count()).toBe(0);
  await expect(page.locator('#draw')).toBeEnabled();
});

test('drawing during the return cancels it and draws only once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const top = await peek(page);
  await page.keyboard.press('Escape');
  const flight = page.locator('[data-peek-return]');
  await expect(flight).toBeVisible();
  await page.locator('#draw').tap();
  await expect(flight).toHaveCount(0);
  await expect(page.locator('#hand-' + top[0].id)).toBeVisible();
  expect((await lastMoves(page)).filter(([move]) => move === 'draw')).toHaveLength(1);
});
