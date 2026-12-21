import { test, expect, lastMoves, restore } from './fixtures';

test.use({ reducedMotion: 'no-preference' });

for (const [width, height, players] of [
  [900, 600, 8],
  [320, 568, 8],
  [1440, 900, 2],
  [390, 844, 2],
]) {
  test(
    'the original bomb face sits between the adjacent backs at ' + width + 'px',
    async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height });
      const game =
        players === 8
          ? await restore(page, 0, 'd', 8)
          : await restore(page, 2, 'dbdbdbdbbbbddbdbd');
      const row = page.locator('#bombPlacement');
      const slider = row.getByRole('slider');
      const bomb = row.locator('[data-spread-card=bomb]');
      const max = game.s.deck.length;
      await expect(row.locator('[data-spread-card]')).toHaveCount(max + 1);
      await expect(slider).toHaveValue(String(Math.floor(max / 2) + 1));
      for (const key of ['', 'Home', 'ArrowLeft', 'ArrowLeft', 'End', 'ArrowRight']) {
        if (key) await slider.press(key);
        const rank = Number(await slider.inputValue());
        const depth = max + 1 - rank;
        await expect(bomb).toHaveCSS('z-index', String(depth));
        const view = await bomb.evaluate((el) => {
          const face = el.querySelector('[data-type]')!;
          const title = face.firstElementChild!;
          const box = title.getBoundingClientRect();
          // Hit-test only the faces, through the native range input used for dragging.
          const cards = el.parentElement!.querySelectorAll<HTMLElement>('[data-spread-card]');
          cards.forEach((card) => (card.style.pointerEvents = 'auto'));
          const front = (x: number, y: number) =>
            document.elementsFromPoint(x, y).find((node) => node.hasAttribute('data-spread-card'));
          const uncovered = [box.top + 3, box.bottom - 3].every(
            (y) => front(box.right - 3, y) === el,
          );
          const card = face.getBoundingClientRect();
          const art = face.querySelector<HTMLElement>('.paper-illustration')!;
          const centered = Math.abs(art.offsetLeft * 2 + art.offsetWidth - face.clientWidth) <= 2;
          const original =
            centered &&
            art.offsetWidth > face.clientWidth * 0.95 &&
            Math.abs(art.offsetTop / face.clientHeight - 0.2) < 0.02;
          const pose = new DOMMatrix(getComputedStyle(el).transform);
          const stack = (fraction: number) => {
            const x = face.clientWidth * fraction;
            const y = face.clientHeight * 0.29;
            return document
              .elementsFromPoint(
                card.x + card.width / 2 + pose.a * x + pose.c * y,
                card.y + card.height / 2 + pose.b * x + pose.d * y,
              )
              .filter((node) => node.hasAttribute('data-spread-card'))
              .map((node) => node.getAttribute('data-spread-card'));
          };
          // More backs may overlap the next one in a dense row.
          const left = stack(-0.28).slice(0, 2),
            right = stack(0.28).slice(-2);
          const clear =
            card.top > document.querySelector('#opponents')!.getBoundingClientRect().bottom;
          cards.forEach((item) => item.style.removeProperty('pointer-events'));
          return {
            direction: getComputedStyle(title).writingMode,
            uncovered,
            original,
            left,
            right,
            clear,
          };
        });
        expect(view).toEqual({
          direction: 'vertical-rl',
          uncovered: true,
          original: true,
          left: depth ? ['bomb', String(depth - 1)] : ['bomb'],
          right: depth < max ? [String(depth), 'bomb'] : ['bomb'],
          clear: true,
        });
        const label = (await bomb.locator('[data-type] > span').first().boundingBox())!;
        await page.mouse.click(label.x + label.width / 2, label.y + label.height / 2);
        await expect(slider).toHaveValue(String(rank), { timeout: 500 });
      }
      expect((await lastMoves(page)).at(-1)).toEqual(['draw']);
    },
  );
}

