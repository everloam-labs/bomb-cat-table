import { test, expect, lastMoves, restore } from './fixtures';

for (const side of ['left', 'right']) {
  test('the next draw respects a tap at the ' + side + ' end of the fan', async ({ page }) => {
    // An attack gives this player another draw immediately after defusing.
    const game = await restore(page, 378, 'dbdbbd');
    const top = game.s.deck[0]!;
    const slider = page.locator('#bombPlacement').getByRole('slider');
    const box = (await slider.boundingBox())!;
    await slider.tap({
      position: { x: side === 'right' ? box.width - 10 : 10, y: box.height * 0.7 },
    });
    const index = side === 'right' ? 0 : game.s.deck.length;
    await expect(slider).toHaveValue(String(index + 1));
    await page.getByRole('button', { name: '藏在第 ' + (index + 1) + ' 张' }).tap();
    expect((await lastMoves(page)).at(-1)).toEqual(['insert', index]);
    await page.locator('#draw').tap();
    if (side === 'right') {
      await expect(page.getByRole('region', { name: '本局结算' })).toBeVisible();
    } else {
      await expect(page.locator('[data-hand-id="' + top.id + '"]')).toBeVisible();
    }
  });
}

for (const end of ['top', 'bottom']) {
  test('the last step eases into the ' + end + ' and flips with a small lift', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const now = Date.now();
    await page.clock.install({ time: now });
    await page.clock.pauseAt(now + 1000);
    const game = await restore(page, 0, 'dbdbbd');
    const row = page.locator('#bombPlacement');
    const slider = row.getByRole('slider');
    const top = end === 'top';
    const edge = top ? 'Home' : 'End';
    await slider.press(edge);
    await slider.press(top ? 'ArrowLeft' : 'ArrowRight');
    await page.clock.runFor(1200);
    const sample = () =>
      row.evaluate((el, top) => {
        const backs = el.querySelectorAll('[data-spread-card]:not([data-spread-card=bomb])');
        const face = el.querySelector<HTMLElement>('[data-spread-card=bomb]')!;
        const pose = (node: Element) => new DOMMatrix(getComputedStyle(node).transform);
        const bomb = pose(face);
        const neighbor = pose(backs[top ? backs.length - 1 : 0]);
        return {
          x: bomb.e / face.offsetWidth,
          y: bomb.f / face.offsetHeight,
          back: neighbor.e / face.offsetWidth,
        };
      }, top);
    const near = await sample();
    await slider.press(edge);
    await expect(slider).toHaveValue(String(top ? 1 : game.s.deck.length + 1));
    await page.clock.runFor(80);
    const midway = await sample();
    await page.clock.runFor(300);
    const resting = await sample();
    const travel = resting.x - near.x;
    expect(Math.abs(travel)).toBeLessThan(0.48);
    const progress = (midway.x - near.x) / travel;
    expect(progress).toBeGreaterThan(0);
    expect(progress).toBeLessThan(1);
    await page.locator('.main-action').tap();
    await page.clock.runFor(440);
    const lifted = await sample();
    expect(resting.y - lifted.y).toBeGreaterThan(0.03);
    expect(resting.y - lifted.y).toBeLessThan(0.12);
    expect(Math.abs(lifted.back - resting.back)).toBeLessThan(0.15);
    await page.clock.runFor(1400);
    await expect(row).toHaveCount(0);
    expect((await lastMoves(page)).filter(([move]) => move === 'insert')).toEqual([
      ['insert', top ? 0 : game.s.deck.length],
    ]);
  });
}

