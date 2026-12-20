import { test, expect } from './fixtures';
import type { State } from '../../web/src/game/types';
const { wechat } = require('../wechat-helper.cjs');
const { faces } = require('../../dist/ai-personas.js');

test('a WeChat host and a React guest share the same room, private views, emotes and turns', async ({
  page,
  baseURL,
}) => {
  const host = wechat(new URL(baseURL!).port);
  const state = (): State | undefined => host.getSnapshot()?.state;
  try {
    const { ok, code } = await host.createRoom();
    expect(ok).toBe(true);
    host.connect({ code, name: '微信房主' });
    await expect.poll(() => host.getSnapshot()?.isHost).toBe(true);
    expect(host.send({ type: 'configure', maxSeats: 2, fillBots: false })).toBe(true);
    await expect.poll(() => host.getSnapshot()?.maxSeats).toBe(2);
    await page.goto('/?room=' + code);
    await page.locator('#nickInput').fill('网页来客');
    await page.locator('#joinRoomBtn').tap();
    await expect(page.locator('#onlineLounge')).toContainText('微信房主');
    await expect.poll(() => host.getSnapshot()?.roster.length).toBe(2);
    expect(host.send({ type: 'start' })).toBe(true);
    await expect(page.locator('#seat-1')).toContainText('微信房主');
    await expect(page.locator('#stock')).toBeDisabled();
    await expect.poll(() => state()?.p[1].name).toBe('网页来客');
    expect(state()!.p[1].h.every((c) => c.type === 'hidden')).toBe(true);
    expect(state()!.deck.every((c) => c === null)).toBe(true);
    const emoteId = Object.keys(faces)[0];
    expect(host.send({ type: 'emote', emoteId })).toBe(true);
    await expect(page.locator('#seat-1 img[alt]:not([alt=""])')).toHaveAttribute(
      'alt',
      faces[emoteId],
    );
    const reactions: string[] = [];
    host.subscribe({ onEmote: (msg: { emoteId: string }) => reactions.push(msg.emoteId) });
    await page.locator('#faceBtn').tap();
    await page.locator('#faces button').first().tap();
    await expect.poll(() => reactions).toContain(emoteId);
    const serial = state()!.serial;
    // An older client ignores the optional list of faces and keeps its masked hand slots.
    await page.getByRole('button', { name: '明牌', exact: true }).tap();
    await page.getByRole('button', { name: '确认明牌' }).tap();
    await expect.poll(() => state()?.p[1].publicHand).toHaveLength(state()!.p[1].h.length);
    expect(state()!.serial).toBe(serial);
    expect(state()!.p[1].h.every((c) => c.type === 'hidden')).toBe(true);
    expect(host.act('draw')).toBe(true);
    await expect.poll(() => state()?.serial).toBeGreaterThan(serial);
    if (state()!.phase === 'defuse') expect(host.act('hide', { at: 0 })).toBe(true);
    await expect(page.locator('#stock')).toBeEnabled();
    const afterDraw = state()!.serial;
    await page.locator('#draw').tap();
    await expect.poll(() => state()?.serial).toBeGreaterThan(afterDraw);
    expect(state()!.p[1].h.every((c) => c.type === 'hidden')).toBe(true);
    // Hosts can receive the broadcast before the browser has painted it.
    const hand = page.locator('#hand [data-hand-id] [data-type]');
    await expect(hand).toHaveCount(state()!.p[1].h.length);
    const identity = () =>
      hand.evaluateAll((cards) =>
        cards.map((c) => [
          c.closest('[data-hand-id]')?.getAttribute('data-hand-id'),
          c.getAttribute('data-type'),
        ]),
      );
    const ownCards = await identity();
    expect(state()!.p[1].publicHand).toEqual(ownCards.map((c) => c[1]).sort());
    await page.reload();
    await expect.poll(identity).toEqual(ownCards);
    await expect(page.getByRole('button', { name: '已明牌', exact: true })).toBeVisible();
    expect(host.getSnapshot().roster).toHaveLength(2);
  } finally {
    host.disconnect();
  }
});
