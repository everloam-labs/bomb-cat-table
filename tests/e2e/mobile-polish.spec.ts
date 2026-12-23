import { expect, restore, test } from './fixtures';

const rules = require('../../dist/engine.js');
const meta = require('../../shared/card-meta.js');

test('tapping a catalog card keeps the filters, scroll position and close control available', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await page.locator('#lobbyCodex').tap();
  const sheet = page.locator('#lobby article[data-lobby-page]');
  await expect(page.locator('[role=dialog], [data-sheet]')).toHaveCount(0);
  const paper = sheet.locator('[data-paper]');
  const first = sheet.getByRole('figure').first().getByRole('button');
  const type = rules.keys[0];
  await first.tap();
  const info = sheet.getByRole('region', { name: '卡牌用法' });
  await expect(info).toContainText(rules.C[type].note);
  await expect(info).toContainText(meta.QUIPS[type]);
  await expect(first).toHaveAttribute('aria-pressed', 'true');
  await expect(sheet.getByRole('button', { name: '收起用法' })).toBeInViewport();
  await sheet.getByRole('button', { name: '收起用法' }).tap();
  await expect(info).toHaveCount(0);
  const before = await paper.evaluate((node) => (node.scrollTop = node.clientHeight));
  const card = sheet.getByRole('figure').nth(9).getByRole('button');
  await card.tap();
  await expect(info).toContainText(rules.C[rules.keys[9]].note);
  await expect(sheet.getByRole('button', { name: /^全部/ })).toBeInViewport();
  await sheet.getByRole('button', { name: '收起用法' }).tap();
  expect(await paper.evaluate((node) => node.scrollTop)).toBeGreaterThanOrEqual(before - 1);
  const category = meta.CODEX_GROUPS.at(-1);
  const retained = await sheet
    .getByRole('figure', { name: rules.name(category.types[0]), exact: true })
    .evaluateHandle((node) => node);
  await sheet.getByRole('button', { name: new RegExp('^' + category.label) }).tap();
  await expect(sheet.getByRole('figure')).toHaveCount(category.types.length);
  expect(await retained.evaluate((node) => node.isConnected)).toBe(true);
  await retained.dispose();
  await expect.poll(() => paper.evaluate((node) => node.scrollTop)).toBe(0);
  await expect(sheet.getByRole('figure').first()).toBeInViewport();
  await expect(sheet.getByRole('button', { name: '返回主页' })).toBeInViewport();
});

test('short and tall phones preserve the seat, deck, log and hand through a card preview', async ({
  page,
}) => {
  await restore(page, 42, '', 8);
  for (const [width, height] of [
    [320, 568],
    [360, 640],
    [375, 667],
    [390, 844],
    [430, 932],
    [768, 1024],
  ]) {
    await page.setViewportSize({ width, height });
    for (const selected of [true, false]) {
      await page
        .locator('[data-hand-id]')
        .first()
        .tap({ position: { x: 14, y: 40 } });
      await expect(page.locator('[data-summary], [role=dialog]')).toHaveCount(0);
      await expect(page.locator('[data-hand-id][aria-pressed=true]')).toHaveCount(selected ? 1 : 0);
      if (selected) await page.getByRole('button', { name: '说明', exact: true }).tap();
      await expect(page.locator('[data-summary]')).toHaveCount(selected ? 1 : 0);
      await expect
        .poll(
          () =>
            page.evaluate(() => {
              const rect = (selector: string) =>
                document.querySelector(selector)!.getBoundingClientRect();
              const overlaps = (a: DOMRect, b: DOMRect) =>
                a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
              const log = rect('.play-log');
              const stock = rect('#stock');
              const risk = rect('#risk');
              const seat = rect('#opponents');
              const info = document.querySelector('[data-summary]')?.getBoundingClientRect();
              const issues = [];
              if (overlaps(rect('.table-nav'), seat)) issues.push('navigation covers seats');
              if (overlaps(stock, log)) issues.push('stock covers log');
              if (overlaps(log, rect('.player-bar'))) issues.push('log covers player');
              if (overlaps(risk, seat)) issues.push('risk label covers seats');
              if (info && overlaps(info, risk)) issues.push('preview covers risk');
              if (info && overlaps(info, seat)) issues.push('preview covers seats');
              if (info && overlaps(info, stock)) issues.push('preview covers stock');
              if (rect('#hand').bottom > innerHeight + 1) issues.push('hand outside screen');
              return issues;
            }),
          { message: width + 'px, selected ' + selected, timeout: 2000 },
        )
        .toEqual([]);
    }
  }
});

