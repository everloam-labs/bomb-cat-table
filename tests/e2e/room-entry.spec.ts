import { test, expect, tapCard, revealTools } from './fixtures';
import { privateRoom } from './private-room';

test('long duplicate names keep their identifiers when selecting and managing eight seats', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const name = '爱吃炸鸡的橘猫队长';
  const room = await privateRoom(page, 9, 0, Array(8).fill(name));
  const badges = page.locator('[data-seat] [data-name-suffix]');
  await expect(badges).toHaveText(['·2', '·3', '·4', '·5', '·6', '·7', '·8']);
  expect(
    await badges.evaluateAll((items) =>
      items.every((el) => {
        const seat = el.closest('[data-seat]')!.getBoundingClientRect();
        const number = el.getBoundingClientRect();
        return number.left >= seat.left && number.right <= seat.right - 2 && number.width > 0;
      }),
    ),
  ).toBe(true);
  await tapCard(page, 'target');
  await page.locator('#play').tap();
  await page.locator('#seat-7').tap();
  await expect(page.locator('#current [data-name-suffix]')).toHaveText('·8');
  await page.locator('#commands').getByText('取消').tap();
  await page.locator('#commands').getByText('取消').tap();
  room.draw();
  await expect(page.locator('#current [data-name-suffix]')).toHaveText('·2');
  await expect(page.locator('[data-turn-order] [data-name-suffix]')).toHaveText('·3');
  await revealTools(page);
  await page.getByRole('button', { name: '电脑托管' }).tap();
  const last = page.locator('#tableDropdown button').filter({ hasText: name + '·8' });
  await last.tap();
  await expect(last).toHaveAttribute('aria-pressed', 'true');
  expect(
    room
      .snapshot()
      .state!.p.filter((p) => p.takeover)
      .map((p) => p.name),
  ).toEqual([name + '·8']);
});

test('a mistyped room number stays editable and a closed invitation cannot reopen it', async ({
  page,
  request,
}) => {
  await page.goto('/?room=0000');
  const code = page.locator('#codeInput');
  await page.locator('#joinRoomBtn').tap();
  await expect(page.getByRole('status').filter({ hasText: '房间不存在' })).toBeVisible();
  await expect(code).toHaveValue('0000');
  expect((await request.get('/api/rooms/0000')).status()).toBe(404);
  await page.locator('#createRoomBtn').tap();
  const live = await page.locator('#roomCodeText').innerText();
  await expect(page.locator('#onlineLounge')).toContainText('玩家 1');
  await page.getByRole('button', { name: '离开房间' }).tap();
  await code.fill(live);
  await page.locator('#joinRoomBtn').tap();
  await expect(page.getByRole('status').filter({ hasText: '已失效' })).toBeVisible();
  await expect(page.locator('#roomCodeText')).toHaveCount(0);
});
