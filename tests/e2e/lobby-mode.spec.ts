import { test, expect } from './fixtures';

test('switching game modes keeps the lobby and its shortcuts in place', async ({ page }) => {
  await page.goto('/');
  const layout = () =>
    page.evaluate(() => {
      const lobby = document.getElementById('lobby')!;
      const boxes = [
        '[data-lobby-page=fan]',
        '.signboard',
        '#lobbyTitle',
        '[aria-label="游戏模式"]',
        '[role=tabpanel][data-state=active]',
        '#lobbyCodex',
        '#lobbyGuide',
        '#lobbyPwaInstall',
      ].map((selector) => {
        const { x, y, width, height } = lobby.querySelector(selector)!.getBoundingClientRect();
        return [x, y, width, height];
      });
      return { boxes, scroll: lobby.scrollTop, overflow: lobby.scrollHeight - lobby.clientHeight };
    });

  for (const [width, height, seats] of [
    [390, 844, 4],
    [320, 568, 4],
    [320, 568, 8],
    [375, 667, 4],
    [568, 320, 8],
    [844, 390, 4],
    [768, 1024, 4],
    [900, 600, 8],
    [1440, 900, 4],
    [1440, 900, 8],
  ]) {
    const scenario = width + '×' + height + ', ' + seats + ' seats';
    await page.setViewportSize({ width, height });
    await page.getByRole('button', { name: seats + ' 人局', exact: true }).tap();
    const solo = await layout();
    if (height >= 390) expect(solo.overflow, scenario).toBeLessThanOrEqual(1);
    await page.getByRole('tab', { name: '好友开房' }).tap();
    await expect(page.locator('#nickInput')).toBeVisible();
    expect(await layout(), scenario).toEqual(solo);
    await expect(page.getByRole('tabpanel')).toHaveCount(1);
    await expect(page.locator('#lobbyStart')).toBeHidden();
    await page.getByRole('tab', { name: '单机牌桌' }).tap();
    await expect(page.locator('#lobbyStart')).toContainText(seats + ' 人局');
    expect(await layout(), scenario).toEqual(solo);
    await expect(page.getByRole('textbox')).toHaveCount(0);
  }
});

test('keyboard switching keeps the room draft and skips inactive controls', async ({ page }) => {
  await page.goto('/');
  const solo = page.getByRole('tab', { name: '单机牌桌' });
  const online = page.getByRole('tab', { name: '好友开房' });
  await solo.press('ArrowRight');
  await expect(page.getByRole('tabpanel', { name: '好友开房' })).toBeVisible();
  await page.locator('#nickInput').fill('小桔');
  await page.locator('#codeInput').fill('MIAO');
  await online.press('ArrowLeft');
  await expect(page.getByRole('tabpanel', { name: '单机牌桌' })).toBeVisible();
  await page.locator('#lobbyStart').press('Tab');
  await expect(page.locator('#lobbyCodex')).toBeFocused();
  await solo.press('ArrowRight');
  await expect(page.locator('#nickInput')).toHaveValue('小桔');
  await expect(page.locator('#codeInput')).toHaveValue('MIAO');
});