test('clicking the spread slides the bomb, then dragging can change the target before confirmation', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  const game = await restore(page, 0, 'dbdbb');
  await page.locator('#stock').click();
  const row = page.locator('#bombPlacement');
  const slider = row.getByRole('slider');
  const bomb = row.locator('[data-selected=true]');
  await expect(bomb).toBeVisible();
  await expect
    .poll(async () => {
      const end = await row.locator('[data-spread-card]').nth(-2).boundingBox();
      const bounds = await row.boundingBox();
      return end!.x + end!.width - bounds!.x - bounds!.width;
    })
    .toBeGreaterThan(0);
  const box = (await row.boundingBox())!;
  const start = (await bomb.boundingBox())!;
  const path = page.evaluate(async () => {
    const row = document.getElementById('bombPlacement')!;
    const bomb = row.querySelector<HTMLElement>('[data-spread-card=bomb]')!;
    const positions = [];
    const until = performance.now() + 2500;
    while (performance.now() < until) {
      await new Promise(requestAnimationFrame);
      // Undo the quarter-card lift along the tilted card's own axis.
      const css = getComputedStyle(bomb);
      const pose = new DOMMatrix(css.transform);
      const x = pose.e + (pose.c * parseFloat(css.height)) / 4;
      positions.push(x);
      if (Math.abs(x) < 0.1) break;
    }
    return positions;
  });
  await slider.click({ position: { x: 4, y: box.height / 2 } });
  const frames = await path;
  expect(frames.some((x) => x > 2 && x < start.x - box.x - 2)).toBe(true);
  expect(frames.at(-1)).toBeCloseTo(0, 0);
  await expect(slider).toHaveValue(String(game.s.deck.length));

  const bottom = (await bomb.boundingBox())!;
  const y = bottom.y + bottom.height / 8;
  const sweep = row.evaluate(async (row) => {
    const cards = Array.from(row.querySelectorAll('[data-spread-card]'));
    const face = cards.pop()!;
    const lift = parseFloat(getComputedStyle(face).height) / 4;
    const matrix = (el: Element) => new DOMMatrix(getComputedStyle(el).transform);
    const travel =
      parseFloat(getComputedStyle(row).width) - parseFloat(getComputedStyle(face).width);
    const left = matrix(face);
    const right = matrix(cards[cards.length - 1]);
    const samples = [];
    const end = performance.now() + 3000;
    while (performance.now() < end) {
      await new Promise(requestAnimationFrame);
      const m = matrix(face);
      // Undo the quarter-card lift to recover the slot. The neighbouring
      // backs must bracket both its angle and its height at every depth.
      const x = m.e + m.c * lift;
      const y = m.f + m.d * lift;
      const backs = cards.map(matrix);
      const hi = backs.find((b) => b.e >= x) ?? right;
      const lo = backs.findLast((b) => b.e <= x) ?? {
        e: 0,
        b: left.b,
        f: left.f + left.d * lift,
      };
      const u = hi.e === lo.e ? 0 : (x - lo.e) / (hi.e - lo.e);
      const error = Math.abs(m.b - (lo.b + u * (hi.b - lo.b)));
      const offset = Math.abs(y - (lo.f + u * (hi.f - lo.f)));
      samples.push({ tilt: m.b, error, offset, y });
      if (x >= travel - 0.1) break;
    }
    return samples;
  });
  await page.mouse.move(bottom.x + bottom.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 4, y, { steps: 15 });
  await expect(slider).toHaveValue('1');
  const samples = await sweep;
  expect(samples[0].tilt).toBeLessThan(-0.15);
  expect(samples.at(-1)!.tilt).toBeGreaterThan(0.15);
  expect(Math.min(...samples.map((s) => s.y))).toBeLessThan(samples[0].y - 20);
  expect(Math.max(...samples.map((s) => s.error))).toBeLessThan(0.01);
  expect(Math.max(...samples.map((s) => s.offset))).toBeLessThan(2);
  await expect.poll(async () => (await bomb.boundingBox())!.x).toBeGreaterThan(start.x);
  await page.mouse.move(box.x + 4, y);
  await page.mouse.up();
  await expect(slider).toHaveValue(String(game.s.deck.length));
  await page.locator('.main-action').click();
  expect((await lastMoves(page)).filter(([move]) => move === 'insert')).toEqual([
    ['insert', game.s.deck.length - 1],
  ]);
});

