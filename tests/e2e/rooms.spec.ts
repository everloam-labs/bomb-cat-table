import { virtualMic } from './voice';
import { type Page } from '@playwright/test';
import { test as base, expect } from './fixtures';
declare global {
  interface Window {
    roomSocket: WebSocket;
    sentMoves: number;
  }
}
const test = base.extend<{ guest: Page; relay: RTCIceServer }>({
  relay: async ({}, use, info) => {
    const Turn = require('node-turn');
    const credential = crypto.randomUUID();
    const port = 13782 + info.parallelIndex;
    const minPort = 17770 + info.parallelIndex * 32;
    const server = new Turn({
      listeningPort: port,
      listeningIps: ['127.0.0.1'],
      relayIps: ['127.0.0.1'],
      minPort,
      maxPort: minPort + 31,
      realm: 'localhost',
      authMech: 'long-term',
      credentials: { loopback: credential },
      debugLevel: 'OFF',
    });
    server.start();
    try {
      await use({ urls: 'turn:127.0.0.1:' + port, username: 'loopback', credential });
    } finally {
      server.stop();
    }
  },
  guest: async ({ browser, baseURL }, use) => {
    const context = await browser.newContext({
      baseURL,
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      reducedMotion: 'reduce',
    });
    const errors: string[] = [];
    await context.addInitScript(() => {
      if (location.protocol === 'http:') localStorage.setItem('miao.bgm', 'off');
    });
    context.on('weberror', (error) => errors.push(error.error().message));
    await context.route('**/*', (route) =>
      new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort(),
    );
    try {
      await use(await context.newPage());
    } finally {
      await context.close();
    }
    expect(errors).toEqual([]);
  },
});
async function lobby(host: Page, guest: Page) {
  await host.goto('/');
  await host.getByRole('tab', { name: '好友开房' }).tap();
  await host.locator('#nickInput').fill('房主阿橘');
  await host.locator('#createRoomBtn').tap();
  const code = await host.locator('#roomCodeText').innerText();
  expect(code).toMatch(/^[A-Z0-9]{4}$/);
  await host.getByRole('button', { name: '2 人局', exact: true }).tap();
  // Configuration is server-authoritative. Wait for each broadcast to land.
  await expect(host.getByRole('button', { name: '2 人局', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const fill = host.getByLabel('空位由电脑自动补齐');
  await fill.tap();
  await expect(fill).not.toBeChecked();
  await expect(host.locator('#startRoomBtn')).toBeDisabled();
  await guest.goto('/?room=' + code);
  await expect(guest.locator('#codeInput')).toHaveValue(code);
  await guest.locator('#nickInput').fill('蓝猫来客');
  await guest.locator('#joinRoomBtn').tap();
  await expect(guest.locator('#roomCodeText')).toHaveText(code);
  await expect(guest.locator('#startRoomBtn')).toBeDisabled();
  await expect(host.locator('#onlineLounge')).toContainText('蓝猫来客');
  await expect(host.locator('#startRoomBtn')).toBeEnabled();
  return code;
}

test('a guest can paste the entire copied invitation and join the host', async ({
  page,
  guest,
}) => {
  await page.goto('/');
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: (text: string) => sessionStorage.setItem('copied', text) },
    });
  });
  await page.getByRole('tab', { name: '好友开房' }).tap();
  await page.locator('#createRoomBtn').tap();
  const code = await page.locator('#roomCodeText').innerText();
  await page.getByRole('button', { name: '复制邀请链接' }).tap();
  const invitation = await page.evaluate(() => sessionStorage.getItem('copied') ?? '');
  expect(invitation).toBe(page.url() + ' （可直接粘贴）');

  await guest.goto('/');
  await guest.getByRole('tab', { name: '好友开房' }).tap();
  const input = guest.getByRole('textbox', { name: '房号' });
  const paste = (text: string) =>
    input.evaluate((element, value) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/plain', value);
      element.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, clipboardData }));
    }, text);
  await input.fill('ab12');
  await expect(input).toHaveValue('AB12');
  await input.fill('https://example.org/?room=qx42（可直接粘贴）');
  await expect(input).toHaveValue('QX42');
  await paste('http://127.0.0.1:8765/?room=QMRU');
  await expect(input).toHaveValue('QMRU');
  await paste('https://example.org/?from=chat&room=x9yz#lobby');
  await expect(input).toHaveValue('X9YZ');
  await paste('https://example.org/?from=chat');
  await expect(guest.getByText('邀请链接中没有有效房号')).toBeVisible();
  await expect(input).toHaveValue('X9YZ');
  await paste(invitation);
  await expect(input).toHaveValue(code);
  await guest.locator('#joinRoomBtn').tap();
  await expect(guest.locator('#roomCodeText')).toHaveText(code);
});

