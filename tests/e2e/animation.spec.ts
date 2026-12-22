import { test, expect, restore, handCard, lastMoves } from './fixtures';

test.use({
  viewport: { width: 1366, height: 850 },
  deviceScaleFactor: 1,
  isMobile: false,
  hasTouch: false,
  reducedMotion: 'no-preference',
});

test(
  'the music note follows playback, silence and reduced motion',
  { tag: '@music-controls' },
  async ({ page }) => {
    await restore(page, 15, '', 3);
    const button = page.locator('#bgmBtn');
    const note = button.locator('svg');
    const animations = () => note.evaluate((el) => el.getAnimations().length);
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(await animations()).toBe(0);
    await page.getByRole('button', { name: '声音设置' }).click();
    await expect.poll(animations).toBe(1);
    const timing = await note.evaluate((el) => {
      const effect = el.getAnimations()[0].effect as KeyframeEffect;
      const frames = effect.getKeyframes();
      return {
        duration: effect.getTiming().duration,
        peaks: frames
          .filter((frame) => frame.transform !== frames[0].transform)
          .map((frame) => frame.computedOffset),
      };
    });
    expect(timing.duration).toBe(1500);
    expect(timing.peaks).toHaveLength(2);
    expect(timing.peaks[1] - timing.peaks[0]).toBeCloseTo(0.5);
    await page.locator('#bgm').press('Home');
    await expect.poll(animations).toBe(0);
    await page.locator('#bgm').press('ArrowRight');
    await expect.poll(animations).toBe(1);
    await button.click();
    await expect.poll(animations).toBe(0);
    await expect(note).toHaveCSS('transform', 'none');
    await button.click();
    await expect.poll(animations).toBe(1);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect.poll(animations).toBe(0);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect.poll(animations).toBe(1);
  },
);

test('a released card continues from the drag position and meets the discard once', async ({
  page,
}) => {
  await restore(page, 42, '', 4);
  await page.getByRole('button', { name: '电脑设置' }).click();
  await page.getByRole('button', { name: '1×', exact: true }).click();
  const button = handCard(page, 'reverse');
  const box = (await button.boundingBox())!;
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y - 205, { steps: 10 });
  const preview = page.locator('[data-drag-preview]');
  await expect(preview).toBeVisible();
  const release = (await preview.boundingBox())!;
  const frames = page.evaluate(
    () =>
      new Promise<number[][]>((resolve) => {
        const start = performance.now();
        const points: number[][] = [];
        function sample() {
          const travel = document.querySelector('[data-flight="play"]');
          const destination = document.querySelector('#centerPlay [data-discard-face]');
          if (travel && destination) {
            const rect = travel.getBoundingClientRect();
            const target = destination.getBoundingClientRect();
            const x = rect.x + rect.width / 2,
              y = rect.y + rect.height / 2;
            const distance = Math.hypot(
              x - target.x - target.width / 2,
              y - target.y - target.height / 2,
            );
            points.push([x, y, distance, Number(getComputedStyle(destination).opacity)]);
          }
          if ((points.length && !travel) || performance.now() - start > 1500)
            return resolve(points);
          requestAnimationFrame(sample);
        }
        sample();
      }),
  );
  await page.mouse.up();
  const path = await frames;
  expect(path.length).toBeGreaterThan(2);
  expect(Math.max(...path.map((p) => p[1]))).toBeLessThan(release.y + release.height / 2 + 10);
  expect(path.at(-1)![2]).toBeLessThan(20);
  expect(path.filter((p) => p[2] > 40).every((p) => p[3] < 0.05)).toBe(true);
  await expect(page.locator('[data-drag-preview],[data-flight="play"]')).toHaveCount(0);
  await expect(page.locator('#centerPlay [data-type=reverse]')).toHaveCount(1);
  expect((await lastMoves(page)).filter((m) => m[0] === 'play')).toHaveLength(1);
});

for (const speed of [0.5, 1, 2, 4]) {
  test('a draw lands and shows the face exactly once at ' + speed + '×', async ({ page }) => {
    await restore(page, 0);
    await page.getByRole('button', { name: '电脑设置' }).click();
    await page
      .getByRole('button', { name: new RegExp('^' + String(speed).replace('.', '\\.') + '×') })
      .click();
    await page.getByRole('button', { name: '收起下拉栏' }).click();
    const sample = await page.evaluate(async () => {
      document.getElementById('draw')!.click();
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const slot = document.querySelector('#hand [aria-label="翻牌中"]');
      return {
        hidden: slot && getComputedStyle(slot).visibility === 'hidden',
        duplicate: !!slot?.querySelector('[data-type]'),
        log: document.querySelector('[role=log] li:last-child')?.textContent,
      };
    });
    expect(sample).toEqual({
      hidden: true,
      duplicate: false,
      log: expect.stringContaining('你摸到了一张牌'),
    });
    await expect(page.locator('#hand img[src="/art/back.svg"]')).toHaveCount(0);
    await expect(page.locator('#hand [data-type]')).toHaveCount(5);
    await expect(page.locator('#hand [aria-label="翻牌中"]')).toHaveCount(0);
    expect((await lastMoves(page)).filter((m) => m[0] === 'draw')).toHaveLength(1);
  });
}
