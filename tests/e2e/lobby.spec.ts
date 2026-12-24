import { centerOf, dragAcross } from './touch';
import { test, expect, restore, revealTools } from './fixtures';
const rules = require('../../dist/engine.js');
const { CODEX_GROUPS: groups } = require('../../shared/card-meta.js');

test('the production catalog keeps captions and closes with one Back after a tap', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('#lobby')).toBeVisible();
  const resources = await page.evaluate(() =>
    Array.from(document.scripts).map((s) => new URL(s.src).pathname),
  );
  expect(resources).toContain('/core/engine.js');
  expect(resources.join(' ')).not.toMatch(/react-grab|table\.js|motion\.js|online\.js|hand\.js/);
  expect(await page.evaluate(() => '__REACT_GRAB__' in window)).toBe(false);
  await page.locator('#lobbyCodex').tap();
  const dialog = page.locator('#lobby article[data-lobby-page]');
  await expect(dialog.locator('[data-type]')).toHaveCount(rules.keys.length);
  for (const group of groups) {
    await dialog.getByRole('button', { name: new RegExp(group.label) }).tap();
    await expect(dialog.locator('[data-type]')).toHaveCount(group.types.length);
  }
  const card = groups.at(-1).types[0];
  const face = dialog.getByRole('figure', { name: rules.name(card), exact: true });
  await face.tap();
  await expect(page.locator('[role=dialog], [data-sheet]')).toHaveCount(0);
  await expect(face).toContainText(rules.C[card].hint);
  await expect(dialog.locator('[data-type]')).toHaveCount(groups.at(-1).types.length);
  await page.goBack();
  await expect(dialog).toHaveCount(0);
  await page.locator('#lobbyGuide').tap();
  await expect(dialog.getByText('活到最后就赢了')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

for (const [width, height, n] of [
  [320, 568, 8],
  [375, 667, 2],
  [390, 844, 4],
  [568, 320, 8],
  [844, 390, 8],
  [1366, 850, 8],
]) {
  test(
    'lobby, table and menu at ' + width + '×' + height + ' with ' + n + ' seats',
    async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto('/');
      await page.getByRole('button', { name: n + ' 人局', exact: true }).tap();
      await expect(page.locator('#lobbyStart')).toContainText(String(n));
      await page.locator('#lobbyStart').tap();
      await expect(page.locator('[data-seat]')).toHaveCount(n - 1);
      await expect(page.locator('[data-hand-id]')).toHaveCount(rules.startingHandSize);
      await expect(page.locator('#draw')).toBeEnabled();
      const problems = await page.evaluate(() => {
        const problems: string[] = [];
        function box(el: Element) {
          return el.getBoundingClientRect();
        }
        const menu = box(document.querySelector('nav[aria-label="牌桌设置"]')!);
        const intersects = (a: DOMRect, b: DOMRect) =>
          a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        const risk = box(document.querySelector('#risk')!);
        const stock = box(document.querySelector('#stock')!);
        const actions = box(document.querySelector('#commands')!);
        for (const el of document.querySelectorAll(
          '[data-seat],#stock,#draw,#faceBtn,#bgmBtn,[data-tool],#hand',
        )) {
          const r = box(el);
          if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)
            problems.push('clipped ' + el.id);
          if (el.hasAttribute('data-seat') && r.right > menu.left && r.top < menu.bottom)
            problems.push('menu overlaps ' + el.id);
          if (el.hasAttribute('data-seat') && (intersects(r, stock) || intersects(r, risk)))
            problems.push('deck overlaps ' + el.id);
        }
        if (intersects(stock, actions)) problems.push('deck overlaps actions');
        return problems;
      });
      expect(problems).toEqual([]);
      await page.locator('#faceBtn').tap();
      await expect(page.locator('#faces')).toBeVisible();
      await page.locator('#faces button').first().tap();
      await expect(page.locator('#self [alt]:not([alt=""])')).toBeVisible();
      await revealTools(page);
      await page.getByRole('button', { name: '电脑设置' }).tap();
      const dropdown = page.locator('[data-table-dropdown]');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await dropdown.getByRole('button', { name: /0.5×/ }).tap();
      await expect(dropdown.getByRole('button', { name: /0.5×/ })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      await revealTools(page);
      await page.getByRole('button', { name: '声音设置' }).tap();
      await expect(dropdown.getByRole('button', { name: '背景音乐开关' })).toHaveAttribute(
        'aria-pressed',
        'false',
      );
      await page.getByRole('button', { name: '牌局设置' }).tap();
      await dropdown.getByText('返回主页').tap();
      await dropdown.getByText('确认离开').tap();
      await expect(page.locator('#lobby')).toBeVisible();
      expect(await page.evaluate(() => sessionStorage.getItem('miaoyu.game.v2:/'))).toBeNull();
    },
  );
}

