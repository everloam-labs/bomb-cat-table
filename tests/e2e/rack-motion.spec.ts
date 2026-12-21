import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { privateRoom } from './private-room';

test.use({ reducedMotion: 'no-preference' });

async function sampleRack(page: Page, seat: number) {
  return page.locator('#seat-' + seat).evaluate(async (root) => {
    const rack = root.querySelector('[data-rack]')!;
    const cards = Array.from(rack.children);
    const center = (node: Element) => {
      const b = node.getBoundingClientRect();
      return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
    };
    const at = center(rack);
    const frames = [];
    const start = performance.now();
    do {
      await new Promise(requestAnimationFrame);
      const flight = document.querySelector('[data-flight="draw"]');
      const xs = cards.map((el) => center(el).x);
      const pos = flight && center(flight);
      frames.push({
        count: Number(root.querySelector('[data-seat-count]')!.textContent),
        distance: pos ? Math.hypot(pos.x - at.x, pos.y - at.y) : null,
        span: Math.max(...xs) - Math.min(...xs),
        stable: cards.every((el) => el.isConnected),
      });
    } while (performance.now() - start < 740);
    return frames;
  });
}

test('the fifth and sixth cards land in the folded rack, retaining four backs and one counter', async ({
  page,
}) => {
  const guest = await privateRoom(page, 3);
  const rack = page.locator('#rack-2');
  await expect(rack.locator('img')).toHaveCount(4);
  for (const prior of [4, 5]) {
    guest.draw();
    await expect(page.locator('[data-flight=draw]')).toBeAttached();
    const frames = await sampleRack(page, 2);
    expect(frames[0].count).toBe(prior);
    expect(frames.at(-1)!.count).toBe(prior + 1);
    expect(frames.every((f) => f.stable)).toBe(true);
    expect(frames.some((f) => f.distance !== null && f.distance < 4 && f.span < 2)).toBe(true);
    expect(Math.min(...frames.map((f) => f.span))).toBeLessThan(1);
    expect(frames.at(-1)!.span).toBeGreaterThan(9);
    await expect(rack.locator('img')).toHaveCount(4);
    await expect(rack.locator('[data-type]')).toHaveCount(0);
    if (prior === 4) {
      guest.draw(1);
      await expect(page.locator('#hand [data-type]')).toHaveCount(5);
      guest.draw(2);
      await expect(page.locator('#seat-1 [data-seat-count]')).toHaveText('5');
    }
  }
});

for (const [viewer, from, to] of [
  [0, 0, 1],
  [1, 2, 0],
  [2, 1, 2],
]) {
  test(
    'whole-hand exchange from rotated seat ' +
      viewer +
      ' hides both packets and reveals only the final personal hand',
    async ({ page }) => {
      const guest = await privateRoom(page, 2, viewer);
      const before = guest.snapshot().state!;
      const participating = viewer !== 2;
      await guest.resolveAction('swap_hand', 1);
      const packets = page.locator('[data-flight=swap_hand]');
      await expect(packets).toHaveCount(2);
      expect(
        await packets.evaluateAll((nodes) =>
          nodes.map((n) => [
            Number(n.getAttribute('data-from-seat')),
            Number(n.getAttribute('data-to-seat')),
          ]),
        ),
      ).toEqual([
        [from, to],
        [to, from],
      ]);
      const first = await packets.first().elementHandle();
      guest.broadcast();
      expect(await first!.evaluate((el) => el.isConnected)).toBe(true);
      await expect(packets.locator('[data-type]')).toHaveCount(0);
      await expect(page.locator('[data-rack] [data-type]')).toHaveCount(0);
      const after = guest.snapshot().state!;
      expect(after.event.mode).toBe('swap_hand');
      if (participating) {
        await expect(page.locator('#hand [aria-label=换牌中]')).toHaveCount(after.p[0].h.length);
        await expect(page.locator('#hand [data-type]')).toHaveCount(0);
        await expect(page.locator('[data-swap-outgoing]')).toHaveCount(
          before.p[0].h.length - Number(viewer === 0),
        );
        await expect(page.locator('#stock')).toBeDisabled();
      } else {
        await expect(page.locator('[data-swap-arriving],[data-swap-outgoing]')).toHaveCount(0);
        await expect(page.locator('#hand [data-type]')).toHaveCount(before.p[0].h.length);
      }
      await expect(packets).toHaveCount(0);
      await expect
        .poll(() =>
          page
            .locator('#hand [data-type]')
            .evaluateAll((nodes) => nodes.map((n) => n.getAttribute('data-type')).sort()),
        )
        .toEqual(after.p[0].h.map((c) => c.type).sort());
      for (let i = 1; i < after.n; i++) {
        const seat = page.locator('#seat-' + i);
        await expect(seat.locator('[data-seat-count]')).toHaveText(String(after.p[i].h.length));
        await expect(seat.locator('[data-mini]')).toHaveCount(after.p[i].h.length);
      }
      if (!viewer) await expect(page.locator('#draw')).toBeEnabled();
    },
  );
}

