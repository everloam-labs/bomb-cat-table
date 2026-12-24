import type { Locator, Page } from '@playwright/test';
import {
  test,
  expect,
  sessions,
  restore,
  load,
  lastMoves,
  tapCard,
  revealTools,
  resizeWithOpenHand,
} from './fixtures';

const rules: { keys: string[] } = require('../../dist/engine.js');

// Watching mounts also catches a transient sheet rendered before a resize or an effect.
type Watched = Window & { dialogMounts?: string[] };
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const mounts: string[] = [];
    (window as Watched).dialogMounts = mounts;
    const selector = 'dialog,[data-sheet],[role="dialog"],[role="alertdialog"],[aria-modal="true"]';
    new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (!(node instanceof Element)) continue;
          const dialog = node.matches(selector) ? node : node.querySelector(selector);
          if (dialog) mounts.push(dialog.outerHTML.slice(0, 160));
        }
      }
    }).observe(document, { childList: true, subtree: true });
  });
});
test.afterEach(async ({ page }) => {
  expect(await page.evaluate(() => (window as Watched).dialogMounts)).toEqual([]);
});

const narrow = { width: 320, height: 568 };
const landscape = { width: 568, height: 320 };
const phone = { width: 390, height: 844 };

async function onFelt(page: Page, action: string) {
  await expect(
    page.locator('#stage[data-decision="' + action + '"] #tableChoices'),
  ).toBeInViewport();
  await expect(page.locator('#stock')).toBeHidden();
  await expect(page.locator('[data-seat]').first()).toBeInViewport();
  await expect(page.locator('#commands .main-action')).toBeInViewport();
}

test('the lobby reader keeps the chosen setup through a rotation and two Back gestures', async ({
  page,
}) => {
  await page.setViewportSize(narrow);
  await page.goto('/');
  await page.getByRole('button', { name: '8 人局', exact: true }).tap();
  await page.locator('#lobbyGuide').tap();
  const rules = page.locator('article[data-lobby-page=rules]');
  await rules.getByRole('button', { name: '卡牌图鉴' }).tap();
  await page.setViewportSize(landscape);
  await expect(page.locator('article[data-lobby-page=codex]')).toBeInViewport();
  await page.goBack();
  await expect(rules).toBeInViewport();
  await page.goBack();
  await expect(page.locator('#lobbyStart')).toContainText('8');
  await expect(page.locator('#lobbyStart')).toBeInViewport();
});

test('card picks do not summon a reader, and a deliberate reveal does not duplicate the hand', async ({
  page,
}) => {
  await restore(page, 22);
  await tapCard(page, 'soda');
  await expect(page.locator('#tableDropdown, #cardInspector, [data-felt-tool]')).toHaveCount(0);
  await page.getByRole('button', { name: '明牌', exact: true }).tap();
  await onFelt(page, 'reveal');
  await expect(page.locator('#tableChoices [data-type]')).toHaveCount(0);
  await expect(page.locator('#tableChoices')).toContainText('确认后无法撤回');
  await page.goBack();
  await expect(page.locator('#hand [aria-pressed=true]')).toHaveCount(1);
  await expect(page.getByRole('button', { name: '明牌', exact: true })).toBeVisible();
  expect(await lastMoves(page)).toEqual([]);
});

test('a private order stays on the felt through rotations, swaps, audio settings and Back', async ({
  page,
}) => {
  const game = sessions.create(2, 3);
  expect(game.play([game.s.p[0].h.find((c) => c.type === 'alter')!.id])).toBe(true);
  expect(game.advanceBots()).toBe(true);
  const [a, b, c] = game.s.pending!.top!;
  await load(page, game);
  const before = await lastMoves(page);
  const cards = page.locator('#topCards li > button[aria-pressed]');
  for (const size of [
    narrow,
    landscape,
    { width: 375, height: 667 },
    { width: 844, height: 390 },
    { width: 768, height: 1024 },
    phone,
  ]) {
    await page.setViewportSize(size);
    await onFelt(page, 'order');
    await expect(cards).toHaveCount(3);
    for (const card of await cards.all()) await expect(card).toBeInViewport({ ratio: 0.97 });
  }
  await cards.first().tap();
  await cards.last().tap();
  const first = cards.first().locator('[data-type]');
  await expect(first).toHaveAttribute('data-type', c.type);
  await revealTools(page);
  await page.locator('[data-tool=audio]').tap();
  await expect(page.locator('#arena > #tableDropdown[data-felt-tool]')).toBeVisible();
  await expect(first).toBeHidden();
  await page.goBack();
  await page.setViewportSize(landscape);
  await expect(first).toHaveAttribute('data-type', c.type);
  expect(await lastMoves(page)).toEqual(before);
  await page.getByRole('button', { name: '确认顺序' }).tap();
  await expect(page.locator('#draw')).toBeEnabled();
  expect(await lastMoves(page)).toEqual([...before, ['alter', [c.id, b.id, a.id]]]);
});

