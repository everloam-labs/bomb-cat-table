import { type WebSocketRoute } from '@playwright/test';
import { test, expect } from './fixtures';
import { virtualMic } from './voice';

test('cancel a pending join without letting a late handshake replace a solo game', async ({
  page,
}) => {
  let handshake: WebSocketRoute | undefined;
  await page.routeWebSocket(/\/ws\?room=/, (route) => {
    route.onMessage(() => {
      handshake = route;
    });
  });
  await page.goto('/?room=ABCD');
  await page.locator('#joinRoomBtn').tap();
  await expect.poll(() => !!handshake).toBe(true);
  await page.getByRole('button', { name: '取消连接' }).tap();
  await page.locator('#tabSolo').tap();
  await page.locator('#lobbyStart').tap();
  handshake!.send(JSON.stringify({ type: 'joined', code: 'ABCD', token: 'late' }));
  await expect(page.locator('#arena')).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('bombcat.room.token:ABCD'))).toBeNull();
  await expect(page).not.toHaveURL(/room=/);
});

test('microphone survives an outage, reannounces once, and stops on a rejected rejoin', async ({
  page,
}) => {
  await virtualMic(page);
  let current: WebSocketRoute | undefined;
  let attempts = 0;
  const live: boolean[] = [];
  const room = {
    type: 'room',
    phase: 'lobby',
    code: 'ABCD',
    roster: [{ seat: 0, name: '阿橘', avatar: 0 }],
    mySeat: 0,
    seatRevision: 0,
    maxSeats: 2,
    voicePeers: [],
    isHost: true,
    fillBots: true,
  };
  await page.routeWebSocket(/\/ws\?room=/, (route) => {
    current = route;
    route.onMessage((data) => {
      const message = JSON.parse(String(data));
      if (message.type === 'join') {
        attempts++;
        if (attempts === 3) {
          route.send(JSON.stringify({ type: 'error', message: '房间不存在' }));
          return;
        }
        route.send(JSON.stringify({ type: 'joined', code: 'ABCD', token: 'seat' }));
        route.send(JSON.stringify(room));
        route.send(JSON.stringify(room));
      } else if (message.type === 'rtc_state') live.push(message.joined);
    });
  });
  await page.goto('/?room=ABCD');
  await page.locator('#joinRoomBtn').tap();
  await page.locator('#roomMic').tap();
  await expect.poll(() => live).toEqual([true]);
  await current!.close();
  await expect(page.getByRole('alert')).toContainText('重新连接');
  expect(await page.evaluate(() => window.micTrack?.readyState)).toBe('live');
  await expect.poll(() => live).toEqual([true, true]);
  await current!.close();
  await expect(page.getByRole('alert')).toContainText('已断开');
  await expect(page.locator('#roomMic')).toHaveAttribute('aria-label', '加入语音');
  expect(await page.evaluate(() => window.micTrack?.readyState)).toBe('ended');
  expect(attempts).toBe(3);
});
