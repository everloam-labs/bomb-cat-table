import type { Page } from '@playwright/test';
import { expect, lastMoves, restore, revealTools, tapCard, test } from './fixtures';

const portrait = { width: 390, height: 844 };
const landscape = { width: 844, height: 390 };
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function checkControls(page: Page, actions: string[]) {
  for (const viewport of [{ width: 568, height: 320 }, landscape]) {
    await page.setViewportSize(viewport);
    for (const name of ['恢复自动', ...actions])
      await expect(button(page, name)).toBeInViewport({ ratio: 0.98 });
  }
}

// The browser automation runs without a physical screen rotation sensor.
// Keep layout, touch events and media queries real and stub just the native requests.
async function device(page: Page, mode: 'lock' | 'missing' | 'denied' | 'existing' | 'pending') {
  await page.addInitScript((mode) => {
    let fullscreen = mode === 'existing';
    const record = (name: string) => {
      const root = document.documentElement;
      root.dataset.screenCalls = [root.dataset.screenCalls, name].filter(Boolean).join(',');
    };
    Object.defineProperties(document, {
      fullscreenEnabled: { value: true },
      fullscreenElement: { get: () => (fullscreen ? document.documentElement : null) },
      exitFullscreen: {
        value: async () => {
          record('exit');
          fullscreen = false;
          document.dispatchEvent(new Event('fullscreenchange'));
        },
      },
    });
    document.addEventListener('DOMContentLoaded', () => {
      Object.defineProperty(document.documentElement, 'requestFullscreen', {
        value: async () => {
          record('enter');
          fullscreen = true;
          document.dispatchEvent(new Event('fullscreenchange'));
        },
      });
    });
    Object.defineProperty(screen, 'orientation', {
      value:
        mode === 'missing'
          ? undefined
          : {
              lock: async (direction: string) => {
                record(direction);
                if (mode === 'denied') throw new DOMException('Denied', 'SecurityError');
                if (mode === 'pending')
                  await new Promise<void>((resolve) =>
                    window.addEventListener('finishLock', () => resolve(), { once: true }),
                  );
              },
              unlock: () => record('unlock'),
            },
    });
  }, mode);
}

test('landscape from the lobby carries into a game and can be released there', async ({ page }) => {
  await device(page, 'lock');
  await page.goto('/');
  await expect(page.locator('html')).not.toHaveAttribute('data-screen-calls');
  await button(page, '横屏玩').tap();
  await expect(page.locator('html')).toHaveAttribute('data-screen-calls', 'enter,landscape');
  await expect(page.getByText('请横握手机')).toBeVisible();
  await page.setViewportSize(landscape);
  await expect(page.getByText('请横握手机')).toHaveCount(0);
  await expect(button(page, '恢复自动')).toBeInViewport();
  await page.locator('#lobbyStart').tap();
  await revealTools(page);
  await button(page, '牌局设置').tap();
  await checkControls(page, ['换人数', '返回主页']);
  await button(page, '恢复自动').tap();
  await expect(page.locator('html')).toHaveAttribute(
    'data-screen-calls',
    'enter,landscape,unlock,exit',
  );
  await page.setViewportSize(portrait);
  await expect(button(page, '横屏玩')).toBeVisible();
  await expect(page.locator('#draw')).toBeEnabled();
  expect(await lastMoves(page)).toEqual([]);
});

test('turning manually keeps a selected card and follows both directions', async ({ page }) => {
  await device(page, 'missing');
  await restore(page, 22);
  await tapCard(page, 'soda');
  await revealTools(page);
  await button(page, '牌局设置').tap();
  await button(page, '横屏玩').tap();
  await expect(page.getByText('请横握手机')).toBeVisible();
  await page.setViewportSize(landscape);
  await expect(page.getByText('请横握手机')).toHaveCount(0);
  await button(page, '竖屏玩').tap();
  await expect(page.getByText('请竖握手机')).toBeVisible();
  await button(page, '知道了').tap();
  await button(page, '牌局设置').tap();
  await expect(page.locator('#hand [aria-pressed=true]')).toHaveCount(1);
  await expect(page.locator('html')).not.toHaveAttribute('data-screen-calls');
  expect(await lastMoves(page)).toEqual([]);
});

test('rejected locks unwind fullscreen and leave start playable', async ({ page }) => {
  await device(page, 'denied');
  await page.goto('/');
  await button(page, '横屏玩').tap();
  await expect(page.getByText('请横握手机')).toBeVisible();
  expect(await page.evaluate(() => !!document.fullscreenElement)).toBe(false);
  await page.locator('#lobbyStart').tap();
  await expect(page.locator('#draw')).toBeEnabled();
  await revealTools(page);
  await button(page, '牌局设置').tap();
  await expect(button(page, '横屏玩')).toBeVisible();
});

test('rotating in a live room keeps the room, cards and turn', async ({ page }) => {
  await device(page, 'lock');
  await page.goto('/');
  await page.getByRole('tab', { name: '好友开房' }).tap();
  await page.locator('#createRoomBtn').tap();
  const code = await page.locator('#roomCodeText').innerText();
  await page.locator('#startRoomBtn').tap();
  const hand = page.locator('[data-hand-id]');
  await expect(hand.first()).toBeVisible();
  const cards = () => hand.evaluateAll((els) => els.map((el) => el.getAttribute('data-hand-id')));
  const before = await cards();
  await revealTools(page);
  await button(page, '房间设置').tap();
  await button(page, '横屏玩').tap();
  await checkControls(page, ['复制邀请链接', '离开房间']);
  await expect(button(page, '恢复自动')).toBeVisible();
  await expect(page.locator('#tableDropdown')).toContainText(code);
  await expect(page.locator('#stock')).toBeEnabled();
  expect(await cards()).toEqual(before);
});

test('portrait can be released without exiting a pre-existing fullscreen', async ({ page }) => {
  await device(page, 'existing');
  await page.setViewportSize({ width: 568, height: 320 });
  await page.goto('/');
  await button(page, '竖屏玩').tap();
  await page.setViewportSize({ width: 320, height: 568 });
  await button(page, '恢复自动').tap();
  await expect(page.locator('html')).toHaveAttribute('data-screen-calls', 'portrait,unlock');
  expect(await page.evaluate(() => !!document.fullscreenElement)).toBe(true);
});

test('exiting fullscreen cancels a pending switch even when it resolves later', async ({
  page,
}) => {
  await device(page, 'pending');
  await page.goto('/');
  await button(page, '横屏玩').tap();
  await expect(button(page, '切换中')).toBeDisabled();
  await page.evaluate(async () => {
    await document.exitFullscreen();
    window.dispatchEvent(new Event('finishLock'));
  });
  await expect(button(page, '横屏玩')).toBeEnabled();
  await expect(button(page, '恢复自动')).toHaveCount(0);
});
