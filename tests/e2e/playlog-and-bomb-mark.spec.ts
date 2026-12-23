import { expect, load, restore, sessions, test, lastMoves, revealTools } from './fixtures';

test('play log highlights players, skill cards, defuse, and bomb alerts cleanly', async ({
  page,
}) => {
  const game = sessions.create(4, 17);
  // Advance until we have both a skill card play and at least one bomb defusal in the log.
  for (let i = 0; i < 60; i++) {
    const { s } = game;
    if (s.phase === 'end') break;
    const hasSkill = s.log.some((e) => e.mode === 'play' && e.faces.length === 1);
    const hasDefuse = s.log.some((e) => e.mode === 'defuse');
    if (hasSkill && hasDefuse && game.humanAction() && s.phase === 'turn') break;
    if (game.humanAction()) {
      if (s.phase === 'defuse') expect(game.insert(0)).toBe(true);
      else if (s.phase === 'reaction') expect(game.react(0, false)).toBe(true);
      else if (s.phase === 'favor') expect(game.gift(s.p[0].h[0].id)).toBe(true);
      else if (s.phase === 'alter') expect(game.alter(s.pending!.top!.map((c) => c.id))).toBe(true);
      else if (s.phase === 'reclaim') expect(game.reclaim(game.reclaimOptions()[0].id)).toBe(true);
      else {
        const skill = s.p[0].h.find((c) =>
          ['future', 'shuffle', 'skip', 'reverse'].includes(c.type),
        );
        if (skill) expect(game.play([skill.id])).toBe(true);
        else expect(game.draw()).toBe(true);
      }
    } else {
      expect(game.advanceBots()).toBe(true);
    }
  }
  await load(page, game);
  const log = page.getByRole('log', { name: '牌谱' });
  await expect(log).toBeVisible();
  await expect(log.locator('[data-log-token="skill"]').first()).toBeVisible();
  await expect(log.locator('[data-log-token="bomb"]').first()).toBeVisible();
  await expect(log.locator('[data-log-token="defuse"]').first()).toBeVisible();
  await expect(log.locator('[data-log-tone="bomb"]').first()).toBeVisible();
  // The initial deal entry mentions bombs but should not render as an active bomb alert row.
  await expect(log.locator('li').first()).not.toHaveAttribute('data-log-tone', 'bomb');
  const overflowX = await log.evaluate((el) => el.scrollWidth > el.clientWidth);
  expect(overflowX).toBe(false);
});

test('bomb mark tracks opponent and self defusals across turns', async ({ page }) => {
  await restore(page, 0, 'dbdbb');
  // Seat 1 has already defused 1 bomb in the restored history; self has 0 so far.
  await expect(page.locator('#seat-1 [data-bomb-mark="1"]')).toBeVisible();
  await expect(page.locator('#seat-1 [data-bomb-mark="1"]')).toHaveAttribute('data-danger', 'warm');
  await expect(page.locator('#self [data-bomb-mark]')).toHaveCount(0);
  // Self draws and defuses a bomb.
  await page.locator('#stock').tap();
  await expect(page.locator('#stage #bombPlacement')).toBeVisible();
  await expect(page.locator('#self [data-bomb-mark="1"]')).toBeVisible();
  await expect(page.locator('#self [data-bomb-mark="1"]')).toHaveAttribute('data-danger', 'warm');
  // Place the bomb on top so seat 1 draws it next.
  await page.getByText('牌顶', { exact: true }).tap();
  await page.getByRole('button', { name: '藏在第 1 张' }).tap();
  await expect(page.locator('#self [data-bomb-mark="1"]')).toBeVisible();
});

test('fresh game hides bomb marks until someone defuses a bomb', async ({ page }) => {
  await restore(page, 22, '', 8);
  await expect(page.locator('[data-bomb-mark]')).toHaveCount(0);
});