test(
  'the desktop music shortcut and menu share one saved switch without changing other tracks',
  { tag: '@music-controls' },
  async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 850 });
    await restore(page, 7, '', 3);
    const shortcut = page.getByRole('button', { name: '背景音乐', exact: true });
    await expect(shortcut).toHaveAttribute('aria-pressed', 'true');
    await shortcut.tap();
    await expect(shortcut).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.reload();
    await expect(shortcut).toHaveAttribute('aria-pressed', 'false');

    await revealTools(page);
    await page.getByRole('button', { name: '声音设置' }).tap();
    const menu = page.getByRole('region', { name: '声音设置' });
    const music = menu.getByRole('button', { name: '背景音乐开关' });
    await expect(music).toHaveAttribute('aria-pressed', 'false');
    for (const name of ['牌桌音效开关', '角色语音开关']) {
      await expect(menu.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true');
    }
    await music.tap();
    await revealTools(page);
    await page.getByRole('button', { name: '声音设置' }).tap();
    await expect(shortcut).toHaveAttribute('aria-pressed', 'true');
    await shortcut.press('Space');
    await expect(shortcut).toHaveAttribute('aria-pressed', 'false');
    await shortcut.press('Enter');
    await expect(shortcut).toHaveAttribute('aria-pressed', 'true');
  },
);

test('opening and restarting reserve the controls until the deal finishes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const checkOpening = async () => {
    const commands = page.locator('#commands');
    await expect(page.locator('[data-opening]')).toBeAttached();
    await expect(page.locator('#current')).toHaveText('');
    await expect(commands.locator('button')).toHaveCount(0);
    await expect(page.locator('#hintline')).toHaveText('');
    const before = await commands.boundingBox();
    await expect(page.locator('#draw')).toBeEnabled();
    await expect(page.locator('#current')).toHaveText('你先手');
    expect(await commands.boundingBox()).toEqual(before);
    await expect(page.locator('#hand')).toBeVisible();
  };
  await page.locator('#lobbyStart').tap();
  await checkOpening();
  await revealTools(page);
  await page.getByRole('button', { name: '牌局设置' }).tap();
  await page.getByText('换人数').tap();
  await page.getByRole('button', { name: /开始 .* 人局/ }).tap();
  await checkOpening();
});

test('a seat sweep commits on release and a cancelled or vertical sweep keeps the roster', async ({
  page,
  browserName,
}) => {
  await page.goto('/');
  const sizes = page.locator('#lobbySeats');
  const at = (n: number) => centerOf(sizes.getByRole('button', { name: n + ' 人局' }));
  const first = await at(2),
    last = await at(8);
  const current = sizes.locator('[aria-pressed=true]');
  await dragAcross(page, first, { x: last.x, y: last.y + 90 });
  if (browserName === 'chromium') await dragAcross(page, first, last, 6, true);
  await expect(current).toHaveAccessibleName('4 人局');
  await dragAcross(page, first, last);
  await expect(page.locator('#lobbyStart')).toHaveText('开始 8 人局');
  await dragAcross(page, last, first);
  await expect(current).toHaveAccessibleName('2 人局');
  await sizes.getByRole('button', { name: '5 人局' }).tap();
  await expect(current).toHaveAccessibleName('5 人局');
});