test('rotation cancels a trade and a repeated room snapshot never restarts it', async ({
  page,
}) => {
  const room = await privateRoom(page, 2, 0);
  await room.resolveAction('swap_hand', 1);
  const packets = page.locator('[data-flight=swap_hand]');
  await expect(packets).toHaveCount(2);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(packets).toHaveCount(0);
  room.broadcast();
  await expect(page.locator('#draw')).toBeEnabled();
  await expect(page.locator('#hand [data-type]')).toHaveCount(4);
  await expect(packets).toHaveCount(0);
  await expect(page.locator('[data-receiving]')).toHaveCount(0);
});

test('reduced motion keeps the same hidden information with instant fan updates', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const guest = await privateRoom(page, 2, 1);
  await guest.resolveAction('swap_hand', 1);
  await expect(page.locator('#hand [data-type]')).toHaveCount(3);
  await expect(page.locator('[data-flight], [data-swap-outgoing], [data-receiving]')).toHaveCount(
    0,
  );
});

test('the last card can buy a full hand without sending a phantom packet', async ({ page }) => {
  const room = await privateRoom(page, 488, 1);
  room.draw();
  room.hide(room.snapshot().state!.deck.length);
  room.draw(1);
  room.draw(2);
  await room.resolveAction('future');
  await room.resolveAction('swap_tb');
  await room.resolveAction('swap_hand', 1);
  const crossing = page.locator('[data-flight=swap_hand]');
  await expect(crossing).toHaveCount(1);
  await expect(crossing).toHaveAttribute('data-from-seat', '0');
  await expect(crossing).toHaveAttribute('data-to-seat', '2');
  await expect(crossing).toHaveCount(0);
  await expect(page.locator('#hand button')).toHaveCount(0);
  await expect(page.locator('#rack-2 img')).toHaveCount(4);
  await expect(page.locator('#seat-2 [data-seat-count]')).toHaveText('5');
});

test('larger hands swap the actual totals and keep both miniature fans capped', async ({
  page,
}) => {
  const room = await privateRoom(page, 2, 2);
  for (const seat of [0, 1, 2, 0, 1, 2]) room.draw(seat);
  await expect(page.locator('#hand [data-type]')).toHaveCount(6);
  await room.resolveAction('swap_hand', 1);
  const packets = page.locator('[data-flight=swap_hand]');
  await expect(packets).toHaveCount(2);
  await expect(packets.locator('img')).toHaveCount(8);
  // Once both travelling backs are visible, the resting fans are tucked
  // away. A new snapshot must not make either hand appear twice.
  await expect
    .poll(() =>
      page
        .locator('[data-mini]')
        .evaluateAll((els) => els.every((el) => getComputedStyle(el).opacity === '0')),
    )
    .toBe(true);
  await expect(packets).toHaveCount(0);
  await expect(page.locator('#seat-1 [data-seat-count]')).toHaveText('6');
  await expect(page.locator('#seat-2 [data-seat-count]')).toHaveText('5');
  await expect(page.locator('#opponents [data-mini]')).toHaveCount(8);
});

test('a pair leaves two distinct fan slots before turning face up', async ({ page }) => {
  const room = await privateRoom(page, 1);
  const rack = page.locator('#rack-2');
  await expect(rack.locator('[data-mini]')).toHaveCount(4);
  const before = await rack.evaluate((el) => {
    const center = (card: Element) => {
      const rect = card.getBoundingClientRect();
      return [rect.x + rect.width / 2, rect.y + rect.height / 2];
    };
    const observer = new MutationObserver(() => {
      const flights = [...document.querySelectorAll('[data-flight=play]')];
      if (flights.length !== 2) return;
      observer.disconnect();
      el.setAttribute(
        'data-test-start',
        JSON.stringify(
          flights.map((f) => ({
            position: center(f),
            back: !!f.querySelector('img[src="/art/back.svg"]'),
          })),
        ),
      );
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return Array.from(el.children).slice(-2).map(center);
  });
  room.play('leaf', 1, 2);
  await expect(rack).toHaveAttribute('data-test-start', /position/);
  const flights = JSON.parse((await rack.getAttribute('data-test-start'))!);
  for (let i = 0; i < 2; i++) {
    const [x, y] = flights[i].position;
    expect(flights[i].back).toBeTruthy();
    expect(Math.hypot(x - before[i][0], y - before[i][1])).toBeLessThan(1.2);
  }
  await expect(page.locator('[data-flight=play]')).toHaveCount(0);
  await expect(rack.locator('[data-mini]')).toHaveCount(2);
  await expect(page.locator('#centerPlay button [data-type=leaf]')).toHaveCount(2);
});
