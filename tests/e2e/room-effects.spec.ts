import type { Page, WebSocketRoute } from '@playwright/test';
import type { Card, Room } from '../../web/src/game/types';
import { test, expect } from './fixtures';

test.use({
  viewport: { width: 1141, height: 829 },
  hasTouch: false,
  isMobile: false,
  deviceScaleFactor: 1,
  reducedMotion: 'no-preference',
});

// Deliver actual rotated, masked snapshots, controlling just the transport
// and the reaction deadline to make every seat's observation reproducible.
async function privateRoom(page: Page, seed: number, seat = 1) {
  const { createRoom } = require('../../server/room-core.cjs');
  const { rand } = require('../helpers.cjs');
  let resolve: () => void;
  const room = createRoom('ABCD', {
    rng: rand(seed),
    now: () => 1000,
    scheduleTimer: (cb: () => void) => (resolve = cb),
  });
  const seats = ['布丁', '花卷', '小九'].map((name) => room.join({ name }).token);
  const host = seats[0],
    viewer = seats[seat];
  room.configure(host, { maxSeats: 3, fillBots: false });
  room.start(host);
  const snapshot = (): Room => room.snapshotFor(viewer);
  let peer: WebSocketRoute;
  function broadcast() {
    const data = snapshot();
    expect(data.state!.deck.every((c) => c === null)).toBe(true);
    peer.send(JSON.stringify(data));
  }
  await page.routeWebSocket(/\/ws\?room=/, (route) => {
    peer = route;
    route.onMessage((msg) => {
      const m = JSON.parse(String(msg));
      if (m.type === 'join') {
        route.send(JSON.stringify({ type: 'joined', code: room.code, token: viewer }));
        broadcast();
      } else if (m.type === 'toggleTakeover') {
        expect(room.toggleTakeover(viewer, m.seat).ok).toBe(true);
        broadcast();
      } else if (m.type === 'act') {
        expect(room.act(viewer, m).ok).toBe(true);
        broadcast();
      }
    });
  });
  await page.goto('/?room=' + room.code);
  await page.locator('#joinRoomBtn').click();
  await expect(page.locator('#arena')).toBeVisible();
  return {
    snapshot,
    broadcast,
    draw: () => {
      expect(room.act(host, { action: 'draw' }).ok).toBe(true);
      broadcast();
    },
    hide: () => {
      expect(room.act(host, { action: 'hide', at: 0 }).ok).toBe(true);
      broadcast();
    },
    resolveAction: async (type: string) => {
      const card = room.snapshotFor(host).state.p[0].h.find((c: Card) => c.type === type);
      expect(room.act(host, { action: 'play', ids: [card.id] }).ok).toBe(true);
      broadcast();
      await expect(page.locator('#centerPlay button [data-type="' + type + '"]')).toBeAttached();
      resolve();
      broadcast();
    },
  };
}

test('a guest can only delegate their own seat and still sees room controls', async ({ page }) => {
  const guest = await privateRoom(page, 3);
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
  owner.broadcast();
  await expect(insert).toHaveCount(0);
  await expect(page.locator('#bombPlacement')).toHaveCount(0);
});

test('a guest sees only a neutral face-down return when the host hides a bomb', async ({
  page,
}) => {
  const guest = await privateRoom(page, 0);
  guest.draw();
  await expect(page.locator('.defuse-notice')).toContainText('正在藏炸弹');
  guest.hide();
  const insert = page.locator('[data-flight=insert]');
  await expect(insert.locator('img[src="/art/back.svg"]')).toHaveCount(1);
  await expect(insert.locator('[data-type]')).toHaveCount(0);
  await expect(page.locator('#bombPlacement, [data-lift-edge]')).toHaveCount(0);
});
