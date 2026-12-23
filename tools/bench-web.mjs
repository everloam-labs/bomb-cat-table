// Browser globals below run inside Playwright page callbacks.
/* global Element, HTMLInputElement, MutationObserver, document, window */
import { measureTouchDrag } from './bench-touch.mjs';
// All timed work uses the production entry and the normal start button.
// Fix only the opening seed, never the animation clock or the input path.
async function deal(page, measure, seed) {
  await page.evaluate((seed) => {
    const sessions = window.MiaoSession;
    const create = sessions.create;
    sessions.create = (n, ...args) => {
      sessions.create = create;
      if (n !== 8 || args.length) throw Error('Unexpected session options');
      const game = create(n, seed);
      window.openingIds = game.s.p[0].h.map((card) => card.id).sort((a, b) => a - b);
      return game;
    };
  }, seed);
  const stats = await measure(async () => {
    const start = document.querySelector('#lobbyStart');
    let clicked, readyMs;
    start.addEventListener(
      'click',
      () => {
        clicked = performance.now();
      },
      { capture: true, once: true },
    );
    const observer = new MutationObserver(() => {
      if (
        !document.querySelector('[data-hand-id]:enabled') ||
        document.querySelector('[data-opening]')
      )
        return;
      readyMs = performance.now() - clicked;
      observer.disconnect();
    });
    observer.observe(document.querySelector('main'), {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['disabled'],
    });
    await window.press(start, 2000);
    observer.disconnect();
    const cards = Array.from(document.querySelectorAll('[data-hand-id]:enabled'), (node) =>
      Number(node.dataset.handId),
    ).sort((a, b) => a - b);
    if (!readyMs || !cards.length || cards.join() !== window.openingIds?.join())
      throw Error('Opening hand unavailable or changed');
    return { readyMs };
  });
  return { ...stats, seed };
}

export async function measureWeb(page, raw, measure, late, seed, placement) {
  await page.addInitScript(() => {
    for (const key of ['bgm', 'sound', 'voice']) localStorage.setItem('miao.' + key, 'off');
    const original = Element.prototype.getBoundingClientRect;
    window.rectReads = 0;
    Element.prototype.getBoundingClientRect = function () {
      window.rectReads++;
      return original.call(this);
    };
  });
  await page.goto('http://127.0.0.1/', { waitUntil: 'networkidle' });
  const cold = await page.evaluate(() => ({
    paintMs: performance.getEntriesByName('first-contentful-paint')[0].startTime,
    resourceBytes: performance
      .getEntriesByType('resource')
      .reduce((n, e) => n + e.encodedBodySize, 0),
  }));
  const catalog = await measure(async () => {
    await window.press(document.getElementById('lobbyCodex'), 800);
    for (let i = 0; i < 6; i++) {
      const parent =
        document.getElementById('lobbyCodex').getAttribute('aria-pressed') === 'true'
          ? '[data-lobby-page]'
          : '[data-sheet]';
      await window.press(document.querySelector(parent + ' button[aria-pressed=false]'));
    }
  });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(700);
  await page.getByRole('button', { name: '8 人局', exact: true }).click();
  const opening = await deal(page, measure, seed);
  await page.evaluate((s) => sessionStorage.setItem('miaoyu.game.v2:/', s), raw);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(900);
  const selection = await measure(async () => {
    const cards = document.querySelectorAll('[data-hand-id]');
    if (cards.length !== 7) throw Error('Unexpected hand size');
    for (let i = 0; i < 16; i++) {
      await window.press(cards[0]);
      if (cards[0].getAttribute('aria-pressed') !== String(i % 2 === 0))
        throw Error('Selection did not toggle');
    }
    await new Promise((done) => setTimeout(done, 200));
  });
  const rails = {};
  if (page.viewportSize().width < 900) rails.handDrag = await measureTouchDrag(page, measure);
  await page.evaluate((s) => sessionStorage.setItem('miaoyu.game.v2:/', s), late);
  await page.reload({ waitUntil: 'networkidle' });
  // Let the restore toast disappear. Observe one complete spark pulse on an
  // otherwise idle table without adding a sampling loop to the main thread.
  await page.waitForTimeout(2500);
  const tableIdle = await measure(async () => {
    if (!document.querySelector('[data-bomb-mark][data-danger="high"]'))
      throw Error('Missing late-game danger mark');
    await new Promise((done) => setTimeout(done, 1500));
  }, false);
  await page.evaluate(() => {
    window.scrollAcross = async (selector) => {
      const row = document.querySelector(selector);
      const distance = row.scrollWidth - row.clientWidth;
      if (distance < 80) throw Error('No horizontal overflow: ' + selector);
      const fromRight = row.scrollLeft > distance / 2;
      for (let i = 1; i <= 90; ++i) {
        row.scrollLeft = distance * (fromRight ? 1 - i / 90 : i / 90);
        await window.nextFrame();
      }
      await window.nextFrame();
      if (Math.abs(row.scrollLeft - (fromRight ? 0 : distance)) > 2)
        throw Error('Could not reach the edge of ' + selector);
    };
  });
  if (page.viewportSize().width < 900) {
    rails.handScroll = await measure(() => window.scrollAcross('#scrollHand'));
  }
  rails.discardOpen = await measure(async () => {
    await window.press(document.querySelector('#centerPlay [aria-expanded]'), 1250);
    if (document.querySelectorAll('[data-discard-rows] [data-type]').length !== 51)
      throw Error('Incomplete discard row');
  });
  rails.discardScroll = await measure(() => window.scrollAcross('[data-discard-rows]'));
  await page.evaluate((s) => sessionStorage.setItem('miaoyu.game.v2:/', s), placement);
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#bombPlacement input[type=range]').waitFor();
  await page.waitForTimeout(1800);
  const depth = await measure(async () => {
    const slider = document.querySelector('#bombPlacement input[type=range]');
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    const count = Number(slider.max) - 1;
    if (count !== 36) throw Error('Unexpected number of depths');
    // Drive the real controlled input, including the two exposed ends.
    for (let i = 1; i <= 90; ++i) {
      const value = 1 + Math.abs(count - ((count / 2 + i) % (count * 2)));
      set.call(slider, value);
      slider.dispatchEvent(new Event('input', { bubbles: true }));
      await window.nextFrame();
      if (slider.getAttribute('aria-valuetext') !== '从牌顶数第 ' + value + ' 张')
        throw Error('Depth caption did not track input');
    }
    await new Promise((done) => setTimeout(done, 350));
    if (!slider.isConnected || document.querySelectorAll('[data-spread-card]').length !== count + 1)
      throw Error('Lost a card or finalized the placement');
  });
  return { cold, catalog, opening, selection, tableIdle, ...rails, depth };
}