test('two players join, send an emote, draw, reconnect and leave independently', async ({
  page,
  guest,
}) => {
  const code = await lobby(page, guest);
  await page.locator('#startRoomBtn').tap();
  await expect(page.locator('#seat-1')).toContainText('蓝猫来客');
  await expect(guest.locator('#seat-1')).toContainText('房主阿橘');
  await expect(guest.locator('#stock')).toBeDisabled();
  await expect(page.locator('#stock')).toBeEnabled();
  const hand = await guest.locator('#hand').innerText();
  await guest.locator('#faceBtn').tap();
  const option = guest.locator('#faces button').first();
  const caption = await option.innerText();
  await option.tap();
  await expect(page.locator('#seat-1 img[alt]:not([alt=""])')).toBeVisible();
  const bubble = page.locator('#seat-1 [data-emote-side="below"]');
  await expect(bubble).toHaveText(caption);
  await expect(bubble).toHaveCSS('pointer-events', 'none');
  const seat = (await page.locator('#seat-1').boundingBox())!;
  const box = (await bubble.boundingBox())!;
  expect(box.y).toBeGreaterThan(seat.y + seat.height);
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await expect(guest.locator('#faceBtn svg')).toHaveAttribute('data-mood', 'sent');
  await expect(page.locator('#faceBtn svg')).toHaveAttribute('data-mood', 'idle');
  const stock = await guest.locator('#stock').innerText();
  await page.locator('#draw').tap();
  await expect(guest.locator('#stock')).not.toHaveText(stock);
  await expect(page.locator('#stock')).not.toHaveText(stock);
  if (await page.getByRole('button', { name: '牌顶', exact: true }).count()) {
    await page.getByRole('button', { name: /藏在第/ }).tap();
  }
  await expect(guest.locator('#stock')).toBeEnabled();
  await guest.reload();
  await expect(guest.locator('#stock')).toBeEnabled();
  expect(await guest.locator('#hand').innerText()).toBe(hand);
  expect(await guest.evaluate(() => sessionStorage.getItem('miaoyu.game.v2:/'))).toBeNull();
  await guest.getByRole('button', { name: '房间设置' }).tap();
  await guest.getByRole('region', { name: '房间设置' }).getByText('离开房间').tap();
  await guest.getByText('确认离开').tap();
  await expect(guest.locator('#joinRoomBtn')).toBeVisible();
  await expect(guest).not.toHaveURL(/room=/);
  expect(
    await guest.evaluate((code) => sessionStorage.getItem('bombcat.room.token:' + code), code),
  ).toBeNull();
  await expect(page.locator('#seat-1')).toContainText('托管');
});

