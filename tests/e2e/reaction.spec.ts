import type { WebSocketRoute } from '@playwright/test';
import type { Card, Room } from '../../web/src/game/types';
import { expect, restore, test } from './fixtures';

test('a favor aimed at me names the requester before I decide and after I pass', async ({
  page,
}) => {
  await restore(page, 12, 'dbb', 3);
  await expect(page.locator('#hintline')).toHaveText('团子向你索要 1 张牌 · 生效后由你选牌');
  await page.getByRole('button', { name: '详情' }).tap();
  await expect(page.getByRole('dialog')).toContainText('团子向你索要 1 张牌');
  await page.getByRole('button', { name: '返回牌桌' }).tap();
  await page.getByRole('button', { name: '放行' }).tap();
  await expect(page.locator('#play')).toHaveText('交给团子');
  await expect(page.locator('#play')).toBeDisabled();
});

test('a veto keeps the original favor target visible to the third player', async ({ page }) => {
  await restore(page, 1307, 'dbb', 3);
  await expect(page.locator('#current')).toHaveText('要反否决吗？');
  await expect(page.locator('#hintline')).toHaveText(
    '团子向乌龙索要 1 张牌 · 已被否决，反否决可恢复',
  );
  await page.getByRole('button', { name: '详情' }).tap();
  await expect(page.getByRole('dialog')).toContainText('团子向乌龙索要 1 张牌');
});

test('a triple identifies the opponent and the requested card', async ({ page }) => {
  await restore(page, 314, 'dbb', 3);
  await expect(page.locator('#hintline')).toHaveText(
    '团子对乌龙打出「三张」，要「泻火」 · 尚未生效',
  );
});

test('a play without a target only names the source', async ({ page }) => {
  await restore(page, 5, 'dbb', 3);
  await expect(page.locator('#hintline')).toHaveText('团子打出「预见未来」 · 尚未生效');
});

test('rotated room names stay readable across a veto and a counter', async ({ page }) => {
  const { createRoom } = require('../../server/room-core.cjs');
  const { rand } = require('../helpers.cjs');
  const room = createRoom('ABCD', { rng: rand(4671), now: () => 1000 });
  const source = '住在月亮背面的小橘猫';
  const target = '今天只想躺在窗台晒太阳';
  const [host, guest, viewer] = [source, target, '阿蓝'].map((name) => room.join({ name }).token);
  room.configure(host, { maxSeats: 3, fillBots: false });
  room.start(host);
  const favor = room.snapshotFor(host).state.p[0].h.find((card: Card) => card.type === 'favor');
  expect(room.act(host, { action: 'play', ids: [favor.id], target: 1 }).ok).toBe(true);
  const snapshot = (): Room => room.snapshotFor(viewer);
  let peer: WebSocketRoute;
  await page.routeWebSocket(/\/ws\?room=/, (route) => {
    peer = route;
    route.onMessage((data) => {
      if (JSON.parse(String(data)).type !== 'join') return;
      route.send(JSON.stringify({ type: 'joined', code: room.code, token: viewer }));
      route.send(JSON.stringify(snapshot()));
    });
  });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/?room=' + room.code);
  await page.locator('#joinRoomBtn').tap();
  const hint = page.locator('#hintline');
  const action = source + '向' + target + '索要 1 张牌 · ';
  await expect(hint).toHaveText(action + '你无需交牌');
  expect(await hint.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  for (const [player, status] of [
    [guest, '已被否决，反否决可恢复'],
    [host, '已恢复，可再次否决'],
  ]) {
    const reactionId = snapshot().state!.reactionId;
    expect(room.act(player, { action: 'react', stop: true, reactionId }).ok).toBe(true);
    peer!.send(JSON.stringify(snapshot()));
    await expect(hint).toHaveText(action + status);
  }
});