test('phone controls fit through rotation with and without system insets', async ({
  page,
  browserName,
  context,
}) => {
  // WebKit supplies its viewport defaults. Chromium also exposes the four
  // native insets, so exercise both an edge-to-edge screen and a notched one.
  const device = browserName === 'chromium' ? await context.newCDPSession(page) : undefined;
  async function size(width: number, height: number, top: number, bottom: number, side = 0) {
    await page.setViewportSize({ width, height });
    await device?.send('Emulation.setSafeAreaInsetsOverride', {
      insets: { top, bottom, left: side, right: side },
    });
  }
  await page.goto('/');
  const lobby = page.locator('#lobby');
  for (const [w, h, top, bottom] of [
    [320, 568, 20, 0],
    [360, 640, 24, 16],
    [375, 812, 44, 34],
    [390, 844, 47, 34],
    [430, 932, 59, 34],
  ]) {
    await size(w, h, top, bottom);
    await expect(page.locator('#lobbyStart')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('#lobbyCodex')).toBeInViewport({ ratio: 1 });
    await expect
      .poll(() => lobby.evaluate((el) => el.scrollHeight - el.clientHeight), {
        message: w + 'px lobby',
      })
      .toBeLessThanOrEqual(1);
    const hero = await lobby.locator('[data-fan-angle]').nth(2).boundingBox();
    expect(hero!.y).toBeGreaterThanOrEqual(device ? top : 0);
  }
  await restore(page, 42, '', 8);
  await page
    .locator('[data-hand-id]')
    .first()
    .tap({ position: { x: 14, y: 40 } });
  await page.getByRole('button', { name: '说明', exact: true }).tap();
  const info = page.locator('[data-summary]');
  await expect(info).toBeVisible();
  await size(844, 390, 0, 21, 47);
  await expect
    .poll(() =>
      info.evaluate(
        (node, safe) => {
          const r = node.getBoundingClientRect(),
            stock = document.querySelector('#stock')!.getBoundingClientRect();
          const nav = document.querySelector('.table-nav')!.getBoundingClientRect();
          const seats = Array.from(
            document.querySelectorAll('[data-seat]'),
            (n) => n.getBoundingClientRect().right,
          );
          return (
            r.left >= safe.side - 1 &&
            r.bottom <= innerHeight - safe.bottom + 1 &&
            r.top > stock.bottom &&
            Math.max(...seats) < nav.left
          );
        },
        device ? { side: 47, bottom: 21 } : { side: 0, bottom: 0 },
      ),
    )
    .toBe(true);
  await size(390, 844, 47, 34);
  await expect(info.locator('summary')).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: '收起下拉栏' }).tap();
  await expect(info).toHaveCount(0);
  await expect(page.locator('[data-hand-id][aria-pressed=true]')).toHaveCount(1);
  await device?.detach();
});

test('a dealt hand keeps both pile labels readable with a long hint and a discard stack', async ({
  page,
  browserName,
  context,
}) => {
  const device = browserName === 'chromium' ? await context.newCDPSession(page) : undefined;
  const game = await restore(page, 5, 'dbbbbbbdbbbbbbdbbb', 4);
  expect(game.s.p[0].h).toHaveLength(7);
  await page
    .locator('[data-hand-id]')
    .first()
    .tap({ position: { x: 14, y: 40 } });
  await page.getByRole('button', { name: '说明', exact: true }).tap();
  await expect(page.locator('[data-summary]')).toBeVisible();
  for (const [width, height, top, bottom] of [
    [320, 568, 20, 0],
    [360, 640, 24, 16],
    [375, 667, 20, 0],
    [375, 812, 44, 34],
    [390, 844, 47, 34],
    [430, 932, 59, 34],
    [768, 1024, 24, 20],
  ]) {
    await page.setViewportSize({ width, height });
    await device?.send('Emulation.setSafeAreaInsetsOverride', {
      insets: { top, bottom, left: 0, right: 0 },
    });
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const box = (id: string) => document.querySelector(id)!.getBoundingClientRect();
            const risk = box('#risk');
            const caption = box('#centerPlay > span');
            const preview = box('[data-summary]');
            const log = box('.play-log');
            const title = document.querySelector('#centerPlay > span button > span')!;
            const issues = [];
            if (risk.right >= caption.left || risk.left < 0 || caption.right > innerWidth)
              issues.push('captions overlap');
            if (title.scrollWidth > title.clientWidth + 1) issues.push('caption truncated');
            if (Math.min(risk.top, caption.top) < preview.bottom - 0.5)
              issues.push('caption behind preview');
            if (log.top < Math.max(box('#stock').bottom, box('#centerPlay').bottom) - 0.5)
              issues.push('log covers the deck');
            return issues;
          }),
        { message: width + 'x' + height, timeout: 2500 },
      )
      .toEqual([]);
  }
  await device?.detach();
});

test('a play after a long swipe starts at the visible slot even when the rail shrinks', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 320, height: 568 });
  const game = await restore(page, 17, 'dbdbdbbbdbdbdbdbdb');
  const id = game.s.p[0].h.find((card) => card.type === 'reverse')!.id;
  const rail = page.locator('#scrollHand');
  const slot = page.locator('#hand-' + id);
  await expect(slot).not.toBeInViewport({ ratio: 1 });
  await rail.evaluate((node) => (node.scrollLeft = node.scrollWidth));
  await expect(slot).toBeInViewport({ ratio: 1 });
  await slot.tap({ position: { x: 11, y: 25 } });
  await expect(slot).toHaveAttribute('aria-pressed', 'true');
  const { expected, actual, offset } = await slot.evaluate((node) => {
    const center = (el: Element) => {
      const r = el.getBoundingClientRect();
      return r.left + r.width / 2;
    };
    const expected = center(node);
    const offset = document.getElementById('scrollHand')!.scrollLeft;
    return new Promise<{ expected: number; actual: number; offset: number }>((resolve) => {
      const observer = new MutationObserver(() => {
        const flight = document.querySelector('[data-flight="play"]');
        if (!flight) return;
        observer.disconnect();
        resolve({ expected, actual: center(flight), offset });
      });
      observer.observe(document, { subtree: true, childList: true });
      document.getElementById('play')!.click();
    });
  });
  expect(offset).toBeGreaterThan(64);
  expect(Math.abs(actual - expected)).toBeLessThan(2);
  await expect(slot).toHaveCount(0);
});