test('a dropped WebSocket rejoins the original seat without replaying a move', async ({
  page,
  guest,
}) => {
  await page.addInitScript(() => {
    window.sentMoves = 0;
    const Native = window.WebSocket;
    window.WebSocket = class extends Native {
      constructor(url: string | URL, protocols?: string | string[]) {
        super(url, protocols);
        window.roomSocket = this;
      }
      send(data: Parameters<WebSocket['send']>[0]) {
        if (typeof data === 'string' && JSON.parse(data).type === 'act') window.sentMoves++;
        super.send(data);
      }
    };
  });
  await lobby(page, guest);
  await page.locator('#startRoomBtn').tap();
  const before = await page.locator('#stock').innerText();
  await page.locator('#draw').tap();
  await expect(page.locator('#stock')).not.toHaveText(before);
  const after = await page.locator('#hand').innerText();
  const stock = await page.locator('#stock').innerText();
  await page.evaluate(() => window.roomSocket.close(1000));
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0, { timeout: 9000 });
  await expect(page.locator('#seat-1')).toContainText('蓝猫来客');
  expect(await page.locator('#hand').innerText()).toBe(after);
  expect(await page.locator('#stock').innerText()).toBe(stock);
  expect(await page.evaluate(() => window.sentMoves)).toBe(1);
});
test('two browser WebRTC peers connect using virtual microphones, mute and hang up', async ({
  page,
  guest,
  relay,
}) => {
  await Promise.all([virtualMic(page, relay), virtualMic(guest, relay)]);
  await lobby(page, guest);
  for (const p of [page, guest]) {
    expect(await p.evaluate(() => String(navigator.mediaDevices.getUserMedia))).toContain(
      'createOscillator',
    );
  }
  await page.locator('#roomMic').tap();
  await guest.locator('#roomMic').tap();
  await expect(page.locator('#roomMic')).toHaveAttribute('aria-label', '语音中');
  await expect(guest.locator('#roomMic')).toHaveAttribute('aria-label', '语音中');
  for (const tab of [page, guest]) {
    await expect
      .poll(
        () =>
          tab.evaluate(
            () =>
              window.rtcPeers.some((pc) => pc.connectionState === 'connected') &&
              Array.from(document.querySelectorAll('audio')).some(
                (a) => a.srcObject instanceof MediaStream && a.srcObject.active,
              ),
          ),
        { timeout: 8000 },
      )
      .toBe(true);
    await expect
      .poll(() =>
        tab.evaluate(async () => {
          const report = await window.rtcPeers[0].getStats();
          let packets = 0;
          report.forEach((stat) => {
            if (stat.type === 'inbound-rtp') packets += stat.packetsReceived;
          });
          return packets;
        }),
      )
      .toBeGreaterThan(0);
  }
  await page.locator('#roomMic').tap();
  await page.getByRole('button', { name: '关闭麦克风' }).tap();
  await expect(page.locator('#roomMic')).toHaveAttribute('aria-label', '已静音');
  await page.getByRole('button', { name: '退出语音' }).tap();
  await expect(page.locator('#roomMic')).toHaveAttribute('aria-label', '加入语音');
  await expect
    .poll(() =>
      guest.evaluate(
        () => Array.from(document.querySelectorAll('audio')).filter((a) => a.srcObject).length,
      ),
    )
    .toBe(0);
  await expect(guest.locator('#roomCodeText')).toBeVisible();
});

test(
  'a call lowers the music without losing manual volume or mute preferences',
  { tag: '@music-controls' },
  async ({ page, guest }) => {
    await virtualMic(page);
    await lobby(page, guest);
    await page.locator('#roomMic').tap();
    await expect(page.locator('#roomMic')).toHaveAttribute('aria-label', '语音中');
    expect(await page.evaluate(() => localStorage.getItem('miao.bgmVol'))).toBeNull();
    await page.locator('#startRoomBtn').tap();
    await expect(page.locator('#micBtn')).toHaveAttribute('aria-label', '语音中');
    await page.getByRole('button', { name: '声音设置' }).tap();
    await page.getByRole('button', { name: '背景音乐开关' }).tap();
    const music = page.locator('#bgm');
    await expect(music).toHaveValue('24');
    await music.press('ArrowRight');
    await expect(music).toHaveValue('25');
    const preference = () =>
      page.evaluate(() => [localStorage.getItem('miao.bgm'), localStorage.getItem('miao.bgmVol')]);
    expect(await preference()).toEqual(['off', '0.25']);
    await page.getByRole('button', { name: '声音设置' }).tap();
    const shortcut = page.locator('#bgmBtn');
    await expect(shortcut).toHaveAttribute('aria-pressed', 'false');
    await shortcut.tap();
    expect(await preference()).toEqual(['on', '0.25']);
    await shortcut.tap();
    await expect(page.locator('#micBtn')).toHaveAttribute('aria-label', '语音中');
    await page.locator('#micBtn').tap();
    await page.getByRole('button', { name: '退出语音' }).tap();
    await expect(page.locator('#micBtn')).toHaveAttribute('aria-label', '加入语音');
    expect(await preference()).toEqual(['off', '0.25']);
  },
);