test('portrait felt fits twelve cards and preserves their order when rotated', async ({ page }) => {
  await restore(page, 1, 'dbdbdbdbdbbdbbbbdbdb');
  const types = (faces: Locator) =>
    faces.evaluateAll((els) => els.map((el) => el.getAttribute('data-type')));
  const order = await types(page.locator('#hand [data-type]'));
  await resizeWithOpenHand(page);
  const spread = page.getByRole('group', { name: '展开的手牌' });
  const cards = spread.locator('[data-type]');
  await expect(cards).toHaveCount(12);
  for (const size of [phone, landscape, phone]) {
    await page.setViewportSize(size);
    await onFelt(page, 'hand');
    if (size === phone) {
      await expect(spread.getByRole('button', { name: '下一组牌' })).toHaveCount(0);
      await expect(cards.first()).toBeInViewport({ ratio: 0.99 });
      await expect(cards.last()).toBeInViewport({ ratio: 0.99 });
    }
    expect(await types(cards)).toEqual(order);
  }
});

test('a long hand folds without discarding its draft or playing any card', async ({ page }) => {
  await restore(page, 1, 'dbdbdbdbdbbdbbbbdbdbdbdbbbdbb');
  const cards = page.locator('#hand [data-type]');
  const count = await cards.count();
  expect(count).toBeGreaterThan(6);
  const before = await lastMoves(page);
  await resizeWithOpenHand(page);
  const spread = page.getByRole('group', { name: '展开的手牌' });
  await expect(spread.locator('[data-type]')).toHaveCount(count);
  for (const size of [narrow, landscape, phone]) {
    await page.setViewportSize(size);
    await onFelt(page, 'hand');
    await expect(page.locator('#hand')).toBeHidden();
    await expect(spread.locator('[data-type]').first()).toBeInViewport();
  }
  await expect(spread.getByRole('button', { name: /上一组牌|下一组牌/ })).toHaveCount(0);
  const row = spread.locator(':scope > div').first();
  await expect.poll(() => row.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeGreaterThan(1);
  await row.evaluate((el) => (el.scrollLeft = el.scrollWidth));
  await expect
    .poll(() => row.evaluate((el) => el.scrollWidth - el.clientWidth - el.scrollLeft))
    .toBeLessThan(1);
  const last = spread
    .locator('button')
    .filter({ has: page.locator('[data-type]') })
    .last();
  await expect(last).toBeInViewport({ ratio: 0.98 });
  await last.tap();
  await page.getByRole('button', { name: '收起手牌' }).tap();
  await expect(page.locator('#hand [aria-pressed=true]')).toHaveCount(1);
  await expect(page.locator('#hand [data-hand-id]').last()).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#cardInspector, #tableDropdown')).toHaveCount(0);
  expect(await lastMoves(page)).toEqual(before);
});

test('choosing the last request type on a short screen still requires a final play', async ({
  page,
}) => {
  await restore(page, 99);
  for (const id of [15, 17, 18])
    await page.locator('#hand-' + id).tap({ position: { x: 14, y: 36 } });
  await page.locator('#play').tap();
  await page.locator('#seat-1').tap();
  await page.setViewportSize(landscape);
  await onFelt(page, 'wanted');
  const options = page.getByRole('group', { name: '选择要索取的牌名' }).getByRole('button');
  await expect(options).toHaveCount(rules.keys.filter((t) => t !== 'bomb').length);
  await options.last().tap();
  await expect(page.locator('#tableChoices')).toHaveCount(0);
  await expect(page.locator('#hand [aria-pressed=true]')).toHaveCount(3);
  await expect(page.locator('#play')).toBeEnabled();
  expect(await lastMoves(page)).toEqual([]);
});

for (const size of [narrow, landscape]) {
  test(
    'stickers and manual setup share the table at ' + size.width + '×' + size.height,
    async ({ page }) => {
      await page.setViewportSize(size);
      await restore(page, 22);
      await tapCard(page, 'soda');
      await page.locator('#faceBtn').tap();
      const faces = page.locator('#arena > #faces[data-felt-tool]');
      await expect(faces).toBeInViewport();
      await expect(faces.locator('button').last()).toBeInViewport({ ratio: 0.97 });
      await page.goBack();
      await expect(faces).toHaveCount(0);
      await revealTools(page);
      await page.getByRole('button', { name: '牌局设置' }).tap();
      const settings = page.locator('#arena > #tableDropdown[data-felt-tool]');
      const showGuide = settings.getByRole('button', { name: '装到桌面', exact: true });
      await expect(showGuide).toBeInViewport({ ratio: 0.98 });
      expect(
        await showGuide.evaluate((b) => b.scrollWidth <= b.clientWidth && b.clientHeight <= 44),
      ).toBe(true);
      await showGuide.tap();
      const install = settings.getByRole('article', { name: /装到桌面/ });
      await expect(install).toBeInViewport();
      const close = install.getByRole('button', { name: '知道了' });
      await expect(close).toBeInViewport();
      await close.tap();
      await page.goBack();
      await expect(settings).toHaveCount(0);
      await expect(page.locator('#hand [aria-pressed=true]')).toHaveCount(1);
      expect(await lastMoves(page)).toEqual([]);
    },
  );
}

test('a delayed defuse takes the central space from a tool before unlocking confirmation', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await restore(page, 378, 'dbdbb');
  await revealTools(page);
  await page.locator('[data-tool=rules]').tap();
  await expect(page.locator('[data-felt-tool]')).toBeVisible();
  await page.locator('#draw').tap();
  await expect(page.locator('#bombPlacement').getByRole('slider')).toBeInViewport();
  await expect(page.locator('#tableDropdown')).toHaveCount(0);
  await expect(page.locator('#commands .main-action')).toBeEnabled();
  expect((await lastMoves(page)).at(-1)).toEqual(['draw']);
});

