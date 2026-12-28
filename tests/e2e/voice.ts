import { expect, type Page } from '@playwright/test';
declare global {
  interface Window {
    rtcPeers: RTCPeerConnection[];
    micTrack?: MediaStreamTrack;
  }
}
// Use a silent Web Audio stream and local candidates. No real capture device,
// network STUN service or permission prompt is involved.
export async function virtualMic(page: Page, relay?: RTCIceServer) {
  await page.addInitScript((server) => {
    const native = RTCPeerConnection;
    window.rtcPeers = [];
    Object.defineProperty(window, 'RTCPeerConnection', {
      value: class extends native {
        constructor(config: RTCConfiguration) {
          super(server ? { ...config, iceServers: [server], iceTransportPolicy: 'relay' } : config);
          window.rtcPeers.push(this);
        }
      },
    });
    const devices = navigator.mediaDevices;
    Object.defineProperty(navigator, 'mediaDevices', { value: devices });
    Object.defineProperty(devices, 'getUserMedia', {
      value: async () => {
        const context = new AudioContext();
        const output = context.createMediaStreamDestination();
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        gain.gain.value = 0;
        oscillator.connect(gain).connect(output);
        oscillator.start();
        window.micTrack = output.stream.getAudioTracks()[0];
        return output.stream;
      },
    });
  }, relay);
}

export async function holdToTalk(page: Page, location: 'lobby' | 'table') {
  const trigger = page.locator(location === 'lobby' ? '#roomMic' : '#micBtn');
  const box = (await trigger.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(trigger).toHaveAttribute('aria-label', '正在说话');
  expect(await page.evaluate(() => window.micTrack?.enabled)).toBe(true);
  await page.waitForTimeout(260);
  await page.mouse.up();
  await expect(trigger).toHaveAttribute('aria-label', '按住说话');
  expect(await page.evaluate(() => window.micTrack?.enabled)).toBe(false);
  await expect(page.locator('#voice')).toHaveCount(0);
}

export async function leaveCall(page: Page, location: 'lobby' | 'table', muteFirst = false) {
  const lobby = location === 'lobby';
  const trigger = page.locator(lobby ? '#roomMic' : '#micBtn');
  await trigger.tap();
  const menu = page.locator(
    lobby ? '#onlineLounge #roomAudio > #voice' : '#arena > #voice[data-felt-tool]',
  );
  await expect(menu).toBeInViewport();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  if (muteFirst) {
    await menu.getByRole('button', { name: '切为自由开麦' }).tap();
    await expect(trigger).toHaveAttribute('aria-label', '语音中');
    await trigger.tap();
    await expect(menu).toBeInViewport();
    await menu.getByRole('button', { name: '关闭麦克风' }).tap();
    await expect(trigger).toHaveAttribute('aria-label', '已静音');
  }
  await menu.getByRole('button', { name: '退出语音' }).tap();
  await expect(trigger).toHaveAttribute('aria-label', '加入语音');
  await expect(menu).toHaveCount(0);
  await expect(trigger).not.toHaveAttribute('aria-expanded', 'true');
}