test('the spread follows an arc, turns the bomb into the gap, then lifts the free edge and sweeps left', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  await restore(page, 0, 'dbdbb');
  await page.locator('#stock').click();
  const row = page.locator('#bombPlacement');
  await row.waitFor();
  const motion = await row.evaluate(async (row) => {
    const backs = row.querySelectorAll<HTMLElement>(
      '[data-spread-card]:not([data-spread-card=bomb])',
    );
    const first = backs[0],
      last = backs[backs.length - 1];
    const middle = row.querySelector<HTMLElement>('[data-spread-card=bomb]')!;
    const width = last.offsetWidth;
    const center = (el: Element) => {
      const box = el.getBoundingClientRect();
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    const position = (el: Element) =>
      (center(el).x - row.getBoundingClientRect().left - width / 2) / (row.clientWidth - width);
    const until = performance.now() + 5000;
    let opening = false;
    while (performance.now() < until) {
      await new Promise(requestAnimationFrame);
      const right = position(last);
      if (Math.abs(position(first)) < 0.01 && right > 0.1 && right < 0.87) opening = true;
      if (right > 0.997) break;
    }
    const arc = Math.min(center(first).y, center(last).y) - center(backs[6]).y;
    const bombY = center(middle).y;
    const seatedY = bombY + middle.offsetHeight / 4;
    document.querySelector<HTMLButtonElement>('.main-action')!.click();
    const states = new Set<string>();
    while (row.isConnected && performance.now() < until) {
      await new Promise(requestAnimationFrame);
      if (!row.isConnected) break;
      const edge = last.querySelector('[data-lift-edge]');
      const transform = edge && new DOMMatrix(getComputedStyle(edge).transform);
      if (center(middle).y < bombY - 4) states.add('raised');
      const face = middle.querySelector('[data-type]')?.parentElement;
      const direction = face && new DOMMatrix(getComputedStyle(face).transform).m11;
      const raised = center(middle).y < bombY - width * 0.11;
      const tucked =
        Number(getComputedStyle(middle).zIndex) < Number(getComputedStyle(last).zIndex);
      if (raised && direction !== null && direction !== undefined) {
        if (direction > 0.95) states.add('face up');
        if (Math.abs(direction) < 0.8) states.add('turning');
        if (direction < -0.95) states.add('face down');
      }
      if (tucked && direction && direction < -0.95 && center(middle).y >= seatedY - 1)
        states.add('inserted');
      if (
        transform &&
        transform.m13 > 0.22 &&
        transform.m12 < -0.05 &&
        getComputedStyle(edge!).transformOrigin.startsWith('0px')
      )
        states.add('lifted');
      if (position(last) < 0.74 && position(last) > 0.15 && Math.abs(position(first)) < 0.01)
        states.add('gathering');
      if (position(last) < -0.12) states.add('returned');
    }
    return { opening, arc, states: [...states] };
  });
  expect(motion.opening).toBe(true);
  expect(motion.arc).toBeGreaterThan(20);
  expect(motion.states).toEqual([
    'raised',
    'face up',
    'turning',
    'face down',
    'inserted',
    'lifted',
    'gathering',
    'returned',
  ]);
  await expect(row).toHaveCount(0);
  expect((await lastMoves(page)).filter(([m]) => m === 'insert')).toEqual([['insert', 8]]);
});

test('the top slot lifts the flipped bomb itself and resize releases the table', async ({
  page,
}) => {
  await page.setViewportSize({ width: 900, height: 600 });
  await restore(page, 145, 'dbdbdbdbbbbdibbbbdbbbbdbbdbdbdbdbbbd');
  await page.getByRole('button', { name: '牌顶', exact: true }).click();
  await page.locator('.main-action').click();
  await expect(page.locator('[data-flight=insert] [data-lift-edge]')).toHaveCount(1);
  await expect(page.getByRole('slider', { name: '藏雷位置' })).toHaveCount(0);
  await page.setViewportSize({ width: 1024, height: 700 });
  await expect(page.locator('#bombPlacement, [data-flight=insert]')).toHaveCount(0);
  expect((await lastMoves(page)).at(-1)).toEqual(['insert', 0]);
  await expect(page.locator('.main-action')).toBeEnabled();
});

test('a bomb drawn from an otherwise empty deck returns as a single card', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  await restore(page, 1, 'dbdbdbdbdbbdbbbbdbdbdbdbbbdbbd');
  await expect(page.getByRole('slider', { name: '藏雷位置' })).toBeDisabled();
  await expect(page.locator('[data-spread-card]')).toHaveCount(1);
  await expect(page.locator('#risk')).toHaveText('等待藏回');
  await page.locator('.main-action').click();
  await expect(page.locator('[data-flight=insert]')).toHaveCount(1);
  await expect(page.locator('#bombPlacement')).toHaveCount(0);
  expect((await lastMoves(page)).filter(([m]) => m === 'insert')).toEqual([['insert', 0]]);
});
