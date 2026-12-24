import type { Locator, Page, WebSocketRoute } from '@playwright/test';
import type { Room, State } from '../../web/src/game/types';
import {
  loadLongHand,
  test,
  expect,
  restore,
  tapCard,
  lastMoves,
  revealTools,
  resizeWithOpenHand,
} from './fixtures';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const types = (cards: Locator) =>
  cards.evaluateAll((els) => els.map((card) => card.getAttribute('data-type')).sort());
async function showHand(page: Page) {
  await button(page, '明牌').click();
  await button(page, '确认明牌').click();
  await expect(button(page, '已明牌')).toBeVisible();
}

test('solo sharing is optional, preserves a selection and survives a reload without a move', async ({
  page,
}) => {
  await restore(page, 22);
  await tapCard(page, 'soda');
  await button(page, '明牌').tap();
  await button(page, '取消').tap();
  await expect(button(page, '明牌')).toBeVisible();
  await showHand(page);
  await expect(page.locator('#hand [aria-pressed=true]')).toHaveCount(1);
  expect(await lastMoves(page)).toEqual([]);
  await page.reload();
  await expect(button(page, '已明牌')).toBeVisible();
  await button(page, '已明牌').tap();
  const cards = page.locator('#stage #tableChoices').locator('[data-type]');
  expect(await types(cards)).toEqual(await types(page.locator('#hand [data-type]')));
  await cards.first().tap();
  await expect(page.locator('[role=dialog], [data-sheet]')).toHaveCount(0);
  await expect(page.locator('#current').getByText('我的明牌')).toBeVisible();
});

test('a winner may reveal only at settlement and another game starts private', async ({ page }) => {
  const game = await restore(page, 8, 'dbbbdbbdib');
  expect(game.s.winner).toBe(0);
  const cards = page.getByLabel('赢家手牌').locator('[data-type]');
  await expect(cards).toHaveCount(0);
  await button(page, '展示剩余手牌').click();
  await expect(cards).toHaveCount(game.s.p[0].h.length);
  expect(await types(cards)).toEqual(game.s.p[0].h.map((c) => c.type).sort());
  await page.reload();
  await expect(cards).toHaveCount(game.s.p[0].h.length);
  await button(page, '再来一局').click();
  await expect(button(page, '明牌')).toBeVisible();
  await expect(button(page, '已明牌')).toHaveCount(0);
});

// Drive draws through the actual room so the first player is eliminated
// and the winner is a guest. Only the transport and seed are controlled.
async function threeSeats(page: Page, viewer: number) {
  const { createRoom } = require('../../server/room-core.cjs');
  const { rand } = require('../helpers.cjs');
  const room = createRoom('SHOW', { rng: rand(0) });
  const tokens = ['团子', '乌龙', '豆包'].map((name) => room.join({ name }).token);
  room.configure(tokens[0], { maxSeats: 3, fillBots: false });
  room.start(tokens[0]);
  const snapshot = (i: number): Room => room.snapshotFor(tokens[i]);
  const state = () => snapshot(0).state!;
  let peer: WebSocketRoute;
  function broadcast() {
    peer.send(JSON.stringify(snapshot(viewer)));
  }
  await page.routeWebSocket(/\/ws\?room=/, (route) => {
    peer = route;
    route.onMessage((msg) => {
      const m = JSON.parse(String(msg));
      if (m.type === 'join') {
        route.send(JSON.stringify({ type: 'joined', code: room.code, token: tokens[viewer] }));
        broadcast();
      } else if (m.type === 'act') {
        expect(room.act(tokens[viewer], m).ok).toBe(true);
        broadcast();
      } else if (m.type === 'backToLobby' || m.type === 'start') {
        expect(room[m.type](tokens[viewer]).ok).toBe(true);
        broadcast();
      }
    });
  });
  await page.goto('/?room=' + room.code);
  await page.locator('#joinRoomBtn').click();
  await expect(page.locator('#arena')).toBeVisible();
  function advance(stop: (s: State) => boolean) {
    for (let i = 0; i < 80 && !stop(state()); i++) {
      const { actor, phase } = state();
      const move = phase === 'defuse' ? { action: 'hide', at: 0 } : { action: 'draw' };
      expect(room.act(tokens[actor], move).ok).toBe(true);
    }
    expect(stop(state())).toBe(true);
    broadcast();
  }
  function show(i: number) {
    const { roundId, phase } = state();
    const mode = phase === 'end' ? 'winner' : 'duel';
    expect(room.act(tokens[i], { action: 'revealHand', roundId, mode }).ok).toBe(true);
    broadcast();
  }
  return { advance, show, state };
}

