import { expect, load, restore, sessions, test } from './fixtures';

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
