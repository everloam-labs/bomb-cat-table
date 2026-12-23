import type { Page, WebSocketRoute } from '@playwright/test';
import type { Card, Room } from '../../web/src/game/types';
import { expect, restore, test } from './fixtures';
import { privateRoom } from './private-room';

async function expectDirection(page: Page, source: number, target: number, icon: string) {
  const line = page.locator('[data-target-line]');
  await expect(line).toHaveCount(1);
  await expect(line).toHaveAttribute('data-source', String(source));
  await expect(line).toHaveAttribute('data-target', String(target));
  await expect(line).toHaveCSS('pointer-events', 'none');
  const start = page.locator('#seat-' + source);
  const end = page.locator(target ? '#seat-' + target : '#self');
  await expect(start).toHaveAttribute('data-effect-source', 'true');
  await expect(end.locator('[data-target-icon=' + icon + ']')).toBeVisible();
  await expect(page.locator('[data-focus]')).toHaveCount(0);
  await expect(page.getByRole('log')).toBeVisible();
  const from = (await start.boundingBox())!;
  const to = (await end.boundingBox())!;
  await expect
    .poll(() =>
      line
        .locator('path')
        .first()
        .evaluate(
          (path: SVGPathElement, { from, to }) => {
            if (!path.getAttribute('d')) return false;
            const origin = path.getPointAtLength(0);
            const tip = path.getPointAtLength(path.getTotalLength());
            return (
              // A tight row attaches the dot just outside the active seat's badge.
              origin.x >= from.x - 8 &&
              origin.x <= from.x + from.width + 8 &&
              tip.x >= to.x &&
              tip.x <= to.x + to.width &&
              tip.y >= to.y - 12 &&
              tip.y <= to.y + to.height + 40
            );
          },
          { from, to },
        ),
    )
    .toBe(true);
}

test('a favor aimed at me names the requester before I decide and after I pass', async ({
  page,
}) => {
  await restore(page, 12, 'dbb', 3);
  await expectDirection(page, 1, 0, 'request');
  await expect(page.locator('#hintline')).toHaveText('团子向你索要 1 张牌 · 生效后由你选牌');
  await page.getByRole('button', { name: '详情' }).tap();
  await expect(page.locator('#stage #tableChoices')).toContainText('团子向你索要 1 张牌');
  await page.getByRole('button', { name: '收起详情' }).tap();
  await page.getByRole('button', { name: '放行' }).tap();
  await expect(page.locator('#play')).toHaveText('交给团子');
  await expect(page.locator('#play')).toBeDisabled();
  await expectDirection(page, 1, 0, 'request');
  await page.locator('[data-hand-id]').first().tap();
  await page.locator('#play').tap();
  await expect(
    page.locator('[data-target-line], [data-effect-source], [data-target-icon]'),
  ).toHaveCount(0);
});

test('a veto keeps the original favor target visible to the third player', async ({ page }) => {
  await restore(page, 1307, 'dbb', 3);
  await expect(page.locator('#current')).toHaveText('要反否决吗？');
  await expect(page.locator('#hintline')).toHaveText(
    '团子向乌龙索要 1 张牌 · 已被否决，反否决可恢复',
  );
  await page.getByRole('button', { name: '详情' }).tap();
  await expect(page.locator('#stage #tableChoices')).toContainText('团子向乌龙索要 1 张牌');
});

test('a triple identifies the opponent and the requested card', async ({ page }) => {
  await restore(page, 314, 'dbb', 3);
  await expectDirection(page, 1, 2, 'take');
  await expect(page.locator('#hintline')).toHaveText(
    '团子对乌龙打出「三张」，要「泻火」 · 尚未生效',
  );
});

test('a play without a target only names the source', async ({ page }) => {
  await restore(page, 5, 'dbb', 3);
  await expect(page.locator('[data-target-line], [data-target-icon]')).toHaveCount(0);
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
  await expectDirection(page, 1, 2, 'request');
  expect(await hint.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  for (const [player, status] of [
    [guest, '已被否决，反否决可恢复'],
    [host, '已恢复，可再次否决'],
  ]) {
    const reactionId = snapshot().state!.reactionId;
    expect(room.act(player, { action: 'react', stop: true, reactionId }).ok).toBe(true);
    peer!.send(JSON.stringify(snapshot()));
    await expect(hint).toHaveText(action + status);
    await expectDirection(page, 1, 2, 'request');
    await expect(page.locator('[data-target-line][data-negated]')).toHaveCount(
      player === guest ? 1 : 0,
    );
  }
});

test('a rotated spectator follows an exchange through a resize and a repeat snapshot', async ({
  page,
}) => {
  const observer = await privateRoom(page, 2);
  observer.play('swap_hand', 2);
  await expectDirection(page, 2, 1, 'exchange');
  await page.setViewportSize({ width: 900, height: 600 });
  observer.broadcast();
  await expectDirection(page, 2, 1, 'exchange');
  await page.setViewportSize({ width: 844, height: 390 });
  await expectDirection(page, 2, 1, 'exchange');
});

test('a targeted attack points to my own avatar and clears when resolved', async ({ page }) => {
  const guest = await privateRoom(page, 0);
  await expect(page.locator('[data-target-line]')).toHaveCount(0);
  guest.play('target', 1);
  await expectDirection(page, 2, 0, 'attack');
  guest.resolvePlay();
  await expect(page.locator('[data-target-line]')).toHaveCount(0);
});

test('a pair connects the first and last opposing seats without covering the pile labels', async ({
  page,
}) => {
  const guest = await privateRoom(page, 53, 7, [
    '团子',
    '乌龙',
    '麻薯',
    '泡芙',
    '阿橘',
    '墨墨',
    '青豆',
    '花卷',
  ]);
  guest.play('leaf', 6, 2);
  for (const [width, height] of [
    [390, 844],
    [320, 568],
    [900, 600],
  ]) {
    await page.setViewportSize({ width, height });
    await expectDirection(page, 1, 7, 'take');
    const risk = (await page.locator('#risk').boundingBox())!;
    await expect
      .poll(() =>
        page
          .locator('[data-target-line] path')
          .first()
          .evaluate((el) => el.getBoundingClientRect().bottom),
      )
      .toBeLessThan(risk.y);
  }
});