test('a guest sees live cards after elimination and can show out of turn with no replay', async ({
  page,
}) => {
  const { advance, show, state } = await threeSeats(page, 2);
  await expect(button(page, '明牌')).toHaveCount(0);
  advance((s) => s.dead.length === 1);
  await expect(page.locator('#stock')).toBeDisabled();
  const before = state().serial;
  await showHand(page);
  expect(state().serial).toBe(before);
  expect(state().p[2].publicHand).toBeDefined();
  expect(state().p[1].publicHand).toBeUndefined();
  show(1);
  const cards = page.locator('[data-public-hands] [data-type]');
  await expect(cards).toHaveCount(state().p[1].h.length);
  expect(await types(cards)).toEqual(state().p[1].publicHand);
  advance((s) => s.actor === 2);
  await expect(cards).toHaveCount(state().p[1].h.length);
  await expect(page.locator('#stock')).toBeEnabled();
  await revealTools(page);
  for (const [width, height] of [
    [390, 844],
    [428, 760],
    [320, 568],
    [844, 390],
    [900, 600],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    const overlap = await page.evaluate(() => {
      const r = (q: string) => document.querySelector(q)!.getBoundingClientRect();
      const hits = (a: DOMRect, b: DOMRect) =>
        a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      const hands = r('[data-public-hands]');
      return (
        hits(r('nav'), r('[data-hand-sharing]')) ||
        hits(hands, r('#opponents')) ||
        hits(hands, r('#risk')) ||
        hits(r('#stock'), r('.player-bar'))
      );
    });
    expect(overlap, width + ' × ' + height).toBe(false);
  }
  await button(page, '查看明牌').click();
  const details = page.getByRole('dialog').locator('[data-type]');
  await expect(details).toHaveCount(state().p[1].h.length);
  expect(await types(details)).toEqual(state().p[1].publicHand);
  await page.keyboard.press('Escape');
  advance((s) => s.phase === 'end');
  await expect(page.getByLabel('赢家手牌').locator('[data-type]')).toHaveCount(
    state().p[2].h.length,
  );
  await expect(button(page, '展示剩余手牌')).toHaveCount(0);
});

test('a spectator sees a live hand and a late reveal in the open result', async ({ page }) => {
  const { advance, show, state } = await threeSeats(page, 0);
  advance((s) => s.dead.length === 1);
  await button(page, '继续观战').click();
  await expect(button(page, '明牌')).toHaveCount(0);
  show(1);
  await expect(page.locator('[data-public-hands]')).toContainText('乌龙');
  advance((s) => s.phase === 'end');
  await expect(page.getByRole('heading', { name: '豆包 获胜' })).toBeVisible();
  await expect(button(page, '展示剩余手牌')).toHaveCount(0);
  await page.getByRole('tab', { name: '查看牌谱' }).click();
  const cards = page.getByLabel('赢家手牌').locator('[data-type]');
  await expect(cards).toHaveCount(0);
  show(2);
  await expect(cards).toHaveCount(state().p[2].h.length);
  expect(await types(cards)).toEqual(state().p[2].publicHand);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('tabpanel', { name: '查看牌谱' })).toBeVisible();
  await button(page, '返回等待厅').click();
  await expect(page.locator('#onlineLounge')).toContainText('SHOW');
});