test('the mobile preview follows the selected depth along the table arc', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await restore(page, 0, 'dbdbb');
  await page.locator('#stock').tap();
  const row = page.locator('#bombPlacement');
  const slider = row.getByRole('slider');
  const bomb = row.locator('[data-type=bomb]');
  await expect(bomb.locator('span').first()).toHaveCSS('writing-mode', 'vertical-rl');
  await expect(row.locator('[data-spread-card]')).toHaveCount(
    Number(await slider.getAttribute('max')),
  );
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const actions = page.locator('#hintline button');
  await expect(actions.first()).toHaveText('牌底');
  await expect(actions.last()).toHaveText('牌顶');
  await actions.first().tap();
  const box = (await row.boundingBox())!;
  const anchor = () =>
    bomb.evaluate((el) => {
      const css = getComputedStyle(el.parentElement!);
      const pose = new DOMMatrix(css.transform);
      const x = pose.e + (pose.c * parseFloat(css.height)) / 4;
      return { x, right: x + parseFloat(css.width), tilt: pose.b };
    });
  await expect.poll(async () => (await anchor()).x).toBeCloseTo(0, 0);
  expect((await anchor()).tilt).toBeLessThan(0);
  await actions.last().tap();
  await expect(slider).toHaveValue('1');
  await expect.poll(async () => (await anchor()).right).toBeCloseTo(box.width, 0);
  expect((await anchor()).tilt).toBeGreaterThan(0);
  await page.locator('.main-action').tap();
  await expect(row.locator('[data-flight=insert]')).toHaveCount(1);
  await expect(slider).toHaveCount(0);
  await expect(row).toHaveCount(0);
  expect((await lastMoves(page)).filter(([move]) => move === 'insert')).toEqual([['insert', 0]]);
});

test('the exposed bomb stays clear of the seats on a short landscape phone', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  const game = await restore(page, 0, 'dbdbb');
  await page.locator('#stock').tap();
  const row = page.locator('#bombPlacement');
  const bomb = row.locator('[data-spread-card=bomb]');
  await expect(bomb).toBeInViewport({ ratio: 0.99 });
  const top = (await page.locator('#opponents').boundingBox())!;
  expect((await bomb.boundingBox())!.y).toBeGreaterThan(top.y + top.height);
  await page.getByText('牌底', { exact: true }).tap();
  await expect(row.getByRole('slider')).toHaveValue(String(game.s.deck.length));
  await expect(bomb).toBeInViewport({ ratio: 0.99 });
});

test('drag on a narrow eight-seat table, rotate and confirm exactly once', async ({
  page,
  browserName,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const game = await restore(page, 0, 'd', 8);
  const row = page.locator('#stage #bombPlacement');
  const slider = row.getByRole('slider');
  const bomb = row.locator('[data-spread-card=bomb]');
  await expect(row).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('#stock')).toBeHidden();
  await expect(page.locator('#hand')).toBeVisible();
  const box = (await row.boundingBox())!;
  const top = (await page.locator('#opponents').boundingBox())!;
  expect(box.y).toBeGreaterThan(top.y + top.height);
  expect(box.y + box.height).toBeLessThan(
    (await page.locator('.player-controls').boundingBox())!.y,
  );
  const count = game.s.deck.length + 1;
  await page.getByText('牌顶', { exact: true }).tap();
  await expect(slider).toHaveValue('1');
  await expect(bomb).toBeInViewport({ ratio: 0.99 });
  const card = (await bomb.boundingBox())!;
  const x = card.x + card.width / 2,
    y = card.y + card.height / 8;
  const to = box.x + 4;
  if (browserName === 'chromium') {
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }],
      });
    await touch('touchStart', x);
    for (let i = 1; i <= 12; i++) await touch('touchMove', x + ((to - x) * i) / 12);
    await touch('touchEnd', to);
    await cdp.detach();
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(to, y, { steps: 12 });
    await page.mouse.up();
  }
  await expect(slider).toHaveValue(String(count));
  await expect(bomb).toBeInViewport({ ratio: 0.99 });
  await expect(page.locator('.main-action')).toHaveText('藏在第 ' + count + ' 张');
  await page.setViewportSize({ width: 568, height: 320 });
  await expect(slider).toHaveValue(String(count));
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(slider).toHaveValue(String(count));
  await page.getByRole('button', { name: '随机' }).tap();
  const selected = Number(await slider.inputValue());
  expect((await lastMoves(page)).at(-1)).toEqual(['draw']);
  await page.getByRole('button', { name: '藏在第 ' + selected + ' 张' }).tap();
  await expect(row).toHaveCount(0);
  await expect(page.locator('#stock')).toBeVisible();
  expect((await lastMoves(page)).filter(([move]) => move === 'insert')).toEqual([
    ['insert', selected - 1],
  ]);
});
