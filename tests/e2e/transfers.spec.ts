import { test, expect, restore, load, sessions, tapCard } from './fixtures';

interface Crossing {
  kind: string;
  face?: string;
  back: boolean;
  incoming: boolean;
}

declare global {
  interface Window {
    transfers: Crossing[];
  }
}

test.use({ reducedMotion: 'no-preference' });
test.beforeEach(async ({ page }) => {
  // Capture the DOM at handoff time instead of hoping to hit a 155 ms flight.
  await page.addInitScript(() => {
    window.transfers = [];
    const mounted = new WeakSet();
    new MutationObserver(() => {
      for (const node of document.querySelectorAll<HTMLElement>('[data-flight]')) {
        if (mounted.has(node)) continue;
        mounted.add(node);
        window.transfers.push({
          kind: node.dataset.flight!,
          face: node.querySelector<HTMLElement>('[data-type]')?.dataset.type,
          back: !!node.querySelector('img[src="/art/back.svg"]'),
          incoming: !!document.querySelector('#hand [aria-label="翻牌中"]'),
        });
      }
    }).observe(document, { childList: true, subtree: true });
  });
});

for (const [seed, card, kind] of [
  [2, 'favor', 'gift'],
  [22, 'soda', 'steal'],
  [2, 'swap_hand', 'swap_hand'],
] as const) {
  test(
    kind + ' animates between the correct seats and lands without a duplicate face',
    async ({ page }) => {
      const game = sessions.create(2, seed);
      const ids = game.s.p[0].h.filter((c) => c.type === card).map((c) => c.id);
      expect(game.play(ids, 1)).toBe(true);
      await load(page, game);
      if (kind === 'steal') {
        expect(game.advanceBots(true)).toBe(true);
        expect(game.selectSteal(1) && game.steal(1)).toBe(true);
        await page.locator('[data-pair-slot="1"]').tap();
        await page.getByRole('button', { name: '确认抽走' }).tap();
      } else while (!game.humanAction()) expect(game.advanceBots()).toBe(true);
      expect(game.s.event.mode).toBe(kind);
      const transfer = () =>
        page.evaluate((kind) => window.transfers.filter((t) => t.kind === kind), kind);
      await expect.poll(transfer).toHaveLength(kind === 'swap_hand' ? 2 : 1);
      for (const movement of await transfer()) {
        expect(movement.back).toBe(true);
        expect(movement.face).toBeUndefined();
        expect(movement.incoming).toBe(kind !== 'swap_hand');
      }
      await expect(page.locator('[data-flight],#hand [aria-label="翻牌中"]')).toHaveCount(0);
      await expect
        .poll(() =>
          page
            .locator('#hand [data-type]')
            .evaluateAll((cards) => cards.map((c) => c.getAttribute('data-type')).sort()),
        )
        .toEqual(game.s.p[0].h.map((c) => c.type).sort());
    },
  );
}

for (const [seed, steps, kind] of [
  [28, 'dbbbbb', 'gift'],
  [175, 'db', 'steal'],
] as const) {
  test('a ' + kind + ' between other seats only travels face down', async ({ page }) => {
    const game = await restore(page, seed, steps, 3);
    expect(game.s.pending!.source).toBeGreaterThan(0);
    expect(game.s.pending!.target).toBeGreaterThan(0);
    const crossing = () =>
      page.evaluate((kind) => window.transfers.find((t) => t.kind === kind), kind);
    await expect.poll(crossing).toMatchObject({ back: true, incoming: false });
    expect((await crossing())?.face).toBeUndefined();
  });
}

test('the donor sees only the card they picked travel to the recipient', async ({ page }) => {
  await restore(page, 19, 'dbb', 3);
  await tapCard(page, 'defuse');
  await page.locator('#play').tap();
  await expect
    .poll(() => page.evaluate(() => window.transfers.find((t) => t.kind === 'gift')))
    .toMatchObject({ face: 'defuse', back: false, incoming: false });
});