test('the host can deal again directly from the table results', async ({ page }) => {
  const { advance, state } = await threeSeats(page, 0);
  advance((s) => s.phase === 'end');
  const round = state().roundId!;
  await button(page, '再来一局').click();
  await expect(button(page, '摸牌')).toBeEnabled();
  await expect(page.locator('#results')).toHaveCount(0);
  expect(state().roundId).toBe(round + 1);
});

test('a spectator can inspect both open hands with no action for their own seat', async ({
  page,
}) => {
  const { advance, show, state } = await threeSeats(page, 0);
  advance((s) => s.dead.length === 1);
  await button(page, '继续观战').click();
  show(1);
  show(2);
  const shared = page.locator('[data-public-hands] button');
  await expect(shared).toHaveCount(2);
  await shared.last().click();
  const groups = page.locator('#stage #tableChoices').locator('section');
  await expect(groups).toHaveCount(2);
  for (const i of [1, 2]) {
    expect(await types(groups.nth(i - 1).locator('[data-type]'))).toEqual(state().p[i].publicHand);
  }
  await expect(button(page, '确认明牌')).toHaveCount(0);
});

test('the last remaining guest can opt in after the room ends', async ({ page }) => {
  const { advance, state } = await threeSeats(page, 2);
  advance((s) => s.phase === 'end');
  expect(state().winner).toBe(2);
  await button(page, '展示剩余手牌').click();
  await expect(page.getByLabel('赢家手牌')).toBeVisible();
  expect(state().p[2].publicHand).toHaveLength(state().p[2].h.length);
  await expect(button(page, '等待房主')).toBeDisabled();
  await button(page, '离开房间').click();
  await expect(page.locator('#joinRoomBtn')).toBeVisible();
});

test('solo AI only sees public names after consent, including newly drawn cards', async ({
  page,
}) => {
  await page.route('**/api/ai-status', (route) => route.fulfill({ json: { available: true } }));
  await page.route('**/api/ai-decide', (route) => route.fulfill({ json: { fallback: true } }));
  const ready = page.waitForResponse('**/api/ai-status');
  const game = await restore(page, 0);
  await ready;
  await showHand(page);
  const request = page.waitForRequest('**/api/ai-decide');
  await page.locator('#draw').tap();
  const player = (await request).postDataJSON().publicPlayers[0];
  const { name } = require('../../dist/engine.js');
  expect(game.draw()).toBe(true);
  expect(player.publicHand).toEqual(
    game.s.p[0].h
      .map((c) => c.type)
      .sort()
      .map(name),
  );
  expect(player).not.toHaveProperty('h');
  expect(player).not.toHaveProperty('known');
});

test('scrollable rows line up the first face even when the last row is shorter', async ({
  page,
}) => {
  await loadLongHand(page);
  await resizeWithOpenHand(page);
  const faces = page.getByRole('group', { name: '展开的手牌' }).locator('[data-type]');
  await expect(faces).toHaveCount(13);
  const positions = () =>
    faces.evaluateAll((cards) => {
      const start = cards[0].getBoundingClientRect().left;
      const right = cards[0].closest('[role=group]')!.getBoundingClientRect().right;
      const boxes = cards.map((card) => card.getBoundingClientRect());
      return {
        aligned: boxes.filter((b) => Math.abs(b.left - start) < 1).length,
        shown: boxes.filter((b) => b.left >= start - 1 && b.right <= right + 1).length,
      };
    });
  await expect.poll(positions).toEqual({ aligned: 3, shown: 9 });
  await page.setViewportSize({ width: 568, height: 320 });
  await expect.poll(async () => (await positions()).aligned).toBe(2);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(positions).toEqual({ aligned: 3, shown: 9 });
});
