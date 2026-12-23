import { privateRoom } from './private-room';
import { test, expect, revealTools } from './fixtures';

test.use({
  viewport: { width: 1141, height: 829 },
  hasTouch: false,
  isMobile: false,
  deviceScaleFactor: 1,
  reducedMotion: 'no-preference',
});

test('a hand inspection stays open when another player draws and the turn changes', async ({
  page,
}) => {
  const guest = await privateRoom(page, 3);
  const card = page.locator('[data-hand-id]').first();
  const type = (await card.getByRole('img').getAttribute('data-type'))!;
  await card.click();
  const detail = page.locator('#tableDropdown').getByRole('img');
  await expect(detail).toHaveAttribute('data-type', type);
  await expect(card).toHaveAttribute('aria-pressed', 'false');
  guest.draw();
  await expect(page.locator('#draw')).toBeEnabled();
  await expect(detail).toHaveAttribute('data-type', type);
  await expect(card).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: '收起下拉栏' }).click();
  await expect(detail).toHaveCount(0);
});

test('a guest can only delegate their own seat and still sees room controls', async ({ page }) => {
  const guest = await privateRoom(page, 3);
  await revealTools(page);
  await page.getByRole('button', { name: '电脑托管' }).click();
  const dropdown = page.locator('[data-table-dropdown]');
  await expect(dropdown.getByRole('button', { name: /布丁/ })).toBeDisabled();
  const mine = dropdown.getByRole('button', { name: /^你 ·/ });
  await mine.click();
  await expect(mine).toHaveAttribute('aria-pressed', 'true');
  expect(guest.snapshot().state!.p[0].takeover).toBe(true);
  await mine.click();
  await expect(mine).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: '房间设置' }).click();
  await expect(dropdown.getByText('复制邀请链接')).toBeVisible();
  await expect(dropdown.getByRole('switch')).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('a rotated observer sees the public bomb count and no replay on a repeated snapshot', async ({
  page,
}) => {
  const observer = await privateRoom(page, 1);
  await observer.resolveAction('catomic');
  const bombs = page.locator('[data-flight=catomic] [data-type=bomb]');
  await expect(bombs).toHaveCount(2);
  observer.broadcast();
  await expect(bombs).toHaveCount(0);
  observer.broadcast();
  await revealTools(page);
  await page.getByRole('button', { name: '声音设置' }).click();
  await page.keyboard.press('Escape');
  await expect(bombs).toHaveCount(0);
});

test('a rotated bottom draw keeps the opponent’s hand private', async ({ page }) => {
  const observer = await privateRoom(page, 3);
  await observer.resolveAction('bottom');
  const draw = page.locator('[data-effect=bottom] [data-flight=draw]');
  await expect(draw.locator('[src="/art/back.svg"]')).toHaveCount(1);
  await expect(draw.locator('[data-type]')).toHaveCount(0);
  await expect(draw).toHaveCount(0);
});

test('room placement and sound controls remain usable together while defusing', async ({
  page,
}) => {
  const owner = await privateRoom(page, 0, 0);
  await revealTools(page);
  await page.getByRole('button', { name: '声音设置' }).click();
  owner.draw();
  await expect(page.locator('#bombPlacement')).toBeAttached();
  await expect(page.getByRole('region', { name: '声音设置' })).toBeVisible();
  await page.locator('#bgm').press('ArrowLeft');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: '牌顶', exact: true }).click();
  await expect(page.locator('#bgm')).toBeVisible();
  await page.locator('.main-action').click();
  await expect.poll(() => owner.snapshot().state!.event.mode).toBe('insert');
  expect(owner.snapshot().state!.p[0].known[0]?.type).toBe('bomb');
  const insert = page.locator('[data-flight=insert]');
  await expect(insert).toHaveCount(1);
  await expect(page.locator('#bombPlacement [data-lift-edge]')).toHaveCount(1);
  await expect(page.locator('#stock')).toBeHidden();
  await expect(page.locator('#risk')).toBeHidden();
  owner.broadcast();
  await expect(insert).toHaveCount(0);
  await expect(page.locator('#bombPlacement')).toHaveCount(0);
  await expect(page.locator('#stock')).toBeVisible();
  await expect(page.locator('#stock b')).toHaveText(owner.snapshot().state!.deck.length + ' 张');
  await expect(page.locator('#risk')).toBeVisible();
});

test('a guest sees only a neutral face-down return when the host hides a bomb', async ({
  page,
}) => {
  const guest = await privateRoom(page, 0);
  guest.draw();
  await expect(page.locator('.defuse-notice')).toContainText('正在藏炸弹');
  await expect(page.locator('#stock')).toBeVisible();
  guest.hide();
  const insert = page.locator('[data-flight=insert]');
  await expect(insert.locator('img[src="/art/back.svg"]')).toHaveCount(1);
  await expect(insert.locator('[data-type]')).toHaveCount(0);
  await expect(page.locator('#bombPlacement, [data-lift-edge]')).toHaveCount(0);
});