test('a deliberate short description shares the felt with piles, full text uses their space', async ({
  page,
}) => {
  await restore(page, 42, '', 4);
  await tapCard(page, 'reverse');
  await page.getByRole('button', { name: '说明', exact: true }).tap();
  const info = page.locator('#arena > [data-summary]');
  const expand = info.locator('summary');
  await expect(expand).toBeInViewport();
  await expect(page.locator('#stock')).toBeVisible();
  await expand.tap();
  for (const size of [phone, landscape, narrow, { width: 768, height: 1024 }]) {
    await page.setViewportSize(size);
    await expect(info).toBeInViewport();
    await expect(expand).toBeInViewport();
    await expect(info.locator('details[open] p').first()).toBeVisible();
    await expect(page.locator('#stock')).toBeHidden();
    await expect(page.locator('#hand [aria-pressed=true]')).toHaveCount(1);
  }
  await expand.tap();
  await expect(page.locator('#stock')).toBeVisible();
  await page.goBack();
  await expect(info).toHaveCount(0);
  await expect(page.locator('#hand [aria-pressed=true]')).toHaveCount(1);
  expect(await lastMoves(page)).toEqual([]);
});

test('expanding and changing a gift never gives away the original choice', async ({ page }) => {
  const game = await restore(page, 3, 'dbdbbdbbbb');
  const before = await lastMoves(page);
  const gift = game.s.p[0].h.find((c) => c.type === 'shuffle')!;
  await tapCard(page, 'defuse');
  await resizeWithOpenHand(page);
  await onFelt(page, 'hand');
  const hand = page.getByRole('group', { name: '展开的手牌' });
  await expect(page.locator('[data-target-line]')).toBeHidden();
  await expect(hand.getByRole('button', { name: '下一组牌' })).toHaveCount(0);
  await hand.locator('[data-type=shuffle]').tap();
  await expect(page.locator('#hintline')).toContainText('收起后再确认交牌');
  await page.goBack();
  await expect(page.locator('#hand-' + gift.id)).toHaveAttribute('aria-pressed', 'true');
  expect(await lastMoves(page)).toEqual(before);
  await page.locator('#play').tap();
  expect((await lastMoves(page)).slice(before.length).filter((m) => m[0] === 'gift')).toEqual([
    ['gift', gift.id],
  ]);
});

test('a repeated type during a five-card selection writes to the hint line', async ({ page }) => {
  await restore(page, 0, 'dbdbb');
  const before = await lastMoves(page);
  await page.getByRole('button', { name: '凑五种' }).tap();
  const fish = page.locator('#hand [data-hand-id]:has([data-type=fish])');
  for (const card of await fish.all()) await card.tap({ position: { x: 14, y: 38 } });
  await expect(page.locator('#hintline [role=status]')).toHaveText('请选择五种不同的牌');
  await expect(page.locator('#stock')).toBeInViewport();
  await expect(page.locator('#hand [aria-pressed=true]')).toHaveCount(1);
  expect(await lastMoves(page)).toEqual(before);
});