test('an inserted bomb returns to the deck face down', async ({ page }) => {
  await restore(page, 0, 'dbdbb');
  await page.locator('#stock').tap();
  await page.getByRole('button', { name: /藏在第/ }).tap();
  await expect
    .poll(() => page.evaluate(() => window.transfers.find((t) => t.kind === 'insert')))
    .toMatchObject({ back: true, incoming: false });
});

test('the discard recovery travels from the pile as a public card', async ({ page }) => {
  const game = await restore(page, 0, 'dbdbb');
  await page.getByText('凑五种').tap();
  const types = new Set(game.s.p[0].h.map((c) => c.type));
  for (const type of types) await tapCard(page, type);
  await page.locator('#play').tap();
  const sheet = page.locator('#stage #tableChoices');
  const option = sheet.locator('button:has([data-type])').first();
  const face = await option.locator('[data-type]').getAttribute('data-type');
  await option.tap();
  await page.getByText('确认取回').tap();
  await expect
    .poll(() => page.evaluate(() => window.transfers.find((t) => t.kind === 'reclaim')))
    .toMatchObject({ face, back: false, incoming: true });
  await expect(page.locator('#hand [data-type]')).toHaveCount(2);
});

test('a draw scrolls to an offscreen slot and yields to a manual scroll', async ({ page }) => {
  const game = await restore(page, 17, 'dbdbdbbbdbdbdbdbdb');
  const id = game.s.deck[0]!.id;
  const before = await page.evaluate(async (id) => {
    const scroller = document.getElementById('scrollHand')!;
    document.getElementById('draw')!.click();
    const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
    await frame();
    await frame();
    const slot = document.getElementById('hand-' + id)!;
    const rect = slot.getBoundingClientRect();
    const snapshot = {
      left: scroller.scrollLeft,
      visible: rect.left > 0 && rect.right <= innerWidth,
      held: slot.matches('[aria-label="翻牌中"]'),
    };
    scroller.scrollLeft = 0;
    scroller.dispatchEvent(new Event('scroll'));
    return snapshot;
  }, id);
  expect(before.left).toBeGreaterThan(0);
  expect(before.visible).toBe(true);
  expect(before.held).toBe(true);
  await expect(page.locator('#hand-' + id + ' [data-type]')).toHaveCount(1);
  await expect(page.locator('#hand [aria-label="翻牌中"]')).toHaveCount(0);
});

test('drawing immediately after a shuffle never restarts the previous movement', async ({
  page,
}) => {
  const game = sessions.create(2, 11);
  const chosen = game.s.p[0].h.find((c) => c.type === 'swap_tb')!;
  expect(game.play([chosen.id])).toBe(true);
  await load(page, game);
  await page.locator('#draw').click();
  await expect
    .poll(() => page.evaluate(() => window.transfers.some((t) => t.kind === 'draw')))
    .toBe(true);
  expect(
    await page.evaluate(() => window.transfers.filter((t) => t.kind === 'shuffle')),
  ).toHaveLength(2);
  await expect(page.locator('[data-flight=shuffle]')).toHaveCount(0);
});

test('a resize interrupts the incoming draw once and releases the final hand', async ({ page }) => {
  const game = await restore(page, 0);
  const id = game.s.deck[0]!.id;
  const count = await page.evaluate(async () => {
    document.getElementById('draw')!.click();
    await new Promise<void>((r) => requestAnimationFrame(() => r()));
    const held = document.querySelectorAll('#hand [aria-label="翻牌中"]').length;
    window.dispatchEvent(new Event('resize'));
    return held;
  });
  expect(count).toBe(1);
  const slot = page.locator('#hand-' + id);
  await expect(slot).toBeVisible();
  await expect(slot.locator('[data-type]')).toHaveCount(1);
  expect(
    await page.evaluate(
      () => window.transfers.filter((t) => t.kind === 'draw' && t.incoming).length,
    ),
  ).toBe(1);
});
