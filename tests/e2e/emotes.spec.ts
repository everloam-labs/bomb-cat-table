import type { Page, WebSocketRoute } from '@playwright/test';
import type { State } from '../../web/src/game/types';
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

test('an eliminated guest can send an emote to the table while spectating', async ({
  page,
  context,
}) => {
  const { createRoom, createChannel } = require('../../server/room-core.cjs');
  const { rand } = require('../helpers.cjs');
  const room = createRoom('MEOW', { rng: rand(1) });
  const channel = createChannel(room);
  const tokens = ['团子', '乌龙', '豆包'].map((name) => room.join({ name }).token);
  room.configure(tokens[0], { maxSeats: 3, fillBots: false });
  room.start(tokens[0]);
  const state = (): State => room.snapshotFor(tokens[0]).state;

  // Attach each browser to its seat through the room's normal message handler.
  async function join(client: Page, seat: number) {
    await client.routeWebSocket(/\/ws\?room=/, (route) => {
      const peer = channel.connect((data: unknown) => route.send(JSON.stringify(data)));
      route.onMessage((data) => {
        const msg = JSON.parse(String(data));
        peer.receive(msg.type === 'join' ? { ...msg, token: tokens[seat] } : msg);
      });
      route.onClose(() => peer.close());
    });
    await client.goto('/?room=' + room.code);
    await client.locator('#joinRoomBtn').tap();
    await expect(client.locator('#arena')).toBeVisible();
  }
  const host = await context.newPage();
  await join(host, 0);
  await join(page, 1);
  for (let i = 0; i < 80 && !state().dead.length; i++) {
    const { actor, phase } = state();
    const move = phase === 'defuse' ? { action: 'hide', at: 0 } : { action: 'draw' };
    expect(room.act(tokens[actor], move).ok).toBe(true);
  }
  expect(state().dead).toEqual([1]);
  channel.broadcast();
  await page.getByRole('button', { name: '继续观战' }).tap();
  await expect(host.locator('#seat-1')).toContainText('出局');
  const serial = state().serial;
  await expect(page.locator('#faceBtn')).toBeEnabled();
  await page.locator('#faceBtn').tap();
  const option = page.locator('#faces button').first();
  const caption = await option.innerText();
  await option.tap();
  const echo = page.locator('#self [data-emote-side]');
  await expect(echo.locator('img')).toHaveAttribute('alt', caption);
  await expect(host.locator('#seat-1 [data-emote-side] img')).toHaveAttribute('alt', caption);
  const box = (await echo.boundingBox())!;
  const log = (await page.locator('.play-log ol').boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(log.x);
  await expect(host.locator('#seat-1 .seat-avatar')).toHaveCSS('filter', 'grayscale(1)');
  await expect(host.locator('#seat-1')).toHaveCSS('filter', 'none');
  await expect(host.locator('#seat-1')).toHaveCSS('opacity', '1');
  await expect(page.locator('#stock')).toBeDisabled();
  expect(state().serial).toBe(serial);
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
  const emotes = Object.keys(faces);
  const send = (seat: number) =>
    peer.send(
      JSON.stringify({
        type: 'emote',
        seat,
        emoteId: emotes[seat],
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
            const image = node.querySelector('img');
            if (!image?.alt) return false;
            const icon = image.getBoundingClientRect();
            if (icon.height < 14) return false;
            const caption = node.textContent?.trim();
            if (caption) {
              const label = node.querySelector('span[aria-hidden]');
              if (
                !label ||
                caption !== image.alt ||
                parseFloat(getComputedStyle(label).fontSize) < 14
              )
                return false;
            } else if (Math.min(icon.width, icon.height) < Math.min(box.width, box.height) * 0.7) {
              return false;
            }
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
  const third = page.locator('#seat-3 [data-emote-side]');
  const caption = faces[emotes[3]];
  await expect(third).toHaveText(caption);
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [390, 844],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    for (let seat = 0; seat < 8; seat++) send(seat);
    await check(8);
    await expect(third).toHaveText(width === 1440 ? caption : '');
    await expect(third.locator('img')).toHaveAttribute('alt', caption);
    if (width === 390)
      await expect(page.locator('#self [data-emote-side]')).toHaveText(faces[emotes[0]]);
  }
  await expect(bubbles).toHaveCount(0);
});
