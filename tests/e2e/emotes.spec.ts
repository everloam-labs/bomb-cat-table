import type { WebSocketRoute } from '@playwright/test';
import { test, expect, restore } from './fixtures';

test('the shortcut has four distinct expressions and only settles after a send', async ({
  page,
}) => {
  await restore(page, 7, '', 3);
  const button = page.getByRole('button', { name: '快捷表情', exact: true });
  const face = button.locator('svg');
  const sticker = page.locator('#self img[alt]:not([alt=""])');
  const expression = async (mood: string) => {
    await expect(face).toHaveAttribute('data-mood', mood);
    return face
      .locator('path')
      .evaluateAll((paths) => paths.map((p) => p.getAttribute('d')).join());
  };

  const idle = await expression('idle');
  await button.tap();
  const open = await expression('open');
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  expect(await expression('idle')).toBe(idle);
  await expect(sticker).toHaveCount(0);

  await button.tap();
  const option = page.locator('#faces button').first();
  const caption = await option.innerText();
  await option.tap();
  const sent = await expression('sent');
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await expect(sticker).toBeVisible();
  const bubble = page.locator('#self [data-emote-side="above"]');
  await expect(bubble).toHaveText(caption);
  await expect(sticker).toHaveAttribute('alt', caption);
  await expect(bubble).toHaveCSS('transform', 'none');
  const box = (await bubble.boundingBox())!;
  const avatar = (await page.locator('#self').boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThan(page.viewportSize()!.width);
  expect(box.y + box.height).toBeLessThan(avatar.y - 8);
  await sticker.waitFor({ state: 'detached' });
  const done = await expression('done');
  expect(new Set([idle, open, sent, done]).size).toBe(4);
  expect(await expression('idle')).toBe(idle);
});

test('a sent emote pops up to the left of the avatar and fades before removal', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await restore(page, 7, '', 3);
  await page.locator('#faceBtn').click();
  const option = page.getByRole('button', { name: '稳如老狗', exact: true });
  const frames = await option.evaluate(async (button) => {
    const self = document.querySelector('#self')!;
    const avatar = self.getBoundingClientRect();
    const sample = (bubble: HTMLElement) => {
      const rect = bubble.getBoundingClientRect();
      return {
        opacity: Number(getComputedStyle(bubble).opacity),
        scale: rect.width / bubble.offsetWidth,
        left: rect.left,
        right: rect.right - avatar.right,
        gap: avatar.top - rect.bottom,
      };
    };
    // Include the mount frame even when WebKit coalesces the first few paints.
    const first = new Promise<HTMLElement>((resolve) => {
      const observer = new MutationObserver(() => {
        const bubble = self.querySelector<HTMLElement>('[data-emote-side]');
        if (!bubble) return;
        observer.disconnect();
        resolve(bubble);
      });
      observer.observe(self, { childList: true });
    });
    (button as HTMLButtonElement).click();
    const bubble = await first;
    const samples = [];
    while (bubble.isConnected) {
      samples.push(sample(bubble));
      await new Promise(requestAnimationFrame);
    }
    return samples;
  });
  const middle = Math.floor(frames.length / 2);
  expect(frames.slice(0, middle).some((frame) => frame.scale < 0.95)).toBe(true);
  expect(frames[middle].opacity).toBe(1);
  expect(frames[middle].left).toBeGreaterThan(0);
  expect(frames[middle].right).toBeLessThan(1);
  expect(frames[middle].gap).toBeGreaterThan(12);
  expect(frames.slice(middle).some((frame) => frame.opacity < 0.9 && frame.scale < 1)).toBe(true);
  await expect(page.locator('#self [data-emote-side]')).toHaveCount(0);
});

test('simultaneous emotes share free space around the deck across rotations', async ({ page }) => {
  const { createRoom } = require('../../server/room-core.cjs');
  const { faces } = require('../../dist/ai-personas.js');
  const { rand } = require('../helpers.cjs');
  const room = createRoom('ABCD', { rng: rand(4671), now: () => 1000 });
  const host = room.join({ name: '阿橘' }).token;
  room.configure(host, { maxSeats: 8, fillBots: false });
  const guests = Array.from({ length: 7 }, (_, i) => room.join({ name: '阿猫' + i }).token);
  room.start(host);
  let peer: WebSocketRoute;
  await page.routeWebSocket(/\/ws\?room=/, (route) => {
    peer = route;
    route.onMessage((data) => {
      if (JSON.parse(String(data)).type !== 'join') return;
      route.send(JSON.stringify({ type: 'joined', code: room.code, token: guests[6] }));
      route.send(JSON.stringify(room.snapshotFor(guests[6])));
    });
  });
  await page.goto('/?room=' + room.code);
  await page.locator('#joinRoomBtn').tap();
  await expect(page.locator('#seat-7')).toBeVisible();
  const send = (seat: number) =>
    peer.send(
      JSON.stringify({
        type: 'emote',
        seat,
        emoteId: Object.keys(faces)[seat],
      }),
    );
  const bubbles = page.locator('[data-emote-side]');
  const check = async (count: number) => {
    await expect(bubbles).toHaveCount(count);
    await expect
      .poll(() =>
        bubbles.evaluateAll((nodes, expected) => {
          if (nodes.length !== expected) return false;
          const occupied = Array.from(
            document.querySelectorAll('#stock, #stock b, #risk, [data-seat-badge]'),
            (node) => node.getBoundingClientRect(),
          );
          return nodes.every((node) => {
            const box = node.getBoundingClientRect();
            const icon = node.querySelector('img')?.getBoundingClientRect();
            if (!icon || icon.height < 14 || !node.textContent?.trim()) return false;
            if (box.top < 0 || box.left < 0 || box.right > innerWidth || box.bottom > innerHeight)
              return false;
            if (
              occupied.some(
                (other) =>
                  box.left < other.right &&
                  box.right > other.left &&
                  box.top < other.bottom &&
                  box.bottom > other.top,
              )
            )
              return false;
            occupied.push(box);
            return true;
          });
        }, count),
      )
      .toBe(true);
  };
  send(3);
  send(4);
  await check(2);
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [390, 844],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    for (let seat = 0; seat < 8; seat++) send(seat);
    await check(8);
  }
  await expect(bubbles).toHaveCount(0);
});