test('the second defuse keeps the spark aligned without animating SVG geometry', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await restore(page, 11, 'dbdbdbbdibbbbb');
  const badge = page.locator('#seat-1 [data-bomb-mark="2"]');
  const spark = badge.locator('.bomb-mark-spark');
  await expect(badge).toHaveAttribute('data-danger', 'high');
  await expect(spark).toBeVisible();
  await expect(spark).toHaveCSS('animation-name', 'bomb-spark-pulse');
  for (const [width, height] of [
    [390, 844],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    const aligned = await spark.evaluate((el) => {
      const icon = el.parentElement!.getBoundingClientRect();
      const light = el.querySelector('circle')!.getBoundingClientRect();
      return (
        el instanceof HTMLElement &&
        light.left > icon.left + icon.width / 2 &&
        light.bottom < icon.top + icon.height / 2 &&
        getComputedStyle(el, '::before').animationName === 'bomb-spark-glow'
      );
    });
    expect(aligned).toBe(true);
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(spark).toHaveCSS('animation-name', 'none');
  await expect(spark).toBeVisible();
  await expect(badge).toHaveText('×2');
});

test.describe('desktop play log', () => {
  test.use({
    viewport: { width: 1440, height: 900 },
    hasTouch: false,
    isMobile: false,
    deviceScaleFactor: 1,
  });

  test('wheel scroll keeps the reading position until the reader returns to the bottom', async ({
    page,
  }) => {
    const game = await restore(page, 5, 'dbbbbbbdbbbbbbdbbb', 4);
    const log = page.getByRole('log', { name: '牌谱' });
    const entries = log.locator('li');
    const draw = async () => {
      expect(game.draw()).toBe(true);
      while (game.advanceBots()) {
        // Advance the reference game to the next human decision.
      }
      await page.locator('#draw').click();
      await expect(entries).toHaveCount(game.s.log.length);
      await expect(entries.last()).toHaveText(game.s.event.text);
    };
    await expect(entries.last()).toBeInViewport({ ratio: 1 });
    await expect(entries.first()).not.toBeInViewport();
    await log.hover();
    await page.mouse.wheel(0, -1200);
    await expect(entries.first()).toBeInViewport({ ratio: 1 });
    await draw();
    await expect(entries.first()).toBeInViewport({ ratio: 1 });
    await expect(entries.last()).not.toBeInViewport();
    await log.hover();
    await page.mouse.wheel(0, 1600);
    await expect(entries.last()).toBeInViewport({ ratio: 1 });
    await draw();
    await expect(entries.last()).toBeInViewport({ ratio: 1 });
    await log.getByRole('button').last().click();
    await expect(page.locator('#tableDropdown').getByRole('img')).toBeVisible();
    await expect(log).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
});

test('the log clears the piles and controls and sits just above the desktop hand', async ({
  page,
}) => {
  await restore(page, 5, 'dbbbbbbdbbbbbbdbbb', 4);
  const log = page.getByRole('log');
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [568, 320],
    [844, 390],
    [900, 600],
    [1280, 720],
    [1440, 900],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(log).toBeInViewport({ ratio: 1 });
    await expect(log.locator('li').last()).toBeInViewport({ ratio: 1 });
    const issues = await log.evaluate((node) => {
      const box = node.getBoundingClientRect();
      const blocked = [];
      for (const el of document.querySelectorAll(
        '#stock, #centerPlay, .player-controls, #scrollHand, #opponents',
      )) {
        const r = el.getBoundingClientRect();
        if (box.left < r.right && box.right > r.left && box.top < r.bottom && box.bottom > r.top)
          blocked.push(el.id || el.className);
      }
      if (innerWidth >= 900 && innerHeight >= 600) {
        const hand = document.querySelector('#scrollHand')!.getBoundingClientRect();
        if (box.left < innerWidth / 2 || hand.top - box.bottom > 12) blocked.push('placement');
      }
      return blocked;
    });
    expect(issues, width + '×' + height).toEqual([]);
  }
});

test('the table shows moves in order and keeps the live log when a tool closes', async ({
  page,
}) => {
  const game = await restore(page, 0);
  const log = page.getByRole('log', { name: '牌谱' });
  await expect(log).toBeVisible();
  await expect(page.getByRole('button', { name: /牌谱/ })).toHaveCount(0);
  await expect(log.locator('li')).toHaveText([game.s.event.text]);
  await page.locator('#stock').tap();
  expect(game.draw()).toBe(true);
  expect(game.advanceBots()).toBe(true);
  await expect(log.locator('li')).toHaveText(game.s.log.map((e) => e.text).reverse());
  await expect(log.locator('li').last()).toBeInViewport();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('#draw')).toBeEnabled();
  await revealTools(page);
  await page.getByRole('button', { name: '声音设置' }).tap();
  await expect(page.locator('#tableDropdown')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#tableDropdown')).toHaveCount(0);
  await expect(log).toBeVisible();
  expect((await lastMoves(page)).filter(([move]) => move === 'draw')).toHaveLength(1);
});
